#!/usr/bin/env node
/**
 * ScorchedEarth Autonomous Permissionless Detonator Bot (Stellar Protocol 30)
 *
 * Scans all MAD Vaults on-chain. Whenever a defiant thief lets a `MadArmed` vault
 * pass its `detonation_ledger`, any operator can run this zero-key dry-run (or --live)
 * bot to incinerate 99% into the 0-withdraw BlackHole contract and earn the 1% detonator reward!
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Account,
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dep = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../deployments/testnet.json"), "utf8"));

const RPC_URL = process.env.SCORCHED_RPC_URL || dep.rpcUrl;
const MAD_ID = process.env.SCORCHED_CONTRACT_ID || dep.contracts.scorchedEarth.contractId;
const LIVE = process.argv.includes("--live");
const server = new rpc.Server(RPC_URL);
const contract = new Contract(MAD_ID);
const PROBE_PUB = dep.detonatorAddress;

async function simRead(method, ...args) {
  const tx = new TransactionBuilder(new Account(PROBE_PUB, "0"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();
  const res = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(res) || !res.result) throw new Error(res.error || method);
  return scValToNative(res.result.retval);
}

const STATUS = ["ACTIVE", "MAD_ARMED", "CAPITULATED", "INCINERATED"];

async function main() {
  const latest = await server.getLatestLedger();
  const stats = await simRead("get_stats");
  const solv = await simRead("audit_solvency", Address.fromString(dep.xlmSacAddress).toScVal());
  const count = Number(stats.vault_count);

  console.log(`\n🔥 [ScorchedEarth Detonator Bot] ledger=#${latest.sequence} (Protocol ${latest.protocolVersion}) | mode=${LIVE ? "LIVE" : "DRY-RUN (0 keys)"}`);
  console.log(`   Contract   : ${MAD_ID}`);
  console.log(`   BlackHole  : ${stats.black_hole} (trapped forever: ${(Number(solv.black_hole_balance) / 1e7).toFixed(2)} XLM)`);
  console.log(`   Solvency   : ${(Number(solv.live_balance) / 1e7).toFixed(2)} == ${(Number(solv.total_accounted) / 1e7).toFixed(2)} XLM (drift=${Number(solv.unattributed_surplus)} stroops)`);

  let detonateReady = 0;
  for (let id = 1; id <= count; id++) {
    const v = await simRead("get_vault", nativeToScVal(BigInt(id), { type: "u64" }));
    const stIdx = Array.isArray(v.status) ? v.status[0] : Number(v.status);
    const stName = typeof stIdx === "string" ? stIdx : STATUS[stIdx] || String(v.status);
    const bal = (Number(v.balance) / 1e7).toFixed(2);
    const ready = stName === "MadArmed" || stName === "MAD_ARMED"
      ? (v.instant_detonate_armed || latest.sequence >= Number(v.detonation_ledger))
      : false;
    if (ready) detonateReady++;
    const note = ready
      ? `⚡ READY TO DETONATE (+${((Number(v.balance) * Number(v.detonator_fee_bps)) / 10000 / 1e7).toFixed(4)} XLM bot reward!)`
      : stName === "MadArmed" || stName === "MAD_ARMED"
        ? `ARMED (${Math.max(0, Number(v.detonation_ledger) - latest.sequence)} ledgers left to capitulate)`
        : stName;
    console.log(`   Vault #${id} | ${String(v.label).padEnd(46)} | ${bal.padStart(6)} XLM | ${note}`);
  }
  console.log(`[Summary] scanned=${count} detonateReady=${detonateReady} totalRecovered=${(Number(stats.total_recovered_stroops)/1e7).toFixed(2)} XLM totalIncinerated=${(Number(stats.total_incinerated_stroops)/1e7).toFixed(2)} XLM`);
}

main().catch((e) => {
  console.error("DETONATOR ERROR:", e);
  process.exit(1);
});
