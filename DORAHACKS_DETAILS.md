# ScorchedEarth v3.0 — 3-Tier Quantum-Hardened Passkey Smart Account (secp256r1 + Ed25519 + CAP-87 ML-DSA-65) & SEAL-911 Legal Safe-Harbor on Stellar Protocol 30

**Live Production App:** https://scorched-earth-eosin.vercel.app  
**Demo Video:** https://youtu.be/goL_m-VFKnY  
**GitHub Repository:** https://github.com/PhucPM89/scorched-earth  
**Live Protocol 30 Contracts:**
- `ScorchedEarth v3.0` (`39,427 B` WASM · 28 fns): `CBG3FPXWBL53EUQML37F3DQEKC53EQFQ6VCCV43ZPO3LXPQMCFOANQ2E`
- `MadSmartAccount v3.0` (`13,991 B` WASM · 3-Tier `CustomAccountInterface::__check_auth`): `CBANSCNVDBWMHUIIDKTDYUY6DKCHIQUHLP4WAHVE3WF6KKVBUTF3AYXC`
- `BlackHole` (`451 B` WASM · 0 withdraw fns): `CCGSMVA32VCGHSR4U2YHF4HLYFFMLXXEOVQEEO74JTZGXMVOZGJFBLN7`

## Problem Statement
Hot wallets suffer binary single-key extinction: one leaked Ed25519 key drains 100% of funds. Meanwhile, naive hash-preimage 2FA leaks reusable preimages in the mempool, pure burn-based MAD destroys institutional assets, and paying unscreened hackers 20% ransom directly violates OFAC/AML regulations.

## Architecture & First-Principles Breakthroughs (ScorchedEarth v3.0)
1. **Zero-Mempool-Leak 3-Tier `MadSmartAccount::__check_auth` (`secp256r1` + `Ed25519` + `CAP-87 ML-DSA-65`):**
   - **Tier 1 (Daily DeFi):** `Hot Ed25519` + **Native Hardware Passkey (`env.crypto().secp256r1_verify`)** signing the exact 32-byte `signature_payload` — **0 reusable secrets ever enter the mempool** and **read-only zero footprint contention**!
   - **Tier 2 (Compromise Freeze Trap):** Leaked hot-key proof freezes all classical spends atomically.
   - **Tier 3 (Post-Quantum Recovery):** **Protocol 30 Native CAP-87 NIST FIPS-204 `ML-DSA-65`** Cold Guardian disarms AND atomically rotates Hot Ed25519 + secp256r1 Passkey + 2FA!
2. **SEAL-911 Legal Whitehat Safe-Harbor Escrow (`accept_safe_harbor_return`, `approve_safe_harbor_bounty`, `reject_sanctioned_bounty`):** 100% OFAC-compliant! Immediately returns 90% to Cold Safe Haven and locks the 10% legal Whitehat Bounty in on-chain compliance escrow until CAP-87 `ML-DSA-65` attests clean screening (or redirects 100% of sanctioned claims to `compliance_sink`).
3. **Zero-Burn Institutional Compliance Sink (`SinkMode::TimelockedInsuranceSink`):** Preserves strict `10% > 0%` Nash equilibrium with **0% burned** — defiant attackers get `0%` while 99% sweeps to institutional insurance recovery.

## Verified Live Protocol 30 Testnet Proofs
- **v3.0 LIVE Zero-Mempool-Leak Native `secp256r1` Passkey Withdrawal (5.00 XLM, 0 Preimage On-Chain, Ledger `#6433402`):** `https://stellar.expert/explorer/testnet/tx/521ad13d37cea9801205fbb107f240667cdc5aa38eaa3097b74b2c2da6b209bc`
- **v3.0 LIVE SEAL-911 Safe-Harbor Return (18 XLM Cold Safe Haven + 2 XLM Compliance Escrow, Ledger `#6433404`):** `https://stellar.expert/explorer/testnet/tx/1c3a84ea9e09e3e56b63ac55b35658adceca996636499bebf85ef8a3d1bf8d67`
- **v3.0 LIVE CAP-87 `ML-DSA-65` Clean-Screening Release of 2.00 XLM Legal Whitehat Bounty (Ledger `#6433405`):** `https://stellar.expert/explorer/testnet/tx/bae37fdb707dab213e3e744262cf89b65c5ccf42be9d359f1c4c3be20645f6e1`
- **v3.0 LIVE `MadSmartAccount::__check_auth` CAP-87 Disarm & Passkey Rotation (Ledger `#6433407`):** `https://stellar.expert/explorer/testnet/tx/ba17e2aa0c74d65e3fbd88fd95c010e7d8e953a13d10bb0bc0de10d4bc98e7a2`
- **Zero-Burn Institutional Compliance Sink Lock — 19.80 XLM (Ledger `#6433396`):** `https://stellar.expert/explorer/testnet/tx/0f1c7742e90907de6f4ce2901490d80b5b4f68ece0c24f85a5b9eec1d2670d9c`

## Verification Suite
- `cargo test --workspace` -> **31/31 PASS** across 3 crates (`0` warnings)
- `cd scripts && npm install && cd .. && node scripts/verify-live.mjs` -> **100% PASS** (`0` stroops solvency drift, `40.00/40.00 XLM`)
- Live Web App (`https://scorched-earth-eosin.vercel.app`) -> Interactive Duel Arena, Mainnet CEX X-Ray, **Live On-Chain Attack Lab**, and 3-Contract Solvency Auditor


## v5.0 TX-Indistinguishable Silent Duress Passkey & Reverse-Dutch SPNE (`contracts/duress_vault`)
- **Contract ID**: `CBEONLVNBHECI5RA24QN4BT4WFTHGCCE4TLKA6OUXP4Q2PPHZ42IT5UX` (30,906 B optimized WASM)
- **Physical Coercion ($5 Wrench) Defense**: Salted SHA-256 commitments hide which `secp256r1` Passkey is Real vs Duress. Scanning the Duress finger SUCCEEDS cleanly with 5% decoy & identical event (0 extra transfer, 0 alert event ? TX `cd78833f6a64955672599e7fe3cc80e394b3aa1294eb2c952f1d5329f52b3006`, Ledger `#6436595`) while silently locking 95% until CAP-87 ML-DSA-65 Cold Guardian rescues it (TX `d6d1603f81972277ecd49a66a1aa2b1c37dbccf41304357905c2f73ff4afd6f6`, Ledger `#6436598`).
- **Reverse-Dutch Decaying Whitehat Bounty (20% -> 5% per ledger)**: Stalling 4 ledgers decayed hacker payout from 2,000 bps -> 1,400 bps (TX `0880af2d0e46b32f54479353cc55e77f2c1601ee279b8c049cf4aa98de2c8bc7`, Ledger `#6436604`, victim kept 86%).
- **Totals**: 33/33 Rust tests PASS | 13/13 Live Attack Lab PASS | 4 Live Contracts | 0 stroops drift.
