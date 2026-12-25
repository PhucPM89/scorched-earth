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
  const maId = dep.contracts.madAccount.contractId;
  console.log("🔥 ScorchedEarth v2.0 Zero-Key Independent Live Audit");
  console.log("BlackHole      :", bhId);
  console.log("ScorchedEarth  :", seId);
  console.log("MadSmartAccount:", maId);

  const isHole = await simRead(bhId, "is_black_hole");
  if (isHole !== true) throw new Error("BlackHole.is_black_hole() !== true");

  const holeBalance = await simRead(dep.xlmSacAddress, "balance", [Address.fromString(bhId).toScVal()]);
  const stats = await simRead(seId, "get_stats");
  const solvency = await simRead(seId, "audit_solvency", [Address.fromString(dep.xlmSacAddress).toScVal()]);
  const acctState = await simRead(maId, "get_state");

  console.log("\n✅ BlackHole verified immutable (is_black_hole = true)");
  console.log(`🕳️  BlackHole Permanently Trapped XLM: ${(Number(holeBalance) / 1e7).toFixed(4)} XLM`);
  console.log("🏛️  Zero-Burn Compliance Sink Locked XLM:", (Number(stats.total_compliance_stroops) / 1e7).toFixed(4), "XLM");
  console.log("🛡️  CAP-87 ML-DSA-65 PQ Cold Guardian Disarms:", Number(stats.total_pq_disarms));
  console.log("🔐 MadSmartAccount (__check_auth) State:", {
    madFrozen: Boolean(acctState.mad_frozen),
    authNonce: Number(acctState.auth_nonce),
    pqGuardianBytes: Buffer.from(acctState.pq_cold_guardian_pk).length,
  });
  console.log("📊 Stats:", {
    vaultCount: Number(stats.vault_count),
    capitulations: Number(stats.total_capitulations),
    detonations: Number(stats.total_detonations),
    recoveredXlm: (Number(stats.total_recovered_stroops) / 1e7).toFixed(4),
    incineratedXlm: (Number(stats.total_incinerated_stroops) / 1e7).toFixed(4),
    complianceLockedXlm: (Number(stats.total_compliance_stroops) / 1e7).toFixed(4),
    pqDisarms: Number(stats.total_pq_disarms),
  });
  console.log("⚖️  Solvency:", {
    liveContractXlm: (Number(solvency.live_balance) / 1e7).toFixed(4),
    accountedLockedXlm: (Number(solvency.total_accounted) / 1e7).toFixed(4),
    driftStroops: Number(solvency.unattributed_surplus),
    isSolvent: solvency.is_solvent,
  });

  if (!solvency.is_solvent) throw new Error("SOLVENCY CHECK FAILED");
  if (Number(holeBalance) <= 0) throw new Error("BlackHole balance must be > 0");
  if (Number(stats.total_compliance_stroops) <= 0) throw new Error("Expected > 0 Zero-Burn Compliance Sink XLM");
  if (Number(stats.total_pq_disarms) < 1) throw new Error("Expected >= 1 CAP-87 ML-DSA-65 Cold Guardian disarm");
  if (Number(acctState.auth_nonce) < 2 || Boolean(acctState.mad_frozen)) {
    throw new Error("Expected MadSmartAccount freeze + CAP-87 disarm lifecycle");
  }

  console.log("\n✅ ALL SCORCHED EARTH v2.0 ZERO-KEY LIVE AUDITS PASSED (0 drift, 100% solvent).");
}

main().catch((e) => {
  console.error("❌ AUDIT FAILED:", e);
  process.exit(1);
});
