"use client";

import { useState } from "react";
import {
  Flame,
  Skull,
  ShieldCheck,
  Zap,
  ExternalLink,
  Plus,
  AlertTriangle,
  KeyRound,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import type { LiveStatePayload } from "./SolvencyView";

interface DuelLog {
  id: string;
  action: string;
  vaultId: number;
  summary: string;
  txHash: string;
  ledger: number;
  explorerUrl: string;
  tone: "emerald" | "red" | "orange" | "zinc";
}

export default function MadDuelArena({
  state,
  onRefresh,
}: {
  state: LiveStatePayload | null;
  onRefresh: () => Promise<void>;
}) {
  const [selectedVaultId, setSelectedVaultId] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<DuelLog[]>([]);

  const interactiveVaults = (state?.vaults || []).filter((v) => v.id !== 4 && v.id !== 5);
  const activeOrArmed = interactiveVaults.filter(
    (v) => v.status === "Active" || v.status === "MadArmed"
  );
  const currentVault =
    interactiveVaults.find((v) => v.id === selectedVaultId) ||
    activeOrArmed[activeOrArmed.length - 1] ||
    interactiveVaults[interactiveVaults.length - 1] ||
    null;

  async function runAction(action: "spawn" | "escape" | "capitulate" | "detonate", vaultId?: number) {
    setBusyAction(action);
    setError(null);
    try {
      const res = await fetch("/api/mad/duel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, vaultId, amountXlm: 5 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      const tone: DuelLog["tone"] =
        action === "capitulate"
          ? "emerald"
          : action === "detonate"
          ? "red"
          : action === "escape"
          ? "orange"
          : "zinc";
      setLogs((prev) => [
        {
          id: `${Date.now()}-${action}`,
          action,
          vaultId: json.vaultId,
          summary: json.summary,
          txHash: json.txHash,
          ledger: json.ledger,
          explorerUrl: json.explorerUrl,
          tone,
        },
        ...prev.slice(0, 6),
      ]);
      if (action === "spawn" && json.vaultId) {
        setSelectedVaultId(json.vaultId);
      }
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
    } finally {
      setBusyAction(null);
    }
  }

  const vaultStatus = currentVault?.status || "Active";
  const amount = currentVault?.amountXlm || 0;
  const isArmed = vaultStatus === "MadArmed";
  const isActive = vaultStatus === "Active";
  const isTerminal = vaultStatus === "Capitulated" || vaultStatus === "Incinerated";
  const ledgersLeft =
    currentVault && state?.ledgerSequence
      ? Math.max(0, currentVault.detonateAfterLedger - state.ledgerSequence)
      : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs mono uppercase tracking-[0.2em] text-orange-400">
            <KeyRound className="w-3.5 h-3.5" />
            Live Protocol 30 Interactive Duel Console
          </div>
          <h1 className="mt-2 text-3xl sm:text-4xl font-medium tracking-[-0.035em] text-white">
            Play Both Endings as the Attacker
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-stone-400">
            Every button below broadcasts a real Soroban Protocol 30 Testnet transaction with verifiable Stellar Expert receipts. Spawn a fresh 5 XLM vault, attempt a stolen-key escape without 2FA, and choose either <strong className="text-emerald-300 font-medium">80/20 Nash Capitulation</strong> or <strong className="text-rose-300 font-medium">99% BlackHole Incineration</strong>.
          </p>
        </div>

        <button
          onClick={() => runAction("spawn")}
          disabled={busyAction !== null}
          className="px-4 py-2.5 rounded-xl bg-white hover:bg-stone-200 text-[#080708] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {busyAction === "spawn" ? "Minting 5 XLM Vault..." : "Spawn Fresh 5 XLM Vault"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Active Duel Stage */}
        <div className="lg:col-span-7 obsidian-card p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] mono text-stone-500">TARGET VAULT:</span>
            {interactiveVaults.map((v) => {
              const selected = currentVault?.id === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setSelectedVaultId(v.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs mono border transition-colors ${
                    selected
                      ? "bg-white text-[#080708] border-white font-semibold"
                      : "bg-white/[0.03] border-white/10 text-stone-400 hover:border-white/25 hover:text-white"
                  }`}
                >
                  #{v.id} · {v.status} ({v.amountXlm.toFixed(0)} XLM)
                </button>
              );
            })}
          </div>

          {currentVault && (
            <div
              className={`p-5 rounded-xl border transition-all ${
                isArmed
                  ? "bg-rose-950/25 border-rose-500/50"
                  : vaultStatus === "Capitulated"
                  ? "bg-emerald-950/20 border-emerald-500/40"
                  : vaultStatus === "Incinerated"
                  ? "bg-black/70 border-rose-900/50"
                  : "bg-[#0d0c0e] border-white/10"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <div className="text-[11px] mono text-stone-400">
                    VAULT #{currentVault.id} · STOLEN HOT ED25519 KEY LOADED
                  </div>
                  <div className="tabular-nums text-3xl font-medium text-white mt-1">
                    {amount.toFixed(2)} <span className="text-base text-stone-400">XLM</span>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs mono font-semibold border ${
                    isArmed
                      ? "bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse"
                      : vaultStatus === "Capitulated"
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                      : vaultStatus === "Incinerated"
                      ? "bg-rose-950 border-rose-700 text-rose-300"
                      : "bg-white/10 border-white/20 text-white"
                  }`}
                >
                  {isArmed ? "MAD ARMED" : vaultStatus.toUpperCase()}
                </span>
              </div>

              {isActive && (
                <div className="space-y-3">
                  <p className="text-xs text-stone-300 leading-relaxed">
                    <strong className="text-white">Step 1:</strong> You stole the server&apos;s Ed25519 hot key, but you do <em>not</em> possess the victim&apos;s off-chain SHA-256 hash-chain 2FA preimage. Attempt to drain Vault #{currentVault.id}:
                  </p>
                  <button
                    onClick={() => runAction("escape", currentVault.id)}
                    disabled={busyAction !== null}
                    className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-500 hover:to-orange-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    {busyAction === "escape"
                      ? "Signing Stolen Hot-Key Escape on Testnet..."
                      : `Attempt Unverified Stolen-Key Escape (${amount.toFixed(0)} XLM) → Arms MAD!`}
                  </button>
                </div>
              )}

              {isArmed && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-lg bg-rose-950/45 border border-rose-500/40 text-xs text-rose-200 mono flex flex-wrap items-center justify-between gap-2">
                    <span>
                      ESCAPE INTERCEPTED · Detonator unlocks at L#{currentVault.detonateAfterLedger}
                    </span>
                    <span className="font-semibold text-white">
                      {ledgersLeft > 0 ? `${ledgersLeft} ledgers (~${ledgersLeft * 5}s) left` : "DETONATION LIVE"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() => runAction("capitulate", currentVault.id)}
                      disabled={busyAction !== null}
                      className="p-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-left transition-all disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between text-emerald-300 font-semibold text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          Option A: Capitulate
                        </span>
                        <span className="text-[10px] mono px-1.5 py-0.5 rounded bg-emerald-500/20">NASH</span>
                      </div>
                      <div className="text-xs text-stone-300 mt-2 leading-relaxed">
                        {busyAction === "capitulate"
                          ? "Executing 80/20 atomic split on Testnet..."
                          : `Collect +${(amount * 0.2).toFixed(2)} XLM (20%) clean bounty & return ${(amount * 0.8).toFixed(2)} XLM (80%) to Victim.`}
                      </div>
                    </button>

                    <button
                      onClick={() => runAction("detonate", currentVault.id)}
                      disabled={busyAction !== null}
                      className="p-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/50 text-left transition-all disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between text-rose-300 font-semibold text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <Skull className="w-4 h-4" />
                          Option B: Defy → Burn
                        </span>
                        <span className="text-[10px] mono px-1.5 py-0.5 rounded bg-rose-500/20">99% PIT</span>
                      </div>
                      <div className="text-xs text-stone-300 mt-2 leading-relaxed">
                        {busyAction === "detonate"
                          ? "Waiting window & detonating into BlackHole..."
                          : `Refuse settlement. Bot burns ${(amount * 0.99).toFixed(2)} XLM forever (+${(amount * 0.01).toFixed(2)} XLM bot, 0 XLM hacker).`}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {isTerminal && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-stone-300">
                    Vault #{currentVault.id} resolved via{" "}
                    <strong className={vaultStatus === "Capitulated" ? "text-emerald-300" : "text-rose-300"}>
                      {vaultStatus === "Capitulated"
                        ? "80/20 Nash Capitulation"
                        : "99% BlackHole Incineration"}
                    </strong>
                    . Spawn a fresh 5 XLM vault to replay either ending live.
                  </div>
                  <button
                    onClick={() => runAction("spawn")}
                    disabled={busyAction !== null}
                    className="px-4 py-2 rounded-lg bg-white hover:bg-stone-200 text-[#080708] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Spawn New Duel Vault
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-xs mono text-rose-200">
              {error}
            </div>
          )}

          {/* Live Receipts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] mono uppercase tracking-wider text-stone-500">
              <span>Live On-Chain Execution Receipts</span>
              <button
                onClick={onRefresh}
                className="inline-flex items-center gap-1 text-stone-400 hover:text-white"
              >
                <RefreshCw className="w-3 h-3" /> Sync Ledger
              </button>
            </div>
            {logs.length > 0 ? (
              logs.map((l) => (
                <div
                  key={l.id}
                  className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    l.tone === "emerald"
                      ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                      : l.tone === "red"
                      ? "bg-rose-950/35 border-rose-500/45 text-rose-200"
                      : l.tone === "orange"
                      ? "bg-orange-950/30 border-orange-500/40 text-orange-200"
                      : "bg-white/[0.03] border-white/10 text-stone-200"
                  }`}
                >
                  <span>{l.summary}</span>
                  <a
                    href={l.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mono text-[11px] underline inline-flex items-center gap-1 shrink-0"
                  >
                    L#{l.ledger} · {l.txHash.slice(0, 8)}… <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${state?.proofTxs?.[2]?.hash || "3cb090179e912ad42a91419dc38562e4a3ff232cfde9ac87b4c238f205426419"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 hover:border-emerald-400/60 transition-colors"
                >
                  <div className="mono text-[10px] text-emerald-400">GENESIS PROOF A · VAULT #1</div>
                  <div className="text-stone-200 font-medium mt-0.5 flex items-center justify-between">
                    <span>16 XLM Saved / 4 XLM Bounty</span>
                    <ExternalLink className="w-3 h-3 text-emerald-400 shrink-0" />
                  </div>
                </a>
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${state?.proofTxs?.[3]?.hash || "352b36eefc832b7b9ecb8ea5d23902114bffdce66225c3fe02a1ee85cc4c6692"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-lg bg-rose-950/25 border border-rose-500/35 hover:border-rose-400/60 transition-colors"
                >
                  <div className="mono text-[10px] text-rose-400">GENESIS PROOF B · VAULT #2</div>
                  <div className="text-stone-200 font-medium mt-0.5 flex items-center justify-between">
                    <span>9.90 XLM Incinerated Forever</span>
                    <ExternalLink className="w-3 h-3 text-rose-400 shrink-0" />
                  </div>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Right: Payoff Tree & Credibility Proof */}
        <div className="lg:col-span-5 obsidian-card p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="text-[11px] mono uppercase tracking-widest text-stone-400 mb-2">
              Subgame Perfect Nash Equilibrium
            </div>
            <h3 className="text-lg font-medium text-white">
              Why the Deterrent Cannot Be Bluffed
            </h3>
            <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
              Humans hesitate to burn their own capital. <strong className="text-stone-200 font-medium">ScorchedEarth delegates detonation to greedy third-party bots</strong>: once a stolen key attempts escape without the off-chain 2FA preimage, any anonymous bot earns <strong className="text-orange-300">1% guaranteed profit</strong> by calling <code className="text-rose-300">detonate_burn_pit()</code>.
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-3">
              <Flame className="w-4 h-4 text-stone-300 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-medium text-white">1. Honest 2FA Spend (0 Friction)</div>
                <div className="text-stone-400 mt-0.5">
                  Hot Ed25519 sig + SHA-256 hash-chain preimage executes in 1 TX and rotates commitment.
                </div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-orange-950/20 border border-orange-500/30 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-medium text-orange-200">2. Stolen Key Without 2FA → MAD Arms</div>
                <div className="text-stone-400 mt-0.5">
                  Unverified escape seals the vault into <code className="text-orange-300">MadArmed</code> and starts the countdown.
                </div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-medium text-emerald-200 flex items-center gap-1">
                  3. Unique Equilibrium <ArrowRight className="w-3 h-3" /> 80% Victim / 20% Hacker
                </div>
                <div className="text-stone-400 mt-0.5">
                  20% clean payout strictly dominates 0% BlackHole burn — rational hackers capitulate automatically.
                </div>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-black/60 border border-white/10 text-[11px] mono text-stone-400 flex flex-wrap items-center justify-between gap-3">
            <span>BlackHole WASM: 451 B · 0 withdraw fns</span>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${state?.contracts.blackHole || "CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O"}`}
              target="_blank"
              rel="noreferrer"
              className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 shrink-0"
            >
              Verify Burn Pit <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
