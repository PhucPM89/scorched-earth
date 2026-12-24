"use client";

import { useCallback, useEffect, useState } from "react";
import { Flame, ShieldAlert, Terminal, Lock, ExternalLink } from "lucide-react";
import MadDuelArena from "@/components/MadDuelArena";
import MainnetRiskView from "@/components/MainnetRiskView";
import AttackLabView from "@/components/AttackLabView";
import SolvencyView, { type LiveStatePayload } from "@/components/SolvencyView";
import { DEPLOYMENT } from "@/lib/deployment";

type TabId = "duel" | "mainnet" | "attack" | "solvency";

const TABS: { id: TabId; label: string; icon: typeof Flame }[] = [
  { id: "duel", label: "MAD Duel Arena", icon: Flame },
  { id: "mainnet", label: "Mainnet X-Ray", icon: ShieldAlert },
  { id: "attack", label: "Attack Lab (7/7)", icon: Terminal },
  { id: "solvency", label: "BlackHole & Solvency", icon: Lock },
];

export default function HomePage() {
  const [tab, setTab] = useState<TabId>("duel");
  const [state, setState] = useState<LiveStatePayload | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/mad/state", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setState(json);
      }
    } catch {
      // retry on user interaction
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  return (
    <div className="min-h-screen bg-[#070608] text-zinc-100 flex flex-col">
      {/* Top Single-Line Obsidian Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#070608]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="ScorchedEarth"
              className="w-8 h-8 rounded-lg border border-red-500/40 object-cover shrink-0"
            />
            <div className="leading-none">
              <div className="text-sm font-extrabold tracking-wide text-white whitespace-nowrap">
                SCORCHED EARTH
              </div>
              <div className="text-[10px] font-mono text-zinc-400 whitespace-nowrap">
                MAD CUSTODY · STELLAR P30
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-red-500/20 text-red-200 border border-red-500/50"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-900 border border-transparent"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-300 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              {state?.ledgerSequence ? `L#${state.ledgerSequence}` : "Testnet P30"}
            </span>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${DEPLOYMENT.contracts.scorchedEarth}`}
              target="_blank"
              rel="noreferrer"
              className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-mono text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Contract <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-zinc-800/70 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-red-500/20 text-red-200 border border-red-500/50"
                    : "text-zinc-400 bg-zinc-900/60 border border-zinc-800/80"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
        {tab === "duel" && <MadDuelArena state={state} onRefresh={loadState} />}
        {tab === "mainnet" && <MainnetRiskView />}
        {tab === "attack" && <AttackLabView />}
        {tab === "solvency" && <SolvencyView state={state} />}
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-zinc-900 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-zinc-500">
          <div>
            ScorchedEarth v1.0 · Mutually Assured Destruction Custody on Stellar Soroban Protocol 30
          </div>
          <div className="flex items-center gap-4">
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${DEPLOYMENT.contracts.blackHole}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-red-400 transition-colors"
            >
              BlackHole ({DEPLOYMENT.contracts.blackHoleWasmBytes} B)
            </a>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${DEPLOYMENT.contracts.scorchedEarth}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-orange-400 transition-colors"
            >
              ScorchedEarth ({DEPLOYMENT.contracts.scorchedEarthWasmBytes} B)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
