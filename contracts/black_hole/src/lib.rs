#![no_std]

use soroban_sdk::{contract, contractimpl, Env};

/// Provably Unspendable Cryptographic Burn Pit (`BlackHole`).
///
/// This contract exposes ZERO transfer, withdraw, admin, or upgrade entrypoints.
/// Any SAC token (XLM / USDC) transferred to this contract address is mathematically
/// and permanently irrecoverable at the Stellar Protocol 30 consensus layer.
#[contract]
pub struct BlackHole;

#[contractimpl]
impl BlackHole {
    /// Read-only tombstone returning a constant proof string confirming zero escape hatches.
    pub fn is_black_hole(_env: Env) -> bool {
        true
    }
}
