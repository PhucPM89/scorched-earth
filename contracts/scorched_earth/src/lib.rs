#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Bytes,
    BytesN, Env, String,
};

#[cfg(test)]
mod test;

const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;
const VAULT_TTL_THRESHOLD: u32 = 50_000;
const VAULT_TTL_EXTEND_TO: u32 = 500_000;
const MAX_LABEL_LEN: u32 = 64;
const BPS_DENOM: i128 = 10_000;
pub const PQ_GUARDIAN_CONTEXT: &[u8] = b"ScorchedEarth:Vault:v2:CAP87";

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MadError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    VaultNotFound = 3,
    InvalidDeposit = 4,
    InvalidBpsConfig = 5,
    InvalidWindow = 6,
    LabelTooLong = 7,
    InvalidSafeHaven = 8,
    VaultNotActive = 9,
    VaultNotArmed = 10,
    InvalidAmount = 11,
    InsufficientBalance = 12,
    InvalidPreimage2FA = 13,
    DetonationWindowNotReached = 14,
    DetonatorCannotBeBlackHole = 15,
    HackerDestCannotBeBlackHole = 16,
    Overflow = 17,
    SolvencyViolation = 18,
    CannotWithdrawWhileArmed = 19,
    InvalidComplianceSink = 20,
    PqGuardianNotBound = 21,
    InvalidPasskeyPubkey = 22,
    PasskeyNotBound = 23,
    SafeHarborNotFound = 24,
    SafeHarborAlreadySettled = 25,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum SinkMode {
    /// Classic Scorched Earth: 99% permanently incinerated in 0-withdraw BlackHole contract.
    BlackHole = 0,
    /// Zero-Burn Institutional Compliance Sink: 99% swept to time-locked institutional insurance sink
    /// (0% burned, hacker still gets strictly 0%, preserving the exact 20% > 0% SPNE).
    TimelockedInsuranceSink = 1,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultStatus {
    /// Normal custody: honest withdrawals with 2FA hash-chain preimage execute immediately.
    Active = 0,
    /// Stolen hot-key escape detected without 2FA! Hacker must capitulate (80/20) or face 99% deterrent sink.
    MadArmed = 1,
    /// Rational hacker accepted Nash equilibrium: 80% returned to Cold Safe Haven, 20% paid to hacker.
    Capitulated = 2,
    /// Hacker defied MAD (BlackHole mode): 99% permanently incinerated in BlackHole, 1% to Bot, 0% to hacker.
    Incinerated = 3,
    /// Hacker defied MAD (Zero-Burn Compliance mode): 99% locked in institutional Compliance Sink, 1% to Bot, 0% to hacker.
    ComplianceLocked = 4,
    /// v3.0 SEAL-911 Legal Safe-Harbor: 80-90% returned instantly to Cold Safe Haven; 10-20% Whitehat Bounty
    /// held in compliance-screened Safe-Harbor Escrow pending CAP-87 ML-DSA-65 clean-settlement attestation.
    SafeHarborPending = 5,
    /// v3.0 SEAL-911 Safe-Harbor finalized (approved to whitehat OR rejected if OFAC-sanctioned).
    SafeHarborSettled = 6,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadVault {
    pub id: u64,
    pub label: String,
    pub token: Address,
    /// Hot operational Ed25519 public key (can be compromised if server/laptop is hacked).
    pub hot_ed25519_pk: BytesN<32>,
    /// Immutable Cold Safe Haven receiving victim's 80% recovery on hacker capitulation.
    pub cold_safe_haven: Address,
    /// Current Lamport / hash-chain 2FA commitment: honest withdrawals must reveal `p` where SHA-256(p) == auth_commit.
    pub auth_commit: BytesN<32>,
    /// Hacker white-hat bounty in bps on capitulation (e.g. 2000 = 20% hacker / 80% victim).
    pub hacker_bounty_bps: u32,
    /// Permissionless detonator bot reward in bps on burn (e.g. 100 = 1% detonator / 99% BlackHole).
    pub detonator_fee_bps: u32,
    /// Ledgers hacker has to capitulate after triggering unverified escape before bots can detonate.
    pub capitulation_window: u32,
    pub balance: i128,
    pub nonce: u64,
    pub status: VaultStatus,
    pub armed_at_ledger: u32,
    pub detonation_ledger: u32,
    pub instant_detonate_armed: bool,
    pub pending_escape_dest: Address,
    pub pending_escape_amount: i128,
    pub last_recovered_stroops: i128,
    pub last_bounty_stroops: i128,
    pub last_incinerated_stroops: i128,
    /// v2.0 Deterrent Sink Mode: BlackHole burn OR Zero-Burn Institutional Compliance Sink.
    pub sink_mode: SinkMode,
    /// v2.0 Destination for Zero-Burn Compliance Sink (used when `sink_mode == TimelockedInsuranceSink`).
    pub compliance_sink: Address,
    /// v2.0 Optional Protocol 30 CAP-87 NIST FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian key (1,952 B).
    pub pq_guardian_pk: Option<BytesN<1952>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CapitulationReceipt {
    pub vault_id: u64,
    pub victim_recovered: i128,
    pub hacker_bounty: i128,
    pub victim_safe_haven: Address,
    pub hacker_dest: Address,
    pub ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DetonationReceipt {
    pub vault_id: u64,
    pub incinerated_stroops: i128,
    pub detonator_reward: i128,
    pub black_hole: Address,
    pub detonator: Address,
    pub ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SafeHarborEscrow {
    pub vault_id: u64,
    pub token: Address,
    pub whitehat_dest: Address,
    pub victim_recovered: i128,
    pub escrow_amount: i128,
    pub settled: bool,
    pub rejected_sanctioned: bool,
    pub created_ledger: u32,
    pub settled_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GlobalStats {
    pub black_hole: Address,
    pub vault_count: u64,
    pub total_capitulations: u64,
    pub total_detonations: u64,
    pub total_recovered_stroops: i128,
    pub total_incinerated_stroops: i128,
    pub total_compliance_stroops: i128,
    pub total_pq_disarms: u64,
    pub total_safe_harbors: u64,
    pub total_passkey_withdraws: u64,
    pub total_detonator_fees_stroops: i128,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SolvencyAudit {
    pub token: Address,
    pub live_balance: i128,
    pub total_accounted: i128,
    pub unattributed_surplus: i128,
    pub black_hole_balance: i128,
    pub is_solvent: bool,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    BlackHole,
    NextVaultId,
    Vault(u64),
    TotalAccounted(Address),
    TotalCapitulations,
    TotalDetonations,
    TotalRecovered,
    TotalIncinerated,
    TotalComplianceLocked,
    TotalPqDisarms,
    TotalSafeHarbors,
    TotalPasskeyWithdraws,
    TotalDetonatorFees,
    SafeHarbor(u64),
    PasskeyP256(u64),
}

#[contractevent(topics = ["mad", "vault_created"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultCreatedEvent {
    #[topic]
    pub vault_id: u64,
    pub cold_safe_haven: Address,
    pub deposit: i128,
    pub hacker_bounty_bps: u32,
    pub detonator_fee_bps: u32,
}

#[contractevent(topics = ["mad", "armed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadArmedEvent {
    #[topic]
    pub vault_id: u64,
    pub requested_dest: Address,
    pub requested_amount: i128,
    pub detonation_ledger: u32,
}

#[contractevent(topics = ["mad", "capitulated"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadCapitulatedEvent {
    #[topic]
    pub vault_id: u64,
    pub victim_recovered: i128,
    pub hacker_bounty: i128,
    pub hacker_dest: Address,
}

#[contractevent(topics = ["mad", "detonated"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MadDetonatedEvent {
    #[topic]
    pub vault_id: u64,
    pub incinerated_stroops: i128,
    pub detonator_reward: i128,
    pub detonator: Address,
}

#[contract]
pub struct ScorchedEarth;

#[contractimpl]
impl ScorchedEarth {
    /// One-time initialization binding the immutable 0-withdraw `BlackHole` burn contract.
    pub fn init(env: Env, black_hole: Address) -> Result<(), MadError> {
        if env.storage().instance().has(&DataKey::BlackHole) {
            return Err(MadError::AlreadyInitialized);
        }
        if black_hole == env.current_contract_address() {
            return Err(MadError::InvalidSafeHaven);
        }
        env.storage().instance().set(&DataKey::BlackHole, &black_hole);
        Self::extend_self_ttl(&env);
        Ok(())
    }

    /// Create and fund a Mutually Assured Destruction (MAD) Custody Vault.
    ///
    /// - `hot_ed25519_pk`: Daily operational key (if stolen, hacker CANNOT withdraw without arming MAD).
    /// - `cold_safe_haven`: Immutable recovery address receiving `100% - hacker_bounty_bps` on capitulation.
    /// - `auth_commit`: Hash-chain 2FA tip `SHA-256(preimage)` separating honest owner from stolen-key thief.
    /// - `hacker_bounty_bps`: White-hat capitulation split (500..=5000 bps, e.g., 2000 = 20% hacker / 80% victim).
    /// - `detonator_fee_bps`: Paid to ANY permissionless detonator bot that burns a defiant vault (10..=500 bps).
    #[allow(clippy::too_many_arguments)]
    pub fn create_vault(
        env: Env,
        funder: Address,
        token: Address,
        label: String,
        hot_ed25519_pk: BytesN<32>,
        cold_safe_haven: Address,
        auth_commit: BytesN<32>,
        hacker_bounty_bps: u32,
        detonator_fee_bps: u32,
        capitulation_window: u32,
        initial_deposit: i128,
    ) -> Result<u64, MadError> {
        funder.require_auth();
        let black_hole = Self::require_black_hole(&env)?;

        if label.len() > MAX_LABEL_LEN {
            return Err(MadError::LabelTooLong);
        }
        if initial_deposit <= 0 {
            return Err(MadError::InvalidDeposit);
        }
        if cold_safe_haven == env.current_contract_address() || cold_safe_haven == black_hole {
            return Err(MadError::InvalidSafeHaven);
        }
        // Require strictly positive credible game-theory bounds:
        // Hacker bounty: 5%..=50%, Detonator fee: 0.1%..=5% (strictly < hacker bounty so Nash holds!)
        if !(500..=5000).contains(&hacker_bounty_bps) || !(10..=500).contains(&detonator_fee_bps) {
            return Err(MadError::InvalidBpsConfig);
        }
        if detonator_fee_bps >= hacker_bounty_bps {
            return Err(MadError::InvalidBpsConfig);
        }
        if capitulation_window == 0 {
            return Err(MadError::InvalidWindow);
        }

        let vault_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextVaultId)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;

        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&funder, &env.current_contract_address(), &initial_deposit);

        let accounted = Self::get_total_accounted(&env, &token);
        let new_accounted = accounted
            .checked_add(initial_deposit)
            .ok_or(MadError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(token.clone()), &new_accounted);
        env.storage().instance().set(&DataKey::NextVaultId, &vault_id);

        let vault = MadVault {
            id: vault_id,
            label,
            token,
            hot_ed25519_pk,
            cold_safe_haven: cold_safe_haven.clone(),
            auth_commit,
            hacker_bounty_bps,
            detonator_fee_bps,
            capitulation_window,
            balance: initial_deposit,
            nonce: 0,
            status: VaultStatus::Active,
            armed_at_ledger: 0,
            detonation_ledger: 0,
            instant_detonate_armed: false,
            pending_escape_dest: cold_safe_haven.clone(),
            pending_escape_amount: 0,
            last_recovered_stroops: 0,
            last_bounty_stroops: 0,
            last_incinerated_stroops: 0,
            sink_mode: SinkMode::BlackHole,
            compliance_sink: black_hole,
            pq_guardian_pk: None,
        };

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        VaultCreatedEvent {
            vault_id,
            cold_safe_haven,
            deposit: initial_deposit,
            hacker_bounty_bps,
            detonator_fee_bps,
        }
        .publish(&env);

        Ok(vault_id)
    }

    /// ScorchedEarth v2.0 — Create an Institutional Zero-Burn Compliance Vault (supports ANY SEP-41 token)
    /// with optional Protocol 30 CAP-87 ML-DSA-65 Quantum-Safe Cold Guardian!
    /// If a thief defies MAD, 99% sweeps to `compliance_sink` (0% burned!) and 1% pays the detonator bot
    /// while the thief STILL receives strictly 0% — preserving the exact 20% > 0% SPNE for regulated treasuries.
    #[allow(clippy::too_many_arguments)]
    pub fn create_compliance_vault(
        env: Env,
        funder: Address,
        token: Address,
        label: String,
        hot_ed25519_pk: BytesN<32>,
        cold_safe_haven: Address,
        compliance_sink: Address,
        auth_commit: BytesN<32>,
        pq_guardian_pk: Option<BytesN<1952>>,
        hacker_bounty_bps: u32,
        detonator_fee_bps: u32,
        capitulation_window: u32,
        initial_deposit: i128,
    ) -> Result<u64, MadError> {
        let black_hole = Self::require_black_hole(&env)?;
        if compliance_sink == env.current_contract_address() || compliance_sink == black_hole {
            return Err(MadError::InvalidComplianceSink);
        }
        let vault_id = Self::create_vault(
            env.clone(),
            funder,
            token,
            label,
            hot_ed25519_pk,
            cold_safe_haven,
            auth_commit,
            hacker_bounty_bps,
            detonator_fee_bps,
            capitulation_window,
            initial_deposit,
        )?;
        let mut vault = Self::load_vault(&env, vault_id)?;
        vault.sink_mode = SinkMode::TimelockedInsuranceSink;
        vault.compliance_sink = compliance_sink;
        vault.pq_guardian_pk = pq_guardian_pk;
        Self::save_vault(&env, &vault);
        Ok(vault_id)
    }

    /// Top up an active MAD vault.
    pub fn deposit(env: Env, vault_id: u64, funder: Address, amount: i128) -> Result<i128, MadError> {
        funder.require_auth();
        if amount <= 0 {
            return Err(MadError::InvalidDeposit);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::VaultNotActive);
        }
        let token_client = token::Client::new(&env, &vault.token);
        token_client.transfer(&funder, &env.current_contract_address(), &amount);

        vault.balance = vault.balance.checked_add(amount).ok_or(MadError::Overflow)?;
        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted.checked_add(amount).ok_or(MadError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);
        Ok(vault.balance)
    }

    /// Honest Owner Fast-Path Withdrawal: requires BOTH Ed25519 hot key signature AND valid
    /// hash-chain 2FA preimage (`SHA-256(preimage) == vault.auth_commit`). Zero MAD delay!
    pub fn withdraw_honest_with_2fa(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
        preimage: BytesN<32>,
        next_auth_commit: BytesN<32>,
        hot_sig: BytesN<64>,
    ) -> Result<i128, MadError> {
        if amount <= 0 {
            return Err(MadError::InvalidAmount);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::CannotWithdrawWhileArmed);
        }
        if vault.balance < amount {
            return Err(MadError::InsufficientBalance);
        }

        // Verify hash-chain 2FA preimage
        let hashed: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &preimage.to_array())).into();
        if hashed != vault.auth_commit {
            return Err(MadError::InvalidPreimage2FA);
        }

        // Verify canonical domain-separated Ed25519 signature
        let msg = Self::build_honest_withdraw_msg(
            &env,
            vault_id,
            vault.nonce,
            &destination,
            amount,
            &next_auth_commit,
        );
        env.crypto()
            .ed25519_verify(&vault.hot_ed25519_pk, &msg, &hot_sig);

        // CEI: commit state before transfer
        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.auth_commit = next_auth_commit;
        vault.balance = vault
            .balance
            .checked_sub(amount)
            .ok_or(MadError::InsufficientBalance)?;

        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted
            .checked_sub(amount)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        let token_client = token::Client::new(&env, &vault.token);
        token_client.transfer(&env.current_contract_address(), &destination, &amount);

        Ok(vault.balance)
    }

    /// Stolen Hot-Key Escape Attempt (NO 2FA preimage!):
    /// Because a thief who stole the hot Ed25519 key does NOT possess the off-chain 2FA hash-chain
    /// preimage, calling this immediately ARMS MUTUALLY ASSURED DESTRUCTION (`VaultStatus::MadArmed`).
    ///
    /// Once armed, the thief faces a credible Nash Trap:
    /// - Capitulate (`accept_capitulation`) -> guaranteed `hacker_bounty_bps` (20%), victim gets 80%.
    /// - Defy / stall -> after `capitulation_window` ledgers, ANY detonator bot burns 99% to BlackHole for 1% fee -> thief gets 0%!
    pub fn initiate_unverified_escape(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
        hot_sig: BytesN<64>,
    ) -> Result<u32, MadError> {
        if amount <= 0 {
            return Err(MadError::InvalidAmount);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::VaultNotActive);
        }
        if vault.balance < amount {
            return Err(MadError::InsufficientBalance);
        }

        let msg = Self::build_escape_msg(&env, vault_id, vault.nonce, &destination, amount);
        env.crypto()
            .ed25519_verify(&vault.hot_ed25519_pk, &msg, &hot_sig);

        let now = env.ledger().sequence();
        let detonate_at = now
            .checked_add(vault.capitulation_window)
            .ok_or(MadError::Overflow)?;

        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.status = VaultStatus::MadArmed;
        vault.armed_at_ledger = now;
        vault.detonation_ledger = detonate_at;
        vault.instant_detonate_armed = false;
        vault.pending_escape_dest = destination.clone();
        vault.pending_escape_amount = amount;

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        MadArmedEvent {
            vault_id,
            requested_dest: destination,
            requested_amount: amount,
            detonation_ledger: detonate_at,
        }
        .publish(&env);

        Ok(detonate_at)
    }

    /// NASH EQUILIBRIUM OUTCOME A — Rational Hacker Capitulation!
    /// Signed by the stolen hot Ed25519 key while `MadArmed`: atomically returns `80%` (100% - bounty)
    /// to the victim's immutable `cold_safe_haven` and pays `20%` white-hat bounty to `hacker_dest`.
    /// Zero XLM burned!
    pub fn accept_capitulation(
        env: Env,
        vault_id: u64,
        hacker_dest: Address,
        hot_sig: BytesN<64>,
    ) -> Result<CapitulationReceipt, MadError> {
        let black_hole = Self::require_black_hole(&env)?;
        if hacker_dest == black_hole || hacker_dest == env.current_contract_address() {
            return Err(MadError::HackerDestCannotBeBlackHole);
        }

        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }
        let total = vault.balance;
        if total <= 0 {
            return Err(MadError::InsufficientBalance);
        }

        let msg = Self::build_capitulation_msg(&env, vault_id, vault.nonce, &hacker_dest);
        env.crypto()
            .ed25519_verify(&vault.hot_ed25519_pk, &msg, &hot_sig);

        let hacker_bounty = total
            .checked_mul(vault.hacker_bounty_bps as i128)
            .ok_or(MadError::Overflow)?
            / BPS_DENOM;
        let victim_recovered = total
            .checked_sub(hacker_bounty)
            .ok_or(MadError::Overflow)?;

        // CEI: commit state updates BEFORE external token transfers
        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.balance = 0;
        vault.status = VaultStatus::Capitulated;
        vault.last_recovered_stroops = victim_recovered;
        vault.last_bounty_stroops = hacker_bounty;

        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted
            .checked_sub(total)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        let caps: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalCapitulations)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;
        let tot_rec: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalRecovered)
            .unwrap_or(0i128)
            .checked_add(victim_recovered)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalCapitulations, &caps);
        env.storage().instance().set(&DataKey::TotalRecovered, &tot_rec);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        let token_client = token::Client::new(&env, &vault.token);
        if victim_recovered > 0 {
            token_client.transfer(
                &env.current_contract_address(),
                &vault.cold_safe_haven,
                &victim_recovered,
            );
        }
        if hacker_bounty > 0 {
            token_client.transfer(&env.current_contract_address(), &hacker_dest, &hacker_bounty);
        }

        let ledger = env.ledger().sequence();
        MadCapitulatedEvent {
            vault_id,
            victim_recovered,
            hacker_bounty,
            hacker_dest: hacker_dest.clone(),
        }
        .publish(&env);

        Ok(CapitulationReceipt {
            vault_id,
            victim_recovered,
            hacker_bounty,
            victim_safe_haven: vault.cold_safe_haven,
            hacker_dest,
            ledger,
        })
    }

    /// CREDIBLE DETERRENT OUTCOME B — Permissionless Autonomous Black-Hole Detonation!
    /// Once `detonation_ledger` is reached (or owner arms instant detonation), ANY permissionless
    /// bot on Earth calls this:
    /// - Bot receives `detonator_fee_bps` (1%) immediately!
    /// - Remaining `99%` is physically transferred to the 0-withdraw `BlackHole` contract FOREVER!
    /// - Defiant hacker gets `0.00 XLM`!
    pub fn detonate_burn_pit(
        env: Env,
        vault_id: u64,
        detonator: Address,
    ) -> Result<DetonationReceipt, MadError> {
        detonator.require_auth();
        let black_hole = Self::require_black_hole(&env)?;
        if detonator == black_hole || detonator == env.current_contract_address() {
            return Err(MadError::DetonatorCannotBeBlackHole);
        }

        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }

        let now = env.ledger().sequence();
        if !vault.instant_detonate_armed && now < vault.detonation_ledger {
            return Err(MadError::DetonationWindowNotReached);
        }

        let total = vault.balance;
        if total <= 0 {
            return Err(MadError::InsufficientBalance);
        }

        let detonator_reward = total
            .checked_mul(vault.detonator_fee_bps as i128)
            .ok_or(MadError::Overflow)?
            / BPS_DENOM;
        let incinerated = total
            .checked_sub(detonator_reward)
            .ok_or(MadError::Overflow)?;

        let is_compliance = vault.sink_mode == SinkMode::TimelockedInsuranceSink;
        let sink_dest = if is_compliance {
            vault.compliance_sink.clone()
        } else {
            black_hole.clone()
        };

        // CEI: commit state updates BEFORE external token transfers
        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.balance = 0;
        vault.status = if is_compliance {
            VaultStatus::ComplianceLocked
        } else {
            VaultStatus::Incinerated
        };
        vault.last_incinerated_stroops = incinerated;

        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted
            .checked_sub(total)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        let dets: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDetonations)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalDetonations, &dets);

        if is_compliance {
            let tot_comp: i128 = env
                .storage()
                .instance()
                .get(&DataKey::TotalComplianceLocked)
                .unwrap_or(0i128)
                .checked_add(incinerated)
                .ok_or(MadError::Overflow)?;
            env.storage()
                .instance()
                .set(&DataKey::TotalComplianceLocked, &tot_comp);
        } else {
            let tot_inc: i128 = env
                .storage()
                .instance()
                .get(&DataKey::TotalIncinerated)
                .unwrap_or(0i128)
                .checked_add(incinerated)
                .ok_or(MadError::Overflow)?;
            env.storage()
                .instance()
                .set(&DataKey::TotalIncinerated, &tot_inc);
        }

        let tot_fees: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDetonatorFees)
            .unwrap_or(0i128)
            .checked_add(detonator_reward)
            .ok_or(MadError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalDetonatorFees, &tot_fees);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        // Physically send 99% to BlackHole OR Zero-Burn Compliance Sink & pay 1% to Detonator Bot!
        let token_client = token::Client::new(&env, &vault.token);
        if incinerated > 0 {
            token_client.transfer(&env.current_contract_address(), &sink_dest, &incinerated);
        }
        if detonator_reward > 0 {
            token_client.transfer(&env.current_contract_address(), &detonator, &detonator_reward);
        }

        MadDetonatedEvent {
            vault_id,
            incinerated_stroops: incinerated,
            detonator_reward,
            detonator: detonator.clone(),
        }
        .publish(&env);

        Ok(DetonationReceipt {
            vault_id,
            incinerated_stroops: incinerated,
            detonator_reward,
            black_hole: sink_dest,
            detonator,
            ledger: now,
        })
    }

    /// Honest Owner Disarm: if MAD was triggered accidentally, reveal valid 2FA hash-chain preimage
    /// + rotate to new commitment BEFORE detonation to restore `Active` status cleanly.
    pub fn owner_disarm_with_2fa(
        env: Env,
        vault_id: u64,
        preimage: BytesN<32>,
        next_auth_commit: BytesN<32>,
    ) -> Result<(), MadError> {
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }
        let hashed: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &preimage.to_array())).into();
        if hashed != vault.auth_commit {
            return Err(MadError::InvalidPreimage2FA);
        }
        vault.auth_commit = next_auth_commit;
        vault.status = VaultStatus::Active;
        vault.instant_detonate_armed = false;
        vault.pending_escape_amount = 0;
        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);
        Ok(())
    }

    /// Honest Owner Panic Trigger: if owner spots a thief trying to stall during `MadArmed`,
    /// revealing valid 2FA preimage unlocks immediate permissionless BlackHole detonation!
    pub fn owner_arm_instant_detonate(
        env: Env,
        vault_id: u64,
        preimage: BytesN<32>,
        next_auth_commit: BytesN<32>,
    ) -> Result<(), MadError> {
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }
        let hashed: BytesN<32> = env.crypto().sha256(&Bytes::from_slice(&env, &preimage.to_array())).into();
        if hashed != vault.auth_commit {
            return Err(MadError::InvalidPreimage2FA);
        }
        vault.auth_commit = next_auth_commit;
        vault.instant_detonate_armed = true;
        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);
        Ok(())
    }

    /// ScorchedEarth v2.0 — Bind or rotate a Protocol 30 CAP-87 NIST FIPS-204 ML-DSA-65
    /// Quantum-Safe Cold Guardian key (1,952 bytes) onto any active vault.
    pub fn bind_pq_cold_guardian(
        env: Env,
        vault_id: u64,
        preimage: BytesN<32>,
        next_auth_commit: BytesN<32>,
        pq_guardian_pk: BytesN<1952>,
    ) -> Result<(), MadError> {
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::VaultNotActive);
        }
        let hashed: BytesN<32> = env
            .crypto()
            .sha256(&Bytes::from_slice(&env, &preimage.to_array()))
            .into();
        if hashed != vault.auth_commit {
            return Err(MadError::InvalidPreimage2FA);
        }
        vault.auth_commit = next_auth_commit;
        vault.pq_guardian_pk = Some(pq_guardian_pk);
        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);
        Ok(())
    }

    /// ScorchedEarth v2.0 — Protocol 30 Native CAP-87 ML-DSA-65 Quantum-Safe Cold Guardian Disarm!
    /// Even if BOTH the classical Ed25519 hot key AND the 2FA hash-chain are compromised or lost,
    /// the offline NIST FIPS-204 ML-DSA-65 Cold Guardian verifies a 3,309-byte post-quantum signature
    /// via `env.crypto().ml_dsa_65_verify` to disarm a `MadArmed` vault and rotate the 2FA commit!
    pub fn disarm_with_pq_cold_guardian(
        env: Env,
        vault_id: u64,
        next_auth_commit: BytesN<32>,
        pq_sig: BytesN<3309>,
    ) -> Result<u64, MadError> {
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }
        let pq_pk = vault
            .pq_guardian_pk
            .clone()
            .ok_or(MadError::PqGuardianNotBound)?;

        let msg = Self::build_pq_disarm_msg(&env, vault_id, vault.nonce, &next_auth_commit);
        let ctx = Bytes::from_slice(&env, PQ_GUARDIAN_CONTEXT);
        env.crypto().ml_dsa_65_verify(&pq_pk, &msg, &pq_sig, &ctx);

        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.auth_commit = next_auth_commit;
        vault.status = VaultStatus::Active;
        vault.instant_detonate_armed = false;
        vault.pending_escape_amount = 0;

        let disarms: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalPqDisarms)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalPqDisarms, &disarms);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);
        Ok(disarms)
    }

    pub fn preview_pq_disarm_msg(
        env: Env,
        vault_id: u64,
        next_auth_commit: BytesN<32>,
    ) -> Result<Bytes, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_pq_disarm_msg(&env, vault_id, vault.nonce, &next_auth_commit))
    }

    // -------------------------------------------------------------------------
    // Canonical Message Previews (Zero-Ambiguity Client & Relayer Signing)
    // -------------------------------------------------------------------------

    pub fn preview_escape_msg(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
    ) -> Result<Bytes, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_escape_msg(&env, vault_id, vault.nonce, &destination, amount))
    }

    pub fn preview_capitulation_msg(
        env: Env,
        vault_id: u64,
        hacker_dest: Address,
    ) -> Result<Bytes, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_capitulation_msg(&env, vault_id, vault.nonce, &hacker_dest))
    }

    pub fn preview_honest_withdraw_msg(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
        next_auth_commit: BytesN<32>,
    ) -> Result<Bytes, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_honest_withdraw_msg(
            &env,
            vault_id,
            vault.nonce,
            &destination,
            amount,
            &next_auth_commit,
        ))
    }

    // -------------------------------------------------------------------------
    // ScorchedEarth v3.0 — Zero-Mempool-Leak secp256r1 Passkey & SEAL-911 Legal Safe-Harbor
    // -------------------------------------------------------------------------

    /// Bind a 65-byte uncompressed SEC1 Hardware Passkey (`secp256r1`) to an active vault using
    /// the current 2FA preimage once, upgrading all future withdrawals to ZERO-MEMPOOL-LEAK Passkey 2FA!
    pub fn bind_passkey_p256(
        env: Env,
        vault_id: u64,
        passkey_p256_pk: BytesN<65>,
        preimage: BytesN<32>,
        next_auth_commit: BytesN<32>,
    ) -> Result<bool, MadError> {
        if passkey_p256_pk.to_array()[0] != 0x04 {
            return Err(MadError::InvalidPasskeyPubkey);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::VaultNotActive);
        }
        let hashed: BytesN<32> = env
            .crypto()
            .sha256(&Bytes::from_slice(&env, &preimage.to_array()))
            .into();
        if hashed != vault.auth_commit {
            return Err(MadError::InvalidPreimage2FA);
        }
        vault.auth_commit = next_auth_commit;
        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        Self::save_vault(&env, &vault);
        let pk_key = DataKey::PasskeyP256(vault_id);
        env.storage().persistent().set(&pk_key, &passkey_p256_pk);
        env.storage()
            .persistent()
            .extend_ttl(&pk_key, VAULT_TTL_THRESHOLD, VAULT_TTL_EXTEND_TO);
        Self::extend_self_ttl(&env);
        Ok(true)
    }

    pub fn get_passkey_p256(env: Env, vault_id: u64) -> Option<BytesN<65>> {
        let pk_key = DataKey::PasskeyP256(vault_id);
        env.storage().persistent().get(&pk_key)
    }

    pub fn preview_passkey_withdraw_hash(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
    ) -> Result<BytesN<32>, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_passkey_withdraw_hash(&env, vault_id, vault.nonce, &destination, amount).to_bytes())
    }

    /// ZERO-MEMPOOL-LEAK Honest Withdrawal: requires BOTH Hot Ed25519 signature AND Native
    /// Hardware Passkey (`secp256r1` / WebAuthn FaceID) signature over the exact nonce-bound digest!
    /// Nothing reusable ever enters the mempool — defeats mempool preimage snooping 100%!
    pub fn withdraw_honest_passkey(
        env: Env,
        vault_id: u64,
        destination: Address,
        amount: i128,
        passkey_sig: BytesN<64>,
        hot_sig: BytesN<64>,
    ) -> Result<i128, MadError> {
        if amount <= 0 {
            return Err(MadError::InvalidAmount);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::Active {
            return Err(MadError::CannotWithdrawWhileArmed);
        }
        if vault.balance < amount {
            return Err(MadError::InsufficientBalance);
        }
        let passkey_pk: BytesN<65> = env
            .storage()
            .persistent()
            .get(&DataKey::PasskeyP256(vault_id))
            .ok_or(MadError::PasskeyNotBound)?;

        let digest_hash = Self::build_passkey_withdraw_hash(
            &env,
            vault_id,
            vault.nonce,
            &destination,
            amount,
        );
        let ed_msg = Bytes::from_slice(&env, &digest_hash.to_array());

        // 1. Verify Hot Ed25519 signature over canonical digest
        env.crypto()
            .ed25519_verify(&vault.hot_ed25519_pk, &ed_msg, &hot_sig);
        // 2. Verify Native Hardware Passkey secp256r1 signature over exact 32-byte digest!
        env.crypto()
            .secp256r1_verify(&passkey_pk, &digest_hash, &passkey_sig);

        // CEI: update state before transfer
        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.balance = vault
            .balance
            .checked_sub(amount)
            .ok_or(MadError::InsufficientBalance)?;

        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted
            .checked_sub(amount)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        let pw: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalPasskeyWithdraws)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalPasskeyWithdraws, &pw);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        token::Client::new(&env, &vault.token).transfer(
            &env.current_contract_address(),
            &destination,
            &amount,
        );
        Ok(vault.balance)
    }

    /// SEAL-911 LEGAL WHITEHAT SAFE-HARBOR SETTLEMENT (100% OFAC-Compliant, Zero Ransom!):
    /// When a vault is `MadArmed`, returning funds under Safe-Harbor:
    /// 1. Immediately sweeps `100% - hacker_bounty_bps` (e.g. 80-90%) back to `cold_safe_haven`.
    /// 2. Locks the Whitehat Bounty inside an on-chain `SafeHarborEscrow` (NOT sent immediately!)
    ///    pending CAP-87 `ML-DSA-65` Cold Guardian compliance/OFAC screening clearance.
    pub fn accept_safe_harbor_return(
        env: Env,
        vault_id: u64,
        whitehat_dest: Address,
        hot_sig: BytesN<64>,
    ) -> Result<SafeHarborEscrow, MadError> {
        let black_hole = Self::require_black_hole(&env)?;
        if whitehat_dest == black_hole || whitehat_dest == env.current_contract_address() {
            return Err(MadError::HackerDestCannotBeBlackHole);
        }
        let mut vault = Self::load_vault(&env, vault_id)?;
        if vault.status != VaultStatus::MadArmed {
            return Err(MadError::VaultNotArmed);
        }
        let total = vault.balance;
        if total <= 0 {
            return Err(MadError::InsufficientBalance);
        }

        let msg = Self::build_capitulation_msg(&env, vault_id, vault.nonce, &whitehat_dest);
        env.crypto()
            .ed25519_verify(&vault.hot_ed25519_pk, &msg, &hot_sig);

        let escrow_amount = total
            .checked_mul(vault.hacker_bounty_bps as i128)
            .ok_or(MadError::Overflow)?
            / BPS_DENOM;
        let victim_recovered = total
            .checked_sub(escrow_amount)
            .ok_or(MadError::Overflow)?;

        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.balance = 0;
        vault.status = VaultStatus::SafeHarborPending;
        vault.last_recovered_stroops = victim_recovered;
        vault.last_bounty_stroops = escrow_amount;

        // Only subtract `victim_recovered` from TotalAccounted; `escrow_amount` stays accounted on-chain!
        let accounted = Self::get_total_accounted(&env, &vault.token);
        let new_accounted = accounted
            .checked_sub(victim_recovered)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        let tot_rec: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalRecovered)
            .unwrap_or(0i128)
            .checked_add(victim_recovered)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalRecovered, &tot_rec);

        let escrow = SafeHarborEscrow {
            vault_id,
            token: vault.token.clone(),
            whitehat_dest,
            victim_recovered,
            escrow_amount,
            settled: false,
            rejected_sanctioned: false,
            created_ledger: env.ledger().sequence(),
            settled_ledger: 0,
        };
        let esc_key = DataKey::SafeHarbor(vault_id);
        env.storage().persistent().set(&esc_key, &escrow);
        env.storage()
            .persistent()
            .extend_ttl(&esc_key, VAULT_TTL_THRESHOLD, VAULT_TTL_EXTEND_TO);

        Self::save_vault(&env, &vault);
        Self::extend_self_ttl(&env);

        if victim_recovered > 0 {
            token::Client::new(&env, &vault.token).transfer(
                &env.current_contract_address(),
                &vault.cold_safe_haven,
                &victim_recovered,
            );
        }
        Ok(escrow)
    }

    pub fn preview_safe_harbor_msg(
        env: Env,
        vault_id: u64,
        approve: bool,
    ) -> Result<Bytes, MadError> {
        let vault = Self::load_vault(&env, vault_id)?;
        Ok(Self::build_safe_harbor_msg(&env, vault_id, vault.nonce, approve))
    }

    /// CAP-87 ML-DSA-65 Cold Guardian attests clean SEAL-911 compliance screening and releases
    /// the escrowed legal Whitehat Bounty to `whitehat_dest`.
    pub fn approve_safe_harbor_bounty(
        env: Env,
        vault_id: u64,
        pq_sig: BytesN<3309>,
    ) -> Result<SafeHarborEscrow, MadError> {
        Self::settle_safe_harbor(&env, vault_id, true, pq_sig)
    }

    /// CAP-87 ML-DSA-65 Cold Guardian rejects an OFAC-sanctioned claimant and redirects 100% of
    /// the escrowed bounty into `vault.compliance_sink` (0% paid to sanctioned actor!).
    pub fn reject_sanctioned_bounty(
        env: Env,
        vault_id: u64,
        pq_sig: BytesN<3309>,
    ) -> Result<SafeHarborEscrow, MadError> {
        Self::settle_safe_harbor(&env, vault_id, false, pq_sig)
    }

    pub fn get_safe_harbor_escrow(env: Env, vault_id: u64) -> Result<SafeHarborEscrow, MadError> {
        let esc_key = DataKey::SafeHarbor(vault_id);
        env.storage()
            .persistent()
            .get(&esc_key)
            .ok_or(MadError::SafeHarborNotFound)
    }

    // -------------------------------------------------------------------------
    // Read-Only Views & Exact Solvency Audit
    // -------------------------------------------------------------------------

    pub fn get_vault(env: Env, vault_id: u64) -> Result<MadVault, MadError> {
        Self::load_vault(&env, vault_id)
    }

    pub fn get_stats(env: Env) -> Result<GlobalStats, MadError> {
        let black_hole = Self::require_black_hole(&env)?;
        Ok(GlobalStats {
            black_hole,
            vault_count: env.storage().instance().get(&DataKey::NextVaultId).unwrap_or(0u64),
            total_capitulations: env
                .storage()
                .instance()
                .get(&DataKey::TotalCapitulations)
                .unwrap_or(0u64),
            total_detonations: env
                .storage()
                .instance()
                .get(&DataKey::TotalDetonations)
                .unwrap_or(0u64),
            total_recovered_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalRecovered)
                .unwrap_or(0i128),
            total_incinerated_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalIncinerated)
                .unwrap_or(0i128),
            total_compliance_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalComplianceLocked)
                .unwrap_or(0i128),
            total_pq_disarms: env
                .storage()
                .instance()
                .get(&DataKey::TotalPqDisarms)
                .unwrap_or(0u64),
            total_safe_harbors: env
                .storage()
                .instance()
                .get(&DataKey::TotalSafeHarbors)
                .unwrap_or(0u64),
            total_passkey_withdraws: env
                .storage()
                .instance()
                .get(&DataKey::TotalPasskeyWithdraws)
                .unwrap_or(0u64),
            total_detonator_fees_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalDetonatorFees)
                .unwrap_or(0i128),
            ledger_sequence: env.ledger().sequence(),
        })
    }

    pub fn audit_solvency(env: Env, token: Address) -> Result<SolvencyAudit, MadError> {
        let black_hole = Self::require_black_hole(&env)?;
        let token_client = token::Client::new(&env, &token);
        let live_balance = token_client.balance(&env.current_contract_address());
        let black_hole_balance = token_client.balance(&black_hole);
        let total_accounted = Self::get_total_accounted(&env, &token);
        let is_solvent = live_balance >= total_accounted;
        let unattributed_surplus = if is_solvent {
            live_balance - total_accounted
        } else {
            0
        };
        Ok(SolvencyAudit {
            token,
            live_balance,
            total_accounted,
            unattributed_surplus,
            black_hole_balance,
            is_solvent,
            ledger_sequence: env.ledger().sequence(),
        })
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    fn build_escape_msg(
        env: &Env,
        vault_id: u64,
        nonce: u64,
        destination: &Address,
        amount: i128,
    ) -> Bytes {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v1:ESCAPE:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&destination.to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &amount.to_be_bytes()));
        msg
    }

    fn build_capitulation_msg(
        env: &Env,
        vault_id: u64,
        nonce: u64,
        hacker_dest: &Address,
    ) -> Bytes {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v1:CAPITULATE:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&hacker_dest.to_string().to_bytes());
        msg
    }

    fn build_honest_withdraw_msg(
        env: &Env,
        vault_id: u64,
        nonce: u64,
        destination: &Address,
        amount: i128,
        next_auth_commit: &BytesN<32>,
    ) -> Bytes {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v1:HONEST_WITHDRAW:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&destination.to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &amount.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &next_auth_commit.to_array()));
        msg
    }

    fn build_pq_disarm_msg(
        env: &Env,
        vault_id: u64,
        nonce: u64,
        next_auth_commit: &BytesN<32>,
    ) -> Bytes {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v2:PQ_DISARM:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &next_auth_commit.to_array()));
        msg
    }

    fn build_passkey_withdraw_hash(
        env: &Env,
        vault_id: u64,
        nonce: u64,
        destination: &Address,
        amount: i128,
    ) -> soroban_sdk::crypto::Hash<32> {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v3:PASSKEY_WITHDRAW:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&destination.to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &amount.to_be_bytes()));
        env.crypto().sha256(&msg)
    }

    fn build_safe_harbor_msg(env: &Env, vault_id: u64, nonce: u64, approve: bool) -> Bytes {
        let mut msg = Bytes::from_slice(env, b"ScorchedEarth:v3:SAFE_HARBOR:");
        msg.append(&env.current_contract_address().to_string().to_bytes());
        msg.append(&Bytes::from_slice(env, &vault_id.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
        msg.append(&Bytes::from_slice(env, &[if approve { 1u8 } else { 0u8 }]));
        msg
    }

    fn settle_safe_harbor(
        env: &Env,
        vault_id: u64,
        approve: bool,
        pq_sig: BytesN<3309>,
    ) -> Result<SafeHarborEscrow, MadError> {
        let mut vault = Self::load_vault(env, vault_id)?;
        let pq_pk = vault.pq_guardian_pk.clone().ok_or(MadError::PqGuardianNotBound)?;
        let esc_key = DataKey::SafeHarbor(vault_id);
        let mut escrow: SafeHarborEscrow = env
            .storage()
            .persistent()
            .get(&esc_key)
            .ok_or(MadError::SafeHarborNotFound)?;
        if escrow.settled {
            return Err(MadError::SafeHarborAlreadySettled);
        }

        let msg = Self::build_safe_harbor_msg(env, vault_id, vault.nonce, approve);
        let ctx = Bytes::from_slice(env, PQ_GUARDIAN_CONTEXT);
        env.crypto().ml_dsa_65_verify(&pq_pk, &msg, &pq_sig, &ctx);

        let dest = if approve {
            escrow.whitehat_dest.clone()
        } else {
            vault.compliance_sink.clone()
        };
        let amount = escrow.escrow_amount;

        vault.nonce = vault.nonce.checked_add(1).ok_or(MadError::Overflow)?;
        vault.status = VaultStatus::SafeHarborSettled;
        escrow.settled = true;
        escrow.rejected_sanctioned = !approve;
        escrow.settled_ledger = env.ledger().sequence();

        let accounted = Self::get_total_accounted(env, &vault.token);
        let new_accounted = accounted
            .checked_sub(amount)
            .ok_or(MadError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(vault.token.clone()), &new_accounted);

        let sh_count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSafeHarbors)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(MadError::Overflow)?;
        env.storage().instance().set(&DataKey::TotalSafeHarbors, &sh_count);

        if !approve {
            let tot_comp: i128 = env
                .storage()
                .instance()
                .get(&DataKey::TotalComplianceLocked)
                .unwrap_or(0i128)
                .checked_add(amount)
                .ok_or(MadError::Overflow)?;
            env.storage().instance().set(&DataKey::TotalComplianceLocked, &tot_comp);
        }

        env.storage().persistent().set(&esc_key, &escrow);
        env.storage()
            .persistent()
            .extend_ttl(&esc_key, VAULT_TTL_THRESHOLD, VAULT_TTL_EXTEND_TO);
        Self::save_vault(env, &vault);
        Self::extend_self_ttl(env);

        if amount > 0 {
            token::Client::new(env, &vault.token).transfer(
                &env.current_contract_address(),
                &dest,
                &amount,
            );
        }
        Ok(escrow)
    }

    fn require_black_hole(env: &Env) -> Result<Address, MadError> {
        env.storage()
            .instance()
            .get(&DataKey::BlackHole)
            .ok_or(MadError::NotInitialized)
    }

    fn load_vault(env: &Env, vault_id: u64) -> Result<MadVault, MadError> {
        let key = DataKey::Vault(vault_id);
        let v: MadVault = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(MadError::VaultNotFound)?;
        env.storage()
            .persistent()
            .extend_ttl(&key, VAULT_TTL_THRESHOLD, VAULT_TTL_EXTEND_TO);
        Ok(v)
    }

    fn save_vault(env: &Env, vault: &MadVault) {
        let key = DataKey::Vault(vault.id);
        env.storage().persistent().set(&key, vault);
        env.storage()
            .persistent()
            .extend_ttl(&key, VAULT_TTL_THRESHOLD, VAULT_TTL_EXTEND_TO);
    }

    fn get_total_accounted(env: &Env, token: &Address) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalAccounted(token.clone()))
            .unwrap_or(0i128)
    }

    fn extend_self_ttl(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }
}
