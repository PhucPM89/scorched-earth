#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Vec,
};

#[cfg(test)]
mod test;

pub const MAD_ACCOUNT_PQ_CONTEXT: &[u8] = b"ScorchedEarth:MadAccount:v3:CAP87";
const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MadAccountError {
    NotInitialized = 1,
    MadFreezeActive = 2,
    MissingEd25519Sig = 3,
    InvalidPreimage2FA = 4,
    MissingPqGuardianSig = 5,
    NotFrozen = 6,
    Overflow = 7,
    MissingNext2FACommit = 8,
    Reused2FACommit = 9,
    MissingPasskeySig = 10,
    InvalidPasskeyPubkey = 11,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MadAuthKind {
    /// v3.0 ZERO-MEMPOOL-LEAK Tier 1: Hot Ed25519 + Native Hardware Passkey (secp256r1 / WebAuthn).
    /// Signs exact Soroban `signature_payload` (`Hash<32>`) -> 0 reusable secret ever enters mempool!
    HotWithPasskeySecp256r1 = 0,
    /// Tier 3: Protocol 30 CAP-87 NIST FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian override.
    PqColdGuardian = 1,
    /// Legacy Tier 1b: Hot Ed25519 + atomic one-time SHA-256 2FA hash-chain rotation.
    HotWith2FA = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAuthProof {
    pub kind: MadAuthKind,
    pub ed25519_sig: Option<BytesN<64>>,
    pub passkey_p256_sig: Option<BytesN<64>>,
    pub preimage_2fa: Option<BytesN<32>>,
    pub next_auth_commit: Option<BytesN<32>>,
    pub pq_sig: Option<BytesN<3309>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAccountState {
    pub hot_ed25519_pk: BytesN<32>,
    /// Uncompressed 65-byte SEC1 P-256 (secp256r1) Hardware Passkey / WebAuthn public key (0x04 || x || y).
    pub passkey_p256_pk: BytesN<65>,
    pub pq_cold_guardian_pk: BytesN<1952>,
    pub auth_commit: BytesN<32>,
    pub linked_vault_contract: Address,
    pub linked_vault_id: u64,
    pub mad_frozen: bool,
    pub auth_nonce: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    State,
}

#[contractevent(topics = ["mad_acct", "frozen"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAccountFrozenEvent {
    pub linked_vault_id: u64,
    pub ledger: u32,
}

#[contractevent(topics = ["mad_acct", "pq_disarmed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAccountDisarmedEvent {
    pub auth_nonce: u64,
    pub ledger: u32,
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

fn build_pq_disarm_msg(
    env: &Env,
    nonce: u64,
    next_hot_pk: &BytesN<32>,
    next_passkey_pk: &BytesN<65>,
    next_commit: &BytesN<32>,
) -> Bytes {
    let mut msg = Bytes::from_slice(env, b"SCORCHED:MADACCT:V3:PQ_DISARM:");
    msg.extend_from_slice(&env.ledger().network_id().to_array());
    let addr_xdr = env.current_contract_address().to_xdr(env);
    msg.extend_from_slice(&addr_xdr.len().to_be_bytes());
    msg.append(&addr_xdr);
    msg.extend_from_slice(&nonce.to_be_bytes());
    msg.extend_from_slice(&next_hot_pk.to_array());
    msg.extend_from_slice(&next_passkey_pk.to_array());
    msg.extend_from_slice(&next_commit.to_array());
    msg
}

#[contract]
pub struct MadSmartAccount;

#[contractimpl]
impl MadSmartAccount {
    /// Initializes a 3-Tier Quantum-Hardened Passkey Soroban CustomAccountInterface:
    /// 1) Tier 1 (Zero-Mempool-Leak Daily DeFi): Hot Ed25519 + Native secp256r1 Hardware Passkey
    /// 2) Tier 2 (Compromise Freeze Trap): Leaked hot-key proof freezes all classical spends
    /// 3) Tier 3 (Post-Quantum Recovery): Protocol 30 CAP-87 FIPS-204 ML-DSA-65 Cold Guardian
    pub fn __constructor(
        env: Env,
        hot_ed25519_pk: BytesN<32>,
        passkey_p256_pk: BytesN<65>,
        pq_cold_guardian_pk: BytesN<1952>,
        auth_commit: BytesN<32>,
        linked_vault_contract: Address,
        linked_vault_id: u64,
    ) {
        if passkey_p256_pk.to_array()[0] != 0x04 {
            panic!("passkey_p256_pk must be 65-byte uncompressed SEC1 (0x04 prefix)");
        }
        let state = MadAccountState {
            hot_ed25519_pk,
            passkey_p256_pk,
            pq_cold_guardian_pk,
            auth_commit,
            linked_vault_contract,
            linked_vault_id,
            mad_frozen: false,
            auth_nonce: 0,
        };
        env.storage().instance().set(&DataKey::State, &state);
        bump_instance(&env);
    }

    pub fn get_state(env: Env) -> Result<MadAccountState, MadAccountError> {
        env.storage()
            .instance()
            .get(&DataKey::State)
            .ok_or(MadAccountError::NotInitialized)
    }

    pub fn rotate_2fa_commit(env: Env, next_commit: BytesN<32>) -> Result<u64, MadAccountError> {
        env.current_contract_address().require_auth();
        bump_instance(&env);
        let mut st = Self::get_state(env.clone())?;
        st.auth_commit = next_commit;
        st.auth_nonce = st.auth_nonce.checked_add(1).ok_or(MadAccountError::Overflow)?;
        env.storage().instance().set(&DataKey::State, &st);
        Ok(st.auth_nonce)
    }

    /// Emergency MAD Freeze: anyone holding the compromised hot key without Passkey/2FA OR a watchtower
    /// submitting a leaked hot-key signature on `"SCORCHED:MADACCT:V3:FREEZE:"` immediately freezes
    /// all Tier 1 classical spends until the CAP-87 ML-DSA-65 Cold Guardian disarms & rotates keys!
    pub fn trigger_mad_freeze(
        env: Env,
        compromise_proof_sig: BytesN<64>,
    ) -> Result<bool, MadAccountError> {
        bump_instance(&env);
        let mut st = Self::get_state(env.clone())?;
        let msg = Self::preview_freeze_msg(env.clone())?;
        env.crypto()
            .ed25519_verify(&st.hot_ed25519_pk, &msg, &compromise_proof_sig);

        st.mad_frozen = true;
        st.auth_nonce = st.auth_nonce.checked_add(1).ok_or(MadAccountError::Overflow)?;
        env.storage().instance().set(&DataKey::State, &st);

        MadAccountFrozenEvent {
            linked_vault_id: st.linked_vault_id,
            ledger: env.ledger().sequence(),
        }
        .publish(&env);
        Ok(true)
    }

    pub fn preview_freeze_msg(env: Env) -> Result<Bytes, MadAccountError> {
        let st = Self::get_state(env.clone())?;
        let mut msg = Bytes::from_slice(&env, b"SCORCHED:MADACCT:V3:FREEZE:");
        msg.extend_from_slice(&env.ledger().network_id().to_array());
        let addr_xdr = env.current_contract_address().to_xdr(&env);
        msg.extend_from_slice(&addr_xdr.len().to_be_bytes());
        msg.append(&addr_xdr);
        msg.extend_from_slice(&st.auth_nonce.to_be_bytes());
        Ok(msg)
    }

    pub fn preview_pq_disarm_msg(
        env: Env,
        next_hot_pk: BytesN<32>,
        next_passkey_pk: BytesN<65>,
        next_commit: BytesN<32>,
    ) -> Result<Bytes, MadAccountError> {
        let st = Self::get_state(env.clone())?;
        Ok(build_pq_disarm_msg(
            &env,
            st.auth_nonce,
            &next_hot_pk,
            &next_passkey_pk,
            &next_commit,
        ))
    }

    /// Disarm a frozen `MadSmartAccount` AND atomically rotate Hot Ed25519 + secp256r1 Passkey + 2FA
    /// using Protocol 30 native `CAP-87` NIST FIPS-204 ML-DSA-65 signature!
    pub fn disarm_with_pq_guardian(
        env: Env,
        next_hot_pk: BytesN<32>,
        next_passkey_pk: BytesN<65>,
        next_commit: BytesN<32>,
        pq_sig: BytesN<3309>,
    ) -> Result<u64, MadAccountError> {
        bump_instance(&env);
        if next_passkey_pk.to_array()[0] != 0x04 {
            return Err(MadAccountError::InvalidPasskeyPubkey);
        }
        let mut st = Self::get_state(env.clone())?;
        if !st.mad_frozen {
            return Err(MadAccountError::NotFrozen);
        }
        let msg = build_pq_disarm_msg(&env, st.auth_nonce, &next_hot_pk, &next_passkey_pk, &next_commit);
        let ctx = Bytes::from_slice(&env, MAD_ACCOUNT_PQ_CONTEXT);
        env.crypto()
            .ml_dsa_65_verify(&st.pq_cold_guardian_pk, &msg, &pq_sig, &ctx);

        st.mad_frozen = false;
        st.hot_ed25519_pk = next_hot_pk;
        st.passkey_p256_pk = next_passkey_pk;
        st.auth_commit = next_commit;
        st.auth_nonce = st.auth_nonce.checked_add(1).ok_or(MadAccountError::Overflow)?;
        env.storage().instance().set(&DataKey::State, &st);

        MadAccountDisarmedEvent {
            auth_nonce: st.auth_nonce,
            ledger: env.ledger().sequence(),
        }
        .publish(&env);
        Ok(st.auth_nonce)
    }
}

#[contractimpl]
impl CustomAccountInterface for MadSmartAccount {
    type Signature = MadAuthProof;
    type Error = MadAccountError;

    #[allow(non_snake_case)]
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signatures: Self::Signature,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Self::Error> {
        let st: MadAccountState = env
            .storage()
            .instance()
            .get(&DataKey::State)
            .ok_or(MadAccountError::NotInitialized)?;

        let payload_bytes = Bytes::from_slice(&env, &signature_payload.to_array());

        match signatures.kind {
            MadAuthKind::HotWithPasskeySecp256r1 => {
                if st.mad_frozen {
                    return Err(MadAccountError::MadFreezeActive);
                }
                let ed_sig = signatures
                    .ed25519_sig
                    .ok_or(MadAccountError::MissingEd25519Sig)?;
                let p256_sig = signatures
                    .passkey_p256_sig
                    .ok_or(MadAccountError::MissingPasskeySig)?;
                // 1. Hot Ed25519 key signs exact TX payload
                env.crypto()
                    .ed25519_verify(&st.hot_ed25519_pk, &payload_bytes, &ed_sig);
                // 2. Native Hardware Passkey (secp256r1) signs exact 32-byte signature_payload hash!
                //    ZERO reusable preimage ever enters mempool, and completely read-only (0 footprint lock)!
                env.crypto()
                    .secp256r1_verify(&st.passkey_p256_pk, &signature_payload, &p256_sig);
                Ok(())
            }
            MadAuthKind::PqColdGuardian => {
                let pq_sig = signatures
                    .pq_sig
                    .ok_or(MadAccountError::MissingPqGuardianSig)?;
                let ctx = Bytes::from_slice(&env, MAD_ACCOUNT_PQ_CONTEXT);
                env.crypto()
                    .ml_dsa_65_verify(&st.pq_cold_guardian_pk, &payload_bytes, &pq_sig, &ctx);
                Ok(())
            }
            MadAuthKind::HotWith2FA => {
                bump_instance(&env);
                if st.mad_frozen {
                    return Err(MadAccountError::MadFreezeActive);
                }
                let ed_sig = signatures
                    .ed25519_sig
                    .ok_or(MadAccountError::MissingEd25519Sig)?;
                let preimage = signatures
                    .preimage_2fa
                    .ok_or(MadAccountError::InvalidPreimage2FA)?;
                let next_commit = signatures
                    .next_auth_commit
                    .ok_or(MadAccountError::MissingNext2FACommit)?;
                if next_commit == st.auth_commit {
                    return Err(MadAccountError::Reused2FACommit);
                }
                let hash = env.crypto().sha256(&Bytes::from_slice(&env, &preimage.to_array()));
                if hash.to_array() != st.auth_commit.to_array() {
                    return Err(MadAccountError::InvalidPreimage2FA);
                }
                env.crypto()
                    .ed25519_verify(&st.hot_ed25519_pk, &payload_bytes, &ed_sig);

                let mut updated = st;
                updated.auth_commit = next_commit;
                updated.auth_nonce = updated
                    .auth_nonce
                    .checked_add(1)
                    .ok_or(MadAccountError::Overflow)?;
                env.storage().instance().set(&DataKey::State, &updated);
                Ok(())
            }
        }
    }
}
