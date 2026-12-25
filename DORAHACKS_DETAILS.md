# ScorchedEarth v2.0 — Institutional MAD Custody, Zero-Burn Compliance Sinks & CAP-87 Quantum Cold Guardians on Stellar Protocol 30

**Live Production App:** https://scorched-earth-eosin.vercel.app  
**Demo Video:** https://youtu.be/goL_m-VFKnY  
**GitHub Repository:** https://github.com/PhucPM89/scorched-earth  
**Live Protocol 30 Contracts:**
- `ScorchedEarth v2.0` (`30,396 B` WASM · 19 fns): `CAKMMB7MIBEPKZEK5CB4QDFITDPAMBTUGFYAQ3EH6OFMSA5ZWN47APDE`
- `MadSmartAccount v2.0` (`11,770 B` WASM · `CustomAccountInterface::__check_auth`): `CDVL3ZV6EB2E7YKLKWSDN2CWEQHLK4G5KDJF65YEMQXQQDIB37XMFAWV`
- `BlackHole` (`451 B` WASM · 0 withdraw fns): `CBR2UIBSGVOYU5RXOLELPPASJVGDAT7RTAZEYXZWIP424BO5ZQOZUY7F`

## Problem Statement
Hot wallets suffer binary single-key extinction: one leaked Ed25519 key drains 100% of funds. Meanwhile, pure burn-based Mutually Assured Destruction (MAD) cannot be adopted by regulated institutions holding USDC or RWA treasuries because CFOs cannot burn 99% of customer assets.

## Architecture & First-Principles Breakthrough (ScorchedEarth v2.0)
1. **Zero-Burn Institutional Compliance Sink Mode (`SinkMode::TimelockedInsuranceSink`):** Preserves the exact `20% > 0%` Subgame-Perfect Nash Equilibrium with **0% burned** — if an attacker defies capitulation, permissionless detonator bots earn `1%` to sweep `99%` into a time-locked institutional insurance sink (hacker still receives strictly `0%`!). Also supports classic `451 B` `BlackHole` incineration and arbitrary multi-asset SEP-41 tokens.
2. **Protocol 30 Native `CAP-87` NIST FIPS-204 ML-DSA-65 Cold Guardian:** Verifies real 3,309-byte post-quantum signatures natively via `env.crypto().ml_dsa_65_verify` to disarm armed vaults and rotate 2FA hash-chains even if classical keys are compromised.
3. **Native Soroban `MadSmartAccount` (`CustomAccountInterface::__check_auth`):** Enforces `HotWith2FA` fast-path DeFi authorization, emergency compromise freeze, and `CAP-87` ML-DSA-65 recovery at the Soroban account abstraction layer.

## Verified Live Protocol 30 Testnet Proofs
- **Rational 80/20 Capitulation (Ledger `#6432449`):** `https://stellar.expert/explorer/testnet/tx/eb89368a6ae79c36a3fe02e4bb52c4cfe065021c8b90ee2c3813a941708c2e0f`
- **Classic 99% BlackHole Burn (Ledger `#6432453`):** `https://stellar.expert/explorer/testnet/tx/4c4cc17883b21a8ef40f0f8acc794cf116fafbf2020bf2badea02786e1eddfad`
- **Zero-Burn Institutional Compliance Sink Lock (Ledger `#6432461`):** `https://stellar.expert/explorer/testnet/tx/632e37fa93dd8a2b5ad8920b3dd7a2f3cce6e5a45cb0fc13f52987c6a3969ea5`
- **Live `CAP-87` ML-DSA-65 Cold Guardian Vault Disarm (Ledger `#6432464`):** `https://stellar.expert/explorer/testnet/tx/408998b7f4355472d6d99d2237e6cc099e218683b7cc2b0f821028779aacb1af`
- **Live `MadSmartAccount::__check_auth` CAP-87 Disarm (Ledger `#6432466`):** `https://stellar.expert/explorer/testnet/tx/00003d6a52dfdf4bf154ca1b5c98eb8a8b47c5f93057b45015534080a0cf495d`

## Verification Suite
- `cargo test --workspace` -> **23/23 PASS** across 3 crates (`0` warnings)
- `node scripts/verify-live.mjs` -> **100% PASS** (`0` stroops solvency drift)
- Live Web App (`https://scorched-earth-eosin.vercel.app`) -> Interactive Hacker Duel, Mainnet CEX X-Ray, **9/9 Live On-Chain Attack Lab**, and Solvency Auditor
