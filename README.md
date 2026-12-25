# ScorchedEarth v2.0 — Institutional MAD Custody, Zero-Burn Compliance Sinks & CAP-87 Quantum Cold Guardians on Stellar Protocol 30

**Live Production App:** [https://scorched-earth-eosin.vercel.app](https://scorched-earth-eosin.vercel.app)  
**Keynote Demo Video:** [https://youtu.be/goL_m-VFKnY](https://youtu.be/goL_m-VFKnY)  
**Live Protocol 30 Contracts:**
- **ScorchedEarth v2.0 (`30,396 B`, 19 fns):** [`CCMHP6I564PTP5BMIDBG7YWJX6US6EW6NKEMNJGKA2WSPLZVC7VVA657`](https://stellar.expert/explorer/testnet/contract/CCMHP6I564PTP5BMIDBG7YWJX6US6EW6NKEMNJGKA2WSPLZVC7VVA657)
- **MadSmartAccount v2.0 (`12,237 B`, `CustomAccountInterface::__check_auth` with atomic 1-time 2FA rotation):** [`CBCHNFU63P4VNNDBJF2CYSVZ66TPPGNZXGSVEPWQBTZHISXA7DMVLMI5`](https://stellar.expert/explorer/testnet/contract/CBCHNFU63P4VNNDBJF2CYSVZ66TPPGNZXGSVEPWQBTZHISXA7DMVLMI5)
- **BlackHole Burn Pit (`451 B`, 0 withdraw fns):** [`CBX4BU2B4HV2JTRQYOA2ZEFT63GJFSQT34VN43NWLMCWJJKN4OJ7ZILB`](https://stellar.expert/explorer/testnet/contract/CBX4BU2B4HV2JTRQYOA2ZEFT63GJFSQT34VN43NWLMCWJJKN4OJ7ZILB)

---

## Core Architecture (3 Deployed Protocol 30 Contracts)

1. **Zero-Burn Institutional Compliance Sink Mode (`SinkMode::TimelockedInsuranceSink`):** Preserves the exact `20% > 0%` SPNE with **0% burned** — if an attacker defies capitulation, any permissionless detonator bot earns `1%` to sweep `99%` into a time-locked institutional insurance sink (hacker still receives strictly `0%`!). Also supports classic `451 B` `BlackHole` burn and multi-asset SEP-41 tokens.
2. **Protocol 30 Native `CAP-87` ML-DSA-65 Quantum-Safe Cold Guardian:** Offline 1,952-byte FIPS-204 ML-DSA-65 keys verify real 3,309-byte post-quantum signatures via `env.crypto().ml_dsa_65_verify` to disarm armed vaults and rotate 2FA commits.
3. **Native Soroban Smart Account (`MadSmartAccount::__check_auth`):** Enforces `HotWith2FA` with **atomic one-time SHA-256 preimage rotation** inside `__check_auth` (blocking preimage replay from TX history), emergency compromise freeze, and `CAP-87` ML-DSA-65 recovery.

---

## Live Protocol 30 Testnet Proof Receipts

| Proof | Ledger | Stellar Expert TX |
| --- | --- | --- |
| **Vault #1:** Rational hacker capitulates -> `16 XLM` (80%) Victim / `4 XLM` (20%) Hacker | `#6432796` | [`8e6e0bff...f11d44`](https://stellar.expert/explorer/testnet/tx/8e6e0bff5ecc11bdc6d2314bb58792cb4140d85ed6f84983329ef264f7f11d44) |
| **Vault #2:** Defiant hacker -> Detonator Bot burns `9.90 XLM` into `451 B` BlackHole | `#6432800` | [`53374b53...767060`](https://stellar.expert/explorer/testnet/tx/53374b53303014ffba911e5a95d9a7d6acf5ce7231c01b0b18dd36e826767060) |
| **v2.0 Vault #6:** Zero-Burn Institutional Compliance Sink locks `19.80 XLM` (`0%` burned, `0%` hacker!) | `#6432808` | [`ef64c3d5...725ed1`](https://stellar.expert/explorer/testnet/tx/ef64c3d52bbd2bdc153b37211fa7ee6f365f84da7db490ffb61a2d348c725ed1) |
| **v2.0 Vault #7:** Live `CAP-87` NIST FIPS-204 ML-DSA-65 (`3,309 B`) Cold Guardian DISARM | `#6432811` | [`2c5061c4...e3261a`](https://stellar.expert/explorer/testnet/tx/2c5061c4799e066b9ccc2b0bca238c7591e7e842fbd077c644325bb55ee3261a) |
| **v2.0 `MadSmartAccount`:** Emergency MAD Freeze via `__check_auth` contract | `#6432812` | [`34b4f33d...97bda42`](https://stellar.expert/explorer/testnet/tx/34b4f33d98e1a45550fa157c32064398e76a648c61c52d0c2219e99c397bda42) |
| **v2.0 `MadSmartAccount`:** Disarmed live via Native Protocol 30 `CAP-87` ML-DSA-65! | `#6432813` | [`b37701c7...ecb23a`](https://stellar.expert/explorer/testnet/tx/b37701c74533e53a8b2d5f01930f7ab8d0ffaf99d1537ec69dd57839d1ecb23a) |

---

## Independent Clone & Verify (Zero Private Keys Required)

```bash
# 1. Run all 23 Rust contract & adversarial tests across all 3 crates (0 warnings)
cargo test --workspace

# 2. Build all 3 optimized Protocol 30 Soroban WASMs
stellar contract build

# 3. Audit live Testnet state, CAP-87 disarms, Compliance Sink & 0-stroop solvency drift
cd scripts && npm install && cd ..
node scripts/verify-live.mjs

# 4. Launch the Next.js interactive dashboard
cd web && npm install && npm run build && npm run dev
```

See [`AGENTS.md`](./AGENTS.md) for machine-readable verification instructions.
