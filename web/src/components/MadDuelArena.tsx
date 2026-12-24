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

  // Pick best interactive vault: user selection, or latest Active/MadArmed vault (skipping Vault #4/#5 attack lab guards), or Vault #3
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
        ...prev.slice(0, 5),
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

  return (
    <div className="space-y-6">
      {/* Top Hero Banner: The Thesis + Live Counters */}
      <div className="obsidian-card p-6 md:p-8 relative overflow-hidden border-red-500/30">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-red-600/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/40 text-[11px] font-mono font-semibold text-red-300 mb-3">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              GAME-THEORETIC NUCLEAR DETERRENCE · LIVE STELLAR PROTOCOL 30
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.12]">
              You Stole the Hot Key.{" "}
              <span className="bg-gradient-to-r from-red-400 via-orange-400 to-amber-300 bg-clip-text text-transparent">
                Still Can&apos;t Steal 100%.
              </span>
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 mt-3 leading-relaxed">
              Every crypto wallet dies the instant a hot key leaks. <strong className="text-white">ScorchedEarth</strong> breaks &ldquo;Not your keys = 100% loss&rdquo;: an unverified hot-key escape without off-chain 2FA arms <strong className="text-orange-300">Mutually Assured Destruction</strong>. Take the clean <strong className="text-emerald-300">20% white-hat bounty</strong> (returning 80% to the victim), or watch permissionless bots incinerate <strong className="text-red-400">99% forever into a 0-withdraw BlackHole contract</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-emerald-500/30">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Victim Rescued</div>
              <div className="text-xl font-bold font-mono text-emerald-300 mt-1">
                {(state?.stats.totalRescuedXlm ?? 16).toFixed(2)} XLM
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-red-500/35">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">BlackHole Burned</div>
              <div className="text-xl font-bold font-mono text-red-400 mt-1">
                {(state?.solvency.blackHoleTrappedXlm ?? 9.9).toFixed(2)} XLM
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Live Solvency</div>
              <div className="text-xl font-bold font-mono text-white mt-1">
                {state?.solvency.isSolvent === false ? "DRIFT" : "100% EXACT"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Live Duel Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Active Duel Stage */}
        <div className="lg:col-span-7 obsidian-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-orange-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Live Interactive Testnet Duel (Real Soroban TXs)
              </div>
              <h2 className="text-xl font-bold text-white mt-0.5">
                Play Both Endings as the Attacker
              </h2>
            </div>

            <button
              onClick={() => runAction("spawn")}
              disabled={busyAction !== null}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-orange-400" />
              {busyAction === "spawn" ? "Minting 5 XLM Vault..." : "Spawn Fresh 5 XLM Vault"}
            </button>
          </div>

          {/* Vault Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-zinc-500">TARGET VAULT:</span>
            {interactiveVaults.map((v) => {
              const selected = currentVault?.id === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setSelectedVaultId(v.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                    selected
                      ? "bg-orange-500/20 border-orange-500/60 text-orange-200 font-bold"
                      : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-600"
                  }`}
                >
                  #{v.id} · {v.status} ({v.amountXlm.toFixed(0)} XLM)
                </button>
              );
            })}
          </div>

          {/* Current Vault Live Telemetry Card */}
          {currentVault && (
            <div
              className={`p-5 rounded-xl border transition-all ${
                isArmed
                  ? "bg-red-950/30 border-red-500/60 shadow-[0_0_30px_rgba(239,68,68,0.15)]"
                  : vaultStatus === "Capitulated"
                  ? "bg-emerald-950/25 border-emerald-500/45"
                  : vaultStatus === "Incinerated"
                  ? "bg-zinc-950 border-red-900/60"
                  : "bg-zinc-950/90 border-zinc-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <div className="text-xs font-mono text-zinc-400">
                    VAULT #{currentVault.id} · STOLEN HOT KEY LOADED IN MEMORY
                  </div>
                  <div className="text-2xl font-bold font-mono text-white mt-0.5">
                    {amount.toFixed(2)} XLM{" "}
                    <span className="text-sm font-normal text-zinc-400">
                      (80% Victim / 20% White-Hat / 99% Burn Pit)
                    </span>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    isArmed
                      ? "bg-red-500/20 border-red-500 text-red-200 animate-pulse"
                      : vaultStatus === "Capitulated"
                      ? "bg-emerald-500/20 border-emerald-500 text-emerald-200"
                      : vaultStatus === "Incinerated"
                      ? "bg-red-950 border-red-700 text-red-300"
                      : "bg-zinc-800 border-zinc-600 text-zinc-200"
                  }`}
                >
                  {isArmed ? "☢️ MAD ARMED" : vaultStatus.toUpperCase()}
                </span>
              </div>

              {/* Action Controls by State */}
              {isActive && (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-300">
                    <strong className="text-orange-300">Step 1:</strong> You stole the server&apos;s Ed25519 hot key, but you do <em>not</em> have the victim&apos;s off-chain 2FA hash-chain preimage. Try draining Vault #{currentVault.id} now:
                  </p>
                  <button
                    onClick={() => runAction("escape", currentVault.id)}
                    disabled={busyAction !== null}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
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
                  <div className="p-3 rounded-lg bg-red-950/50 border border-red-500/40 text-xs text-red-200 font-mono">
                    🚨 ESCAPE INTERCEPTED! Vault #{currentVault.id} is sealed. Detonator bots unlock at ledger #{currentVault.detonateAfterLedger} (current #{state?.ledgerSequence}). Choose your fate:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() => runAction("capitulate", currentVault.id)}
                      disabled={busyAction !== null}
                      className="p-4 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/60 text-left transition-all disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between text-emerald-300 font-bold text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          Option A: Capitulate
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20">NASH</span>
                      </div>
                      <div className="text-xs text-zinc-300 mt-1.5">
                        {busyAction === "capitulate"
                          ? "Executing 80/20 atomic split on Testnet..."
                          : `Take +${(amount * 0.2).toFixed(2)} XLM (20%) clean white-hat payout & return ${(amount * 0.8).toFixed(2)} XLM (80%) to Victim.`}
                      </div>
                    </button>

                    <button
                      onClick={() => runAction("detonate", currentVault.id)}
                      disabled={busyAction !== null}
                      className="p-4 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/60 text-left transition-all disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between text-red-300 font-bold text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <Skull className="w-4 h-4" />
                          Option B: Defy → Detonate
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20">BURN</span>
                      </div>
                      <div className="text-xs text-zinc-300 mt-1.5">
                        {busyAction === "detonate"
                          ? "Bot detonating 99% into BlackHole..."
                          : `Refuse to settle. Detonator Bot burns ${(amount * 0.99).toFixed(2)} XLM (99%) forever (+${(amount * 0.01).toFixed(2)} XLM bot, 0 XLM hacker).`}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {isTerminal && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-zinc-300">
                    Vault #{currentVault.id} already resolved via{" "}
                    <strong className={vaultStatus === "Capitulated" ? "text-emerald-300" : "text-red-300"}>
                      {vaultStatus === "Capitulated"
                        ? "80/20 Nash Capitulation"
                        : "99% BlackHole Incineration"}
                    </strong>
                    . Spawn a fresh 5 XLM vault to replay either ending live!
                  </div>
                  <button
                    onClick={() => runAction("spawn")}
                    disabled={busyAction !== null}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Spawn New Duel Vault
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs font-mono text-red-200">
              {error}
            </div>
          )}

          {/* Live Execution Feed */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              <span>Live On-Chain Execution Receipts</span>
              <button
                onClick={onRefresh}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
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
                      ? "bg-red-950/35 border-red-500/45 text-red-200"
                      : l.tone === "orange"
                      ? "bg-orange-950/30 border-orange-500/40 text-orange-200"
                      : "bg-zinc-950 border-zinc-800 text-zinc-200"
                  }`}
                >
                  <span>{l.summary}</span>
                  <a
                    href={l.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[11px] underline inline-flex items-center gap-1 shrink-0"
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
                  <div className="font-mono text-[10px] text-emerald-400">GENESIS PROOF A · VAULT #1</div>
                  <div className="text-zinc-200 font-semibold mt-0.5 flex items-center justify-between">
                    <span>16 XLM Saved / 4 XLM Bounty</span>
                    <ExternalLink className="w-3 h-3 text-emerald-400 shrink-0" />
                  </div>
                </a>
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${state?.proofTxs?.[3]?.hash || "352b36eefc832b7b9ecb8ea5d23902114bffdce66225c3fe02a1ee85cc4c6692"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-lg bg-red-950/25 border border-red-500/35 hover:border-red-400/60 transition-colors"
                >
                  <div className="font-mono text-[10px] text-red-400">GENESIS PROOF B · VAULT #2</div>
                  <div className="text-zinc-200 font-semibold mt-0.5 flex items-center justify-between">
                    <span>9.90 XLM Incinerated Forever</span>
                    <ExternalLink className="w-3 h-3 text-red-400 shrink-0" />
                  </div>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Right: Game-Theoretic Architecture & Payoff Tree */}
        <div className="lg:col-span-5 obsidian-card p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 mb-2">
              Why the Deterrent Is 100% Credible (No Bluffing)
            </div>
            <h3 className="text-lg font-bold text-white">
              Two-Contract Nuclear Mechanism
            </h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Humans bluff when asked to burn their own money. <strong className="text-zinc-200">ScorchedEarth removes the victim from the trigger</strong>: once a stolen hot key attempts escape without the off-chain 2FA preimage, any anonymous third-party bot earns <strong className="text-orange-300">1% guaranteed profit</strong> by calling <code className="text-red-300">detonate_burn_pit()</code> and locking 99% inside our immutable <code className="text-red-300">451 B BlackHole</code> contract.
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-zinc-800 text-zinc-200 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                1
              </div>
              <div className="text-xs">
                <div className="font-semibold text-white">Honest Day-to-Day Spend (Zero Friction)</div>
                <div className="text-zinc-400 mt-0.5">
                  Hot Ed25519 signature + off-chain Lamport/SHA-256 hash-chain 2FA preimage → instant 1-TX withdrawal, commitment rotates.
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-orange-950/20 border border-orange-500/35 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-orange-500/20 text-orange-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                2
              </div>
              <div className="text-xs">
                <div className="font-semibold text-orange-200">Hot Key Stolen Without 2FA → MAD Arms</div>
                <div className="text-zinc-400 mt-0.5">
                  Attacker has the hot key but lacks the 2FA preimage. Any unverified escape seals the vault and starts the public countdown.
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/35 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                3
              </div>
              <div className="text-xs">
                <div className="font-semibold text-emerald-200 flex items-center gap-1">
                  Unique Nash Equilibrium <ArrowRight className="w-3 h-3" /> 80% Victim / 20% Hacker
                </div>
                <div className="text-zinc-400 mt-0.5">
                  Because greedy Detonator Bots guarantee <strong className="text-red-300">0% payout</strong> on defiance, every rational attacker strictly prefers 20% clean white-hat capitulation.
                </div>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80 text-[11px] font-mono text-zinc-400 flex items-center justify-between">
            <span>BlackHole WASM: 451 B · 0 withdraw fns</span>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${state?.contracts.blackHole || "CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O"}`}
              target="_blank"
              rel="noreferrer"
              className="text-red-400 hover:text-red-300 inline-flex items-center gap-1"
            >
              Verify Burn Pit <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
