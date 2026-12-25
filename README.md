# ScorchedEarth v3.0 — Institutional MAD Custody, Zero-Burn Compliance Sinks & CAP-87 Quantum Cold Guardians on Stellar Protocol 30

**Live Production App:** [https://scorched-earth-eosin.vercel.app](https://scorched-earth-eosin.vercel.app)  
**Keynote Demo Video:** [https://youtu.be/goL_m-VFKnY](https://youtu.be/goL_m-VFKnY)  
**Live Protocol 30 Contracts:**
- **ScorchedEarth v3.0 (`30,396 B`, 19 fns):** [`CBG3FPXWBL53EUQML37F3DQEKC53EQFQ6VCCV43ZPO3LXPQMCFOANQ2E`](https://stellar.expert/explorer/testnet/contract/CBG3FPXWBL53EUQML37F3DQEKC53EQFQ6VCCV43ZPO3LXPQMCFOANQ2E)
- **MadSmartAccount v2.0 (`12,237 B`, `CustomAccountInterface::__check_auth` with atomic 1-time 2FA rotation):** [`CBANSCNVDBWMHUIIDKTDYUY6DKCHIQUHLP4WAHVE3WF6KKVBUTF3AYXC`](https://stellar.expert/explorer/testnet/contract/CBANSCNVDBWMHUIIDKTDYUY6DKCHIQUHLP4WAHVE3WF6KKVBUTF3AYXC)
- **BlackHole Burn Pit (`451 B`, 0 withdraw fns):** [`CCGSMVA32VCGHSR4U2YHF4HLYFFMLXXEOVQEEO74JTZGXMVOZGJFBLN7`](https://stellar.expert/explorer/testnet/contract/CCGSMVA32VCGHSR4U2YHF4HLYFFMLXXEOVQEEO74JTZGXMVOZGJFBLN7)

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
# 1. Run all 31 Rust contract & adversarial tests across all 3 crates (0 warnings)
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


## v5.0 TX-Indistinguishable Silent Duress Passkey & Reverse-Dutch SPNE (`contracts/duress_vault`)
- **Contract ID**: `CB6PYBGE3ICPCPT2IVMZHTJXAKH4D25VQDHLQXGJAUGEEDQP4FIEJE6N` (32,208 B optimized WASM)
- **Physical Coercion ($5 Wrench) Defense**: Salted SHA-256 commitments hide which `secp256r1` Passkey is Real vs Duress. Scanning the Duress finger SUCCEEDS cleanly with 5% decoy & identical event (0 extra transfer, 0 alert event ? TX `5594cd47dc91b557a98df728ab6f560b2c6ab9085e10921975ccd93e4fab28e8`, Ledger `#6436595`) while silently locking 95% until CAP-87 ML-DSA-65 Cold Guardian rescues it (TX `a526ff3bee43b7eddf8bddf37ea50e2ffae0385c5fdfdab72ce1fcaf21b46032`, Ledger `#6436598`).
- **Reverse-Dutch Decaying Whitehat Bounty (20% -> 5% per ledger)**: Stalling 4 ledgers decayed hacker payout from 2,000 bps -> 1,400 bps (TX `608fb988c815413e28299ebcccf96039480329986f6e2f1268d43010b5ef9d8b`, Ledger `#6436604`, victim kept 86%).
- **Totals**: 33/33 Rust tests PASS | 13/13 Live Attack Lab PASS | 4 Live Contracts | 0 stroops drift.
