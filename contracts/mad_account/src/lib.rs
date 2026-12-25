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

pub const MAD_ACCOUNT_PQ_CONTEXT: &[u8] = b"ScorchedEarth:MadAccount:v2:CAP87";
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
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MadAuthKind {
    /// Normal DeFi spend: Ed25519 hot key + one-time SHA-256 2FA preimage + atomic commit rotation.
    HotWith2FA = 0,
    /// Protocol 30 CAP-87 FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian override.
    PqColdGuardian = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAuthProof {
    pub kind: MadAuthKind,
    pub ed25519_sig: Option<BytesN<64>>,
    pub preimage_2fa: Option<BytesN<32>>,
    pub next_auth_commit: Option<BytesN<32>>,
    pub pq_sig: Option<BytesN<3309>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadAccountState {
    pub hot_ed25519_pk: BytesN<32>,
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

fn build_pq_disarm_msg(env: &Env, nonce: u64, next_commit: &BytesN<32>) -> Bytes {
    let mut msg = Bytes::from_slice(env, b"SCORCHED:MADACCT:V2:PQ_DISARM:");
    msg.extend_from_slice(&env.ledger().network_id().to_array());
    let addr_xdr = env.current_contract_address().to_xdr(env);
    msg.extend_from_slice(&addr_xdr.len().to_be_bytes());
    msg.append(&addr_xdr);
    msg.extend_from_slice(&nonce.to_be_bytes());
    msg.extend_from_slice(&next_commit.to_array());
    msg
}

#[contract]
pub struct MadSmartAccount;

#[contractimpl]
impl MadSmartAccount {
    /// Initializes a native Soroban CustomAccountInterface smart account protected by:
    /// 1) Hot Ed25519 + SHA-256 2FA hash-chain for instant honest DeFi execution
    /// 2) Protocol 30 CAP-87 FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian
    pub fn __constructor(
        env: Env,
        hot_ed25519_pk: BytesN<32>,
        pq_cold_guardian_pk: BytesN<1952>,
        auth_commit: BytesN<32>,
        linked_vault_contract: Address,
        linked_vault_id: u64,
    ) {
        let state = MadAccountState {
            hot_ed25519_pk,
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

    /// Rotate the 2FA hash-chain commitment (must be authorized by the account itself via `__check_auth`).
    pub fn rotate_2fa_commit(env: Env, next_commit: BytesN<32>) -> Result<u64, MadAccountError> {
        env.current_contract_address().require_auth();
        bump_instance(&env);
        let mut st = Self::get_state(env.clone())?;
        st.auth_commit = next_commit;
        st.auth_nonce = st.auth_nonce.checked_add(1).ok_or(MadAccountError::Overflow)?;
        env.storage().instance().set(&DataKey::State, &st);
        Ok(st.auth_nonce)
    }

    /// Emergency MAD Freeze: anyone holding the compromised hot key without 2FA OR a watchtower
    /// proving a leaked hot-key signature on `"MAD:COMPROMISE_FREEZE"` can freeze all HotWith2FA
    /// DeFi spends immediately until the CAP-87 ML-DSA-65 Cold Guardian disarms it!
    pub fn trigger_mad_freeze(
        env: Env,
        compromise_proof_sig: BytesN<64>,
    ) -> Result<bool, MadAccountError> {
        bump_instance(&env);
        let mut st = Self::get_state(env.clone())?;
        let mut msg = Bytes::from_slice(&env, b"SCORCHED:MADACCT:V2:FREEZE:");
        msg.extend_from_slice(&env.ledger().network_id().to_array());
        let addr_xdr = env.current_contract_address().to_xdr(&env);
        msg.extend_from_slice(&addr_xdr.len().to_be_bytes());
        msg.append(&addr_xdr);
        msg.extend_from_slice(&st.auth_nonce.to_be_bytes());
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
        let mut msg = Bytes::from_slice(&env, b"SCORCHED:MADACCT:V2:FREEZE:");
        msg.extend_from_slice(&env.ledger().network_id().to_array());
        let addr_xdr = env.current_contract_address().to_xdr(&env);
        msg.extend_from_slice(&addr_xdr.len().to_be_bytes());
        msg.append(&addr_xdr);
        msg.extend_from_slice(&st.auth_nonce.to_be_bytes());
        Ok(msg)
    }

    pub fn preview_pq_disarm_msg(env: Env, next_commit: BytesN<32>) -> Result<Bytes, MadAccountError> {
        let st = Self::get_state(env.clone())?;
        Ok(build_pq_disarm_msg(&env, st.auth_nonce, &next_commit))
    }

    /// Disarm a frozen `MadSmartAccount` using Protocol 30 native `CAP-87` ML-DSA-65 signature!
    pub fn disarm_with_pq_guardian(
        env: Env,
        next_commit: BytesN<32>,
        pq_sig: BytesN<3309>,
    ) -> Result<u64, MadAccountError> {
        bump_instance(&env);
        let mut st = Self::get_state(env.clone())?;
        if !st.mad_frozen {
            return Err(MadAccountError::NotFrozen);
        }
        let msg = build_pq_disarm_msg(&env, st.auth_nonce, &next_commit);
        let ctx = Bytes::from_slice(&env, MAD_ACCOUNT_PQ_CONTEXT);
        env.crypto()
            .ml_dsa_65_verify(&st.pq_cold_guardian_pk, &msg, &pq_sig, &ctx);

        st.mad_frozen = false;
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
        bump_instance(&env);
        let st: MadAccountState = env
            .storage()
            .instance()
            .get(&DataKey::State)
            .ok_or(MadAccountError::NotInitialized)?;

        let payload_bytes = Bytes::from_slice(&env, &signature_payload.to_array());

        match signatures.kind {
            MadAuthKind::HotWith2FA => {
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

                let hashed: BytesN<32> = env
                    .crypto()
                    .sha256(&Bytes::from_slice(&env, &preimage.to_array()))
                    .into();
                if hashed != st.auth_commit {
                    return Err(MadAccountError::InvalidPreimage2FA);
                }
                env.crypto()
                    .ed25519_verify(&st.hot_ed25519_pk, &payload_bytes, &ed_sig);

                // Atomic one-time 2FA hash-chain rotation prevents preimage replay after TX publication!
                let mut next_st = st;
                next_st.auth_commit = next_commit;
                next_st.auth_nonce = next_st
                    .auth_nonce
                    .checked_add(1)
                    .ok_or(MadAccountError::Overflow)?;
                env.storage().instance().set(&DataKey::State, &next_st);
                Ok(())
            }
            MadAuthKind::PqColdGuardian => {
                // CAP-87 Quantum-Safe Cold Guardian can authorize recovery sweeps even while frozen!
                let pq_sig = signatures
                    .pq_sig
                    .ok_or(MadAccountError::MissingPqGuardianSig)?;
                let ctx = Bytes::from_slice(&env, MAD_ACCOUNT_PQ_CONTEXT);
                env.crypto()
                    .ml_dsa_65_verify(&st.pq_cold_guardian_pk, &payload_bytes, &pq_sig, &ctx);
                Ok(())
            }
        }
    }
}
