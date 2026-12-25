#![cfg(test)]

use super::*;
use ed25519_dalek::{Signer as EdSigner, SigningKey};
use fips204::ml_dsa_65;
use fips204::traits::{SerDes, Signer as PqSigner};
use soroban_sdk::{
    auth::{ContractContext, Context},
    testutils::Address as _,
    vec, Address, Bytes, BytesN, Env, IntoVal, Symbol,
};

fn gen_pq(env: &Env) -> (BytesN<1952>, ml_dsa_65::PrivateKey) {
    let (pk, sk) = ml_dsa_65::try_keygen().expect("ml-dsa-65 keygen");
    (BytesN::from_array(env, &pk.into_bytes()), sk)
}

#[test]
fn test_mad_account_honest_2fa_atomic_rotation_replay_reject_freeze_and_pq_disarm() {
    let env = Env::default();
    env.mock_all_auths();

    let ed_sk = SigningKey::from_bytes(&[9u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());
    let (pq_pk, pq_sk) = gen_pq(&env);

    let pre1 = BytesN::from_array(&env, &[0x11u8; 32]);
    let commit1: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &pre1.to_array())).into();
    let pre2 = BytesN::from_array(&env, &[0x22u8; 32]);
    let commit2: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &pre2.to_array())).into();
    let pre3 = BytesN::from_array(&env, &[0x33u8; 32]);
    let commit3: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &pre3.to_array())).into();
    let commit4 = BytesN::from_array(&env, &[0x44u8; 32]);

    let linked_vault = Address::generate(&env);
    let account = env.register(
        MadSmartAccount,
        (ed_pk, pq_pk, commit1.clone(), linked_vault, 1u64),
    );
    let client = MadSmartAccountClient::new(&env, &account);

    let payload = BytesN::from_array(&env, &[0xCCu8; 32]);
    let ed_sig = BytesN::from_array(&env, &ed_sk.sign(&payload.to_array()).to_bytes());
    let ctx = vec![
        &env,
        Context::Contract(ContractContext {
            contract: Address::generate(&env),
            fn_name: Symbol::new(&env, "transfer"),
            args: vec![&env, 500_i128.into_val(&env)],
        }),
    ];

    // 1. Stolen Hot Key WITHOUT valid 2FA preimage -> REJECTED inside __check_auth!
    let bad_proof = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        preimage_2fa: Some(BytesN::from_array(&env, &[0x99u8; 32])),
        next_auth_commit: Some(commit2.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            bad_proof.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::InvalidPreimage2FA))
    );

    // 2. Reusing same auth_commit as next_auth_commit -> REJECTED!
    let reuse_commit = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        preimage_2fa: Some(pre1.clone()),
        next_auth_commit: Some(commit1),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            reuse_commit.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::Reused2FACommit))
    );

    // 3. Honest Owner (Hot Key + valid pre1 + next commit2) -> APPROVED & ATOMICALLY ROTATES auth_commit -> commit2!
    let good_proof = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        preimage_2fa: Some(pre1),
        next_auth_commit: Some(commit2.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            good_proof.clone().into_val(&env),
            &ctx,
        ),
        Ok(())
    );
    assert_eq!(client.get_state().auth_commit, commit2);
    assert_eq!(client.get_state().auth_nonce, 1);

    // 4a. Exact TX replay -> blocked by Reused2FACommit!
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            good_proof.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::Reused2FACommit))
    );

    // 4b. Thief copies now-public `pre1` with a fresh `commit3` -> blocked by InvalidPreimage2FA!
    let replay_with_fresh_commit = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        preimage_2fa: Some(BytesN::from_array(&env, &[0x11u8; 32])),
        next_auth_commit: Some(commit3.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            replay_with_fresh_commit.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::InvalidPreimage2FA))
    );

    // 5. Emergency MAD Freeze blocks ALL HotWith2FA spends (even with valid pre2)!
    let freeze_msg = client.preview_freeze_msg();
    let mut raw = [0u8; 256];
    let len = freeze_msg.len() as usize;
    freeze_msg.copy_into_slice(&mut raw[..len]);
    let freeze_sig = BytesN::from_array(&env, &ed_sk.sign(&raw[..len]).to_bytes());
    assert!(client.trigger_mad_freeze(&freeze_sig));
    assert!(client.get_state().mad_frozen);

    let valid_pre2_while_frozen = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig.clone()),
        preimage_2fa: Some(pre2),
        next_auth_commit: Some(commit3.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            valid_pre2_while_frozen.into_val(&env),
            &ctx,
        ),
        Err(Ok(MadAccountError::MadFreezeActive))
    );

    // 6. CAP-87 FIPS-204 ML-DSA-65 Cold Guardian STILL passes __check_auth while frozen!
    let pq_sig = BytesN::from_array(
        &env,
        &pq_sk
            .try_sign(&payload.to_array(), MAD_ACCOUNT_PQ_CONTEXT)
            .expect("pq sign"),
    );
    let pq_proof = MadAuthProof {
        kind: MadAuthKind::PqColdGuardian,
        ed25519_sig: None,
        preimage_2fa: None,
        next_auth_commit: None,
        pq_sig: Some(pq_sig),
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

    // 7. CAP-87 ML-DSA-65 Cold Guardian disarms & rotates 2FA commit -> commit3!
    let disarm_msg = client.preview_pq_disarm_msg(&commit3);
    let mut d_raw = [0u8; 256];
    let d_len = disarm_msg.len() as usize;
    disarm_msg.copy_into_slice(&mut d_raw[..d_len]);
    let disarm_sig = BytesN::from_array(
        &env,
        &pq_sk
            .try_sign(&d_raw[..d_len], MAD_ACCOUNT_PQ_CONTEXT)
            .expect("pq disarm sign"),
    );
    let new_nonce = client.disarm_with_pq_guardian(&commit3, &disarm_sig);
    assert_eq!(new_nonce, 3);
    assert!(!client.get_state().mad_frozen);

    // Honest spend with pre3 -> rotates to commit4 cleanly!
    let post_disarm_proof = MadAuthProof {
        kind: MadAuthKind::HotWith2FA,
        ed25519_sig: Some(ed_sig),
        preimage_2fa: Some(pre3),
        next_auth_commit: Some(commit4.clone()),
        pq_sig: None,
    };
    assert_eq!(
        env.try_invoke_contract_check_auth::<MadAccountError>(
            &account,
            &payload,
            post_disarm_proof.into_val(&env),
            &ctx,
        ),
        Ok(())
    );
    assert_eq!(client.get_state().auth_commit, commit4);
}
