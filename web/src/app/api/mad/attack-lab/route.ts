import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { DEPLOYMENT } from "@/lib/deployment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const server = new rpc.Server(DEPLOYMENT.rpcUrl);
const u32 = (n: number) => nativeToScVal(Number(n), { type: "u32" });
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "i128" });
const str = (s: string) => nativeToScVal(s, { type: "string" });
const addr = (a: string) => Address.fromString(a).toScVal();
const bytes = (buf: Uint8Array | Buffer) => nativeToScVal(Buffer.from(buf), { type: "bytes" });

async function simulateCall(
  contractId: string,
  method: string,
  args: ReturnType<typeof nativeToScVal>[],
  sourceAcc: Awaited<ReturnType<typeof server.getAccount>>
) {
  const tx = new TransactionBuilder(sourceAcc, {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  return server.simulateTransaction(tx);
}

function extractContractError(sim: rpc.Api.SimulateTransactionResponse): string {
  if ("error" in sim && typeof sim.error === "string") {
    const m = sim.error.match(/Error\([^)]+\)/);
    return m ? m[0] : sim.error.slice(0, 120);
  }
  return "Unknown simulation error";
}

export async function POST() {
  try {
    const seId = DEPLOYMENT.contracts.scorchedEarth;
    const sourceAcc = await server.getAccount(DEPLOYMENT.detonatorAddress);
    const stolenHotKey = Keypair.fromSecret(DEPLOYMENT.publicStolenHotKey.secretKey);
    const fakeHotKey = Keypair.random();

    const results = [];

    // 1. Control: Live Solvency & BlackHole Immutability Audit
    {
      const sim = await simulateCall(
        seId,
        "audit_solvency",
        [addr(DEPLOYMENT.xlmSacAddress)],
        sourceAcc
      );
      const ok = rpc.Api.isSimulationSuccess(sim) && Boolean(sim.result);
      const val = ok && sim.result ? scValToNative(sim.result.retval) : null;
      const passed = Boolean(val?.is_solvent) && Number(val?.black_hole_balance || 0) > 0;
      results.push({
        id: "control-solvency",
        title: "Control: Live Solvency & BlackHole Invariant",
        category: "CONTROL",
        expected: "is_solvent == true && black_hole_balance > 0",
        passed,
        detail: passed
          ? `Live SAC (${(Number(val.live_balance) / 1e7).toFixed(2)} XLM) == Accounted (${(Number(val.total_accounted) / 1e7).toFixed(2)} XLM); BlackHole trapped ${(Number(val.black_hole_balance) / 1e7).toFixed(2)} XLM forever.`
          : "Solvency check failed",
      });
    }

    // 2. Exploit 1: Grief-Detonate an Active Unarmed Vault (#4)
    {
      const sim = await simulateCall(
        seId,
        "detonate_burn_pit",
        [u64(4), addr(DEPLOYMENT.detonatorAddress)],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#10");
      results.push({
        id: "grief-detonate-active",
        title: "Exploit #1: Grief-Detonate an Active Unarmed Vault",
        category: "EXPLOIT",
        expected: "Reject with MadError::VaultNotArmed (#10)",
        passed: blocked,
        detail: "Malicious bot tries to burn Vault #4 while it is in normal Active status without any unverified escape.",
        errorCode: err,
      });
    }

    // 3. Exploit 2: Premature Detonation Before Capitulation Window Expires (Vault #5)
    {
      const sim = await simulateCall(
        seId,
        "detonate_burn_pit",
        [u64(5), addr(DEPLOYMENT.detonatorAddress)],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#14");
      results.push({
        id: "premature-detonate",
        title: "Exploit #2: Premature Detonation Before Countdown",
        category: "EXPLOIT",
        expected: "Reject with MadError::DetonationWindowNotReached (#14)",
        passed: blocked,
        detail: "Greedy bot tries to incinerate armed Vault #5 early before the hacker's capitulation window expires.",
        errorCode: err,
      });
    }

    // 4. Exploit 3: Stolen Hot Key Attempts Honest Withdrawal With Fake 2FA Preimage (Vault #4)
    {
      const fakePreimage = crypto.createHash("sha256").update("WRONG_2FA_GUESS").digest();
      const nextCommit = crypto.createHash("sha256").update("NEXT_COMMIT").digest();
      const fakeSig = stolenHotKey.sign(Buffer.from("arbitrary"));
      const sim = await simulateCall(
        seId,
        "withdraw_honest_with_2fa",
        [
          u64(4),
          addr(DEPLOYMENT.hackerDestAddress),
          i128(10_000_000),
          bytes(fakePreimage),
          bytes(nextCommit),
          bytes(fakeSig),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#13");
      results.push({
        id: "fake-2fa-preimage",
        title: "Exploit #3: Stolen Key Bypasses Off-Chain 2FA Hash-Chain",
        category: "EXPLOIT",
        expected: "Reject with MadError::InvalidPreimage2FA (#13)",
        passed: blocked,
        detail: "Attacker holding stolen Ed25519 hot key submits forged 2FA preimage to drain Vault #4 without arming MAD.",
        errorCode: err,
      });
    }

    // 5. Exploit 4: Forged Ed25519 Signature on Unverified Escape (Vault #4)
    {
      const forgedSig = fakeHotKey.sign(Buffer.from("forged-escape-payload"));
      const sim = await simulateCall(
        seId,
        "initiate_unverified_escape",
        [u64(4), addr(DEPLOYMENT.hackerDestAddress), i128(50_000_000), bytes(forgedSig)],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim);
      results.push({
        id: "forged-ed25519-sig",
        title: "Exploit #4: Forged Ed25519 Hot-Key Signature Trap",
        category: "EXPLOIT",
        expected: "Host Crypto Abort (ed25519_verify failed)",
        passed: blocked,
        detail: "Random griefing attacker attempts to arm MAD on Vault #4 without possessing the vault's Ed25519 hot key.",
        errorCode: err,
      });
    }

    // 6. Exploit 5: Honest Withdrawal While Vault Is Already MAD-Armed (Vault #5)
    {
      const fakePreimage = crypto.createHash("sha256").update("ANY_PREIMAGE").digest();
      const nextCommit = crypto.createHash("sha256").update("NEXT_COMMIT").digest();
      const sig = stolenHotKey.sign(Buffer.from("any"));
      const sim = await simulateCall(
        seId,
        "withdraw_honest_with_2fa",
        [
          u64(5),
          addr(DEPLOYMENT.hackerDestAddress),
          i128(10_000_000),
          bytes(fakePreimage),
          bytes(nextCommit),
          bytes(sig),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#19");
      results.push({
        id: "withdraw-while-armed",
        title: "Exploit #5: Direct Drain While MAD Countdown Is Armed",
        category: "EXPLOIT",
        expected: "Reject with MadError::CannotWithdrawWhileArmed (#19)",
        passed: blocked,
        detail: "Once MAD is armed on Vault #5, normal withdrawals are cryptographically sealed — only Capitulate, Disarm, or Detonate can resolve.",
        errorCode: err,
      });
    }

    // 7. Exploit 6: Break Nash Equilibrium via Zero/Excessive Bounty Config
    {
      const commit = crypto.createHash("sha256").update("test").digest();
      const sim = await simulateCall(
        seId,
        "create_vault",
        [
          addr(DEPLOYMENT.detonatorAddress),
          addr(DEPLOYMENT.xlmSacAddress),
          str("Broken Nash Vault"),
          bytes(stolenHotKey.rawPublicKey()),
          addr(DEPLOYMENT.coldSafeHavenAddress),
          bytes(commit),
          u32(0), // 0% hacker bounty breaks Nash dominance!
          u32(100),
          u32(10),
          i128(10_000_000),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#5");
      results.push({
        id: "broken-nash-bps",
        title: "Exploit #6: Deploy Broken Nash Config (0% Bounty)",
        category: "EXPLOIT",
        expected: "Reject with MadError::InvalidBpsConfig (#5)",
        passed: blocked,
        detail: "Contract enforces strict game-theoretic bounds (5%–50% bounty, 0.1%–5% detonator reward) so Nash capitulation always dominates burn.",
        errorCode: err,
      });
    }

    // 8. Exploit #7 (v2.0): Point Zero-Burn Compliance Sink at BlackHole
    {
      const commit = crypto.createHash("sha256").update("test-v2").digest();
      const sim = await simulateCall(
        seId,
        "create_compliance_vault",
        [
          addr(DEPLOYMENT.detonatorAddress),
          addr(DEPLOYMENT.xlmSacAddress),
          str("Fake Compliance"),
          bytes(stolenHotKey.rawPublicKey()),
          addr(DEPLOYMENT.coldSafeHavenAddress),
          addr(DEPLOYMENT.contracts.blackHole), // forbidden!
          bytes(commit),
          xdr.ScVal.scvVoid(),
          u32(2000),
          u32(100),
          u32(10),
          i128(10_000_000),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#20");
      results.push({
        id: "invalid-compliance-sink",
        title: "Exploit #7 (v2.0): Hijack Zero-Burn Compliance Sink to BlackHole",
        category: "EXPLOIT",
        expected: "Reject with MadError::InvalidComplianceSink (#20)",
        passed: blocked,
        detail: "Zero-Burn Institutional Compliance vaults reject BlackHole or self-contract addresses as compliance sinks.",
        errorCode: err,
      });
    }

    // 9. Exploit #8 (v2.0): Forged CAP-87 ML-DSA-65 Cold Guardian Disarm on Armed Vault #5
    {
      const nextCommit = crypto.createHash("sha256").update("FORGED_PQ").digest();
      const fakePqSig = Buffer.alloc(3309, 0xaa);
      const sim = await simulateCall(
        seId,
        "disarm_with_pq_cold_guardian",
        [u64(5), bytes(nextCommit), bytes(fakePqSig)],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#21");
      results.push({
        id: "unbound-pq-guardian-disarm",
        title: "Exploit #8 (v2.0): Spoof CAP-87 ML-DSA-65 Cold Guardian Disarm on Vault #5",
        category: "EXPLOIT",
        expected: "Reject with MadError::PqGuardianNotBound (#21)",
        passed: blocked,
        detail: "Vaults without a bound 1,952-byte FIPS-204 ML-DSA-65 public key reject PQ disarm attempts atomically.",
        errorCode: err,
      });
    }

    // 10. Exploit #9 (v3.0): Unbound secp256r1 Hardware Passkey Withdrawal Spoof on Vault #4
    {
      const sim = await simulateCall(
        seId,
        "withdraw_honest_passkey",
        [
          u64(4),
          addr(DEPLOYMENT.hackerDestAddress),
          i128(10_000_000),
          bytes(Buffer.alloc(64, 0x11)),
          bytes(Buffer.alloc(64, 0x22)),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#23");
      results.push({
        id: "v3-unbound-passkey-spoof",
        title: "Exploit #9 (v3.0): Spoof Native secp256r1 Hardware Passkey Withdraw on Unbound Vault #4",
        category: "EXPLOIT",
        expected: "Reject with MadError::PasskeyNotBound (#23)",
        passed: blocked,
        detail: "Zero-mempool-leak secp256r1 Passkey withdrawal path rejects vaults without an explicitly bound 65-byte SEC1 P-256 device key.",
        errorCode: err,
      });
    }

    // 11. Exploit #10 (v3.0): Double-Settle Already-Cleared SEAL-911 Safe-Harbor Escrow on Vault #8
    {
      const sim = await simulateCall(
        seId,
        "approve_safe_harbor_bounty",
        [u64(8), bytes(Buffer.alloc(3309, 0xbb))],
        sourceAcc
      );
      const err = extractContractError(sim);
      const blocked = !rpc.Api.isSimulationSuccess(sim) && err.includes("#25");
      results.push({
        id: "v3-safe-harbor-double-settle",
        title: "Exploit #10 (v3.0): Replay CAP-87 Approval on Already-Settled SEAL-911 Safe-Harbor Vault #8",
        category: "EXPLOIT",
        expected: "Reject with MadError::SafeHarborAlreadySettled (#25)",
        passed: blocked,
        detail: "Once CAP-87 ML-DSA-65 attests SEAL-911 clean settlement and releases the 10% legal Whitehat Bounty, replaying settlement is blocked atomically.",
        errorCode: err,
      });
    }

    // 12. Control #2 (v4.0): Verify 3-Tier MadSmartAccount (__check_auth) Has Bound Passkey + ML-DSA-65 Guardian
    {
      const sim = await simulateCall(DEPLOYMENT.contracts.madAccount, "get_state", [], sourceAcc);
      let ok = false;
      let detail = "Failed to inspect MadSmartAccount state";
      if (rpc.Api.isSimulationSuccess(sim) && sim.result) {
        const st = scValToNative(sim.result.retval);
        const pqLen = Buffer.from(st.pq_cold_guardian_pk || []).length;
        const p256Len = st.passkey_p256_pk ? Buffer.from(st.passkey_p256_pk).length : 0;
        ok = pqLen === 1952 && p256Len === 65;
        detail = `MadSmartAccount (${DEPLOYMENT.contracts.madAccount.slice(0, 10)}…) live 3-tier keys verified: ML-DSA-65=${pqLen} B, secp256r1 Passkey=${p256Len} B, nonce=${Number(st.auth_nonce || 0)}.`;
      }
      results.push({
        id: "v4-mad-account-3tier-control",
        title: "Control #2 (v4.0): 3-Tier MadSmartAccount (__check_auth) Passkey + ML-DSA-65 Live Binding",
        category: "CONTROL",
        expected: "Verify live 1,952-byte ML-DSA-65 Cold Guardian + 65-byte secp256r1 Hardware Passkey on-chain",
        passed: ok,
        detail,
      });
    }

    // 13. Exploit #11 (v5.0): Kidnapper Tries 2nd Withdrawal After Silent Duress Passkey Triggered on Vault #1
    {
      const duressId = "CBEONLVNBHECI5RA24QN4BT4WFTHGCCE4TLKA6OUXP4Q2PPHZ42IT5UX";
      const sim = await simulateCall(
        duressId,
        "withdraw_passkey_unified",
        [
          u64(1),
          bytes(Buffer.alloc(65, 0x04)),
          addr(DEPLOYMENT.hackerDestAddress),
          i128(5_000_000),
          bytes(Buffer.alloc(64, 0x33)),
        ],
        sourceAcc
      );
      const err = extractContractError(sim);
      results.push({
        id: "v5-silent-duress-remaining-95pct-locked",
        title: "Exploit #11 (v5.0): Kidnapper Attempts 2nd Withdrawal After Silent Duress 5% Decoy on Vault #1",
        category: "EXPLOIT",
        expected: "Reject with DuressError::VaultLockedOrResolved (#5)",
        passed: !rpc.Api.isSimulationSuccess(sim) && err.includes("#5"),
        detail: "Silent Duress Passkey paid 5% decoy with 0 alert events (TX cd78833f…) while locking 95% until CAP-87 ML-DSA-65 Cold Guardian swept it safely (TX d6d1603f…).",
        errorCode: err,
      });
    }

    const passedCount = results.filter((r) => r.passed).length;

    return NextResponse.json({
      network: DEPLOYMENT.network,
      contractId: seId,
      ranAt: new Date().toISOString(),
      passedCount,
      totalCount: results.length,
      results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Attack Lab execution failed" },
      { status: 500 }
    );
  }
}
