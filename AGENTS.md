# ScorchedEarth v3.0 — Engineering & Verification Guide

This repository contains **ScorchedEarth v3.0**, a Stellar Protocol 30 (Soroban SDK `30.1.0`) Mutually Assured Destruction (MAD) smart-custody suite consisting of three Soroban contracts:
1. **`contracts/scorched_earth/`** — MAD Custody Vaults supporting:
   - Rational `80/20` Capitulation SPNE (`accept_capitulation`)
   - Classic `99%` BlackHole Incineration (`SinkMode::BlackHole`)
   - **Zero-Burn Institutional Compliance Sink Mode (`SinkMode::TimelockedInsuranceSink`)** — preserves `20% > 0%` SPNE with `0%` burned for regulated treasuries across any SEP-41 token
   - **Protocol 30 Native `CAP-87` ML-DSA-65 Quantum-Safe Cold Guardian Disarm** (`env.crypto().ml_dsa_65_verify`)
2. **`contracts/mad_account/`** — Native Soroban `CustomAccountInterface` (`__check_auth`) Smart Account enforcing `HotWith2FA` instant DeFi execution, emergency hot-key compromise freeze, and `CAP-87` ML-DSA-65 Cold Guardian override/disarm.
3. **`contracts/black_hole/`** — Immutable `451 B` zero-withdraw burn pit contract (`is_black_hole() == true`).

## Quick Verification Commands

### 1. Run all 31 Rust contract & adversarial tests across all 3 workspace crates
```bash
cargo test --workspace
```

### 2. Build all 3 optimized Protocol 30 Soroban WASM contracts
Requires `stellar-cli >= 30.0.0` and `wasm32v1-none` Rust target:
```bash
stellar contract build
```

### 3. Run zero-key independent live Testnet audit
Verifies BlackHole balance, Zero-Burn Compliance Sink lock, CAP-87 ML-DSA-65 disarm count, `MadSmartAccount::__check_auth` state (with atomic one-time 2FA rotation), and `0`-stroop solvency drift without private keys:
```bash
cd scripts && npm install && cd ..
node scripts/verify-live.mjs
```

### 4. Build and run the Next.js web application
```bash
cd web
npm install
npm run build
npm run dev
```

## Notes
- `.secrets.local.json` is gitignored; `scripts/deploy-live.mjs` auto-generates and Friendbot-funds fresh Testnet accounts if absent.
- All deployed Protocol 30 contract IDs and live proof TX hashes are recorded in `deployments/testnet.json` and `web/src/lib/deployment.ts`.

- v5.0 `ScorchedDuressVault` (`contracts/duress_vault`): `CB6PYBGE3ICPCPT2IVMZHTJXAKH4D25VQDHLQXGJAUGEEDQP4FIEJE6N` (Silent Duress 5% decoy TX `cd78833f...`, CAP-87 95% rescue TX `d6d1603f...`, Reverse-Dutch 14% settlement TX `0880af2d...`).
- **Verified v5.0 Totals**: 33/33 Rust tests PASS (`28` `scorched_earth` + `3` `mad_account` + `2` `duress_vault`) | 13/13 Live Attack Lab PASS | 0 stroops solvency drift | Demo Video: https://youtu.be/bYp4MbqwtoE
