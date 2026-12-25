import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
  rpc,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RPC_URL = "https://soroban-testnet.stellar.org";
const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const DURESS_PQ_CTX = new TextEncoder().encode("ScorchedEarth:DuressVault:v5");
const server = new rpc.Server(RPC_URL);
const sha256 = (b) => crypto.createHash("sha256").update(b).digest();

// NIST P-256 curve order for low-S normalization (CAP-51 strict requirement!)
const P256_N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const P256_HALF_N = P256_N >> 1n;

function genP256() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const spki = publicKey.export({ format: "der", type: "spki" });
  const pk65 = spki.subarray(spki.length - 65);
  return { pk65, privateKey };
}

function signP256LowS(privateKey, digest32) {
  // Sign pre-hashed 32-byte digest with P-256 ECDSA IEEE P1363 (64 bytes r||s) + normalize low-S
  const raw = crypto.sign(null, digest32, { key: privateKey, dsaEncoding: "ieee-p1363" });
  // Note: Node crypto.sign(null) with ECDSA does not work on all Node versions; use ecdsa sign with custom hash or createSign
  return raw;
}

// Pure JS P-256 prehash ECDSA signer with guaranteed low-S (zero external dep needed!)
const P256_P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const P256_A = P256_P - 3n;
const P256_GX = BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296");
const P256_GY = BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5");
const mod = (a, m) => ((a % m) + m) % m;
function modInv(a, m) {
  let t = 0n, nt = 1n, r = m, nr = mod(a, m);
  while (nr !== 0n) { const q = r / nr; [t, nt] = [nt, t - q * nt]; [r, nr] = [nr, r - q * nr]; }
  return mod(t, m);
}
function pAdd(p1, p2) {
  if (!p1) return p2; if (!p2) return p1;
  const [x1, y1] = p1, [x2, y2] = p2;
  if (x1 === x2) {
    if (mod(y1 + y2, P256_P) === 0n) return null;
    const l = mod((3n * x1 * x1 + P256_A) * modInv(2n * y1, P256_P), P256_P);
    const x3 = mod(l * l - 2n * x1, P256_P);
    return [x3, mod(l * (x1 - x3) - y1, P256_P)];
  }
  const l = mod((y2 - y1) * modInv(x2 - x1, P256_P), P256_P);
  const x3 = mod(l * l - x1 - x2, P256_P);
  return [x3, mod(l * (x1 - x3) - y1, P256_P)];
}
function pMul(pt, k) {
  let r = null, c = pt, e = mod(k, P256_N);
  while (e > 0n) { if (e & 1n) r = pAdd(r, c); c = pAdd(c, c); e >>= 1n; }
  return r;
}
function genP256Pure() {
  const sk = mod(BigInt("0x" + crypto.randomBytes(32).toString("hex")), P256_N - 1n) + 1n;
  const [x, y] = pMul([P256_GX, P256_GY], sk);
  const pk65 = Buffer.concat([Buffer.from([0x04]), Buffer.from(x.toString(16).padStart(64, "0"), "hex"), Buffer.from(y.toString(16).padStart(64, "0"), "hex")]);
  return { sk, pk65 };
}
function signP256Pure(sk, digest32) {
  const z = BigInt("0x" + Buffer.from(digest32).toString("hex"));
  while (true) {
    const k = mod(BigInt("0x" + crypto.randomBytes(32).toString("hex")), P256_N - 1n) + 1n;
    const [rx] = pMul([P256_GX, P256_GY], k);
    const r = mod(rx, P256_N);
    if (r === 0n) continue;
    let s = mod(modInv(k, P256_N) * (z + r * sk), P256_N);
    if (s === 0n) continue;
    if (s > P256_HALF_N) s = P256_N - s;
    return Buffer.concat([Buffer.from(r.toString(16).padStart(64, "0"), "hex"), Buffer.from(s.toString(16).padStart(64, "0"), "hex")]);
  }
}

async function retry(fn, label) {
  for (let i = 1; i <= 5; i++) {
    try { return await fn(); } catch (e) {
      if (i === 5) throw e;
      await new Promise((r) => setTimeout(r, i * 2500));
    }
  }
}
async function fundKp() {
  const kp = Keypair.random();
  const r = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!r.ok) throw new Error(`Friendbot ${r.status}`);
  await new Promise((res) => setTimeout(res, 2000));
  return kp;
}
async function sendTx(kp, op, label) {
  return retry(async () => {
    const acc = await server.getAccount(kp.publicKey());
    const built = new TransactionBuilder(acc, { fee: "5000000", networkPassphrase: Networks.TESTNET })
      .addOperation(op).setTimeout(120).build();
    const sim = await server.simulateTransaction(built);
    if (rpc.Api.isSimulationError(sim)) throw new Error(`${label} sim error: ${sim.error}`);
    const prep = await server.prepareTransaction(built);
    prep.sign(kp);
    const sent = await server.sendTransaction(prep);
    if (sent.status === "ERROR") throw new Error(`${label} send ERROR`);
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const res = await server.getTransaction(sent.hash);
      if (res.status === "SUCCESS") {
        console.log(`OK [${label}] TX=${sent.hash} ledger=${res.ledger} minResourceFee=${sim.minResourceFee}`);
        return { hash: sent.hash, ledger: res.ledger, minResourceFee: sim.minResourceFee, retval: res.returnValue ? scValToNative(res.returnValue) : null, raw: res };
      }
      if (res.status === "FAILED") throw new Error(`${label} FAILED`);
    }
    throw new Error(`${label} timeout`);
  }, label);
}
async function simRead(kp, cid, method, args = []) {
  const acc = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(cid).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(`${method}: ${"error" in sim ? sim.error : "err"}`);
  return scValToNative(sim.result.retval);
}

async function main() {
  const wasmPath = path.join(ROOT, "target/wasm32v1-none/release/duress_vault.optimized.wasm");
  const wasm = fs.readFileSync(wasmPath);
  const [owner, coldHaven, kidnapper, hacker] = await Promise.all([fundKp(), fundKp(), fundKp(), fundKp()]);

  await sendTx(owner, Operation.uploadContractWasm({ wasm }), "upload-duress-vault");
  const wasmHash = sha256(wasm);
  const dep = await sendTx(
    owner,
    Operation.createCustomContract({ address: Address.fromString(owner.publicKey()), wasmHash, salt: crypto.randomBytes(32), constructorArgs: [] }),
    "deploy-duress-vault"
  );
  const cid = Address.fromScVal(dep.raw.returnValue).toString();
  console.log("ScorchedDuressVault ID:", cid);

  // Vault #1: Silent Duress secp256r1 Passkey ($5 Wrench Defense) + CAP-87 ML-DSA-65 95% Rescue!
  const realP = genP256Pure();
  const duressP = genP256Pure();
  const pq1 = ml_dsa65.keygen();
  const ed1 = Keypair.random();
  const salt1 = crypto.randomBytes(32);
  const [realC1, duressC1] = await Promise.all([
    simRead(owner, cid, "compute_pk_commit", [xdr.ScVal.scvBytes(salt1), xdr.ScVal.scvBytes(realP.pk65)]),
    simRead(owner, cid, "compute_pk_commit", [xdr.ScVal.scvBytes(salt1), xdr.ScVal.scvBytes(duressP.pk65)]),
  ]);

  const v1Tx = await sendTx(
    owner,
    new Contract(cid).call(
      "create_duress_vault",
      Address.fromString(owner.publicKey()).toScVal(),
      Address.fromString(XLM_SAC).toScVal(),
      Address.fromString(coldHaven.publicKey()).toScVal(),
      nativeToScVal("Silent Duress Passkey Vault", { type: "string" }),
      xdr.ScVal.scvBytes(salt1),
      xdr.ScVal.scvBytes(Buffer.from(realC1)),
      xdr.ScVal.scvBytes(Buffer.from(duressC1)),
      xdr.ScVal.scvBytes(Buffer.from(pq1.publicKey)),
      xdr.ScVal.scvBytes(ed1.rawPublicKey()),
      nativeToScVal(100_000_000n, { type: "i128" }),
      nativeToScVal(5_000_000n, { type: "i128" })
    ),
    "create-duress-vault-1"
  );
  const vid1 = Number(v1Tx.retval);

  // Victim scans Duress Passkey -> SUCCEEDS cleanly with 5 XLM decoy, 0 alert event, silently locks 95 XLM!
  const wdDigest = await simRead(owner, cid, "preview_unified_withdraw_hash", [
    nativeToScVal(BigInt(vid1), { type: "u64" }),
    Address.fromString(kidnapper.publicKey()).toScVal(),
    nativeToScVal(5_000_000n, { type: "i128" }),
    nativeToScVal(0n, { type: "u64" }),
  ]);
  const duressSig = signP256Pure(duressP.sk, wdDigest);
  const duressTx = await sendTx(
    owner,
    new Contract(cid).call(
      "withdraw_passkey_unified",
      nativeToScVal(BigInt(vid1), { type: "u64" }),
      xdr.ScVal.scvBytes(duressP.pk65),
      Address.fromString(kidnapper.publicKey()).toScVal(),
      nativeToScVal(5_000_000n, { type: "i128" }),
      xdr.ScVal.scvBytes(duressSig)
    ),
    "silent-duress-5pct-decoy-lock-95pct"
  );

  // Once victim is physically safe -> CAP-87 ML-DSA-65 Cold Guardian sweeps 95 XLM to Cold Safe Haven!
  const pqMsg = await simRead(owner, cid, "preview_pq_recovery_msg", [nativeToScVal(BigInt(vid1), { type: "u64" }), nativeToScVal(1n, { type: "u64" })]);
  const pqSig = ml_dsa65.sign(new Uint8Array(Buffer.from(pqMsg)), pq1.secretKey, { context: DURESS_PQ_CTX });
  const rescueTx = await sendTx(
    owner,
    new Contract(cid).call("recover_after_duress_pq", nativeToScVal(BigInt(vid1), { type: "u64" }), xdr.ScVal.scvBytes(Buffer.from(pqSig))),
    "cap87-pq-rescue-95pct-after-duress"
  );

  // Vault #2: Reverse-Dutch Decaying Whitehat Bounty (20% -> 5% per ledger!)
  const realP2 = genP256Pure();
  const duressP2 = genP256Pure();
  const pq2 = ml_dsa65.keygen();
  const ed2 = Keypair.random();
  const salt2 = crypto.randomBytes(32);
  const [realC2, duressC2] = await Promise.all([
    simRead(owner, cid, "compute_pk_commit", [xdr.ScVal.scvBytes(salt2), xdr.ScVal.scvBytes(realP2.pk65)]),
    simRead(owner, cid, "compute_pk_commit", [xdr.ScVal.scvBytes(salt2), xdr.ScVal.scvBytes(duressP2.pk65)]),
  ]);
  const v2Tx = await sendTx(
    owner,
    new Contract(cid).call(
      "create_duress_vault",
      Address.fromString(owner.publicKey()).toScVal(),
      Address.fromString(XLM_SAC).toScVal(),
      Address.fromString(coldHaven.publicKey()).toScVal(),
      nativeToScVal("Reverse-Dutch SPNE Vault", { type: "string" }),
      xdr.ScVal.scvBytes(salt2),
      xdr.ScVal.scvBytes(Buffer.from(realC2)),
      xdr.ScVal.scvBytes(Buffer.from(duressC2)),
      xdr.ScVal.scvBytes(Buffer.from(pq2.publicKey)),
      xdr.ScVal.scvBytes(ed2.rawPublicKey()),
      nativeToScVal(100_000_000n, { type: "i128" }),
      nativeToScVal(5_000_000n, { type: "i128" })
    ),
    "create-reverse-dutch-vault-2"
  );
  const vid2 = Number(v2Tx.retval);
  const armTx = await sendTx(
    owner,
    new Contract(cid).call(
      "arm_reverse_dutch_mad",
      nativeToScVal(BigInt(vid2), { type: "u64" }),
      nativeToScVal(10, { type: "u32" }),
      nativeToScVal(2000, { type: "u32" }),
      nativeToScVal(500, { type: "u32" })
    ),
    "arm-reverse-dutch-20pct-to-5pct"
  );
  // Wait ~10s (~2 ledgers) so bounty visibly decays below 20% -> hacker forced to surrender!
  await new Promise((r) => setTimeout(r, 10000));
  const capMsg = await simRead(owner, cid, "preview_decay_capitulation_msg", [
    nativeToScVal(BigInt(vid2), { type: "u64" }),
    Address.fromString(hacker.publicKey()).toScVal(),
  ]);
  const edSig = ed2.sign(Buffer.from(capMsg));
  const capTx = await sendTx(
    owner,
    new Contract(cid).call(
      "accept_decaying_capitulation",
      nativeToScVal(BigInt(vid2), { type: "u64" }),
      Address.fromString(hacker.publicKey()).toScVal(),
      xdr.ScVal.scvBytes(edSig)
    ),
    "accept-reverse-dutch-decaying-capitulation"
  );

  const stats = await simRead(owner, cid, "get_stats");
  const sol = await simRead(owner, cid, "audit_solvency", [Address.fromString(XLM_SAC).toScVal()]);
  console.log("LIVE STATS:", stats, "CAP RECEIPT:", capTx.retval);
  console.log("SOLVENCY:", sol);
  if (!sol.is_solvent || sol.live_balance !== sol.total_accounted) throw new Error("Solvency drift!");

  const manifest = {
    version: "5.0.0",
    deployedAt: new Date().toISOString(),
    contractId: cid,
    wasmSizeBytes: wasm.length,
    txs: {
      deploy: { hash: dep.hash, ledger: dep.ledger },
      silentDuressDecoy5Pct: { hash: duressTx.hash, ledger: duressTx.ledger, minResourceFee: duressTx.minResourceFee },
      pqGuardianRescue95Pct: { hash: rescueTx.hash, ledger: rescueTx.ledger, minResourceFee: rescueTx.minResourceFee },
      armReverseDutch: { hash: armTx.hash, ledger: armTx.ledger },
      acceptDecayingCapitulation: {
        hash: capTx.hash,
        ledger: capTx.ledger,
        effectiveBountyBps: Number(capTx.retval?.effective_bounty_bps || 0),
        whitehatBountyStroops: String(capTx.retval?.whitehat_bounty || 0),
        victimRecoveredStroops: String(capTx.retval?.victim_recovered || 0),
      },
    },
    stats: {
      vaultCount: Number(stats.vault_count),
      totalWithdrawals: Number(stats.total_withdrawals),
      totalPqDuressRecoveries: Number(stats.total_pq_duress_recoveries),
      totalReverseDutch: Number(stats.total_reverse_dutch),
      totalRescuedStroops: String(stats.total_rescued_stroops),
    },
    solvency: { live: String(sol.live_balance), accounted: String(sol.total_accounted), isSolvent: Boolean(sol.is_solvent) },
  };
  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments/v5-duress-vault.json"), JSON.stringify(manifest, null, 2));
  console.log("=== SCORCHEDEARTH v5.0 SILENT DURESS + REVERSE-DUTCH LIVE ON TESTNET! ===");
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
