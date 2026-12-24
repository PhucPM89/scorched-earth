import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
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
const ROOT = path.resolve(__dirname, "..");

const RPC_URL = "https://soroban-testnet.stellar.org";
const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const STELLAR_BIN = "C:\\Users\\minhp\\tools\\stellar-cli\\stellar.exe";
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

function deployWasmViaCli(wasmRelPath, secretKey, label, saltHex) {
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
  const tx = new TransactionBuilder(acc, { fee: "1000000", networkPassphrase: Networks.TESTNET })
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
  for (let i = 0; i < 30 && getRes.status === "NOT_FOUND"; i++) {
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
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest();

async function main() {
  const secretsPath = path.join(ROOT, ".secrets.local.json");
  let s = fs.existsSync(secretsPath) ? JSON.parse(fs.readFileSync(secretsPath, "utf8")) : {};
  const funder = s.funderSecret ? Keypair.fromSecret(s.funderSecret) : Keypair.random();
  const coldSafeHaven = s.coldSafeHavenSecret ? Keypair.fromSecret(s.coldSafeHavenSecret) : Keypair.random();
  const hackerDest = s.hackerDestSecret ? Keypair.fromSecret(s.hackerDestSecret) : Keypair.random();
  const detonator = s.detonatorSecret ? Keypair.fromSecret(s.detonatorSecret) : Keypair.random();
  // Intentionally published Testnet stolen hot key for live interactive MAD duel!
  const stolenHotKey = s.publicDemoHotSecret ? Keypair.fromSecret(s.publicDemoHotSecret) : Keypair.random();

  fs.writeFileSync(
    secretsPath,
    JSON.stringify(
      {
        funderSecret: funder.secret(),
        coldSafeHavenSecret: coldSafeHaven.secret(),
        hackerDestSecret: hackerDest.secret(),
        detonatorSecret: detonator.secret(),
        publicDemoHotSecret: stolenHotKey.secret(),
      },
      null,
      2
    )
  );

  console.log("🔑 Funding Testnet Funder, ColdSafeHaven, HackerDest & Detonator Bot via Friendbot...");
  await Promise.all([
    friendbot(funder.publicKey()),
    friendbot(coldSafeHaven.publicKey()),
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
    "ScorchedEarth (MAD Custody)",
    "22" + saltBase.slice(2)
  );

  const blackHoleSize = fs.statSync(path.join(ROOT, "target/wasm32v1-none/release/black_hole.wasm")).size;
  const madSize = fs.statSync(path.join(ROOT, "target/wasm32v1-none/release/scorched_earth.wasm")).size;
  const txs = [];

  // 1. Init ScorchedEarth with immutable BlackHole contract
  const initRes = await invoke(madId, "init", [addr(blackHoleId)], funder, "Bind immutable 0-withdraw BlackHole Burn Pit");
  txs.push(initRes.record);

  const preimage1 = sha256(Buffer.from("ScorchedEarth:2FA:Preimage:1"));
  const commit1 = sha256(preimage1);
  const hotPkBytes = stolenHotKey.rawPublicKey();

  // 2. Vault #1 (20 XLM) — Prove NASH EQUILIBRIUM OUTCOME A (80/20 Capitulation!)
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
      i128(200_000_000), // 20 XLM
    ],
    funder,
    "Create Vault #1 (20 XLM · 80/20 MAD Equilibrium)"
  );
  txs.push(v1.record);

  const escMsg1 = await simRead(
    madId,
    "preview_escape_msg",
    [u64(1), addr(hackerDest.publicKey()), i128(200_000_000)],
    funder.publicKey()
  );
  const escSig1 = stolenHotKey.sign(Buffer.from(escMsg1));
  const arm1 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(1), addr(hackerDest.publicKey()), i128(200_000_000), bytes(escSig1)],
    funder,
    "Stolen hot key triggers unverified escape on Vault #1 -> ARMS MAD!"
  );
  txs.push(arm1.record);

  const capMsg1 = await simRead(
    madId,
    "preview_capitulation_msg",
    [u64(1), addr(hackerDest.publicKey())],
    funder.publicKey()
  );
  const capSig1 = stolenHotKey.sign(Buffer.from(capMsg1));
  const cap1 = await invoke(
    madId,
    "accept_capitulation",
    [u64(1), addr(hackerDest.publicKey()), bytes(capSig1)],
    funder,
    "Rational hacker capitulates on Vault #1 -> 16 XLM (80%) Victim / 4 XLM (20%) Hacker"
  );
  txs.push(cap1.record);

  // 3. Vault #2 (10 XLM) — Prove CREDIBLE DETERRENT OUTCOME B (99% BlackHole Burn + 1% Detonator Bot!)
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
      u32(1), // 1 ledger window so detonator fires immediately
      i128(100_000_000), // 10 XLM
    ],
    funder,
    "Create Vault #2 (10 XLM · BlackHole Incineration Proof)"
  );
  txs.push(v2.record);

  const escMsg2 = await simRead(
    madId,
    "preview_escape_msg",
    [u64(2), addr(hackerDest.publicKey()), i128(100_000_000)],
    funder.publicKey()
  );
  const escSig2 = stolenHotKey.sign(Buffer.from(escMsg2));
  const arm2 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(2), addr(hackerDest.publicKey()), i128(100_000_000), bytes(escSig2)],
    funder,
    "Defiant hacker triggers unverified escape on Vault #2 -> refuses to capitulate!"
  );
  txs.push(arm2.record);

  // Wait 1 ledger (~6s) then Detonator Bot fires live!
  await new Promise((r) => setTimeout(r, 6500));
  const det2 = await invoke(
    madId,
    "detonate_burn_pit",
    [u64(2), addr(detonator.publicKey())],
    detonator,
    "Permissionless Detonator Bot burns 9.90 XLM to BlackHole forever (+0.10 XLM fee, 0 XLM to hacker!)"
  );
  txs.push(det2.record);

  // 4. Vault #3 (15 XLM) — Live Active Interactive Duel Vault (window = 2 ledgers)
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
      i128(150_000_000), // 15 XLM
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

  // 6. Vault #5 (5 XLM) — Attack Lab Armed Countdown Guard (50,000 ledger window)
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

  const escMsg5 = await simRead(
    madId,
    "preview_escape_msg",
    [u64(5), addr(hackerDest.publicKey()), i128(50_000_000)],
    funder.publicKey()
  );
  const arm5 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(5), addr(hackerDest.publicKey()), i128(50_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg5)))],
    funder,
    "Arm Vault #5 (50,000-ledger window for live Attack Lab)"
  );
  txs.push(arm5.record);

  const solv = await simRead(madId, "audit_solvency", [addr(XLM_SAC)], funder.publicKey());
  const stats = await simRead(madId, "get_stats", [], funder.publicKey());

  const dep = {
    version: "1.0.0",
    deployedAt: new Date().toISOString(),
    network: "Stellar Protocol 30 Testnet",
    rpcUrl: RPC_URL,
    mainnetHorizonUrl: "https://horizon.stellar.org",
    xlmSacAddress: XLM_SAC,
    funderAddress: funder.publicKey(),
    coldSafeHavenAddress: coldSafeHaven.publicKey(),
    hackerDestAddress: hackerDest.publicKey(),
    detonatorAddress: detonator.publicKey(),
    // Intentionally public Testnet stolen hot key (ZERO admin privilege — ONLY used for interactive MAD duel!)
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
    },
    proofs: {
      capitulationTxHash: cap1.record.hash,
      capitulationExplorerUrl: cap1.record.explorerUrl,
      detonationTxHash: det2.record.hash,
      detonationExplorerUrl: det2.record.explorerUrl,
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
      totalDetonatorFeesStroops: String(stats.total_detonator_fees_stroops),
    },
    transactions: txs,
  };

  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments", "testnet.json"), JSON.stringify(dep, null, 2));
  console.log("\n🔥 SCORCHED EARTH LIVE TESTNET DEPLOYMENT COMPLETE!");
  console.log("   ScorchedEarth:", madId, `(${madSize} B)`);
  console.log("   BlackHole    :", blackHoleId, `(${blackHoleSize} B · 0 withdraw fns)`);
  console.log("   Solvency     :", dep.solvencySnapshot);
}

main().catch((e) => {
  console.error("DEPLOY FAILED:", e);
  process.exit(1);
});
