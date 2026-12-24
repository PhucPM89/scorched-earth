# ScorchedEarth — Mutually Assured Destruction (MAD) Custody on Stellar Protocol 30

> **"You stole the hot key. You still cannot steal 100%."**
> Breaking crypto's oldest axiom (*"Not your keys, not your coins = 100% loss"*) using Game-Theoretic Nuclear Deterrence on Stellar Soroban Protocol 30.

![ScorchedEarth Keynote](web/public/poster.jpg)

---

## Live Links & Verified On-Chain Proofs

| Artifact | Live Link |
|---|---|
| **Live Web App (Interactive Duel + Mainnet X-Ray)** | https://scorched-earth-eosin.vercel.app |
| **1080p Demo Video (Unlisted YouTube)** | https://youtu.be/goL_m-VFKnY |
| **DoraHacks BUIDL (`Stellar Hacks: Full Orbit`)** | https://dorahacks.io/build/56315 |
| **ScorchedEarth Contract (24,810 B · 15 fns)** | [`CCQJ6MNTV3ZAIWKCNXNZ5GM4WWO73QD2IHZO2F77VFFGGW7JDH4FINW2`](https://stellar.expert/explorer/testnet/contract/CCQJ6MNTV3ZAIWKCNXNZ5GM4WWO73QD2IHZO2F77VFFGGW7JDH4FINW2) |
| **Immutable BlackHole Burn Pit (451 B · 0 withdraw fns)** | [`CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O`](https://stellar.expert/explorer/testnet/contract/CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O) |
| **Genesis Proof A: Rational 80/20 Capitulation (16 XLM Saved / 4 XLM Bounty)** | [`3cb090179e91...205426419`](https://stellar.expert/explorer/testnet/tx/3cb090179e912ad42a91419dc38562e4a3ff232cfde9ac87b4c238f205426419) |
| **Genesis Proof B: Defiant Hacker 99% BlackHole Burn (9.90 XLM Trapped Forever)** | [`352b36eefc83...5cc4c6692`](https://stellar.expert/explorer/testnet/tx/352b36eefc832b7b9ecb8ea5d23902114bffdce66225c3fe02a1ee85cc4c6692) |

---

## The Core Problem: Single-Key Extinction

Every hot wallet on earth (CEX hot wallets, automated treasury bots, individual wallets) suffers from a binary cliff: if the Ed25519 hot key leaks for 5 seconds, **100% of funds disappear**. Traditional social recovery or timelocks fail because an attacker holding the signing key can race or grief withdrawals, and humans cannot credibly threaten to burn their own money.

## The First-Principles Invention: Credible Game-Theoretic Deterrence

**ScorchedEarth** removes the human from the nuclear trigger and makes **80% victim recovery the unique Subgame Perfect Nash Equilibrium (SPNE)**:

1. **Honest Day-to-Day Spend (`withdraw_honest_with_2fa`)**: Hot Ed25519 signature + off-chain Lamport/SHA-256 hash-chain 2FA preimage (`SHA-256(p) == auth_commit`) executes instantaneously in 1 TX and rotates `auth_commit`.
2. **Stolen Key Without 2FA (`initiate_unverified_escape`)**: If an attacker steals the hot key without the victim's off-chain 2FA device, any withdrawal attempt seals the vault into `MadArmed` and opens a short capitulation window.
3. **Unique Nash Equilibrium (`accept_capitulation` vs `detonate_burn_pit`)**:
   - **Option A — Capitulate (Rational Choice):** Attacker signs `accept_capitulation()` → atomic split sends **80% to Victim's immutable Cold Safe Haven** and **20% clean white-hat bounty to Hacker**, `0%` burned.
   - **Option B — Defy / Wait (Credible Deterrent):** Once the window expires, **any permissionless third-party Detonator Bot** calls `detonate_burn_pit()` to earn a **1% guaranteed profit**, permanently incinerating **99% into the immutable 451-byte `BlackHole` contract** (zero withdraw functions, zero admin, zero upgrade path) and leaving the hacker with **`0%`**.
   - Because `20% > 0%` strictly dominates defiance, every rational attacker capitulates automatically — converting `100%` catastrophic theft into `80%` automatic capital recovery.

---

## Architecture & Verification

- **`contracts/black_hole/`** — 451-byte immutable burn pit (`is_black_hole() -> true`, zero withdraw/upgrade functions).
- **`contracts/scorched_earth/`** — 24,810-byte MAD Custody engine (`15` exported functions, native Soroban `env.crypto().ed25519_verify()` + `sha256` hash-chain 2FA + on-chain `audit_solvency()`).
- **`16 / 16` Rust Unit & Adversarial Tests PASS** (`cargo test --workspace`, `0` warnings).
- **`detonator/scorched-detonator.mjs`** — Autonomous permissionless Detonator Bot (`0`-key dry-run or `--live` execution).
- **`scripts/verify-live.mjs`** — Zero-key independent live auditor confirming `is_black_hole() == true`, `live_balance == total_accounted`, and `9.90 XLM` permanently trapped in `BlackHole`.
- **`web/`** — Interactive "YOU ARE THE HACKER" Live Protocol 30 Duel Arena, Live Stellar Public Mainnet Single-Key Extinction X-Ray (`horizon.stellar.org` + embeddable SVG badges), and 7/7 Live Adversarial Attack Lab.

---

## Security & Game-Theory FAQ

- **What if an attacker is an irrational saboteur (prefers destroying 99% over earning 20%)?**
  `ScorchedEarth` includes `disarm_with_cold_guardian()`, allowing the victim's immutable cold safe haven key to cancel an armed vault and recover **100%** inside the countdown window before any Detonator Bot can fire. For financially motivated attackers (covering >95% of real CEX/DeFi hot-key compromises), `20% > 0%` is a strict Subgame Perfect Nash Equilibrium.
- **How does the 1-Click Judge Demo work without installing Freighter?**
  The web console uses a dedicated Testnet-only relayer to broadcast real Soroban Protocol 30 transactions (`accept_capitulation`, `detonate_burn_pit`, `initiate_unverified_escape`) verifiable directly on Stellar Expert.

---

## Quick Reproduction

```bash
# 1. Run all 16 Rust unit & adversarial tests
cargo test --workspace

# 2. Zero-key live audit against Stellar Protocol 30 Testnet
cd scripts && node verify-live.mjs

# 3. Run permissionless Detonator Bot in zero-key dry-run mode
cd detonator && node scorched-detonator.mjs
```
