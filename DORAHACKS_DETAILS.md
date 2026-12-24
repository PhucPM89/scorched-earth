# ScorchedEarth — DoraHacks Submission Pack (Stellar Hacks: Full Orbit)

## BUIDL Name
ScorchedEarth

## Vision / Tagline (<= 256 chars)
Mutually Assured Destruction (MAD) crypto custody on Stellar Protocol 30: stolen hot keys without 2FA arm a credible 99% BlackHole burn pit triggered by paid Detonator Bots — forcing rational hackers into an 80% Victim / 20% White-Hat Nash Equilibrium.

## Category / Track
DeFi / Security / Custody / Protocol 30 Soroban

## Live Demo URL
https://scorched-earth-eosin.vercel.app

## GitHub Repository
https://github.com/PhucPM89/scorched-earth

## Demo Video (Unlisted YouTube)
https://youtu.be/goL_m-VFKnY

## Project Description (Markdown)
### The Axiom We Broke: "Not Your Keys = 100% Loss"
Every hot wallet in crypto — from exchange hot wallets holding tens of millions of XLM to automated treasury wallets — faces an all-or-nothing cliff: if the Ed25519 hot key leaks for 5 seconds, **100% of funds are drained permanently**.

### The Invention: Game-Theoretic Nuclear Deterrence on Stellar Protocol 30
**ScorchedEarth** introduces **Mutually Assured Destruction (MAD) Custody** — a two-contract Soroban architecture where the unique Subgame Perfect Nash Equilibrium (SPNE) recovers **80% of stolen funds automatically**:

1. **Honest 1-TX Spend (`withdraw_honest_with_2fa`)**: Day-to-day operations use the Ed25519 hot key plus an off-chain Lamport/SHA-256 hash-chain 2FA preimage (`SHA-256(p) == auth_commit`). Zero UX friction, commitment rotates on every spend.
2. **Stolen Key Interception (`initiate_unverified_escape`)**: If an attacker steals the hot key without the victim's off-chain 2FA preimage, attempting to escape seals the vault into `MadArmed` and starts a short capitulation countdown.
3. **Why the Threat Is 100% Credible (No Human Bluffing)**: Once the window expires, **any anonymous third-party Detonator Bot** can call `detonate_burn_pit()` to collect a guaranteed **1% XLM bounty**, physically transferring **99% into our immutable 451-byte `BlackHole` contract** (`CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O` — zero withdraw functions, zero admin, zero upgrade path) and leaving the hacker with **`0%`**.
4. **Unique Nash Equilibrium (`accept_capitulation`)**: Facing guaranteed `0%` from greedy Detonator Bots, every rational hacker strictly prefers `accept_capitulation()` (`20% > 0%`): **80% returns atomically to the Victim's immutable Cold Safe Haven**, **20% pays cleanly to the Hacker**, and **`0%` is burned**.

### Live Verifiable Proofs on Stellar Protocol 30 Testnet & Public Mainnet
- **Live Web App (Interactive Duel + Mainnet X-Ray):** https://scorched-earth-eosin.vercel.app
- **1080p Demo Video (Unlisted YouTube):** https://youtu.be/goL_m-VFKnY
- **Source Code (MIT · 16/16 Rust Tests):** https://github.com/PhucPM89/scorched-earth
- **ScorchedEarth Contract (`24,810 B`, 15 exported fns):** `CCQJ6MNTV3ZAIWKCNXNZ5GM4WWO73QD2IHZO2F77VFFGGW7JDH4FINW2`
- **Immutable BlackHole Burn Pit (`451 B`, 0 withdraw fns):** `CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O` (`9.90 XLM` permanently trapped live on-chain)
- **Live Proof A — 80/20 Capitulation TX:** `3cb090179e912ad42a91419dc38562e4a3ff232cfde9ac87b4c238f205426419` (16.00 XLM recovered to Victim / 4.00 XLM white-hat payout)
- **Live Proof B — 99% BlackHole Burn TX:** `352b36eefc832b7b9ecb8ea5d23902114bffdce66225c3fe02a1ee85cc4c6692` (9.90 XLM incinerated forever / 0.10 XLM Detonator Bot reward / 0.00 XLM to Hacker)
- **Live Solvency Audit:** `100% SOLVENT` (`25.00 XLM` locked · `0` stroops drift · `20.00 XLM` cumulative capital saved · `9.90 XLM` incinerated forever)
- **Interactive Judge Duel Arena:** Judges can spawn fresh live 5 XLM Testnet MAD vaults and play **BOTH endings live on Stellar Protocol 30** with verifiable Stellar Expert TX hashes.
- **Live Stellar Mainnet Single-Key Extinction X-Ray:** Real-time `horizon.stellar.org` scanner inspecting Binance, Coinbase, Kraken & SDF Mainnet wallets with embeddable live SVG Risk Badges (`/api/badge/[address]`).
- **7/7 Live On-Chain Attack Lab + 16/16 Rust Unit Tests (`0` warnings) + Autonomous Permissionless Detonator Bot (`scorched-detonator.mjs`).**

### Independent Zero-Key Verification (30 Seconds)
```bash
git clone https://github.com/PhucPM89/scorched-earth.git
cd scorched-earth
cargo test --workspace                  # 16/16 Rust unit & adversarial tests (0 warnings)
cd scripts && node verify-live.mjs      # Zero-key live Protocol 30 Testnet solvency audit
cd ../detonator && node scorched-detonator.mjs # Permissionless Detonator Bot dry-run
```
