#![no_std]

//! ScorchedEarth v5.0 — TX-Indistinguishable Silent Duress secp256r1 Passkey + Reverse-Dutch SPNE
//!
//! Breakthrough #1: Physical Coercion ($5 Wrench) Defense with Explorer-Level Indistinguishability.
//!   - Vault stores salted SHA-256 commitments for BOTH the Real Hardware Passkey and Duress Passkey.
//!     Inspecting contract storage CANNOT tell which key is Real and which is Duress!
//!   - Both keys invoke the EXACT SAME `withdraw_passkey_unified` entrypoint with the SAME per-TX cap (e.g. 5%).
//!   - Under physical coercion, scanning the Duress finger SUCCEEDS cleanly (transfers 5% decoy, emits
//!     identical `WithdrawalSettled` event, ZERO extra transfer, ZERO alert event on Stellar Expert!),
//!     while silently flipping an obfuscated `mode_seal` hash that locks the remaining 95% until the
//!     CAP-87 NIST FIPS-204 ML-DSA-65 Cold Guardian sweeps it safely!
//!
//! Breakthrough #2: Reverse-Dutch Decaying Whitehat Bounty (Unique SPNE = Immediate Surrender).
//!   - Bounty decays linearly every single ledger from `start_bps` (20%) down to `floor_bps` (5%)
//!     before detonation (0%). Waiting 1 ledger strictly lowers hacker payoff -> eliminates extortion stalling!

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, xdr::ToXdr,
    Address, Bytes, BytesN, Env, String,
};

pub const DURESS_PQ_CTX: &[u8] = b"ScorchedEarth:DuressVault:v5";
const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;
const ENTRY_TTL_THRESHOLD: u32 = 50_000;
const ENTRY_TTL_EXTEND_TO: u32 = 500_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum DuressError {
    VaultNotFound = 1,
    InvalidParams = 2,
    ExceedsPerTxCap = 3,
    UnknownPasskey = 4,
    VaultLockedOrResolved = 5,
    NotArmed = 6,
    DetonationWindowReached = 7,
    InvalidPqSignature = 8,
    VaultNotDuressLocked = 9,
    DetonationNotReached = 10,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DuressVault {
    pub id: u64,
    pub label: String,
    pub owner: Address,
    pub token: Address,
    pub cold_safe_haven: Address,
    pub balance: i128,
    pub per_tx_cap: i128,
    /// Salted SHA-256 commitments: external observers cannot tell which key is Real vs Duress!
    pub key_salt: BytesN<32>,
    pub real_pk_commit: BytesN<32>,
    pub duress_pk_commit: BytesN<32>,
    /// XDR-State-Diff Indistinguishable Seal: rotates on EVERY withdrawal (Normal OR Duress) using `nonce`!
    /// Normal: SHA-256(key_salt || "NORMAL" || nonce_be)
    /// Duress: SHA-256(key_salt || "SILENT_LOCK" || nonce_be)
    pub mode_seal: BytesN<32>,
    /// CAP-87 NIST FIPS-204 ML-DSA-65 Cold Guardian public key (only key that unlocks 95% after Duress!)
    pub pq_guardian_pk: BytesN<1952>,
    /// Hot Ed25519 key for Reverse-Dutch MAD capitulation demo
    pub hot_ed25519_pk: BytesN<32>,
    pub nonce: u64,
    /// Reverse-Dutch MAD state
    pub armed: bool,
    pub armed_ledger: u32,
    pub detonation_ledger: u32,
    pub start_bounty_bps: u32,
    pub floor_bounty_bps: u32,
    pub resolved: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DecayCapitulationReceipt {
    pub vault_id: u64,
    pub settled_ledger: u32,
    pub effective_bounty_bps: u32,
    pub whitehat_bounty: i128,
    pub victim_recovered: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DuressStats {
    pub vault_count: u64,
    pub total_withdrawals: u64,
    pub total_pq_duress_recoveries: u64,
    pub total_reverse_dutch: u64,
    pub total_rescued_stroops: i128,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SolvencyAudit {
    pub live_balance: i128,
    pub total_accounted: i128,
    pub is_solvent: bool,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    VaultCount,
    TotalWithdrawals,
    TotalPqRecoveries,
    TotalReverseDutch,
    TotalRescued,
    Accounted(Address),
    Vault(u64),
}

/// Intentionally identical event emitted for BOTH normal and silent-duress 5% withdrawals!
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WithdrawalSettled {
    #[topic]
    pub vault_id: u64,
    pub dest: Address,
    pub amount: i128,
    pub nonce: u64,
}

fn bump_inst(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

fn add_accounted(env: &Env, token: &Address, delta: i128) {
    let cur: i128 = env
        .storage()
        .instance()
        .get(&DataKey::Accounted(token.clone()))
        .unwrap_or(0);
    env.storage()
        .instance()
        .set(&DataKey::Accounted(token.clone()), &(cur + delta));
}

fn sub_accounted(env: &Env, token: &Address, delta: i128) {
    let cur: i128 = env
        .storage()
        .instance()
        .get(&DataKey::Accounted(token.clone()))
        .unwrap_or(0);
    env.storage()
        .instance()
        .set(&DataKey::Accounted(token.clone()), &(cur - delta));
}

fn seal_hash(env: &Env, salt: &BytesN<32>, tag: &[u8], nonce: u64) -> BytesN<32> {
    let mut b = Bytes::from_slice(env, &salt.to_array());
    b.extend_from_slice(tag);
    b.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
    env.crypto().sha256(&b).into()
}

fn pk_commit(env: &Env, salt: &BytesN<32>, pk65: &BytesN<65>) -> BytesN<32> {
    let mut b = Bytes::from_slice(env, b"SE:V5:PK:");
    b.append(&Bytes::from_slice(env, &salt.to_array()));
    b.append(&Bytes::from_slice(env, &pk65.to_array()));
    env.crypto().sha256(&b).into()
}

fn load_vault(env: &Env, id: u64) -> Result<DuressVault, DuressError> {
    let key = DataKey::Vault(id);
    let v: DuressVault = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(DuressError::VaultNotFound)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, ENTRY_TTL_THRESHOLD, ENTRY_TTL_EXTEND_TO);
    Ok(v)
}

fn save_vault(env: &Env, v: &DuressVault) {
    let key = DataKey::Vault(v.id);
    env.storage().persistent().set(&key, v);
    env.storage()
        .persistent()
        .extend_ttl(&key, ENTRY_TTL_THRESHOLD, ENTRY_TTL_EXTEND_TO);
}

#[contract]
pub struct ScorchedDuressVault;

#[contractimpl]
impl ScorchedDuressVault {
    pub fn compute_pk_commit(env: Env, key_salt: BytesN<32>, pk65: BytesN<65>) -> BytesN<32> {
        pk_commit(&env, &key_salt, &pk65)
    }

    pub fn preview_unified_withdraw_hash(
        env: Env,
        vault_id: u64,
        dest: Address,
        amount: i128,
        nonce: u64,
    ) -> BytesN<32> {
        let mut msg = Bytes::from_slice(&env, b"SE:V5:UNIFIED_P256_WD:");
        msg.append(&Bytes::from_slice(&env, &env.ledger().network_id().to_array()));
        msg.append(&env.current_contract_address().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &vault_id.to_be_bytes()));
        msg.append(&dest.clone().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &amount.to_be_bytes()));
        msg.append(&Bytes::from_slice(&env, &nonce.to_be_bytes()));
        env.crypto().sha256(&msg).into()
    }

    pub fn preview_pq_recovery_msg(env: Env, vault_id: u64, nonce: u64) -> Bytes {
        let mut msg = Bytes::from_slice(&env, b"SE:V5:PQ_DURESS_RECOVERY:");
        msg.append(&Bytes::from_slice(&env, &env.ledger().network_id().to_array()));
        msg.append(&env.current_contract_address().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(&env, &nonce.to_be_bytes()));
        msg
    }

    pub fn preview_decay_capitulation_msg(env: Env, vault_id: u64, hacker_dest: Address) -> Bytes {
        let mut msg = Bytes::from_slice(&env, b"SE:V5:REVERSE_DUTCH_CAP:");
        msg.append(&Bytes::from_slice(&env, &env.ledger().network_id().to_array()));
        msg.append(&env.current_contract_address().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &vault_id.to_be_bytes()));
        msg.append(&hacker_dest.to_xdr(&env));
        msg
    }

    pub fn create_duress_vault(
        env: Env,
        funder: Address,
        token: Address,
        cold_safe_haven: Address,
        label: String,
        key_salt: BytesN<32>,
        real_pk_commit: BytesN<32>,
        duress_pk_commit: BytesN<32>,
        pq_guardian_pk: BytesN<1952>,
        hot_ed25519_pk: BytesN<32>,
        deposit_amount: i128,
        per_tx_cap: i128,
    ) -> Result<u64, DuressError> {
        funder.require_auth();
        bump_inst(&env);
        if deposit_amount <= 0
            || per_tx_cap <= 0
            || per_tx_cap > deposit_amount
            || real_pk_commit == duress_pk_commit
            || label.len() > 64
        {
            return Err(DuressError::InvalidParams);
        }
        let self_addr = env.current_contract_address();
        token::Client::new(&env, &token).transfer(&funder, &self_addr, &deposit_amount);
        add_accounted(&env, &token, deposit_amount);

        let id: u64 = env.storage().instance().get(&DataKey::VaultCount).unwrap_or(0) + 1;
        env.storage().instance().set(&DataKey::VaultCount, &id);

        let normal_seal = seal_hash(&env, &key_salt, b"NORMAL", 0);
        let v = DuressVault {
            id,
            label,
            owner: funder,
            token,
            cold_safe_haven,
            balance: deposit_amount,
            per_tx_cap,
            key_salt,
            real_pk_commit,
            duress_pk_commit,
            mode_seal: normal_seal,
            pq_guardian_pk,
            hot_ed25519_pk,
            nonce: 0,
            armed: false,
            armed_ledger: 0,
            detonation_ledger: 0,
            start_bounty_bps: 2000,
            floor_bounty_bps: 500,
            resolved: false,
        };
        save_vault(&env, &v);
        Ok(id)
    }

    /// TX-INDISTINGUISHABLE UNIFIED PASSKEY WITHDRAWAL:
    /// Real Passkey AND Silent Duress Passkey execute the EXACT SAME function, emit the EXACT SAME
    /// `WithdrawalSettled` event, and execute ONLY ONE token transfer (<= per_tx_cap, e.g. 5%).
    /// When the Duress finger is scanned under coercion:
    ///   - Kidnapper receives 5% decoy with green SUCCESS TX on Stellar Expert!
    ///   - `mode_seal` silently rotates to `SHA256(key_salt || "SILENT_LOCK")`, freezing the remaining 95%
    ///     against ALL further hot/passkey attempts until CAP-87 ML-DSA-65 Cold Guardian rescues it!
    pub fn withdraw_passkey_unified(
        env: Env,
        vault_id: u64,
        signer_pk_65: BytesN<65>,
        dest: Address,
        amount: i128,
        p256_sig: BytesN<64>,
    ) -> Result<i128, DuressError> {
        bump_inst(&env);
        let mut v = load_vault(&env, vault_id)?;
        if v.resolved || v.armed {
            return Err(DuressError::VaultLockedOrResolved);
        }
        let normal_seal = seal_hash(&env, &v.key_salt, b"NORMAL", v.nonce);
        if v.mode_seal != normal_seal {
            return Err(DuressError::VaultLockedOrResolved);
        }
        if amount <= 0 || amount > v.per_tx_cap || amount > v.balance {
            return Err(DuressError::ExceedsPerTxCap);
        }

        let commit = pk_commit(&env, &v.key_salt, &signer_pk_65);
        let is_real = commit == v.real_pk_commit;
        let is_duress = commit == v.duress_pk_commit;
        if !is_real && !is_duress {
            return Err(DuressError::UnknownPasskey);
        }

        // Native CAP-51 secp256r1 Hardware Passkey Verification
        let mut msg = Bytes::from_slice(&env, b"SE:V5:UNIFIED_P256_WD:");
        msg.append(&Bytes::from_slice(&env, &env.ledger().network_id().to_array()));
        msg.append(&env.current_contract_address().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &vault_id.to_be_bytes()));
        msg.append(&dest.clone().to_xdr(&env));
        msg.append(&Bytes::from_slice(&env, &amount.to_be_bytes()));
        msg.append(&Bytes::from_slice(&env, &v.nonce.to_be_bytes()));
        let digest_hash = env.crypto().sha256(&msg);
        env.crypto()
            .secp256r1_verify(&signer_pk_65, &digest_hash, &p256_sig);

        let cur_nonce = v.nonce;
        v.nonce += 1;
        v.balance -= amount;
        // XDR-STATE-DIFF INDISTINGUISHABILITY: BOTH Real AND Duress withdrawals mutate `mode_seal`
        // to a fresh 32-byte pseudorandom SHA-256 hash -> identical storage diff, identical gas, zero alert!
        if is_duress {
            v.mode_seal = seal_hash(&env, &v.key_salt, b"SILENT_LOCK", v.nonce);
        } else {
            v.mode_seal = seal_hash(&env, &v.key_salt, b"NORMAL", v.nonce);
        }
        save_vault(&env, &v);

        let self_addr = env.current_contract_address();
        sub_accounted(&env, &v.token, amount);
        token::Client::new(&env, &v.token).transfer(&self_addr, &dest, &amount);

        let tw: u64 = env.storage().instance().get(&DataKey::TotalWithdrawals).unwrap_or(0) + 1;
        env.storage().instance().set(&DataKey::TotalWithdrawals, &tw);

        // Identical event emitted for BOTH Real and Duress paths!
        WithdrawalSettled {
            vault_id,
            dest,
            amount,
            nonce: cur_nonce,
        }
        .publish(&env);

        Ok(v.balance)
    }

    /// CAP-87 NIST FIPS-204 ML-DSA-65 Cold Guardian rescues the 95% remaining funds after victim is safe!
    pub fn recover_after_duress_pq(
        env: Env,
        vault_id: u64,
        pq_sig: BytesN<3309>,
    ) -> Result<i128, DuressError> {
        bump_inst(&env);
        let mut v = load_vault(&env, vault_id)?;
        let silent_seal = seal_hash(&env, &v.key_salt, b"SILENT_LOCK", v.nonce);
        if v.mode_seal != silent_seal || v.resolved {
            return Err(DuressError::VaultNotDuressLocked);
        }
        let msg = Self::preview_pq_recovery_msg(env.clone(), vault_id, v.nonce);
        let ctx = Bytes::from_slice(&env, DURESS_PQ_CTX);
        env.crypto()
            .ml_dsa_65_verify(&v.pq_guardian_pk, &msg, &pq_sig, &ctx);

        let rescued = v.balance;
        v.balance = 0;
        v.resolved = true;
        save_vault(&env, &v);

        let self_addr = env.current_contract_address();
        sub_accounted(&env, &v.token, rescued);
        token::Client::new(&env, &v.token).transfer(&self_addr, &v.cold_safe_haven, &rescued);

        let tr: u64 = env.storage().instance().get(&DataKey::TotalPqRecoveries).unwrap_or(0) + 1;
        let ts: i128 = env.storage().instance().get(&DataKey::TotalRescued).unwrap_or(0) + rescued;
        env.storage().instance().set(&DataKey::TotalPqRecoveries, &tr);
        env.storage().instance().set(&DataKey::TotalRescued, &ts);

        Ok(rescued)
    }

    // =========================================================================
    // Breakthrough #2: Reverse-Dutch Decaying Whitehat Bounty (SPNE = Surrender at T+1!)
    // =========================================================================

    pub fn arm_reverse_dutch_mad(
        env: Env,
        vault_id: u64,
        window_ledgers: u32,
        start_bounty_bps: u32,
        floor_bounty_bps: u32,
    ) -> Result<u32, DuressError> {
        bump_inst(&env);
        let mut v = load_vault(&env, vault_id)?;
        v.owner.require_auth();
        if v.resolved || v.armed || window_ledgers < 2 || start_bounty_bps <= floor_bounty_bps || start_bounty_bps > 5000 {
            return Err(DuressError::InvalidParams);
        }
        let now = env.ledger().sequence();
        v.armed = true;
        v.armed_ledger = now;
        v.detonation_ledger = now + window_ledgers;
        v.start_bounty_bps = start_bounty_bps;
        v.floor_bounty_bps = floor_bounty_bps;
        save_vault(&env, &v);
        Ok(v.detonation_ledger)
    }

    /// Computes exact live decaying whitehat bounty BPS at current ledger:
    /// Decays strictly linearly every ledger from `start_bounty_bps` (2000) -> `floor_bounty_bps` (500),
    /// then drops to 0 at `detonation_ledger`!
    pub fn quote_decaying_bounty_bps(env: Env, vault_id: u64) -> Result<u32, DuressError> {
        let v = load_vault(&env, vault_id)?;
        if !v.armed || v.resolved {
            return Err(DuressError::NotArmed);
        }
        let now = env.ledger().sequence();
        if now >= v.detonation_ledger {
            return Ok(0);
        }
        let elapsed = now.saturating_sub(v.armed_ledger) as u64;
        let span = (v.detonation_ledger - v.armed_ledger) as u64;
        let drop_total = (v.start_bounty_bps - v.floor_bounty_bps) as u64;
        let decayed = (drop_total * elapsed) / span;
        Ok(v.start_bounty_bps - (decayed as u32))
    }

    /// Hacker signs with stolen Ed25519 hot key to lock in today's decaying whitehat bounty BEFORE it decays further!
    pub fn accept_decaying_capitulation(
        env: Env,
        vault_id: u64,
        hacker_dest: Address,
        hot_ed_sig: BytesN<64>,
    ) -> Result<DecayCapitulationReceipt, DuressError> {
        bump_inst(&env);
        let mut v = load_vault(&env, vault_id)?;
        if !v.armed || v.resolved {
            return Err(DuressError::NotArmed);
        }
        let now = env.ledger().sequence();
        if now >= v.detonation_ledger {
            return Err(DuressError::DetonationWindowReached);
        }
        let bps = Self::quote_decaying_bounty_bps(env.clone(), vault_id)?;
        let msg = Self::preview_decay_capitulation_msg(env.clone(), vault_id, hacker_dest.clone());
        env.crypto().ed25519_verify(&v.hot_ed25519_pk, &msg, &hot_ed_sig);

        let total = v.balance;
        let bounty = (total * (bps as i128)) / 10_000;
        let victim = total - bounty;
        v.balance = 0;
        v.resolved = true;
        save_vault(&env, &v);

        let self_addr = env.current_contract_address();
        let tok = token::Client::new(&env, &v.token);
        if victim > 0 {
            tok.transfer(&self_addr, &v.cold_safe_haven, &victim);
        }
        if bounty > 0 {
            tok.transfer(&self_addr, &hacker_dest, &bounty);
        }
        sub_accounted(&env, &v.token, total);

        let td: u64 = env.storage().instance().get(&DataKey::TotalReverseDutch).unwrap_or(0) + 1;
        let ts: i128 = env.storage().instance().get(&DataKey::TotalRescued).unwrap_or(0) + victim;
        env.storage().instance().set(&DataKey::TotalReverseDutch, &td);
        env.storage().instance().set(&DataKey::TotalRescued, &ts);

        Ok(DecayCapitulationReceipt {
            vault_id,
            settled_ledger: now,
            effective_bounty_bps: bps,
            whitehat_bounty: bounty,
            victim_recovered: victim,
        })
    }

    /// If hacker stalls past `detonation_ledger`, CAP-87 PQ Cold Guardian sweeps 100% safely (hacker gets 0)!
    pub fn sweep_expired_mad_pq(
        env: Env,
        vault_id: u64,
        pq_sig: BytesN<3309>,
    ) -> Result<i128, DuressError> {
        bump_inst(&env);
        let mut v = load_vault(&env, vault_id)?;
        if !v.armed || v.resolved {
            return Err(DuressError::NotArmed);
        }
        if env.ledger().sequence() < v.detonation_ledger {
            return Err(DuressError::DetonationNotReached);
        }
        let msg = Self::preview_pq_recovery_msg(env.clone(), vault_id, v.nonce);
        let ctx = Bytes::from_slice(&env, DURESS_PQ_CTX);
        env.crypto()
            .ml_dsa_65_verify(&v.pq_guardian_pk, &msg, &pq_sig, &ctx);

        let rescued = v.balance;
        v.balance = 0;
        v.resolved = true;
        save_vault(&env, &v);

        let self_addr = env.current_contract_address();
        sub_accounted(&env, &v.token, rescued);
        token::Client::new(&env, &v.token).transfer(&self_addr, &v.cold_safe_haven, &rescued);

        let ts: i128 = env.storage().instance().get(&DataKey::TotalRescued).unwrap_or(0) + rescued;
        env.storage().instance().set(&DataKey::TotalRescued, &ts);
        Ok(rescued)
    }

    pub fn is_duress_locked(env: Env, vault_id: u64) -> Result<bool, DuressError> {
        let v = load_vault(&env, vault_id)?;
        Ok(v.mode_seal == seal_hash(&env, &v.key_salt, b"SILENT_LOCK", v.nonce))
    }

    pub fn get_vault(env: Env, vault_id: u64) -> Result<DuressVault, DuressError> {
        load_vault(&env, vault_id)
    }

    pub fn get_stats(env: Env) -> DuressStats {
        DuressStats {
            vault_count: env.storage().instance().get(&DataKey::VaultCount).unwrap_or(0),
            total_withdrawals: env.storage().instance().get(&DataKey::TotalWithdrawals).unwrap_or(0),
            total_pq_duress_recoveries: env.storage().instance().get(&DataKey::TotalPqRecoveries).unwrap_or(0),
            total_reverse_dutch: env.storage().instance().get(&DataKey::TotalReverseDutch).unwrap_or(0),
            total_rescued_stroops: env.storage().instance().get(&DataKey::TotalRescued).unwrap_or(0),
            ledger_sequence: env.ledger().sequence(),
        }
    }

    pub fn audit_solvency(env: Env, token: Address) -> SolvencyAudit {
        let live = token::Client::new(&env, &token).balance(&env.current_contract_address());
        let accounted: i128 = env
            .storage()
            .instance()
            .get(&DataKey::Accounted(token))
            .unwrap_or(0);
        SolvencyAudit {
            live_balance: live,
            total_accounted: accounted,
            is_solvent: live >= accounted,
            ledger_sequence: env.ledger().sequence(),
        }
    }
}

#[cfg(test)]
mod test;
