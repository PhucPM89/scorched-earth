#![cfg(test)]

use super::*;
use black_hole::BlackHole;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    Address, Bytes, BytesN, Env, String,
};

struct Harness<'a> {
    env: Env,
    _mad_id: Address,
    mad: ScorchedEarthClient<'a>,
    black_hole_id: Address,
    token_id: Address,
    token: TokenClient<'a>,
    funder: Address,
    cold_safe_haven: Address,
    hacker_dest: Address,
    detonator: Address,
    hot_sk: SigningKey,
    hot_pk: BytesN<32>,
    preimage1: BytesN<32>,
    commit1: BytesN<32>,
    preimage2: BytesN<32>,
    commit2: BytesN<32>,
}

fn setup<'a>() -> Harness<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.protocol_version = 30;
        li.sequence_number = 50_000;
        li.max_entry_ttl = 3_110_400;
        li.min_persistent_entry_ttl = 4_096;
    });

    let black_hole_id = env.register(BlackHole, ());
    let mad_id = env.register(ScorchedEarth, ());
    let mad = ScorchedEarthClient::new(&env, &mad_id);
    mad.init(&black_hole_id);

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_id = sac.address();
    let sac_admin = StellarAssetClient::new(&env, &token_id);

    let funder = Address::generate(&env);
    let cold_safe_haven = Address::generate(&env);
    let hacker_dest = Address::generate(&env);
    let detonator = Address::generate(&env);
    sac_admin.mint(&funder, &2_000_000_000); // 200 XLM

    let hot_sk = SigningKey::from_bytes(&[7u8; 32]);
    let hot_pk = BytesN::from_array(&env, &hot_sk.verifying_key().to_bytes());

    let preimage1 = BytesN::from_array(&env, &[0x11u8; 32]);
    let commit1: BytesN<32> = env
        .crypto()
        .sha256(&Bytes::from_slice(&env, &preimage1.to_array()))
        .into();

    let preimage2 = BytesN::from_array(&env, &[0x22u8; 32]);
    let commit2: BytesN<32> = env
        .crypto()
        .sha256(&Bytes::from_slice(&env, &preimage2.to_array()))
        .into();

    let token = TokenClient::new(&env, &token_id);

    Harness {
        env,
        _mad_id: mad_id,
        mad,
        black_hole_id,
        token_id,
        token,
        funder,
        cold_safe_haven,
        hacker_dest,
        detonator,
        hot_sk,
        hot_pk,
        preimage1,
        commit1,
        preimage2,
        commit2,
    }
}

fn sign_bytes(env: &Env, sk: &SigningKey, msg: &Bytes) -> BytesN<64> {
    let mut raw = [0u8; 512];
    let len = msg.len() as usize;
    msg.copy_into_slice(&mut raw[..len]);
    let sig = sk.sign(&raw[..len]);
    BytesN::from_array(env, &sig.to_bytes())
}

fn create_default_vault(h: &Harness, deposit: i128) -> u64 {
    h.mad.create_vault(
        &h.funder,
        &h.token_id,
        &String::from_str(&h.env, "Institutional Hot Treasury"),
        &h.hot_pk,
        &h.cold_safe_haven,
        &h.commit1,
        &2000, // 20% hacker white-hat capitulation bounty (80% victim recovery)
        &100,  // 1% permissionless detonator reward (99% BlackHole burn)
        &10,   // 10-ledger capitulation window
        &deposit,
    )
}

#[test]
fn test_01_honest_owner_2fa_fast_path_withdraws_instantly_zero_mad() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000); // 10 XLM

    let msg = h
        .mad
        .preview_honest_withdraw_msg(&vid, &h.cold_safe_haven, &25_000_000, &h.commit2);
    let sig = sign_bytes(&h.env, &h.hot_sk, &msg);

    let rem = h.mad.withdraw_honest_with_2fa(
        &vid,
        &h.cold_safe_haven,
        &25_000_000,
        &h.preimage1,
        &h.commit2,
        &sig,
    );
    assert_eq!(rem, 75_000_000);
    assert_eq!(h.token.balance(&h.cold_safe_haven), 25_000_000);

    let solv = h.mad.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 75_000_000);
    assert_eq!(solv.total_accounted, 75_000_000);
    assert_eq!(solv.unattributed_surplus, 0);
}

#[test]
fn test_02_attack_wrong_2fa_preimage_blocked() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);
    let wrong_preimage = BytesN::from_array(&h.env, &[0x99u8; 32]);
    let msg = h
        .mad
        .preview_honest_withdraw_msg(&vid, &h.hacker_dest, &100_000_000, &h.commit2);
    let sig = sign_bytes(&h.env, &h.hot_sk, &msg);

    let res = h.mad.try_withdraw_honest_with_2fa(
        &vid,
        &h.hacker_dest,
        &100_000_000,
        &wrong_preimage,
        &h.commit2,
        &sig,
    );
    assert_eq!(res, Err(Ok(MadError::InvalidPreimage2FA)));
    assert_eq!(h.token.balance(&h.hacker_dest), 0);
}

#[test]
fn test_03_nash_equilibrium_outcome_a_hacker_capitulates_80_20_atomic_split() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000); // 10 XLM

    // 1. Hacker steals hot key & tries unverified escape -> ARMS MAD!
    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &100_000_000);
    let esc_sig = sign_bytes(&h.env, &h.hot_sk, &esc_msg);
    let det_ledger = h
        .mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &esc_sig);
    assert_eq!(det_ledger, 50_010);

    let v = h.mad.get_vault(&vid);
    assert_eq!(v.status, VaultStatus::MadArmed);

    // 2. Rational hacker realizes defying yields 0 XLM (BlackHole burn), so accepts 20% capitulation!
    let cap_msg = h.mad.preview_capitulation_msg(&vid, &h.hacker_dest);
    let cap_sig = sign_bytes(&h.env, &h.hot_sk, &cap_msg);
    let receipt = h.mad.accept_capitulation(&vid, &h.hacker_dest, &cap_sig);

    assert_eq!(receipt.victim_recovered, 80_000_000); // 8.0 XLM -> Victim Cold Safe Haven!
    assert_eq!(receipt.hacker_bounty, 20_000_000);    // 2.0 XLM -> Hacker!
    assert_eq!(h.token.balance(&h.cold_safe_haven), 80_000_000);
    assert_eq!(h.token.balance(&h.hacker_dest), 20_000_000);
    assert_eq!(h.token.balance(&h.black_hole_id), 0);

    let solv = h.mad.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 0);
    assert_eq!(solv.total_accounted, 0);
}

#[test]
fn test_04_credible_deterrent_outcome_b_defiant_hacker_gets_zero_99_pct_black_hole() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000); // 10 XLM

    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &100_000_000);
    let esc_sig = sign_bytes(&h.env, &h.hot_sk, &esc_msg);
    h.mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &esc_sig);

    // Premature detonation before window expires must FAIL
    h.env.ledger().with_mut(|li| li.sequence_number = 50_009);
    assert_eq!(
        h.mad.try_detonate_burn_pit(&vid, &h.detonator),
        Err(Ok(MadError::DetonationWindowNotReached))
    );

    // Window expires -> ANY permissionless detonator bot burns 99% to BlackHole for 1% reward!
    h.env.ledger().with_mut(|li| li.sequence_number = 50_010);
    let receipt = h.mad.detonate_burn_pit(&vid, &h.detonator);

    assert_eq!(receipt.incinerated_stroops, 99_000_000); // 9.9 XLM trapped in 0-fn BlackHole FOREVER!
    assert_eq!(receipt.detonator_reward, 1_000_000);     // 0.1 XLM paid to Detonator Bot!
    assert_eq!(h.token.balance(&h.black_hole_id), 99_000_000);
    assert_eq!(h.token.balance(&h.detonator), 1_000_000);
    assert_eq!(h.token.balance(&h.hacker_dest), 0);      // Defiant hacker gets ZERO!

    let stats = h.mad.get_stats();
    assert_eq!(stats.total_detonations, 1);
    assert_eq!(stats.total_incinerated_stroops, 99_000_000);
    assert_eq!(stats.total_detonator_fees_stroops, 1_000_000);

    let solv = h.mad.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.black_hole_balance, 99_000_000);
}

#[test]
fn test_05_owner_disarm_false_alarm_with_2fa_restores_active() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);

    let esc_msg = h.mad.preview_escape_msg(&vid, &h.cold_safe_haven, &10_000_000);
    let esc_sig = sign_bytes(&h.env, &h.hot_sk, &esc_msg);
    h.mad
        .initiate_unverified_escape(&vid, &h.cold_safe_haven, &10_000_000, &esc_sig);

    // Wrong 2FA preimage cannot disarm
    assert_eq!(
        h.mad
            .try_owner_disarm_with_2fa(&vid, &BytesN::from_array(&h.env, &[0xFF; 32]), &h.commit2),
        Err(Ok(MadError::InvalidPreimage2FA))
    );

    // Valid 2FA preimage disarms cleanly back to Active
    h.mad.owner_disarm_with_2fa(&vid, &h.preimage1, &h.commit2);
    assert_eq!(h.mad.get_vault(&vid).status, VaultStatus::Active);
}

#[test]
fn test_06_owner_instant_panic_detonate_bypasses_countdown() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);

    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &100_000_000);
    let esc_sig = sign_bytes(&h.env, &h.hot_sk, &esc_msg);
    h.mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &esc_sig);

    // Owner spots theft at same ledger and arms instant detonation
    h.mad.owner_arm_instant_detonate(&vid, &h.preimage1, &h.commit2);

    // Detonator fires immediately without waiting 10 ledgers
    let receipt = h.mad.detonate_burn_pit(&vid, &h.detonator);
    assert_eq!(receipt.incinerated_stroops, 99_000_000);
    assert_eq!(h.token.balance(&h.hacker_dest), 0);
}

#[test]
fn test_07_attack_detonate_on_active_unarmed_vault_rejected() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);
    assert_eq!(
        h.mad.try_detonate_burn_pit(&vid, &h.detonator),
        Err(Ok(MadError::VaultNotArmed))
    );
}

#[test]
fn test_08_attack_capitulate_twice_or_after_burn_rejected() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);

    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &100_000_000);
    h.mad.initiate_unverified_escape(
        &vid,
        &h.hacker_dest,
        &100_000_000,
        &sign_bytes(&h.env, &h.hot_sk, &esc_msg),
    );
    let cap_msg = h.mad.preview_capitulation_msg(&vid, &h.hacker_dest);
    let cap_sig = sign_bytes(&h.env, &h.hot_sk, &cap_msg);
    h.mad.accept_capitulation(&vid, &h.hacker_dest, &cap_sig);

    // Replay capitulation or detonate after capitulation must fail
    assert_eq!(
        h.mad.try_accept_capitulation(&vid, &h.hacker_dest, &cap_sig),
        Err(Ok(MadError::VaultNotArmed))
    );
    assert_eq!(
        h.mad.try_detonate_burn_pit(&vid, &h.detonator),
        Err(Ok(MadError::VaultNotArmed))
    );
}

#[test]
#[should_panic]
fn test_09_attack_forged_ed25519_sig_traps_host_on_escape() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);
    let forged_sig = BytesN::from_array(&h.env, &[0xAB; 64]);
    h.mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &forged_sig);
}

#[test]
fn test_10_attack_invalid_bps_where_detonator_ge_hacker_rejected() {
    let h = setup();
    // Detonator fee >= hacker bounty would break Nash incentive -> rejected
    let res = h.mad.try_create_vault(
        &h.funder,
        &h.token_id,
        &String::from_str(&h.env, "Broken Nash"),
        &h.hot_pk,
        &h.cold_safe_haven,
        &h.commit1,
        &500, // 5%
        &500, // 5% -> invalid!
        &10,
        &10_000_000,
    );
    assert_eq!(res, Err(Ok(MadError::InvalidBpsConfig)));
}

#[test]
fn test_11_attack_double_init_and_black_hole_dest_rejected() {
    let h = setup();
    assert_eq!(
        h.mad.try_init(&h.black_hole_id),
        Err(Ok(MadError::AlreadyInitialized))
    );
    let res = h.mad.try_create_vault(
        &h.funder,
        &h.token_id,
        &String::from_str(&h.env, "Bad Safe Haven"),
        &h.hot_pk,
        &h.black_hole_id,
        &h.commit1,
        &2000,
        &100,
        &10,
        &10_000_000,
    );
    assert_eq!(res, Err(Ok(MadError::InvalidSafeHaven)));
}

#[test]
fn test_12_attack_honest_withdraw_blocked_while_mad_armed() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);
    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &50_000_000);
    h.mad.initiate_unverified_escape(
        &vid,
        &h.hacker_dest,
        &50_000_000,
        &sign_bytes(&h.env, &h.hot_sk, &esc_msg),
    );
    let w_msg = h
        .mad
        .preview_honest_withdraw_msg(&vid, &h.cold_safe_haven, &10_000_000, &h.commit2);
    let res = h.mad.try_withdraw_honest_with_2fa(
        &vid,
        &h.cold_safe_haven,
        &10_000_000,
        &h.preimage1,
        &h.commit2,
        &sign_bytes(&h.env, &h.hot_sk, &w_msg),
    );
    assert_eq!(res, Err(Ok(MadError::CannotWithdrawWhileArmed)));
}

#[test]
fn test_13_deposit_top_up_and_multi_vault_exact_solvency() {
    let h = setup();
    let v1 = create_default_vault(&h, 50_000_000);
    let _v2 = create_default_vault(&h, 30_000_000);
    assert_eq!(h.mad.deposit(&v1, &h.funder, &20_000_000), 70_000_000);

    // Capitulate v1 (70M -> 56M victim + 14M hacker), leave v2 intact (30M)
    let esc_msg = h.mad.preview_escape_msg(&v1, &h.hacker_dest, &70_000_000);
    h.mad.initiate_unverified_escape(
        &v1,
        &h.hacker_dest,
        &70_000_000,
        &sign_bytes(&h.env, &h.hot_sk, &esc_msg),
    );
    let cap_msg = h.mad.preview_capitulation_msg(&v1, &h.hacker_dest);
    h.mad
        .accept_capitulation(&v1, &h.hacker_dest, &sign_bytes(&h.env, &h.hot_sk, &cap_msg));

    let solv = h.mad.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 30_000_000);
    assert_eq!(solv.total_accounted, 30_000_000);
    assert_eq!(solv.unattributed_surplus, 0);
}

#[test]
fn test_14_black_hole_contract_tombstone_verified() {
    let h = setup();
    let bh = black_hole::BlackHoleClient::new(&h.env, &h.black_hole_id);
    assert!(bh.is_black_hole());
}

#[test]
fn test_15_chained_2fa_hash_rotation_allows_sequential_honest_withdrawals() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);

    // First honest withdrawal consumes preimage1 -> rotates to commit2
    let m1 = h
        .mad
        .preview_honest_withdraw_msg(&vid, &h.cold_safe_haven, &20_000_000, &h.commit2);
    h.mad.withdraw_honest_with_2fa(
        &vid,
        &h.cold_safe_haven,
        &20_000_000,
        &h.preimage1,
        &h.commit2,
        &sign_bytes(&h.env, &h.hot_sk, &m1),
    );

    // Second honest withdrawal consumes preimage2 -> rotates to commit3
    let commit3 = BytesN::from_array(&h.env, &[0x33u8; 32]);
    let m2 = h
        .mad
        .preview_honest_withdraw_msg(&vid, &h.cold_safe_haven, &30_000_000, &commit3);
    let rem = h.mad.withdraw_honest_with_2fa(
        &vid,
        &h.cold_safe_haven,
        &30_000_000,
        &h.preimage2,
        &commit3,
        &sign_bytes(&h.env, &h.hot_sk, &m2),
    );
    assert_eq!(rem, 50_000_000);
    assert_eq!(h.token.balance(&h.cold_safe_haven), 50_000_000);
}

#[test]
#[should_panic]
fn test_16_attack_replay_escape_signature_after_disarm_rejected_by_nonce() {
    let h = setup();
    let vid = create_default_vault(&h, 100_000_000);
    let esc_msg = h.mad.preview_escape_msg(&vid, &h.hacker_dest, &100_000_000);
    let esc_sig = sign_bytes(&h.env, &h.hot_sk, &esc_msg);
    h.mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &esc_sig);
    h.mad.owner_disarm_with_2fa(&vid, &h.preimage1, &h.commit2);

    // Replaying old nonce=0 escape signature MUST trap on Ed25519 verification!
    h.mad
        .initiate_unverified_escape(&vid, &h.hacker_dest, &100_000_000, &esc_sig);
}
