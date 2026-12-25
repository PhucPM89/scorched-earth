#![cfg(test)]

use super::*;
use ed25519_dalek::{Signer as EdSigner, SigningKey};
use fips204::ml_dsa_65;
use fips204::traits::{SerDes, Signer as PqSigner};
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature as P256Sig, SigningKey as P256Sk};
use soroban_sdk::{
    auth::{ContractContext, Context},
    testutils::Address as _,
    vec, Address, Bytes, BytesN, Env, IntoVal, Symbol,
};

fn gen_pq(env: &Env) -> (BytesN<1952>, ml_dsa_65::PrivateKey) {
    let (pk, sk) = ml_dsa_65::try_keygen().expect("ml-dsa-65 keygen");
    (BytesN::from_array(env, &pk.into_bytes()), sk)
}

fn gen_p256(env: &Env, seed: [u8; 32]) -> (BytesN<65>, P256Sk) {
    let sk = P256Sk::from_slice(&seed).expect("p256 sk");
    let vk = sk.verifying_key();
    let uncompressed = vk.to_encoded_point(false);
    let mut arr = [0u8; 65];
    arr.copy_from_slice(uncompressed.as_bytes());
    (BytesN::from_array(env, &arr), sk)
}

fn sign_p256_prehash(env: &Env, sk: &P256Sk, digest32: &[u8; 32]) -> BytesN<64> {
    let sig: P256Sig = sk.sign_prehash(digest32).expect("p256 sign");
    let norm = sig.normalize_s().unwrap_or(sig);
    let mut arr = [0u8; 64];
    arr.copy_from_slice(&norm.to_bytes());
    BytesN::from_array(env, &arr)
}

#[test]
fn test_v3_mad_account_tier1_secp256r1_passkey_zero_mempool_leak_freeze_and_pq_rotation() {
    let env = Env::default();
    env.mock_all_auths();

    let ed_sk = SigningKey::from_bytes(&[9u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());
    let (p256_pk, p256_sk) = gen_p256(&env, [0x21u8; 32]);
    let (pq_pk, pq_sk) = gen_pq(&env);

    let pre1 = BytesN::from_array(&env, &[0x11u8; 32]);
    let commit1: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &pre1.to_array())).into();

    let linked_vault = Address::generate(&env);
    let account = env.register(
        MadSmartAccount,
        (ed_pk, p256_pk, pq_pk, commit1, linked_vault, 1u64),
    );
    let client = MadSmartAccountClient::new(&env, &account);

    let payload = BytesN::from_array(&env, &[0xCCu8; 32]);
    let ed_sig = BytesN::from_array(&env, &ed_sk.sign(&payload.to_array()).to_bytes());
    let p256_sig = sign_p256_prehash(&env, &p256_sk, &payload.to_array());
    let ctx = vec![
        &env,
        Context::Contract(ContractContext {
            contract: Address::generate(&env),
            fn_name: Symbol::new(&env, "transfer"),
            args: vec![&env, 500_i128.into_val(&env)],
        }),
    ];

    // 1. Stolen Hot Key WITHOUT Hardware Passkey secp256r1 sig -> REJECTED!
    let missing_passkey = MadAuthProof {
        kind: MadAuthKind::HotWithPasskeySecp256r1,
        ed25519_sig: Some(ed_sig.clone()),
        passkey_p256_sig: None,
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            missing_passkey.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::MissingPasskeySig))
    );

    // 2. Honest Tier 1 (Hot Ed25519 + Native secp256r1 Passkey) -> APPROVED read-only, ZERO preimage leak!
    let passkey_proof = MadAuthProof {
        kind: MadAuthKind::HotWithPasskeySecp256r1,
        ed25519_sig: Some(ed_sig.clone()),
        passkey_p256_sig: Some(p256_sig.clone()),
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            passkey_proof.clone().into_val(&env),
            &ctx,
        ),
        Ok(())
    );
    // Read-only fast path does NOT mutate auth_nonce (zero Soroban footprint contention!)
    assert_eq!(client.get_state().auth_nonce, 0);

    // 3. Tier 2 Emergency Freeze blocks HotWithPasskeySecp256r1 immediately!
    let freeze_msg = client.preview_freeze_msg();
    let mut raw = [0u8; 256];
    let len = freeze_msg.len() as usize;
    freeze_msg.copy_into_slice(&mut raw[..len]);
    let freeze_sig = BytesN::from_array(&env, &ed_sk.sign(&raw[..len]).to_bytes());
    assert!(client.trigger_mad_freeze(&freeze_sig));
    assert!(client.get_state().mad_frozen);

    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            passkey_proof.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::MadFreezeActive))
    );

    // 4. Tier 3 CAP-87 ML-DSA-65 Cold Guardian overrides directly in __check_auth even while frozen!
    let pq_auth_sig_bytes = pq_sk
        .try_sign(&payload.to_array(), MAD_ACCOUNT_PQ_CONTEXT)
        .expect("ml-dsa-65 sign");
    let pq_proof = MadAuthProof {
        kind: MadAuthKind::PqColdGuardian,
        ed25519_sig: None,
        passkey_p256_sig: None,
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: Some(BytesN::from_array(&env, &pq_auth_sig_bytes)),
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            pq_proof.into_val(&env),
            &ctx,
        ),
        Ok(())
    );

    // 5. CAP-87 Cold Guardian disarms AND atomically rotates Hot Ed25519 + secp256r1 Passkey + 2FA!
    let new_ed_sk = SigningKey::from_bytes(&[77u8; 32]);
    let new_ed_pk = BytesN::from_array(&env, &new_ed_sk.verifying_key().to_bytes());
    let (new_p256_pk, new_p256_sk) = gen_p256(&env, [0x77u8; 32]);
    let new_commit = BytesN::from_array(&env, &[0x88u8; 32]);

    let disarm_msg = client.preview_pq_disarm_msg(&new_ed_pk, &new_p256_pk, &new_commit);
    let mut d_raw = [0u8; 512];
    let d_len = disarm_msg.len() as usize;
    disarm_msg.copy_into_slice(&mut d_raw[..d_len]);
    let disarm_sig = pq_sk
        .try_sign(&d_raw[..d_len], MAD_ACCOUNT_PQ_CONTEXT)
        .expect("disarm sign");

    let new_nonce = client.disarm_with_pq_guardian(
        &new_ed_pk,
        &new_p256_pk,
        &new_commit,
        &BytesN::from_array(&env, &disarm_sig),
    );
    assert_eq!(new_nonce, 2);
    assert!(!client.get_state().mad_frozen);

    // New rotated Hot + Passkey works cleanly!
    let payload2 = BytesN::from_array(&env, &[0xDDu8; 32]);
    let new_proof = MadAuthProof {
        kind: MadAuthKind::HotWithPasskeySecp256r1,
        ed25519_sig: Some(BytesN::from_array(&env, &new_ed_sk.sign(&payload2.to_array()).to_bytes())),
        passkey_p256_sig: Some(sign_p256_prehash(&env, &new_p256_sk, &payload2.to_array())),
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload2,
            new_proof.into_val(&env),
            &ctx,
        ),
        Ok(())
    );
}

#[test]
fn test_v3_mad_account_legacy_2fa_atomic_one_time_rotation_blocks_replay() {
    let env = Env::default();
    env.mock_all_auths();

    let ed_sk = SigningKey::from_bytes(&[5u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());
    let (p256_pk, _) = gen_p256(&env, [0x31u8; 32]);
    let (pq_pk, _) = gen_pq(&env);

    let pre1 = BytesN::from_array(&env, &[0x11u8; 32]);
    let commit1: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &pre1.to_array())).into();
    let commit2 = BytesN::from_array(&env, &[0x22u8; 32]);
    let commit3 = BytesN::from_array(&env, &[0x33u8; 32]);

    let account = env.register(
        MadSmartAccount,
        (ed_pk, p256_pk, pq_pk, commit1, Address::generate(&env), 2u64),
    );
    let payload = BytesN::from_array(&env, &[0xAAu8; 32]);
    let ed_sig = BytesN::from_array(&env, &ed_sk.sign(&payload.to_array()).to_bytes());
    let ctx = vec![&env];

    let good = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        passkey_p256_sig: None,
        preimage_2fa: Some(pre1.clone()),
        next_auth_commit: Some(commit2.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(&account, &payload, good.clone().into_val(&env), &ctx),
        Ok(())
    );
    // Exact replay -> Reused2FACommit
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(&account, &payload, good.into_val(&env), &ctx),
        Err(Ok(MadAccountError::Reused2FACommit))
    );
    // Reusing spent preimage with fresh commit -> InvalidPreimage2FA
    let replay_fresh = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig),
        passkey_p256_sig: None,
        preimage_2fa: Some(pre1),
        next_auth_commit: Some(commit3),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(&account, &payload, replay_fresh.into_val(&env), &ctx),
        Err(Ok(MadAccountError::InvalidPreimage2FA))
    );
}

#[test]
fn test_v3_mad_account_rejects_forged_secp256r1_passkey_signature() {
    let env = Env::default();
    env.mock_all_auths();

    let ed_sk = SigningKey::from_bytes(&[3u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());
    let (p256_pk, _) = gen_p256(&env, [0x41u8; 32]);
    let (_, wrong_p256_sk) = gen_p256(&env, [0x99u8; 32]);
    let (pq_pk, _) = gen_pq(&env);

    let account = env.register(
        MadSmartAccount,
        (ed_pk, p256_pk, pq_pk, BytesN::from_array(&env, &[1u8; 32]), Address::generate(&env), 3u64),
    );
    let payload = BytesN::from_array(&env, &[0xBBu8; 32]);
    let proof = MadAuthProof {
        kind: MadAuthKind::HotWithPasskeySecp256r1,
        ed25519_sig: Some(BytesN::from_array(&env, &ed_sk.sign(&payload.to_array()).to_bytes())),
        passkey_p256_sig: Some(sign_p256_prehash(&env, &wrong_p256_sk, &payload.to_array())),
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: None,
    };
    let res = env.try_invoke_contract_check_auth::<MadAccountError>(&account, &payload, proof.into_val(&env), &vec![&env]);
    assert!(res.is_err(), "forged secp256r1 Passkey signature MUST be rejected by host!");
}
