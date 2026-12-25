import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const RPC_URL = "https://soroban-testnet.stellar.org";
const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const STELLAR_BIN = "C:\\Users\\minhp\\tools\\stellar-cli\\stellar.exe";
const PQ_VAULT_CONTEXT = new TextEncoder().encode("ScorchedEarth:Vault:v2:CAP87");
const PQ_ACCT_CONTEXT = new TextEncoder().encode("ScorchedEarth:MadAccount:v2:CAP87");
const server = new rpc.Server(RPC_URL);

async function friendbot(pubKey) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${pubKey}`);
  if (!res.ok) {
    const txt = await res.text();
    if (!txt.includes("createAccountAlreadyExist") && !txt.includes("already funded")) {
      throw new Error(`Friendbot failed for ${pubKey}: ${txt.slice(0, 140)}`);
    }
  }
}

function deployWasmViaCli(wasmRelPath, secretKey, label, saltHex, ctorArgs = []) {
  const wasmPath = path.join(ROOT, wasmRelPath);
  const args = [
    "contract",
    "deploy",
    "--wasm",
    wasmPath,
    "--source-account",
    secretKey,
    "--network",
    "testnet",
  ];
  if (saltHex) args.push("--salt", saltHex);
  if (ctorArgs.length > 0) {
    args.push("--", ...ctorArgs);
  }
  const out = execFileSync(STELLAR_BIN, args, { encoding: "utf8" }).trim();
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cid = lines[lines.length - 1];
  console.log(`✅ Deployed ${label}: ${cid}`);
  return cid;
}

async function simRead(contractId, method, args, sourcePub) {
  const acc = await server.getAccount(sourcePub);
  const tx = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const res = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(res) || !res.result) {
    throw new Error(`simRead(${method}) failed: ${res.error}`);
  }
  return scValToNative(res.result.retval);
}

async function invoke(contractId, method, args, signer, desc) {
  const acc = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "1500000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(signer);
  const sendRes = await server.sendTransaction(prepared);
  if (sendRes.status === "ERROR") {
    throw new Error(`[${desc}] sendTransaction ERROR: ${JSON.stringify(sendRes.errorResult)}`);
  }
  let getRes = await server.getTransaction(sendRes.hash);
  for (let i = 0; i < 35 && getRes.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    getRes = await server.getTransaction(sendRes.hash);
  }
  if (getRes.status !== "SUCCESS") {
    throw new Error(`[${desc}] TX ${sendRes.hash} status=${getRes.status}`);
  }
  const retval = getRes.returnValue ? scValToNative(getRes.returnValue) : null;
  const record = {
    description: desc,
    method,
    hash: sendRes.hash,
    ledger: getRes.ledger,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sendRes.hash}`,
  };
  console.log(`✅ [${desc}] ledger=#${getRes.ledger} tx=${sendRes.hash.slice(0, 12)}...`);
  return { record, retval };
}

const u32 = (n) => nativeToScVal(Number(n), { type: "u32" });
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n) => nativeToScVal(BigInt(n), { type: "i128" });
const str = (s) => nativeToScVal(s, { type: "string" });
const addr = (a) => Address.fromString(a).toScVal();
const bytes = (buf) => nativeToScVal(Buffer.from(buf), { type: "bytes" });
const optBytes = (buf) => (buf ? bytes(buf) : xdr.ScVal.scvVoid());
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest();

async function main() {
  const secretsPath = path.join(ROOT, ".secrets.local.json");
  let s = fs.existsSync(secretsPath) ? JSON.parse(fs.readFileSync(secretsPath, "utf8")) : {};
  const funder = s.funderSecret ? Keypair.fromSecret(s.funderSecret) : Keypair.random();
  const coldSafeHaven = s.coldSafeHavenSecret ? Keypair.fromSecret(s.coldSafeHavenSecret) : Keypair.random();
  const complianceSink = s.complianceSinkSecret ? Keypair.fromSecret(s.complianceSinkSecret) : Keypair.random();
  const hackerDest = s.hackerDestSecret ? Keypair.fromSecret(s.hackerDestSecret) : Keypair.random();
  const detonator = s.detonatorSecret ? Keypair.fromSecret(s.detonatorSecret) : Keypair.random();
  const stolenHotKey = s.publicDemoHotSecret ? Keypair.fromSecret(s.publicDemoHotSecret) : Keypair.random();

  // Generate or load real NIST FIPS-204 ML-DSA-65 Quantum-Safe Cold Guardian keypair
  let pqKeys;
  if (s.pqGuardianPkHex && s.pqGuardianSkHex) {
    pqKeys = {
      publicKey: Uint8Array.from(Buffer.from(s.pqGuardianPkHex, "hex")),
      secretKey: Uint8Array.from(Buffer.from(s.pqGuardianSkHex, "hex")),
    };
  } else {
    pqKeys = ml_dsa65.keygen();
  }

  fs.writeFileSync(
    secretsPath,
    JSON.stringify(
      {
        funderSecret: funder.secret(),
        coldSafeHavenSecret: coldSafeHaven.secret(),
        complianceSinkSecret: complianceSink.secret(),
        hackerDestSecret: hackerDest.secret(),
        detonatorSecret: detonator.secret(),
        publicDemoHotSecret: stolenHotKey.secret(),
        pqGuardianPkHex: Buffer.from(pqKeys.publicKey).toString("hex"),
        pqGuardianSkHex: Buffer.from(pqKeys.secretKey).toString("hex"),
      },
      null,
      2
    )
  );

  console.log("🔑 Funding Testnet Funder, ColdSafeHaven, ComplianceSink, HackerDest & Detonator Bot...");
  await Promise.all([
    friendbot(funder.publicKey()),
    friendbot(coldSafeHaven.publicKey()),
    friendbot(complianceSink.publicKey()),
    friendbot(hackerDest.publicKey()),
    friendbot(detonator.publicKey()),
  ]);

  const saltBase = Date.now().toString(16).padStart(64, "0");
  const blackHoleId = deployWasmViaCli(
    "target/wasm32v1-none/release/black_hole.wasm",
    funder.secret(),
    "BlackHole (0-Withdraw Burn Pit)",
    "11" + saltBase.slice(2)
  );
  const madId = deployWasmViaCli(
    "target/wasm32v1-none/release/scorched_earth.wasm",
    funder.secret(),
    "ScorchedEarth v2.0 (Zero-Burn Compliance + CAP-87 PQ Guardian)",
    "22" + saltBase.slice(2)
  );

  const preimage1 = sha256(Buffer.from("ScorchedEarth:v2:2FA:Preimage:1"));
  const commit1 = sha256(preimage1);
  const preimage2 = sha256(Buffer.from("ScorchedEarth:v2:2FA:Preimage:2"));
  const commit2 = sha256(preimage2);
  const hotPkBytes = Buffer.from(stolenHotKey.rawPublicKey());

  // Deploy native Soroban CustomAccountInterface MadSmartAccount bound to ScorchedEarth v2.0!
  const madAccountId = deployWasmViaCli(
    "target/wasm32v1-none/release/mad_account.wasm",
    funder.secret(),
    "MadSmartAccount v2.0 (CustomAccountInterface + CAP-87 ML-DSA-65)",
    "33" + saltBase.slice(2),
    [
      "--hot_ed25519_pk",
      hotPkBytes.toString("hex"),
      "--pq_cold_guardian_pk",
      Buffer.from(pqKeys.publicKey).toString("hex"),
      "--auth_commit",
      commit1.toString("hex"),
      "--linked_vault_contract",
      madId,
      "--linked_vault_id",
      "1",
    ]
  );

  const blackHoleSize = fs.statSync(path.join(ROOT, "target/wasm32v1-none/release/black_hole.wasm")).size;
  const madSize = fs.statSync(path.join(ROOT, "target/wasm32v1-none/release/scorched_earth.wasm")).size;
  const madAcctSize = fs.statSync(path.join(ROOT, "target/wasm32v1-none/release/mad_account.wasm")).size;
  const txs = [];

  // 1. Init ScorchedEarth v2.0
  const initRes = await invoke(madId, "init", [addr(blackHoleId)], funder, "Bind immutable 0-withdraw BlackHole Burn Pit");
  txs.push(initRes.record);

  // 2. Vault #1 (20 XLM) — Rational 80/20 Capitulation Proof
  const v1 = await invoke(
    madId,
    "create_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #1 · Rational 80/20 Capitulation Proof"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      bytes(commit1),
      u32(2000),
      u32(100),
      u32(10),
      i128(200_000_000),
    ],
    funder,
    "Create Vault #1 (20 XLM · 80/20 MAD Equilibrium)"
  );
  txs.push(v1.record);

  const escMsg1 = await simRead(madId, "preview_escape_msg", [u64(1), addr(hackerDest.publicKey()), i128(200_000_000)], funder.publicKey());
  const arm1 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(1), addr(hackerDest.publicKey()), i128(200_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg1)))],
    funder,
    "Vault #1 · Stolen hot key triggers unverified escape -> ARMS MAD!"
  );
  txs.push(arm1.record);

  const capMsg1 = await simRead(madId, "preview_capitulation_msg", [u64(1), addr(hackerDest.publicKey())], funder.publicKey());
  const cap1 = await invoke(
    madId,
    "accept_capitulation",
    [u64(1), addr(hackerDest.publicKey()), bytes(stolenHotKey.sign(Buffer.from(capMsg1)))],
    funder,
    "Vault #1 · Rational hacker capitulates -> 16 XLM (80%) Victim / 4 XLM (20%) Hacker"
  );
  txs.push(cap1.record);

  // 3. Vault #2 (10 XLM) — Classic 99% BlackHole Burn Proof
  const v2 = await invoke(
    madId,
    "create_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #2 · Defiant Hacker 99% BlackHole Burn Proof"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      bytes(commit1),
      u32(2000),
      u32(100),
      u32(1),
      i128(100_000_000),
    ],
    funder,
    "Create Vault #2 (10 XLM · BlackHole Incineration Proof)"
  );
  txs.push(v2.record);

  const escMsg2 = await simRead(madId, "preview_escape_msg", [u64(2), addr(hackerDest.publicKey()), i128(100_000_000)], funder.publicKey());
  const arm2 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(2), addr(hackerDest.publicKey()), i128(100_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg2)))],
    funder,
    "Vault #2 · Defiant hacker refuses capitulation"
  );
  txs.push(arm2.record);

  await new Promise((r) => setTimeout(r, 6500));
  const det2 = await invoke(
    madId,
    "detonate_burn_pit",
    [u64(2), addr(detonator.publicKey())],
    detonator,
    "Vault #2 · Detonator Bot burns 9.90 XLM into BlackHole (+0.10 XLM fee, 0 XLM to hacker!)"
  );
  txs.push(det2.record);

  // 4. Vault #3 (15 XLM) — Live Judge Interactive Duel Vault
  const v3 = await invoke(
    madId,
    "create_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #3 · Live Judge Duel Arena"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      bytes(commit1),
      u32(2000),
      u32(100),
      u32(2),
      i128(150_000_000),
    ],
    funder,
    "Create Vault #3 (15 XLM · Live Judge Interactive Duel Arena)"
  );
  txs.push(v3.record);

  // 5. Vault #4 (5 XLM) — Attack Lab Active Guard
  const v4 = await invoke(
    madId,
    "create_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #4 · Attack Lab Active Guard"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      bytes(commit1),
      u32(2000),
      u32(100),
      u32(100),
      i128(50_000_000),
    ],
    funder,
    "Create Vault #4 (5 XLM · Attack Lab Active Guard)"
  );
  txs.push(v4.record);

  // 6. Vault #5 (5 XLM) — Attack Lab Armed Countdown Guard (50,000-ledger window)
  const v5 = await invoke(
    madId,
    "create_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #5 · Attack Lab Countdown Guard"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      bytes(commit1),
      u32(2000),
      u32(100),
      u32(50_000),
      i128(50_000_000),
    ],
    funder,
    "Create Vault #5 (5 XLM · Attack Lab Armed Countdown Guard)"
  );
  txs.push(v5.record);

  const escMsg5 = await simRead(madId, "preview_escape_msg", [u64(5), addr(hackerDest.publicKey()), i128(50_000_000)], funder.publicKey());
  const arm5 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(5), addr(hackerDest.publicKey()), i128(50_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg5)))],
    funder,
    "Vault #5 · Armed (50,000-ledger window for Attack Lab)"
  );
  txs.push(arm5.record);

  // =========================================================================
  // SCORCHED EARTH v2.0 LIVE PROOFS ON PROTOCOL 30 TESTNET
  // =========================================================================

  // 7. Vault #6 (20 XLM) — ZERO-BURN INSTITUTIONAL COMPLIANCE SINK PROOF!
  const v6 = await invoke(
    madId,
    "create_compliance_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #6 · Zero-Burn Institutional Compliance Sink"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      addr(complianceSink.publicKey()),
      bytes(commit1),
      optBytes(pqKeys.publicKey),
      u32(2000),
      u32(100),
      u32(1),
      i128(200_000_000),
    ],
    funder,
    "v2.0 · Create Vault #6 (20 XLM · Zero-Burn Compliance Sink + CAP-87 PQ Guardian)"
  );
  txs.push(v6.record);

  const escMsg6 = await simRead(madId, "preview_escape_msg", [u64(6), addr(hackerDest.publicKey()), i128(200_000_000)], funder.publicKey());
  const arm6 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(6), addr(hackerDest.publicKey()), i128(200_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg6)))],
    funder,
    "v2.0 · Vault #6 Stolen key triggers escape -> Arms Zero-Burn Compliance Trap!"
  );
  txs.push(arm6.record);

  await new Promise((r) => setTimeout(r, 6500));
  const det6 = await invoke(
    madId,
    "detonate_burn_pit",
    [u64(6), addr(detonator.publicKey())],
    detonator,
    "v2.0 · Zero-Burn Compliance Detonation: 19.80 XLM -> Insurance Sink (0% burned, 0% to hacker!)"
  );
  txs.push(det6.record);

  // 8. Vault #7 (15 XLM) — LIVE PROTOCOL 30 CAP-87 FIPS-204 ML-DSA-65 COLD GUARDIAN DISARM!
  const v7 = await invoke(
    madId,
    "create_compliance_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #7 · CAP-87 ML-DSA-65 Quantum Cold Guardian"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      addr(complianceSink.publicKey()),
      bytes(commit1),
      optBytes(pqKeys.publicKey),
      u32(2000),
      u32(100),
      u32(100),
      i128(150_000_000),
    ],
    funder,
    "v2.0 · Create Vault #7 (15 XLM · CAP-87 ML-DSA-65 Cold Guardian Bound)"
  );
  txs.push(v7.record);

  const escMsg7 = await simRead(madId, "preview_escape_msg", [u64(7), addr(hackerDest.publicKey()), i128(150_000_000)], funder.publicKey());
  const arm7 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(7), addr(hackerDest.publicKey()), i128(150_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg7)))],
    funder,
    "v2.0 · Vault #7 Stolen key arms MAD -> Awaiting Quantum-Safe Disarm"
  );
  txs.push(arm7.record);

  const pqDisarmMsg7 = await simRead(madId, "preview_pq_disarm_msg", [u64(7), bytes(commit2)], funder.publicKey());
  const pqSig7 = ml_dsa65.sign(new Uint8Array(pqDisarmMsg7), pqKeys.secretKey, { context: PQ_VAULT_CONTEXT });
  const disarm7 = await invoke(
    madId,
    "disarm_with_pq_cold_guardian",
    [u64(7), bytes(commit2), bytes(pqSig7)],
    funder,
    "v2.0 · LIVE CAP-87 NIST FIPS-204 ML-DSA-65 (3,309 B) Cold Guardian DISARMS Vault #7!"
  );
  txs.push(disarm7.record);

  // 9. LIVE MadSmartAccount (CustomAccountInterface) Freeze + CAP-87 ML-DSA-65 Disarm Proof!
  const acctFreezeMsg = await simRead(madAccountId, "preview_freeze_msg", [], funder.publicKey());
  const acctFreezeTx = await invoke(
    madAccountId,
    "trigger_mad_freeze",
    [bytes(stolenHotKey.sign(Buffer.from(acctFreezeMsg)))],
    funder,
    "v2.0 · MadSmartAccount (__check_auth) Emergency MAD Freeze Activated!"
  );
  txs.push(acctFreezeTx.record);

  const acctPqMsg = await simRead(madAccountId, "preview_pq_disarm_msg", [bytes(commit2)], funder.publicKey());
  const acctPqSig = ml_dsa65.sign(new Uint8Array(acctPqMsg), pqKeys.secretKey, { context: PQ_ACCT_CONTEXT });
  const acctDisarmTx = await invoke(
    madAccountId,
    "disarm_with_pq_guardian",
    [bytes(commit2), bytes(acctPqSig)],
    funder,
    "v2.0 · MadSmartAccount Disarmed via Native Protocol 30 CAP-87 ML-DSA-65 Signature!"
  );
  txs.push(acctDisarmTx.record);

  const solv = await simRead(madId, "audit_solvency", [addr(XLM_SAC)], funder.publicKey());
  const stats = await simRead(madId, "get_stats", [], funder.publicKey());

  const dep = {
    version: "2.0.0",
    deployedAt: new Date().toISOString(),
    network: "Stellar Protocol 30 Testnet",
    rpcUrl: RPC_URL,
    mainnetHorizonUrl: "https://horizon.stellar.org",
    xlmSacAddress: XLM_SAC,
    funderAddress: funder.publicKey(),
    coldSafeHavenAddress: coldSafeHaven.publicKey(),
    complianceSinkAddress: complianceSink.publicKey(),
    hackerDestAddress: hackerDest.publicKey(),
    detonatorAddress: detonator.publicKey(),
    publicStolenHotKey: {
      publicKey: stolenHotKey.publicKey(),
      secretKey: stolenHotKey.secret(),
      rawPubKeyHex: hotPkBytes.toString("hex"),
      note: "INTENTIONALLY PUBLIC TESTNET DUEL KEY — ZERO PRIVILEGE — FOR LIVE MAD GAME-THEORY DEMO ONLY",
    },
    contracts: {
      scorchedEarth: {
        contractId: madId,
        wasmSizeBytes: madSize,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${madId}`,
      },
      blackHole: {
        contractId: blackHoleId,
        wasmSizeBytes: blackHoleSize,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${blackHoleId}`,
      },
      madAccount: {
        contractId: madAccountId,
        wasmSizeBytes: madAcctSize,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${madAccountId}`,
      },
    },
    proofs: {
      capitulationTxHash: cap1.record.hash,
      detonationTxHash: det2.record.hash,
      complianceSinkTxHash: det6.record.hash,
      pqDisarmTxHash: disarm7.record.hash,
      madAccountDisarmTxHash: acctDisarmTx.record.hash,
    },
    solvencySnapshot: {
      liveBalanceStroops: String(solv.live_balance),
      totalAccountedStroops: String(solv.total_accounted),
      unattributedSurplusStroops: String(solv.unattributed_surplus),
      blackHoleBalanceStroops: String(solv.black_hole_balance),
      isSolvent: Boolean(solv.is_solvent),
      ledgerSequence: Number(solv.ledger_sequence),
    },
    statsSnapshot: {
      vaultCount: Number(stats.vault_count),
      totalCapitulations: Number(stats.total_capitulations),
      totalDetonations: Number(stats.total_detonations),
      totalRecoveredStroops: String(stats.total_recovered_stroops),
      totalIncineratedStroops: String(stats.total_incinerated_stroops),
      totalComplianceStroops: String(stats.total_compliance_stroops),
      totalPqDisarms: Number(stats.total_pq_disarms),
      totalDetonatorFeesStroops: String(stats.total_detonator_fees_stroops),
    },
    transactions: txs,
  };

  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments", "testnet.json"), JSON.stringify(dep, null, 2));
  console.log("\n🔥 SCORCHED EARTH v2.0 LIVE TESTNET DEPLOYMENT COMPLETE!");
  console.log("   ScorchedEarth  :", madId, `(${madSize} B)`);
  console.log("   BlackHole      :", blackHoleId, `(${blackHoleSize} B · 0 withdraw fns)`);
  console.log("   MadSmartAccount:", madAccountId, `(${madAcctSize} B · CustomAccountInterface)`);
  console.log("   Stats          :", dep.statsSnapshot);
  console.log("   Solvency       :", dep.solvencySnapshot);
}

main().catch((e) => {
  console.error("DEPLOY FAILED:", e);
  process.exit(1);
});
