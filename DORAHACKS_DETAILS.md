# ScorchedEarth v5.0 — XDR-Indistinguishable Silent Duress Passkey & Reverse-Dutch Whitehat SPNE on Stellar Protocol 30

> **"Under a $5 wrench, scan your Duress finger: kidnapper gets a 5% decoy with an XDR-indistinguishable green TX — while 95% locks silently for CAP-87 ML-DSA-65."**

- **Live Production App:** https://scorched-earth-eosin.vercel.app
- **Demo Video (1080p Toret Dynamic Walkthrough):** https://youtu.be/bYp4MbqwtoE
- **GitHub Repository:** https://github.com/PhucPM89/scorched-earth
- **Verified Proof Totals:** **33/33** Rust unit tests PASS (`0` warnings) · **13/13** Live Attack Lab PASS · **4** Live Protocol 30 Contracts · **0 stroops** solvency drift

---

## v5.0 First-Principles Breakthroughs (Red-Team Hardened)

1. **True XDR-State-Diff Indistinguishable Silent Duress `secp256r1` Passkey ($5 Wrench Physical Coercion Defense — `contracts/duress_vault`):**
   - Contract `ScorchedDuressVault` (`CB6PYBGE3ICPCPT2IVMZHTJXAKH4D25VQDHLQXGJAUGEEDQP4FIEJE6N`, `32,208 B` optimized WASM).
   - Stores salted SHA-256 commitments hiding which hardware `secp256r1` Passkey is Real vs Duress. Scanning the Duress finger executes the EXACT same `withdraw_passkey_unified` entrypoint, emits the EXACT same `WithdrawalSettled` event, sends ONE 5% decoy transfer, AND rotates `mode_seal` with `nonce` identically to normal withdrawals — **indistinguishable even in raw Soroban XDR LedgerEntry diffs!** Meanwhile, the remaining **95%** silently locks until the CAP-87 NIST FIPS-204 `ML-DSA-65` Cold Guardian rescues it safely.
   - **Live On-Chain Proofs:** Silent Duress 5% Decoy TX [`5594cd47...fab28e8`](https://stellar.expert/explorer/testnet/tx/5594cd47dc91b557a98df728ab6f560b2c6ab9085e10921975ccd93e4fab28e8) (`#6436842`, **`0.00226 XLM`**) → CAP-87 `ML-DSA-65` 95% Cold Rescue TX [`a526ff3b...21b46032`](https://stellar.expert/explorer/testnet/tx/a526ff3bee43b7eddf8bddf37ea50e2ffae0385c5fdfdab72ce1fcaf21b46032) (`#6436844`, **`0.00350 XLM`**).
2. **Reverse-Dutch Decaying Whitehat Bounty (Unique SPNE = Immediate Surrender):**
   - Bounty decays strictly linearly every single ledger from `20%` (`2,000 bps`) → `5%` (`500 bps`) → `0%` at detonation. Waiting 1 ledger strictly lowers hacker payoff, eliminating extortion stalling!
   - **Red-Team Hardened:** `owner.require_auth()` strictly gates `arm_reverse_dutch_mad` (preventing stranger griefing) + `sweep_expired_mad_pq` ensures victim funds are never permanently stranded past `detonation_ledger`.
   - **Live On-Chain Proof (Ledger `#6436851`):** Stalling 4 ledgers decayed hacker payout from `20% → 14%` (`1,400 bps`), saving **86%** for victim — TX [`608fb988...5ef9d8b`](https://stellar.expert/explorer/testnet/tx/608fb988c815413e28299ebcccf96039480329986f6e2f1268d43010b5ef9d8b).
3. **3-Tier `MadSmartAccount::__check_auth` (`secp256r1` + `Ed25519` + `CAP-87 ML-DSA-65`) + SEAL-911 Legal Safe-Harbor + Zero-Burn Compliance Sink:**
   - `ScorchedEarth` (`CBG3FPXWBL53EUQML37F3DQEKC53EQFQ6VCCV43ZPO3LXPQMCFOANQ2E`, `39,427 B`) + `MadSmartAccount` (`CBANSCNVDBWMHUIIDKTDYUY6DKCHIQUHLP4WAHVE3WF6KKVBUTF3AYXC`, `13,991 B`) + `BlackHole` (`CCGSMVA32VCGHSR4U2YHF4HLYFFMLXXEOVQEEO74JTZGXMVOZGJFBLN7`, `451 B`, 0 withdraw fns).

## Additional Verified Live Protocol 30 Testnet Proofs
- **LIVE Zero-Mempool-Leak Native `secp256r1` Passkey Withdrawal (5.00 XLM, Ledger `#6433402`):** https://stellar.expert/explorer/testnet/tx/521ad13d37cea9801205fbb107f240667cdc5aa38eaa3097b74b2c2da6b209bc
- **LIVE SEAL-911 Safe-Harbor Return (18 XLM Victim + 2 XLM Compliance Escrow, Ledger `#6433404`):** https://stellar.expert/explorer/testnet/tx/1c3a84ea9e09e3e56b63ac55b35658adceca996636499bebf85ef8a3d1bf8d67
- **LIVE CAP-87 `ML-DSA-65` Release of 2.00 XLM Legal Whitehat Bounty (Ledger `#6433405`):** https://stellar.expert/explorer/testnet/tx/bae37fdb707dab213e3e744262cf89b65c5ccf42be9d359f1c4c3be20645f6e1

## Verification Suite
- `cargo test --workspace` → **33/33 PASS** (`28` `scorched_earth` + `3` `mad_account` + `2` `duress_vault`, `0` warnings)
- Live Production Attack Lab (`https://scorched-earth-eosin.vercel.app`) → **13/13 PASS** (`0` exploits succeeded)
- Exact Solvency Invariant → **`40.00 / 40.00 XLM`** (`ScorchedEarth`) & **`0 / 0 XLM`** settled (`ScorchedDuressVault`, `18.1 XLM` rescued live), **`0` stroops drift**
