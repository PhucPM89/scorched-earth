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
const PQ_ACCT_CONTEXT = new TextEncoder().encode("ScorchedEarth:MadAccount:v3:CAP87");
const P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const P256_HALF_N = P256_N >> 1n;

function genP256Passkey() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const uncompressed = spki.subarray(spki.length - 65);
  if (uncompressed[0] !== 0x04) throw new Error("Expected uncompressed 0x04 P-256 pubkey");
  return { privateKey, publicKey65: Buffer.from(uncompressed) };
}

function signP256Sha256LowS(privateKey, msgBuf) {
  const sig = Buffer.from(crypto.sign("sha256", msgBuf, { key: privateKey, dsaEncoding: "ieee-p1363" }));
  const r = sig.subarray(0, 32);
  let s = BigInt("0x" + sig.subarray(32, 64).toString("hex"));
  if (s > P256_HALF_N) s = P256_N - s;
  const sBuf = Buffer.from(s.toString(16).padStart(64, "0"), "hex");
  return Buffer.concat([r, sBuf]);
}

function i128Be16(val) {
  let n = BigInt(val);
  if (n < 0n) n = (1n << 128n) + n;
  return Buffer.from(n.toString(16).padStart(32, "0"), "hex");
}

function u64Be8(val) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(val));
  return b;
}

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
  const passkey1 = genP256Passkey();
  const passkey2 = genP256Passkey();

  // Deploy native Soroban CustomAccountInterface MadSmartAccount v3.0 (secp256r1 Passkey + Hot Ed25519 + CAP-87 ML-DSA-65)!
  const madAccountId = deployWasmViaCli(
    "target/wasm32v1-none/release/mad_account.wasm",
    funder.secret(),
    "MadSmartAccount v3.0 (3-Tier secp256r1 Passkey + CAP-87 ML-DSA-65)",
    "33" + saltBase.slice(2),
    [
      "--hot_ed25519_pk",
      hotPkBytes.toString("hex"),
      "--passkey_p256_pk",
      passkey1.publicKey65.toString("hex"),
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

  // 9. Vault #8 (25 XLM) — v3.0 LIVE secp256r1 PASSKEY ZERO-MEMPOOL-LEAK WITHDRAW + SEAL-911 SAFE-HARBOR!
  const v8 = await invoke(
    madId,
    "create_compliance_vault",
    [
      addr(funder.publicKey()),
      addr(XLM_SAC),
      str("Vault #8 · v3.0 Passkey + SEAL-911 Safe-Harbor"),
      bytes(hotPkBytes),
      addr(coldSafeHaven.publicKey()),
      addr(complianceSink.publicKey()),
      bytes(commit1),
      optBytes(pqKeys.publicKey),
      u32(1000), // 10% legal whitehat bounty / 90% instant recovery
      u32(100),
      u32(100),
      i128(250_000_000), // 25 XLM
    ],
    funder,
    "v3.0 · Create Vault #8 (25 XLM · secp256r1 Passkey + SEAL-911 Safe-Harbor + CAP-87)"
  );
  txs.push(v8.record);

  const bindPk8 = await invoke(
    madId,
    "bind_passkey_p256",
    [u64(8), bytes(passkey1.publicKey65), bytes(preimage1), bytes(commit2)],
    funder,
    "v3.0 · Bind 65-byte Hardware Passkey (secp256r1) to Vault #8"
  );
  txs.push(bindPk8.record);

  // Zero-Mempool-Leak Hardware Passkey Withdraw (5 XLM -> coldSafeHaven, nonce = 1 after bind_passkey_p256)
  const pkWithdrawAmt = 50_000_000n;
  const pkWithdrawMsg = Buffer.concat([
    Buffer.from("ScorchedEarth:v3:PASSKEY_WITHDRAW:"),
    Buffer.from(madId),
    u64Be8(8),
    u64Be8(1),
    Buffer.from(coldSafeHaven.publicKey()),
    i128Be16(pkWithdrawAmt),
  ]);
  const expectedHash8 = Buffer.from(
    await simRead(madId, "preview_passkey_withdraw_hash", [u64(8), addr(coldSafeHaven.publicKey()), i128(pkWithdrawAmt)], funder.publicKey())
  );
  const localHash8 = sha256(pkWithdrawMsg);
  if (!expectedHash8.equals(localHash8)) {
    throw new Error(`Passkey digest mismatch: ${expectedHash8.toString("hex")} != ${localHash8.toString("hex")}`);
  }
  const p256Sig8 = signP256Sha256LowS(passkey1.privateKey, pkWithdrawMsg);
  const hotSig8 = Buffer.from(stolenHotKey.sign(localHash8));
  const pkWithdrawTx = await invoke(
    madId,
    "withdraw_honest_passkey",
    [u64(8), addr(coldSafeHaven.publicKey()), i128(pkWithdrawAmt), bytes(p256Sig8), bytes(hotSig8)],
    funder,
    "v3.0 · LIVE Zero-Mempool-Leak Native secp256r1 Passkey Withdrawal (5.00 XLM, 0 Preimage On-Chain!)"
  );
  txs.push(pkWithdrawTx.record);

  // Arm Vault #8 (remaining 20 XLM), execute SEAL-911 Safe-Harbor Return (18 XLM instant to Cold Safe Haven, 2 XLM escrowed), then CAP-87 approves release!
  const escMsg8 = await simRead(madId, "preview_escape_msg", [u64(8), addr(hackerDest.publicKey()), i128(200_000_000)], funder.publicKey());
  const arm8 = await invoke(
    madId,
    "initiate_unverified_escape",
    [u64(8), addr(hackerDest.publicKey()), i128(200_000_000), bytes(stolenHotKey.sign(Buffer.from(escMsg8)))],
    funder,
    "v3.0 · Vault #8 Stolen key arms SEAL-911 Safe-Harbor Trap"
  );
  txs.push(arm8.record);

  const shCapMsg8 = await simRead(madId, "preview_capitulation_msg", [u64(8), addr(hackerDest.publicKey())], funder.publicKey());
  const shReturnTx = await invoke(
    madId,
    "accept_safe_harbor_return",
    [u64(8), addr(hackerDest.publicKey()), bytes(stolenHotKey.sign(Buffer.from(shCapMsg8)))],
    funder,
    "v3.0 · SEAL-911 Safe-Harbor Return: 18.00 XLM (90%) -> Cold Safe Haven, 2.00 XLM (10%) Compliance Escrow!"
  );
  txs.push(shReturnTx.record);

  const shApproveMsg8 = await simRead(madId, "preview_safe_harbor_msg", [u64(8), nativeToScVal(true, { type: "bool" })], funder.publicKey());
  const shApprovePqSig = ml_dsa65.sign(new Uint8Array(shApproveMsg8), pqKeys.secretKey, { context: PQ_VAULT_CONTEXT });
  const shApproveTx = await invoke(
    madId,
    "approve_safe_harbor_bounty",
    [u64(8), bytes(shApprovePqSig)],
    funder,
    "v3.0 · CAP-87 ML-DSA-65 Cold Guardian Attests Clean SEAL-911 Screening & Releases 2.00 XLM Legal Whitehat Bounty!"
  );
  txs.push(shApproveTx.record);

  // 10. LIVE MadSmartAccount v3.0 (3-Tier secp256r1 + CAP-87) Freeze + Atomic Key Rotation Proof!
  const acctFreezeMsg = await simRead(madAccountId, "preview_freeze_msg", [], funder.publicKey());
  const acctFreezeTx = await invoke(
    madAccountId,
    "trigger_mad_freeze",
    [bytes(stolenHotKey.sign(Buffer.from(acctFreezeMsg)))],
    funder,
    "v3.0 · MadSmartAccount (__check_auth) Emergency MAD Freeze Activated!"
  );
  txs.push(acctFreezeTx.record);

  const acctPqMsg = await simRead(
    madAccountId,
    "preview_pq_disarm_msg",
    [bytes(hotPkBytes), bytes(passkey2.publicKey65), bytes(commit2)],
    funder.publicKey()
  );
  const acctPqSig = ml_dsa65.sign(new Uint8Array(acctPqMsg), pqKeys.secretKey, { context: PQ_ACCT_CONTEXT });
  const acctDisarmTx = await invoke(
    madAccountId,
    "disarm_with_pq_guardian",
    [bytes(hotPkBytes), bytes(passkey2.publicKey65), bytes(commit2), bytes(acctPqSig)],
    funder,
    "v3.0 · MadSmartAccount Disarmed & Rotated Passkey via Native CAP-87 ML-DSA-65!"
  );
  txs.push(acctDisarmTx.record);

  const solv = await simRead(madId, "audit_solvency", [addr(XLM_SAC)], funder.publicKey());
  const stats = await simRead(madId, "get_stats", [], funder.publicKey());

  const dep = {
    version: "3.0.0",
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
      passkeyWithdrawTxHash: pkWithdrawTx.record.hash,
      safeHarborReturnTxHash: shReturnTx.record.hash,
      safeHarborApproveTxHash: shApproveTx.record.hash,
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
      totalSafeHarbors: Number(stats.total_safe_harbors ?? 0),
      totalPasskeyWithdraws: Number(stats.total_passkey_withdraws ?? 0),
      totalDetonatorFeesStroops: String(stats.total_detonator_fees_stroops),
    },
    transactions: txs,
  };

  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments", "testnet.json"), JSON.stringify(dep, null, 2));
  console.log("\n🔥 SCORCHED EARTH v3.0 LIVE TESTNET DEPLOYMENT COMPLETE!");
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
