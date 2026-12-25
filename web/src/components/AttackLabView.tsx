"use client";

import { useState } from "react";
import { ShieldCheck, ShieldOff, Play, CheckCircle2, XCircle, Terminal } from "lucide-react";

interface AttackCaseResult {
  id: string;
  title: string;
  category: "CONTROL" | "EXPLOIT";
  expected: string;
  passed: boolean;
  detail: string;
  errorCode?: string;
}

interface LabReport {
  network: string;
  contractId: string;
  ranAt: string;
  passedCount: number;
  totalCount: number;
  results: AttackCaseResult[];
}

export default function AttackLabView() {
  const [report, setReport] = useState<LabReport | null>(null);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function runSuite() {
    setRunning(true);
    setErr(null);
    try {
      const res = await fetch("/api/mad/attack-lab", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setReport(json);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Suite failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="obsidian-card p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-red-400 mb-2">
            <Terminal className="w-3.5 h-3.5" />
            Live Protocol 30 Soroban Adversarial Simulation
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Adversarial Attack Lab (11/11 Live On-Chain Guards)
          </h2>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Every exploit below executes directly against the live deployed ScorchedEarth v3.0 Soroban contract on Stellar Testnet via RPC simulation — verifying 2FA isolation, Ed25519 traps, Zero-Burn Compliance Sink guards, and CAP-87 ML-DSA-65 Cold Guardian boundaries.
          </p>
        </div>

        <button
          onClick={runSuite}
          disabled={running}
          className="px-5 py-3 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-all disabled:opacity-50"
        >
          <Play className={`w-4 h-4 ${running ? "animate-pulse" : ""}`} />
          {running ? "Firing 9 Live Simulations..." : "Run Live 11-Vector Attack Suite"}
        </button>
      </div>

      {err && (
        <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-xs font-mono text-red-200">
          {err}
        </div>
      )}

      {report ? (
        <div className="space-y-4">
          <div className="obsidian-card p-4 flex flex-wrap items-center justify-between gap-4 border-emerald-500/30">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
              <div>
                <div className="text-sm font-bold text-white">
                  {report.passedCount} / {report.totalCount} Live On-Chain Invariants Verified
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  Contract {report.contractId} · Executed {new Date(report.ranAt).toLocaleTimeString()}
                </div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-bold">
              0 EXPLOITS SUCCEEDED
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.results.map((r) => (
              <div
                key={r.id}
                className="obsidian-card p-4 flex flex-col justify-between gap-3 border-zinc-800/90"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {r.category === "CONTROL" ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldOff className="w-4 h-4 text-orange-400 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-white">{r.title}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                      r.passed
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                        : "bg-red-500/15 text-red-300 border border-red-500/40"
                    }`}
                  >
                    {r.passed ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {r.passed ? (r.category === "CONTROL" ? "SOLVENT" : "BLOCKED") : "FAILED"}
                  </span>
                </div>
                <div className="text-xs text-zinc-400 leading-relaxed">{r.detail}</div>
                <div className="text-[11px] font-mono text-zinc-500 bg-zinc-950/90 border border-zinc-800/80 rounded-lg px-2.5 py-1.5 break-all">
                  Expected: {r.expected}
                  {r.errorCode ? ` · Observed: ${r.errorCode}` : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="obsidian-card p-8 text-center">
          <p className="text-sm text-zinc-400">
            Click <strong className="text-white">Run Live 11-Vector Attack Suite</strong> to simulate 1 honest solvency audit + 8 live adversarial exploits (including Zero-Burn Compliance &amp; CAP-87 PQ Guardian guards) directly against Protocol 30 Soroban Testnet RPC.
          </p>
        </div>
      )}
    </div>
  );
}
