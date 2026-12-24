import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { DEPLOYMENT } from "@/lib/deployment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const server = new rpc.Server(DEPLOYMENT.rpcUrl);
const u32 = (n: number) => nativeToScVal(Number(n), { type: "u32" });
const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "i128" });
const str = (s: string) => nativeToScVal(s, { type: "string" });
const addr = (a: string) => Address.fromString(a).toScVal();
const bytes = (buf: Uint8Array | Buffer) => nativeToScVal(Buffer.from(buf), { type: "bytes" });

function loadRelayerSecrets(): { funderSecret: string | null; detonatorSecret: string | null } {
  let funderSecret = process.env.SCORCHED_RELAYER_SECRET?.trim() || null;
  let detonatorSecret = process.env.SCORCHED_DETONATOR_SECRET?.trim() || null;
  if (!funderSecret || !detonatorSecret) {
    try {
      const localPath = path.resolve(process.cwd(), "..", ".secrets.local.json");
      if (fs.existsSync(localPath)) {
        const parsed = JSON.parse(fs.readFileSync(localPath, "utf8"));
        funderSecret = funderSecret || parsed.funderSecret?.trim() || null;
        detonatorSecret = detonatorSecret || parsed.detonatorSecret?.trim() || null;
      }
    } catch {
      // ignore on serverless
    }
  }
  return { funderSecret, detonatorSecret };
}

async function simRead(contractId: string, method: string, args: ReturnType<typeof nativeToScVal>[], sourcePub: string) {
  const acc = await server.getAccount(sourcePub);
  const tx = new TransactionBuilder(acc, { fee: "10000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const res = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(res) || !res.result) {
    throw new Error(`${method} sim failed: ${"error" in res ? res.error : "unknown"}`);
  }
  return scValToNative(res.result.retval);
}

async function invokeTx(contractId: string, method: string, args: ReturnType<typeof nativeToScVal>[], signer: Keypair) {
  const acc = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`sendTransaction ERROR: ${JSON.stringify(sent.errorResult)}`);
  }
  let got = await server.getTransaction(sent.hash);
  for (let i = 0; i < 24 && got.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    got = await server.getTransaction(sent.hash);
  }
  if (got.status !== "SUCCESS") {
    throw new Error(`TX ${sent.hash} ended with status=${got.status}`);
  }
  const retval = got.returnValue ? scValToNative(got.returnValue) : null;
  return {
    txHash: sent.hash,
    ledger: got.ledger,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
    retval,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");
    const vaultId = Number(body.vaultId || 0);
    const amountXlm = Math.min(20, Math.max(1, Number(body.amountXlm || 5)));

    const { funderSecret, detonatorSecret } = loadRelayerSecrets();
    if (!funderSecret || !detonatorSecret) {
      return NextResponse.json(
        { error: "Testnet relayer env vars not configured on server" },
        { status: 503 }
      );
    }

    const funder = Keypair.fromSecret(funderSecret);
    const detonator = Keypair.fromSecret(detonatorSecret);
    const stolenHotKey = Keypair.fromSecret(DEPLOYMENT.publicStolenHotKey.secretKey);
    const seId = DEPLOYMENT.contracts.scorchedEarth;

    if (action === "spawn") {
      const preimage = crypto.createHash("sha256").update(`ScorchedEarth:Duel:${Date.now()}`).digest();
      const commit = crypto.createHash("sha256").update(preimage).digest();
      const stroops = BigInt(Math.round(amountXlm * 1e7));
      const res = await invokeTx(
        seId,
        "create_vault",
        [
          addr(funder.publicKey()),
          addr(DEPLOYMENT.xlmSacAddress),
          str(`Live Judge Duel Vault (${amountXlm} XLM)`),
          bytes(stolenHotKey.rawPublicKey()),
          addr(DEPLOYMENT.coldSafeHavenAddress),
          bytes(commit),
          u32(2000), // 20% hacker / 80% victim
          u32(100), // 1% detonator bot / 99% BlackHole
          u32(2), // 2-ledger window (~10s) so judges can test both paths fast!
          i128(stroops),
        ],
        funder
      );
      return NextResponse.json({
        ok: true,
        action: "spawn",
        vaultId: Number(res.retval),
        amountXlm,
        txHash: res.txHash,
        ledger: res.ledger,
        explorerUrl: res.explorerUrl,
        summary: `Spawned Live Vault #${Number(res.retval)} (${amountXlm} XLM · 80/20 Nash · 2-ledger MAD window)`,
      });
    }

    if (!vaultId || vaultId < 1) {
      return NextResponse.json({ error: "vaultId required" }, { status: 400 });
    }

    if (action === "escape") {
      const v = await simRead(seId, "get_vault", [u64(vaultId)], funder.publicKey());
      const bal = BigInt(v.balance);
      if (Number(v.status) !== 0) {
        return NextResponse.json({ error: `Vault #${vaultId} is not Active (status=${v.status}). Spawn a fresh duel vault.` }, { status: 409 });
      }
      const escMsg = await simRead(
        seId,
        "preview_escape_msg",
        [u64(vaultId), addr(DEPLOYMENT.hackerDestAddress), i128(bal)],
        funder.publicKey()
      );
      const escSig = stolenHotKey.sign(Buffer.from(escMsg));
      const res = await invokeTx(
        seId,
        "initiate_unverified_escape",
        [u64(vaultId), addr(DEPLOYMENT.hackerDestAddress), i128(bal), bytes(escSig)],
        funder
      );
      const updated = await simRead(seId, "get_vault", [u64(vaultId)], funder.publicKey());
      return NextResponse.json({
        ok: true,
        action: "escape",
        vaultId,
        txHash: res.txHash,
        ledger: res.ledger,
        detonateAfterLedger: Number(updated.detonation_ledger),
        explorerUrl: res.explorerUrl,
        summary: `MAD ARMED on Vault #${vaultId}! Unverified escape intercepted without 2FA — Detonator unlock at ledger #${Number(updated.detonation_ledger)}.`,
      });
    }

    if (action === "capitulate") {
      const capMsg = await simRead(
        seId,
        "preview_capitulation_msg",
        [u64(vaultId), addr(DEPLOYMENT.hackerDestAddress)],
        funder.publicKey()
      );
      const capSig = stolenHotKey.sign(Buffer.from(capMsg));
      const res = await invokeTx(
        seId,
        "accept_capitulation",
        [u64(vaultId), addr(DEPLOYMENT.hackerDestAddress), bytes(capSig)],
        funder
      );
      const r = res.retval;
      const rescued = Number(r?.victim_recovered || 0) / 1e7;
      const bounty = Number(r?.hacker_bounty || 0) / 1e7;
      return NextResponse.json({
        ok: true,
        action: "capitulate",
        vaultId,
        rescuedXlm: rescued,
        bountyXlm: bounty,
        txHash: res.txHash,
        ledger: res.ledger,
        explorerUrl: res.explorerUrl,
        summary: `NASH EQUILIBRIUM EXECUTED on Vault #${vaultId}: ${rescued.toFixed(2)} XLM (80%) returned to Victim Cold Safe Haven, ${bounty.toFixed(2)} XLM (20%) paid cleanly to Hacker!`,
      });
    }

    if (action === "detonate") {
      // Wait up to 15s if detonation ledger is 1-2 ledgers away so UX never fails mid-demo
      for (let attempt = 0; attempt < 5; attempt++) {
        const v = await simRead(seId, "get_vault", [u64(vaultId)], detonator.publicKey());
        const stats = await simRead(seId, "get_stats", [], detonator.publicKey());
        if (Number(stats.ledger_sequence) >= Number(v.detonation_ledger)) break;
        await new Promise((r) => setTimeout(r, 3500));
      }
      const res = await invokeTx(
        seId,
        "detonate_burn_pit",
        [u64(vaultId), addr(detonator.publicKey())],
        detonator
      );
      const r = res.retval;
      const burned = Number(r?.incinerated_stroops || 0) / 1e7;
      const botReward = Number(r?.detonator_reward || 0) / 1e7;
      return NextResponse.json({
        ok: true,
        action: "detonate",
        vaultId,
        burnedXlm: burned,
        botRewardXlm: botReward,
        txHash: res.txHash,
        ledger: res.ledger,
        explorerUrl: res.explorerUrl,
        summary: `SCORCHED EARTH DETONATED on Vault #${vaultId}: ${burned.toFixed(2)} XLM (99%) permanently trapped in BlackHole, ${botReward.toFixed(2)} XLM (1%) paid to Detonator Bot, 0.00 XLM to Hacker!`,
      });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live duel execution failed" },
      { status: 500 }
    );
  }
}
