"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, Flame, RefreshCw, ExternalLink, Copy, Check } from "lucide-react";

interface Preset {
  id: string;
  label: string;
  category: string;
  address: string;
  note: string;
}

interface RiskData {
  source: string;
  fetchedAt: string;
  address: string;
  preset: Preset | null;
  presets: Preset[];
  xlmBalance: number;
  otherAssets: { code: string; issuer: string; balance: number }[];
  signerCount: number;
  signers: { key: string; weight: number; type: string }[];
  thresholds: { low: number; med: number; high: number };
  singleKeyCanDrain: boolean;
  riskTier: string;
  gameTheory: {
    hackerBountyBps: number;
    victimRecoveryBps: number;
    botRewardBps: number;
    classic: { victimRecoveredXlm: number; hackerStolenXlm: number; lossPct: number };
    scorchedEarth: {
      nashEquilibrium: string;
      victimRecoveredXlm: number;
      hackerWhitehatXlm: number;
      burnIfDefiantXlm: number;
      detonatorBotRewardXlm: number;
      valueSavedByMadXlm: number;
    };
  };
}

function fmtXlm(v: number): string {
  if (!Number.isFinite(v)) return "0";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(2);
}

export default function MainnetRiskView() {
  const [address, setAddress] = useState("GABFQIK63R2NETJM7T673EAMZN4RJLLGP3OFUEJU5SZVTGWUKULZJNL6");
  const [bountyPct, setBountyPct] = useState(20);
  const [data, setData] = useState<RiskData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedBadge, setCopiedBadge] = useState(false);

  async function scan(addr: string, pct: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/mainnet/single-key-risk?address=${encodeURIComponent(addr)}&bountyBps=${pct * 100}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    scan(address, bountyPct);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badgePath = data
    ? `/api/badge/${data.address}?xlm=${encodeURIComponent(data.xlmBalance.toFixed(2))}`
    : `/api/badge/${address}?xlm=0`;

  function copyBadgeMd() {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://scorched-earth.vercel.app";
    navigator.clipboard?.writeText(`![ScorchedEarth MAD Risk](${origin}/api/badge/${address})`);
    setCopiedBadge(true);
    setTimeout(() => setCopiedBadge(false), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="obsidian-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-orange-400 mb-2">
              <ShieldAlert className="w-3.5 h-3.5" />
              Live Stellar Public Mainnet Telemetry (horizon.stellar.org)
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Mainnet Single-Key Extinction X-Ray
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
              Inspect real Stellar Mainnet exchange hot wallets &amp; treasuries. Calculate exact capital lost under classic custody (100% loss) vs recovered under ScorchedEarth MAD Nash Equilibrium ({100 - bountyPct}% saved).
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <label className="text-xs font-mono text-zinc-400 whitespace-nowrap">
              White-Hat Bounty: <span className="text-orange-400 font-bold">{bountyPct}%</span>
            </label>
            <input
              type="range"
              min={5}
              max={35}
              step={5}
              value={bountyPct}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBountyPct(v);
                scan(address, v);
              }}
              className="w-28 accent-orange-500 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {(data?.presets || [
            { id: "binance-hot", label: "Binance Hot Wallet", category: "CEX", address: "GABFQIK63R2NETJM7T673EAMZN4RJLLGP3OFUEJU5SZVTGWUKULZJNL6", note: "" },
            { id: "coinbase-hot", label: "Coinbase Hot Wallet", category: "CEX", address: "GDQP2KPQGKIHYJGXNUIYOMHARUARCA7DJT5FO2FFOOKY3B2WSQHG4W37", note: "" },
            { id: "kraken-hot", label: "Kraken Hot Wallet", category: "CEX", address: "GA5XIGA5C7QTPTWXQHY6MCJRMTRZDOSHR6EFIBNDQTCQHG262N4GGKTM", note: "" },
            { id: "sdf-enterprise", label: "SDF Enterprise Treasury", category: "Foundation", address: "GDKIJJIKXLOM2NRMPNQZUUYK24ZPVFC6426GZAEP3KUK6KEJLACCWNMX", note: "" },
          ]).map((p) => {
            const active = address === p.address;
            return (
              <button
                key={p.id}
                onClick={() => {
                  setAddress(p.address);
                  scan(p.address, bountyPct);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? "bg-red-500/20 border-red-500/60 text-red-200"
                    : "bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            scan(address, bountyPct);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste any Stellar Mainnet G... address"
            className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-red-500/60"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Scan Mainnet Account
          </button>
        </form>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200 font-mono">
            {error}
          </div>
        )}
      </div>

      {!data && loading && (
        <div className="obsidian-card p-8 text-center text-xs mono text-stone-400">
          Querying live Stellar Public Mainnet account telemetry from horizon.stellar.org…
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Risk Breakdown */}
          <div className="lg:col-span-7 obsidian-card p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  {data.preset ? `${data.preset.category} · ${data.preset.label}` : "Live Mainnet Account"}
                </span>
                <div className="text-3xl font-bold font-mono text-white mt-1">
                  {fmtXlm(data.xlmBalance)} <span className="text-base text-zinc-400">XLM</span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 mt-1 break-all">
                  {data.address}
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold border whitespace-nowrap ${
                  data.singleKeyCanDrain
                    ? "bg-red-500/15 border-red-500/50 text-red-300"
                    : "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                }`}
              >
                {data.singleKeyCanDrain ? "1-KEY EXTINCTION RISK" : "MULTISIG THRESHOLD"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500">ACTIVE SIGNERS</div>
                <div className="text-xl font-bold font-mono text-white mt-1">{data.signerCount}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500">MED THRESHOLD</div>
                <div className="text-xl font-bold font-mono text-white mt-1">{data.thresholds.med}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500">MAX 1-KEY WEIGHT</div>
                <div className="text-xl font-bold font-mono text-orange-400 mt-1">
                  {Math.max(...data.signers.map((s) => s.weight), 0)}
                </div>
              </div>
            </div>

            {/* Side-by-side Classic vs MAD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-red-950/25 border border-red-500/35">
                <div className="text-[11px] font-mono uppercase text-red-400 mb-1">
                  Classic Hot-Key Breach
                </div>
                <div className="text-2xl font-bold font-mono text-red-300">
                  0 XLM Saved
                </div>
                <div className="text-xs text-zinc-400 mt-1">
                  {data.singleKeyCanDrain
                    ? `100% loss (${fmtXlm(data.xlmBalance)} XLM drained in 5s)`
                    : `Multisig requires threshold ${data.thresholds.med}, still vulnerable to quorum theft`}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-950/25 border border-emerald-500/35">
                <div className="text-[11px] font-mono uppercase text-emerald-400 mb-1">
                  ScorchedEarth MAD ({100 - bountyPct}/{bountyPct} Nash)
                </div>
                <div className="text-2xl font-bold font-mono text-emerald-300">
                  {fmtXlm(data.gameTheory.scorchedEarth.victimRecoveredXlm)} XLM Saved
                </div>
                <div className="text-xs text-zinc-400 mt-1">
                  Hacker settles for {fmtXlm(data.gameTheory.scorchedEarth.hackerWhitehatXlm)} XLM rather than{" "}
                  <span className="text-orange-400 font-semibold">0 XLM (99% BlackHole burn)</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs text-zinc-400">
              <span className="font-mono">
                Detonator Bot Incentive (1%):{" "}
                <strong className="text-orange-300">
                  {fmtXlm(data.gameTheory.scorchedEarth.detonatorBotRewardXlm)} XLM
                </strong>
              </span>
              <a
                href={`https://stellar.expert/explorer/public/account/${data.address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-orange-400 hover:text-orange-300 font-mono"
              >
                Stellar Expert Mainnet <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Right: Live Embeddable SVG Badge & Payoff Matrix */}
          <div className="lg:col-span-5 obsidian-card p-6 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-mono uppercase tracking-widest text-zinc-400 inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  Live Embeddable Risk Badge
                </div>
                <button
                  onClick={copyBadgeMd}
                  className="text-[11px] font-mono text-zinc-300 hover:text-white inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-800"
                >
                  {copiedBadge ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedBadge ? "Copied MD" : "Copy Markdown"}
                </button>
              </div>
              <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={badgePath}
                  alt="ScorchedEarth Live Mainnet Risk Badge"
                  className="w-full h-auto rounded-lg"
                />
              </div>
            </div>

            <div className="rounded-xl bg-zinc-950/90 border border-zinc-800/80 p-4">
              <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 mb-2.5">
                Subgame Perfect Nash Equilibrium Proof
              </div>
              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Strategy A: Capitulate</span>
                  <span className="text-emerald-400">
                    Hacker +{bountyPct}% · Victim +{100 - bountyPct}%
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                  <span className="text-zinc-400">Strategy B: Defy / Wait</span>
                  <span className="text-red-400">
                    Hacker 0% · BlackHole 99% · Bot +1%
                  </span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-zinc-300 font-semibold">Strict Dominance</span>
                  <span className="text-orange-400 font-bold">
                    {bountyPct}% &gt; 0% ⇒ CAPITULATE
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
