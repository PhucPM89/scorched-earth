# ScorchedEarth v2.0 — Institutional MAD Custody, Zero-Burn Compliance Sinks & CAP-87 Quantum Cold Guardians on Stellar Protocol 30

**Live Production App:** https://scorched-earth-eosin.vercel.app  
**Demo Video:** https://youtu.be/goL_m-VFKnY  
**GitHub Repository:** https://github.com/PhucPM89/scorched-earth  
**Live Protocol 30 Contracts:**
- `ScorchedEarth v2.0` (`30,396 B` WASM · 19 fns): `CCMHP6I564PTP5BMIDBG7YWJX6US6EW6NKEMNJGKA2WSPLZVC7VVA657`
- `MadSmartAccount v2.0` (`12,237 B` WASM · `CustomAccountInterface::__check_auth` with atomic 1-time 2FA rotation): `CBCHNFU63P4VNNDBJF2CYSVZ66TPPGNZXGSVEPWQBTZHISXA7DMVLMI5`
- `BlackHole` (`451 B` WASM · 0 withdraw fns): `CBX4BU2B4HV2JTRQYOA2ZEFT63GJFSQT34VN43NWLMCWJJKN4OJ7ZILB`

## Problem Statement
Hot wallets suffer binary single-key extinction: one leaked Ed25519 key drains 100% of funds. Meanwhile, pure burn-based Mutually Assured Destruction (MAD) cannot be adopted by regulated institutions holding USDC or RWA treasuries because CFOs cannot burn 99% of customer assets.

## Architecture & First-Principles Breakthrough (ScorchedEarth v2.0)
1. **Zero-Burn Institutional Compliance Sink Mode (`SinkMode::TimelockedInsuranceSink`):** Preserves the exact `20% > 0%` Subgame-Perfect Nash Equilibrium with **0% burned** — if an attacker defies capitulation, permissionless detonator bots earn `1%` to sweep `99%` into a time-locked institutional insurance sink (hacker still receives strictly `0%`!).
2. **Protocol 30 Native `CAP-87` NIST FIPS-204 ML-DSA-65 Cold Guardian:** Verifies real 3,309-byte post-quantum signatures natively via `env.crypto().ml_dsa_65_verify` to disarm armed vaults and rotate 2FA hash-chains even if classical keys are compromised.
3. **Native Soroban `MadSmartAccount` (`CustomAccountInterface::__check_auth`):** Enforces `HotWith2FA` fast-path DeFi authorization with **atomic one-time preimage rotation inside `__check_auth`** (preventing replay from TX history), emergency compromise freeze, and `CAP-87` ML-DSA-65 recovery.

## Verified Live Protocol 30 Testnet Proofs
- **Rational 80/20 Capitulation (Ledger `#6432796`):** `https://stellar.expert/explorer/testnet/tx/8e6e0bff5ecc11bdc6d2314bb58792cb4140d85ed6f84983329ef264f7f11d44`
- **Classic 99% BlackHole Burn (Ledger `#6432800`):** `https://stellar.expert/explorer/testnet/tx/53374b53303014ffba911e5a95d9a7d6acf5ce7231c01b0b18dd36e826767060`
- **Zero-Burn Institutional Compliance Sink Lock (Ledger `#6432808`):** `https://stellar.expert/explorer/testnet/tx/ef64c3d52bbd2bdc153b37211fa7ee6f365f84da7db490ffb61a2d348c725ed1`
- **Live `CAP-87` ML-DSA-65 Cold Guardian Vault Disarm (Ledger `#6432811`):** `https://stellar.expert/explorer/testnet/tx/2c5061c4799e066b9ccc2b0bca238c7591e7e842fbd077c644325bb55ee3261a`
- **Live `MadSmartAccount::__check_auth` CAP-87 Disarm (Ledger `#6432813`):** `https://stellar.expert/explorer/testnet/tx/b37701c74533e53a8b2d5f01930f7ab8d0ffaf99d1537ec69dd57839d1ecb23a`

## Verification Suite
- `cargo test --workspace` -> **23/23 PASS** across 3 crates (`0` warnings)
- `cd scripts && npm install && cd .. && node scripts/verify-live.mjs` -> **100% PASS** (`0` stroops solvency drift)
- Live Web App (`https://scorched-earth-eosin.vercel.app`) -> Interactive Hacker Duel, Mainnet CEX X-Ray, **9/9 Live On-Chain Attack Lab**, and 3-Contract Solvency Auditor
