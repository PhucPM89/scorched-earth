#![cfg(test)]

use super::*;
use ed25519_dalek::{Signer as EdSigner, SigningKey as EdSk};
use fips204::ml_dsa_65;
use fips204::traits::{SerDes, Signer as PqSigner};
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature as P256Sig, SigningKey as P256Sk};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::StellarAssetClient,
    Address, BytesN, Env, String,
};

fn gen_p256(env: &Env, seed: [u8; 32]) -> (BytesN<65>, P256Sk) {
    let sk = P256Sk::from_slice(&seed).unwrap();
    let pt = sk.verifying_key().to_encoded_point(false);
    let mut a = [0u8; 65];
    a.copy_from_slice(pt.as_bytes());
    (BytesN::from_array(env, &a), sk)
}

fn sign_p256(env: &Env, sk: &P256Sk, d32: &[u8; 32]) -> BytesN<64> {
    let sig: P256Sig = sk.sign_prehash(d32).unwrap();
    let norm = sig.normalize_s().unwrap_or(sig);
    let mut a = [0u8; 64];
    a.copy_from_slice(&norm.to_bytes());
    BytesN::from_array(env, &a)
}

#[test]
fn test_01_silent_duress_passkey_pays_5pct_decoy_silently_locks_95pct_for_pq_guardian() {
    let env = Env::default();
    env.mock_all_auths();
    let cid = env.register(ScorchedDuressVault, ());
    let client = ScorchedDuressVaultClient::new(&env, &cid);

    let admin = Address::generate(&env);
    let token = env.register_stellar_asset_contract_v2(admin).address();
    let owner = Address::generate(&env);
    let cold_haven = Address::generate(&env);
    let kidnapper = Address::generate(&env);
    StellarAssetClient::new(&env, &token).mint(&owner, &500_000_000);

    let (real_pk, real_sk) = gen_p256(&env, [0x11u8; 32]);
    let (duress_pk, duress_sk) = gen_p256(&env, [0x22u8; 32]);
    let (pq_pk_raw, pq_sk) = ml_dsa_65::try_keygen().unwrap();
    let pq_pk = BytesN::from_array(&env, &pq_pk_raw.into_bytes());
    let ed_sk = EdSk::from_bytes(&[0x33u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());

    let salt = BytesN::from_array(&env, &[0x99u8; 32]);
    let real_c = client.compute_pk_commit(&salt, &real_pk);
    let duress_c = client.compute_pk_commit(&salt, &duress_pk);

    // 100 XLM vault with 5 XLM (5%) per-TX cap (identical cap for Real and Duress!)
    let vid = client.create_duress_vault(
        &owner,
        &token,
        &cold_haven,
        &String::from_str(&env, "Duress Coercion Shield"),
        &salt,
        &real_c,
        &duress_c,
        &pq_pk,
        &ed_pk,
        &100_000_000,
        &5_000_000,
    );

    // RED-TEAM XDR STATE-DIFF INDISTINGUISHABILITY:
    // First execute a NORMAL Real Passkey withdrawal and verify `mode_seal` mutates identically to Duress!
    let seal_before = client.get_vault(&vid).mode_seal;
    let d_norm = client.preview_unified_withdraw_hash(&vid, &owner, &5_000_000, &0);
    let sig_norm = sign_p256(&env, &real_sk, &d_norm.to_array());
    assert_eq!(client.withdraw_passkey_unified(&vid, &real_pk, &owner, &5_000_000, &sig_norm), 95_000_000);
    let seal_after_normal = client.get_vault(&vid).mode_seal;
    assert_ne!(seal_before, seal_after_normal); // Rotated on Normal withdrawal too!
    assert!(!client.is_duress_locked(&vid));

    // Under $5 Wrench coercion, victim scans Duress Passkey -> SUCCEEDS cleanly with 5 XLM decoy!
    let d1 = client.preview_unified_withdraw_hash(&vid, &kidnapper, &5_000_000, &1);
    let sig_duress = sign_p256(&env, &duress_sk, &d1.to_array());
    let rem = client.withdraw_passkey_unified(&vid, &duress_pk, &kidnapper, &5_000_000, &sig_duress);
    assert_eq!(rem, 90_000_000);
    assert_ne!(client.get_vault(&vid).mode_seal, seal_after_normal);
    assert_eq!(token::Client::new(&env, &token).balance(&kidnapper), 5_000_000);
    assert!(client.is_duress_locked(&vid));

    // Kidnapper tries a 2nd withdrawal (even with Real Passkey!) -> BLOCKED! 90 XLM is silently frozen!
    let d2 = client.preview_unified_withdraw_hash(&vid, &kidnapper, &5_000_000, &2);
    let sig_real = sign_p256(&env, &real_sk, &d2.to_array());
    assert_eq!(
        client.try_withdraw_passkey_unified(&vid, &real_pk, &kidnapper, &5_000_000, &sig_real),
        Err(Ok(DuressError::VaultLockedOrResolved))
    );

    // Once safe, owner uses CAP-87 ML-DSA-65 Cold Guardian to sweep 100% of remaining 90 XLM to Cold Safe Haven!
    let pq_msg = client.preview_pq_recovery_msg(&vid, &2);
    let mut buf = [0u8; 256];
    let len = pq_msg.len() as usize;
    pq_msg.copy_into_slice(&mut buf[..len]);
    let pq_sig = BytesN::from_array(&env, &pq_sk.try_sign(&buf[..len], DURESS_PQ_CTX).unwrap());
    let rescued = client.recover_after_duress_pq(&vid, &pq_sig);
    assert_eq!(rescued, 90_000_000);
    assert_eq!(token::Client::new(&env, &token).balance(&cold_haven), 90_000_000);

    let sol = client.audit_solvency(&token);
    assert!(sol.is_solvent);
    assert_eq!(sol.live_balance, 0);
}

#[test]
fn test_02_reverse_dutch_decaying_whitehat_bounty_strictly_penalizes_delay() {
    let env = Env::default();
    env.mock_all_auths();
    let cid = env.register(ScorchedDuressVault, ());
    let client = ScorchedDuressVaultClient::new(&env, &cid);

    let admin = Address::generate(&env);
    let token = env.register_stellar_asset_contract_v2(admin).address();
    let owner = Address::generate(&env);
    let cold_haven = Address::generate(&env);
    let hacker = Address::generate(&env);
    StellarAssetClient::new(&env, &token).mint(&owner, &500_000_000);

    let (real_pk, _) = gen_p256(&env, [0x44u8; 32]);
    let (duress_pk, _) = gen_p256(&env, [0x55u8; 32]);
    let (pq_pk_raw, _) = ml_dsa_65::try_keygen().unwrap();
    let ed_sk = EdSk::from_bytes(&[0x66u8; 32]);
    let ed_pk = BytesN::from_array(&env, &ed_sk.verifying_key().to_bytes());
    let salt = BytesN::from_array(&env, &[0x77u8; 32]);

    let vid = client.create_duress_vault(
        &owner,
        &token,
        &cold_haven,
        &String::from_str(&env, "Reverse-Dutch MAD"),
        &salt,
        &client.compute_pk_commit(&salt, &real_pk),
        &client.compute_pk_commit(&salt, &duress_pk),
        &BytesN::from_array(&env, &pq_pk_raw.into_bytes()),
        &ed_pk,
        &100_000_000,
        &5_000_000,
    );

    // Arm 100-ledger Reverse-Dutch decay: 20% (2000 bps) -> 5% (500 bps)
    client.arm_reverse_dutch_mad(&vid, &100, &2000, &500);
    assert_eq!(client.quote_decaying_bounty_bps(&vid), 2000);

    // Delay 50 ledgers (halfway) -> bounty strictly decayed to 12.5% (1250 bps)!
    env.ledger().with_mut(|l| l.sequence_number += 50);
    assert_eq!(client.quote_decaying_bounty_bps(&vid), 1250);

    let msg = client.preview_decay_capitulation_msg(&vid, &hacker);
    let mut buf = [0u8; 256];
    let len = msg.len() as usize;
    msg.copy_into_slice(&mut buf[..len]);
    let ed_sig = BytesN::from_array(&env, &ed_sk.sign(&buf[..len]).to_bytes());

    let rcpt = client.accept_decaying_capitulation(&vid, &hacker, &ed_sig);
    assert_eq!(rcpt.effective_bounty_bps, 1250);
    assert_eq!(rcpt.whitehat_bounty, 12_500_000); // Lost 7.5 XLM by stalling 50 ledgers!
    assert_eq!(rcpt.victim_recovered, 87_500_000); // Victim gained +7.5 XLM from hacker stalling!
}
