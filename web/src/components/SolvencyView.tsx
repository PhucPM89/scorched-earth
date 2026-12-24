"use client";

import { ExternalLink, Flame, ShieldCheck, CheckCircle2, Lock } from "lucide-react";

export interface LiveStatePayload {
  network: string;
  rpcUrl: string;
  ledgerSequence: number;
  contracts: {
    blackHole: string;
    scorchedEarth: string;
    xlmSac: string;
  };
  stats: {
    totalVaults: number;
    capitulatedCount: number;
    detonatedCount: number;
    honestWithdrawCount: number;
    disarmedCount: number;
    totalRescuedXlm: number;
    totalWhitehatBountyXlm: number;
    totalIncineratedXlm: number;
    totalBotRewardsXlm: number;
  };
  solvency: {
    liveContractXlm: number;
    accountedLockedXlm: number;
    isSolvent: boolean;
    blackHoleTrappedXlm: number;
    isBlackHoleVerified: boolean;
  };
  vaults: {
    id: number;
    status: string;
    amountXlm: number;
    hackerBountyBps: number;
    botRewardBps: number;
    windowLedgers: number;
    armedAtLedger: number;
    detonateAfterLedger: number;
    owner: string;
    coldSafeHaven: string;
    hotKeyHex: string;
  }[];
  proofTxs: { label: string; hash: string; ledger: number }[];
}

export default function SolvencyView({ state }: { state: LiveStatePayload | null }) {
  if (!state) {
    return (
      <div className="obsidian-card p-8 text-center text-sm text-zinc-400">
        Loading live Stellar Protocol 30 Testnet contract state...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Solvency & BlackHole Proof Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="obsidian-card p-5 border-emerald-500/35">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-400 mb-2">
            <span>VAULT SOLVENCY INVARIANT</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-300">
            {state.solvency.isSolvent ? "100% SOLVENT" : "DRIFT DETECTED"}
          </div>
          <div className="text-xs font-mono text-zinc-400 mt-1.5">
            Live SAC: {state.solvency.liveContractXlm.toFixed(2)} XLM · Accounted:{" "}
            {state.solvency.accountedLockedXlm.toFixed(2)} XLM
          </div>
        </div>

        <div className="obsidian-card p-5 border-red-500/40">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-400 mb-2">
            <span>BLACKHOLE BURN PIT (0-WITHDRAW)</span>
            <Flame className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-red-300">
            {state.solvency.blackHoleTrappedXlm.toFixed(2)} XLM
          </div>
          <div className="text-xs font-mono text-zinc-400 mt-1.5 inline-flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-red-400" />
            is_black_hole() = {String(state.solvency.isBlackHoleVerified)} · 451 B Immutable WASM
          </div>
        </div>

        <div className="obsidian-card p-5 border-orange-500/35">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-400 mb-2">
            <span>CUMULATIVE CAPITAL SAVED</span>
            <CheckCircle2 className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {state.stats.totalRescuedXlm.toFixed(2)} XLM
          </div>
          <div className="text-xs font-mono text-zinc-400 mt-1.5">
            {state.stats.capitulatedCount} Capitulations · {state.stats.detonatedCount} BlackHole Detonations
          </div>
        </div>
      </div>

      {/* Live Contracts */}
      <div className="obsidian-card p-6">
        <h3 className="text-base font-bold text-white mb-4">
          Verified Protocol 30 Testnet Contracts (Ledger #{state.ledgerSequence})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-4 rounded-xl bg-zinc-950/90 border border-zinc-800">
            <div className="text-zinc-500 mb-1">SCORCHED EARTH MAD CUSTODY (24,810 B · 15 FNS)</div>
            <div className="text-zinc-200 break-all">{state.contracts.scorchedEarth}</div>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${state.contracts.scorchedEarth}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-orange-400 hover:text-orange-300"
            >
              Inspect on Stellar Expert <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="p-4 rounded-xl bg-zinc-950/90 border border-zinc-800">
            <div className="text-zinc-500 mb-1">IMMUTABLE BLACKHOLE BURN PIT (451 B · 0 WITHDRAW FNS)</div>
            <div className="text-zinc-200 break-all">{state.contracts.blackHole}</div>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${state.contracts.blackHole}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-red-400 hover:text-red-300"
            >
              Inspect Permanently Trapped XLM <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* On-Chain Vault Ledger */}
      <div className="obsidian-card p-6">
        <h3 className="text-base font-bold text-white mb-4">
          Live On-Chain MAD Vault Registry ({state.vaults.length} Vaults)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-500">
                <th className="py-2 pr-4">VAULT</th>
                <th className="py-2 pr-4">STATUS</th>
                <th className="py-2 pr-4">LOCKED / ORIGINAL</th>
                <th className="py-2 pr-4">NASH SPLIT</th>
                <th className="py-2 pr-4">WINDOW</th>
                <th className="py-2">ARMED LEDGER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {state.vaults.map((v) => (
                <tr key={v.id} className="text-zinc-300">
                  <td className="py-2.5 pr-4 font-bold text-white">#{v.id}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        v.status === "Capitulated"
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : v.status === "Detonated"
                          ? "bg-red-500/15 border-red-500/40 text-red-300"
                          : v.status === "MadArmed"
                          ? "bg-orange-500/20 border-orange-500/50 text-orange-300"
                          : "bg-zinc-800/80 border-zinc-700 text-zinc-300"
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4">{v.amountXlm.toFixed(2)} XLM</td>
                  <td className="py-2.5 pr-4">
                    {(100 - v.hackerBountyBps / 100).toFixed(0)}% / {(v.hackerBountyBps / 100).toFixed(0)}%
                  </td>
                  <td className="py-2.5 pr-4">{v.windowLedgers} ledgers</td>
                  <td className="py-2.5 text-zinc-400">
                    {v.armedAtLedger > 0 ? `#${v.armedAtLedger} → #${v.detonateAfterLedger}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Genesis Proof Transactions */}
      <div className="obsidian-card p-6">
        <h3 className="text-base font-bold text-white mb-4">
          Live On-Chain Proof Transactions (Stellar Expert Verifiable)
        </h3>
        <div className="space-y-2">
          {state.proofTxs.map((tx) => (
            <div
              key={tx.hash}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-zinc-950/90 border border-zinc-800/80 text-xs"
            >
              <div className="text-zinc-200 font-medium">{tx.label}</div>
              <div className="flex items-center gap-3 font-mono shrink-0">
                <span className="text-zinc-500">L#{tx.ledger}</span>
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${tx.hash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-orange-400 hover:text-orange-300 inline-flex items-center gap-1"
                >
                  {tx.hash.slice(0, 10)}…{tx.hash.slice(-6)} <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
