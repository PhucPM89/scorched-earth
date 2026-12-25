# ScorchedEarth v2.0 — Institutional MAD Custody, Zero-Burn Compliance Sinks & CAP-87 Quantum Cold Guardians on Stellar Protocol 30

**Live Production App:** [https://scorched-earth-eosin.vercel.app](https://scorched-earth-eosin.vercel.app)  
**Keynote Demo Video:** [https://youtu.be/goL_m-VFKnY](https://youtu.be/goL_m-VFKnY)  
**Live Protocol 30 Contracts:**
- **ScorchedEarth v2.0 (`30,396 B`, 19 fns):** [`CAKMMB7MIBEPKZEK5CB4QDFITDPAMBTUGFYAQ3EH6OFMSA5ZWN47APDE`](https://stellar.expert/explorer/testnet/contract/CAKMMB7MIBEPKZEK5CB4QDFITDPAMBTUGFYAQ3EH6OFMSA5ZWN47APDE)
- **MadSmartAccount v2.0 (`11,770 B`, `CustomAccountInterface::__check_auth`):** [`CDVL3ZV6EB2E7YKLKWSDN2CWEQHLK4G5KDJF65YEMQXQQDIB37XMFAWV`](https://stellar.expert/explorer/testnet/contract/CDVL3ZV6EB2E7YKLKWSDN2CWEQHLK4G5KDJF65YEMQXQQDIB37XMFAWV)
- **BlackHole Burn Pit (`451 B`, 0 withdraw fns):** [`CBR2UIBSGVOYU5RXOLELPPASJVGDAT7RTAZEYXZWIP424BO5ZQOZUY7F`](https://stellar.expert/explorer/testnet/contract/CBR2UIBSGVOYU5RXOLELPPASJVGDAT7RTAZEYXZWIP424BO5ZQOZUY7F)

> **What is new in v2.0?** ScorchedEarth v2.0 eliminates the biggest institutional adoption barrier of classic MAD custody ("CFOs won't burn 99% of regulated USDC/RWA") by introducing **Zero-Burn Compliance Sinks** (0% burned while preserving the exact `20% > 0%` SPNE), a native Soroban **`MadSmartAccount` (`CustomAccountInterface::__check_auth`)**, and **Protocol 30 native `CAP-87` NIST FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian Disarm** (`env.crypto().ml_dsa_65_verify`).

---

## Core Architecture (3 Deployed Protocol 30 Contracts)

1. **Rational `80/20` Capitulation vs. Credible Deterrent (`ScorchedEarth v2.0`):**
   - Honest spends with Ed25519 + off-chain SHA-256 2FA preimage clear instantaneously in 1 TX.
   - A stolen hot key attempting escape without 2FA arms `MadArmed`.
   - **Outcome A (Subgame-Perfect Nash Equilibrium):** Rational attacker calls `accept_capitulation` -> `80%` returns atomically to victim's `cold_safe_haven`, `20%` white-hat bounty goes to attacker (`0%` lost).
   - **Outcome B (Zero-Burn Institutional Compliance Sink OR Classic BlackHole):** If attacker stalls, ANY permissionless detonator bot earns `1%` guaranteed fee by sweeping `99%` into either the immutable `451 B` `BlackHole` (`SinkMode::BlackHole`) OR an institutional time-locked insurance sink (`SinkMode::TimelockedInsuranceSink` — `0%` burned, attacker still gets strictly `0%`!).
2. **Protocol 30 Native `CAP-87` ML-DSA-65 Quantum-Safe Cold Guardian:**
   - Offline 1,952-byte FIPS-204 ML-DSA-65 public keys verify real 3,309-byte post-quantum signatures natively via `env.crypto().ml_dsa_65_verify` to disarm armed vaults and rotate 2FA commits even if classical Ed25519 + 2FA are lost.
3. **Native Soroban Smart Account (`MadSmartAccount::__check_auth`):**
   - Brings MAD custody to the Soroban account abstraction layer so DeFi protocols interact with a standard smart account guarded by `HotWith2FA`, emergency compromise freeze, and `CAP-87` ML-DSA-65 recovery.

---

## Live Protocol 30 Testnet Proof Receipts

| Proof | Ledger | Stellar Expert TX |
| --- | --- | --- |
| **Vault #1:** Rational hacker capitulates -> `16 XLM` (80%) Victim / `4 XLM` (20%) Hacker | `#6432449` | [`eb89368a...08c2e0f`](https://stellar.expert/explorer/testnet/tx/eb89368a6ae79c36a3fe02e4bb52c4cfe065021c8b90ee2c3813a941708c2e0f) |
| **Vault #2:** Defiant hacker -> Detonator Bot burns `9.90 XLM` into `451 B` BlackHole | `#6432453` | [`4c4cc178...1eddfad`](https://stellar.expert/explorer/testnet/tx/4c4cc17883b21a8ef40f0f8acc794cf116fafbf2020bf2badea02786e1eddfad) |
| **v2.0 Vault #6:** Zero-Burn Institutional Compliance Sink locks `19.80 XLM` (`0%` burned, `0%` hacker!) | `#6432461` | [`632e37fa...3969ea5`](https://stellar.expert/explorer/testnet/tx/632e37fa93dd8a2b5ad8920b3dd7a2f3cce6e5a45cb0fc13f52987c6a3969ea5) |
| **v2.0 Vault #7:** Live `CAP-87` NIST FIPS-204 ML-DSA-65 (`3,309 B`) Cold Guardian DISARM | `#6432464` | [`408998b7...aacb1af`](https://stellar.expert/explorer/testnet/tx/408998b7f4355472d6d99d2237e6cc099e218683b7cc2b0f821028779aacb1af) |
| **v2.0 `MadSmartAccount`:** Emergency MAD Freeze via `__check_auth` contract | `#6432465` | [`16c3a0d0...a4a1309`](https://stellar.expert/explorer/testnet/tx/16c3a0d0a11b490ebd4d33e3a6996d90f090ce5d4769173d33bfe3fbea4a1309) |
| **v2.0 `MadSmartAccount`:** Disarmed live via Native Protocol 30 `CAP-87` ML-DSA-65! | `#6432466` | [`00003d6a...0cf495d`](https://stellar.expert/explorer/testnet/tx/00003d6a52dfdf4bf154ca1b5c98eb8a8b47c5f93057b45015534080a0cf495d) |

---

## Independent Clone & Verify (Zero Private Keys Required)

```bash
# 1. Run all 23 Rust contract & adversarial tests across all 3 crates (0 warnings)
cargo test --workspace

# 2. Build all 3 optimized Protocol 30 Soroban WASMs
stellar contract build

# 3. Audit live Testnet state, CAP-87 disarms, Compliance Sink & 0-stroop solvency drift
node scripts/verify-live.mjs

# 4. Launch the Next.js interactive dashboard
cd web && npm install && npm run build && npm run dev
```

See [`AGENTS.md`](./AGENTS.md) for machine-readable verification instructions.
