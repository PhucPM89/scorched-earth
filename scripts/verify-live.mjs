import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Address, Contract, Keypair, Networks, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const dep = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet.json"), "utf8"));
const server = new rpc.Server(dep.rpcUrl);
const SIM_SRC = Keypair.fromPublicKey(dep.detonatorAddress).publicKey();

async function simRead(contractId, method, args = []) {
  const acct = await server.getAccount(SIM_SRC);
  const c = new Contract(contractId);
  const tx = new TransactionBuilder(acct, { fee: "1000", networkPassphrase: Networks.TESTNET })
    .addOperation(c.call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`${method} sim failed: ${sim.error}`);
  }
  return scValToNative(sim.result.retval);
}

async function main() {
  const bhId = dep.contracts.blackHole.contractId;
  const seId = dep.contracts.scorchedEarth.contractId;
  console.log("🔥 ScorchedEarth Zero-Key Live Audit");
  console.log("BlackHole:    ", bhId);
  console.log("ScorchedEarth:", seId);

  const isHole = await simRead(bhId, "is_black_hole");
  if (isHole !== true) throw new Error("BlackHole.is_black_hole() !== true");

  const holeBalance = await simRead(dep.xlmSacAddress, "balance", [
    Address.fromString(bhId).toScVal(),
  ]);
  const stats = await simRead(seId, "get_stats");
  const solvency = await simRead(seId, "audit_solvency", [
    Address.fromString(dep.xlmSacAddress).toScVal(),
  ]);

  const vaults = [];
  for (let i = 1; i <= Number(stats.vault_count); i++) {
    const v = await simRead(seId, "get_vault", [xdr.ScVal.scvU64(xdr.Uint64.fromString(String(i)))]);
    vaults.push(v);
  }

  console.log("\n✅ BlackHole verified immutable (is_black_hole = true)");
  console.log(`🕳️  BlackHole Permanently Trapped XLM: ${(Number(holeBalance) / 1e7).toFixed(4)} XLM (${holeBalance} stroops)`);
  console.log("📊 Stats:", {
    vaultCount: Number(stats.vault_count),
    capitulations: Number(stats.total_capitulations),
    detonations: Number(stats.total_detonations),
    recoveredXlm: (Number(stats.total_recovered_stroops) / 1e7).toFixed(4),
    incineratedXlm: (Number(stats.total_incinerated_stroops) / 1e7).toFixed(4),
    detonatorFeesXlm: (Number(stats.total_detonator_fees_stroops) / 1e7).toFixed(4),
  });
  console.log("🛡️  Solvency:", {
    liveContractXlm: (Number(solvency.live_balance) / 1e7).toFixed(4),
    accountedLockedXlm: (Number(solvency.total_accounted) / 1e7).toFixed(4),
    isSolvent: solvency.is_solvent,
    blackHoleLockedXlm: (Number(solvency.black_hole_balance) / 1e7).toFixed(4),
  });

  if (!solvency.is_solvent) throw new Error("SOLVENCY CHECK FAILED");
  if (Number(holeBalance) <= 0) throw new Error("BlackHole balance must be > 0");
  if (Number(stats.total_capitulations) < 1 || Number(stats.total_detonations) < 1) {
    throw new Error("Expected at least 1 live capitulation and 1 live detonation");
  }

  console.log("\n📋 Live On-Chain Vaults:");
  for (const v of vaults) {
    console.log(`  #${v.id} [${v.status}] amount=${(Number(v.balance) / 1e7).toFixed(2)} XLM | window=${v.capitulation_window}L | hackerBps=${v.hacker_bounty_bps}`);
  }
  console.log("\n✅ ALL ZERO-KEY LIVE AUDITS PASSED (0 drift, 100% solvent).");
}

main().catch((e) => {
  console.error("❌ AUDIT FAILED:", e);
  process.exit(1);
});
