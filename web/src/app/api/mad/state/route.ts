import { NextResponse } from "next/server";
import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { DEPLOYMENT, VAULT_STATUS_NAMES } from "@/lib/deployment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const server = new rpc.Server(DEPLOYMENT.rpcUrl);

async function simRead(contractId: string, method: string, args: ReturnType<typeof nativeToScVal>[], sourceAcc: Awaited<ReturnType<typeof server.getAccount>>) {
  const tx = new TransactionBuilder(sourceAcc, {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) {
    throw new Error(`${method} failed: ${"error" in sim ? sim.error : "unknown"}`);
  }
  return scValToNative(sim.result.retval);
}

export async function GET() {
  try {
    const sourceAcc = await server.getAccount(DEPLOYMENT.detonatorAddress);
    const seId = DEPLOYMENT.contracts.scorchedEarth;
    const bhId = DEPLOYMENT.contracts.blackHole;

    const [isBlackHole, stats, solvency] = await Promise.all([
      simRead(bhId, "is_black_hole", [], sourceAcc),
      simRead(seId, "get_stats", [], sourceAcc),
      simRead(seId, "audit_solvency", [Address.fromString(DEPLOYMENT.xlmSacAddress).toScVal()], sourceAcc),
    ]);

    const totalVaults = Number(stats.vault_count || 0);
    // Fetch up to latest 14 vaults (always include vaults 1..5 plus latest spawned)
    const idsToFetch = new Set<number>();
    for (let i = 1; i <= Math.min(5, totalVaults); i++) idsToFetch.add(i);
    for (let i = Math.max(1, totalVaults - 8); i <= totalVaults; i++) idsToFetch.add(i);
    const sortedIds = Array.from(idsToFetch).sort((a, b) => a - b);

    const vaultRows = await Promise.all(
      sortedIds.map(async (id) => {
        const v = await simRead(seId, "get_vault", [nativeToScVal(BigInt(id), { type: "u64" })], sourceAcc);
        const statusNum = Number(v.status);
        const hotHex = Buffer.from(v.hot_ed25519_pk).toString("hex");
        return {
          id: Number(v.id),
          label: String(v.label || `Vault #${v.id}`),
          status: VAULT_STATUS_NAMES[statusNum] || `Unknown(${statusNum})`,
          statusCode: statusNum,
          amountXlm: Number(v.balance) / 1e7,
          hackerBountyBps: Number(v.hacker_bounty_bps),
          botRewardBps: Number(v.detonator_fee_bps),
          windowLedgers: Number(v.capitulation_window),
          armedAtLedger: Number(v.armed_at_ledger),
          detonateAfterLedger: Number(v.detonation_ledger),
          owner: String(v.cold_safe_haven),
          coldSafeHaven: String(v.cold_safe_haven),
          hotKeyHex: hotHex.slice(0, 16) + "…",
          lastRecoveredXlm: Number(v.last_recovered_stroops || 0) / 1e7,
          lastBountyXlm: Number(v.last_bounty_stroops || 0) / 1e7,
          lastIncineratedXlm: Number(v.last_incinerated_stroops || 0) / 1e7,
        };
      })
    );

    const recoveredXlm = Number(stats.total_recovered_stroops || 0) / 1e7;
    const incineratedXlm = Number(stats.total_incinerated_stroops || 0) / 1e7;
    const botFeesXlm = Number(stats.total_detonator_fees_stroops || 0) / 1e7;
    const exactBountyXlm = vaultRows.reduce((acc, v) => acc + (v.lastBountyXlm || 0), 0);

    return NextResponse.json({
      network: DEPLOYMENT.network,
      rpcUrl: DEPLOYMENT.rpcUrl,
      ledgerSequence: Number(stats.ledger_sequence || solvency.ledger_sequence || 0),
      contracts: {
        blackHole: bhId,
        scorchedEarth: seId,
        xlmSac: DEPLOYMENT.xlmSacAddress,
      },
      stats: {
        totalVaults,
        capitulatedCount: Number(stats.total_capitulations || 0),
        detonatedCount: Number(stats.total_detonations || 0),
        honestWithdrawCount: 0,
        disarmedCount: 0,
        totalRescuedXlm: recoveredXlm,
        totalWhitehatBountyXlm: exactBountyXlm,
        totalIncineratedXlm: incineratedXlm,
        totalBotRewardsXlm: botFeesXlm,
      },
      solvency: {
        liveContractXlm: Number(solvency.live_balance || 0) / 1e7,
        accountedLockedXlm: Number(solvency.total_accounted || 0) / 1e7,
        isSolvent: Boolean(solvency.is_solvent),
        blackHoleTrappedXlm: Number(solvency.black_hole_balance || 0) / 1e7,
        isBlackHoleVerified: isBlackHole === true,
      },
      vaults: vaultRows,
      proofTxs: DEPLOYMENT.proofTxs,
      publicStolenHotKey: DEPLOYMENT.publicStolenHotKey.publicKey,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch live Testnet state" },
      { status: 500 }
    );
  }
}
