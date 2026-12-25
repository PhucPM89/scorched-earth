"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Flame,
  RefreshCw,
} from "lucide-react";
import { ScorchedBlastArt } from "@/components/ScorchedBlastArt";
import MadDuelArena from "@/components/MadDuelArena";
import MainnetRiskView from "@/components/MainnetRiskView";
import AttackLabView from "@/components/AttackLabView";
import SolvencyView, { type LiveStatePayload } from "@/components/SolvencyView";
import { DEPLOYMENT } from "@/lib/deployment";

type ViewId = "overview" | "duel" | "mainnet" | "attack" | "solvency";

const CODE_SNIPPETS = [
  {
    id: "honest",
    title: "Honest 1-TX spend with SHA-256 hash-chain 2FA",
    desc: "Day-to-day treasury payouts pass instantaneously while rotating the off-chain 2FA commitment.",
    code: `// Inside ScorchedEarth::withdraw_honest_with_2fa (soroban-sdk 30.1.0)
let digest = env.crypto().sha256(&Bytes::from_slice(&env, &preimage_2fa.to_array()));
if digest.to_bytes() != vault.auth_commit {
    return Err(MadError::InvalidPreimage2FA); // Stolen hot key CANNOT pass!
}
env.crypto().ed25519_verify(&vault.hot_ed25519_pk, &msg, &hot_sig);
vault.auth_commit = next_auth_commit; // One-time Lamport/hash-chain rotation
token::Client::new(&env, &vault.token).transfer(&self_addr, &dest, &amount);`,
  },
  {
    id: "nash",
    title: "Unique Nash Equilibrium: 80% Victim / 20% White-Hat",
    desc: "Rational hacker holding the stolen key settles atomically rather than earning 0% in the BlackHole.",
    code: `// Inside ScorchedEarth::accept_capitulation (unique SPNE: 20% > 0%)
let hacker_bounty = (total * vault.hacker_bounty_bps as i128) / 10_000; // 20%
let victim_recovered = total - hacker_bounty;                          // 80%
vault.balance = 0;
vault.status = VaultStatus::Capitulated;
tok.transfer(&self_addr, &vault.cold_safe_haven, &victim_recovered);
tok.transfer(&self_addr, &hacker_dest, &hacker_bounty);`,
  },
  {
    id: "burn",
    title: "Credible 99% BlackHole Burn via Permissionless Bot",
    desc: "Any third-party bot earns 1% guaranteed profit by incinerating 99% into a 451 B 0-withdraw contract.",
    code: `// Inside ScorchedEarth::detonate_burn_pit (removes human bluffing!)
if env.ledger().sequence() < vault.detonation_ledger && !vault.instant_detonate_armed {
    return Err(MadError::DetonationWindowNotReached);
}
let bot_reward = (total * vault.detonator_fee_bps as i128) / 10_000; // 1% bot fee
let incinerated = total - bot_reward;                                // 99% burned
tok.transfer(&self_addr, &black_hole_451b, &incinerated); // 0 withdraw functions!
tok.transfer(&self_addr, &detonator_bot, &bot_reward);    // Hacker gets 0.00 XLM`,
  },
];

export default function HomePage() {
  const [view, setView] = useState<ViewId>("overview");
  const [state, setState] = useState<LiveStatePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [codeTab, setCodeTab] = useState(0);
  const [copied, setCopied] = useState(false);
  const [simBountyPct, setSimBountyPct] = useState(20);
  const [simTreasuryXlm, setSimTreasuryXlm] = useState(1_000_000);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mad/state", { cache: "no-store" });
      if (res.ok) setState(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const navigate = (next: ViewId) => {
    setView(next);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navItems: { id: ViewId; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "duel", label: "MAD Duel" },
    { id: "mainnet", label: "Mainnet X-Ray" },
    { id: "attack", label: "Attack Lab" },
    { id: "solvency", label: "BlackHole & Solvency" },
  ];

  const activeSnippet = CODE_SNIPPETS[codeTab];
  const savedSim = (simTreasuryXlm * (100 - simBountyPct)) / 100;
  const bountySim = (simTreasuryXlm * simBountyPct) / 100;
  const burnSim = simTreasuryXlm * 0.99;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#080708] text-white">
      {/* Minimal Architectural Sticky Nav (Vigil-grade 64px single-line) */}
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#080708]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-6">
          <button
            onClick={() => navigate("overview")}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left transition hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="ScorchedEarth"
              className="h-7 w-7 shrink-0 rounded-full border border-rose-500/40 object-cover"
            />
            <span className="text-sm font-semibold tracking-tight text-white">ScorchedEarth</span>
            <span className="hidden rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 mono text-[10px] font-medium text-rose-300 xl:inline-block">
              v4.0 · SEAL-911 + P256
            </span>
          </button>

          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition ${
                  view === item.id
                    ? "bg-white/12 font-medium text-white"
                    : "text-stone-400 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              onClick={loadState}
              className="hidden items-center gap-2 whitespace-nowrap rounded-full border border-white/12 px-3 py-1.5 text-xs text-stone-300 transition hover:border-white/30 hover:text-white sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span className="mono tabular-nums">
                {state?.ledgerSequence ? `p30 #${state.ledgerSequence.toLocaleString()}` : "Protocol 30"}
              </span>
              <RefreshCw className={`h-3 w-3 shrink-0 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => navigate("duel")}
              className="whitespace-nowrap rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#080708] transition hover:bg-stone-200"
            >
              Play Live Duel
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-white/[0.06] px-4 py-2 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs ${
                view === item.id ? "bg-white/15 font-medium text-white" : "text-stone-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* ================================================================= */}
      {/* VIEW 1: OVERVIEW (OBSIDIAN <-> ALABASTER ASH EDITORIAL STORY)     */}
      {/* ================================================================= */}
      {view === "overview" && (
        <div>
          <section className="relative overflow-hidden bg-[#080708] pt-20 pb-14 sm:pt-24 sm:pb-16">
            <ScorchedBlastArt />
            <div className="relative mx-auto max-w-6xl px-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/10 px-3.5 py-1 text-xs text-rose-200">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 animate-pulse" />
                <span>ScorchedEarth · Mutually Assured Destruction Custody on Stellar Protocol 30</span>
              </div>

              <h1 className="mt-8 max-w-5xl text-5xl font-medium leading-[0.97] tracking-[-0.045em] text-white sm:text-7xl lg:text-[78px]">
                You stole the hot key.
                <br />
                Still can&apos;t steal 100%.
              </h1>

              <p className="mt-7 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
                Every hot wallet suffers binary single-key extinction: leak an Ed25519 key for five seconds and{" "}
                <strong className="font-medium text-rose-300">100% vanishes</strong>. ScorchedEarth v3.0 pairs{" "}
                <strong className="font-medium text-white">Zero-Burn Institutional Compliance Sinks</strong> (0% burned,
                preserving <strong className="font-medium text-emerald-300">20% &gt; 0% SPNE</strong>),{" "}
                <strong className="font-medium text-white">MadSmartAccount (__check_auth)</strong>, and{" "}
                <strong className="font-medium text-amber-300">Protocol 30 CAP-87 ML-DSA-65 Cold Guardians</strong>.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => navigate("duel")}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#080708] shadow-xl shadow-white/10 transition hover:bg-stone-200"
                >
                  Play Both Live Endings as Hacker
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => navigate("mainnet")}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-6 py-3.5 text-sm font-medium text-rose-100 transition hover:border-rose-300/60 hover:bg-rose-500/20"
                >
                  Scan Mainnet CEX Hot Wallets
                </button>
                <button
                  onClick={() => navigate("attack")}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.03] px-6 py-3.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/[0.08]"
                >
                  Run 12-Vector Attack Lab
                </button>
              </div>

              {/* 4 Unboxed Architectural Hairline Metrics */}
              <div className="mt-16 grid grid-cols-2 gap-8 border-t border-white/15 pt-8 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-stone-400">Zero-Burn Compliance + Rescued</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-emerald-400 sm:text-3xl">
                    {((state?.stats.totalRescuedXlm ?? 16) + (state?.stats.totalComplianceLockedXlm ?? 19.8)).toFixed(1)} <span className="text-sm text-stone-400">XLM</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">SEAL-911 Safe Harbor / Passkey</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-amber-300 sm:text-3xl">
                    {state?.stats.totalSafeHarbors ?? 1} · {state?.stats.totalPasskeyWithdraws ?? 1} LIVE
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Attack Lab / Rust Tests</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
                    12/12 · 31 PASS
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">3 Contracts / Solvency Drift</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
                    54 KB · 0 XLM
                  </div>
                </div>
              </div>

              {/* Live v4.0 SEAL-911 Safe-Harbor & 3-Tier Custody Telemetry Strip */}
              <div className="mt-8 grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-emerald-300">SEAL-911 Legal Safe-Harbor Escrow</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Vault #8 Whitehat Settlement</span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 mono text-[11px] text-emerald-200">
                      {state?.safeHarborEscrow8?.approved ? "APPROVED" : state?.safeHarborEscrow8?.settled ? "SETTLED" : "ACTIVE"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    80% returned instantly to Cold Haven · 20% escrowed for OFAC/KYC compliance &amp; released ONLY by{" "}
                    <span className="mono text-stone-200">CAP-87 ML-DSA-65</span> approval ({state?.stats.totalSafeHarbors ?? 1} live).
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-amber-300">Native secp256r1 Hardware Passkey</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Zero-Mempool-Leak CAP-51 2FA</span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 mono text-[11px] text-amber-200">
                      {state?.vault8PasskeyBound ? "BOUND LIVE" : "READY"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    Replaces plaintext hash-chain preimages with biometric ECDSA-P256 verification ·{" "}
                    <span className="mono text-stone-200">{state?.stats.totalPasskeyWithdraws ?? 1}</span> live Testnet passkey withdrawal settled.
                  </div>
                </div>
                <div className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-rose-300">3-Tier MadSmartAccount (__check_auth)</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Ed25519 + P256 + ML-DSA-65</span>
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 mono text-[11px] text-rose-200">
                      {state?.madAccountState?.hasPasskeyP256 ? "3-TIER LIVE" : "ACTIVE"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    PQ Cold Guardian ({state?.madAccountState?.pqGuardianKeyBytes ?? 1952} B) rotated live Passkey{" "}
                    <span className="mono text-stone-200">{state?.madAccountState?.passkeyP256PrefixHex ?? "04…"}</span> · Nonce #{state?.madAccountState?.authNonce ?? 1}.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Nash Payoff Simulator Band directly below Hero */}
          <section className="bg-[#080708] pb-16 pt-2">
            <div className="mx-auto max-w-6xl px-6">
              <div className="rounded-2xl border border-white/12 bg-[#110f11] p-6 sm:p-8 shadow-2xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
                  <div>
                    <div className="mono text-[11px] uppercase tracking-[0.2em] text-orange-400">
                      Interactive Subgame Perfect Nash Equilibrium (SPNE) Simulator
                    </div>
                    <h2 className="mt-1 text-xl font-medium tracking-tight text-white">
                      Why 100% of Rational Hackers Choose Capitulation Over Defiance
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-xs mono">
                    <label className="flex items-center gap-2 text-stone-300">
                      Vault:{" "}
                      <select
                        value={simTreasuryXlm}
                        onChange={(e) => setSimTreasuryXlm(Number(e.target.value))}
                        className="rounded-lg bg-black border border-white/15 px-2.5 py-1 text-white"
                      >
                        <option value={100_000}>100K XLM</option>
                        <option value={1_000_000}>1M XLM</option>
                        <option value={10_000_000}>10M XLM</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-stone-300">
                      White-Hat Bounty: <span className="text-emerald-300 font-semibold">{simBountyPct}%</span>
                      <input
                        type="range"
                        min={5}
                        max={35}
                        step={5}
                        value={simBountyPct}
                        onChange={(e) => setSimBountyPct(Number(e.target.value))}
                        className="w-24 accent-orange-500 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-5">
                    <div className="mono text-[11px] uppercase text-rose-400">Classic Hot Wallet Breach</div>
                    <div className="tabular-nums mt-2 text-2xl font-medium text-rose-300">
                      0 XLM Saved
                    </div>
                    <div className="mt-2 text-xs text-stone-400">
                      Attacker drains {simTreasuryXlm.toLocaleString()} XLM in 5 seconds. Victim loss: 100%.
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/20 p-5">
                    <div className="flex items-center justify-between">
                      <span className="mono text-[11px] uppercase text-emerald-400">Strategy A · Capitulate</span>
                      <span className="mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                        NASH DOMINANT
                      </span>
                    </div>
                    <div className="tabular-nums mt-2 text-2xl font-medium text-emerald-300">
                      {savedSim.toLocaleString()} XLM Saved
                    </div>
                    <div className="mt-2 text-xs text-stone-300">
                      Hacker earns <strong className="text-white">+{bountySim.toLocaleString()} XLM</strong> cleanly ({simBountyPct}% &gt; 0%).
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/60 p-5">
                    <div className="mono text-[11px] uppercase text-orange-400">Strategy B · Defy Countdown</div>
                    <div className="tabular-nums mt-2 text-2xl font-medium text-white">
                      0 XLM to Hacker
                    </div>
                    <div className="mt-2 text-xs text-stone-400">
                      Bot earns +{(simTreasuryXlm * 0.01).toLocaleString()} XLM;{" "}
                      <span className="text-rose-300">{burnSim.toLocaleString()} XLM</span> locked in BlackHole forever.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="obsidian-to-alabaster h-20" />

          {/* Editorial Warm Alabaster Showcase Canvas */}
          <section className="alabaster-canvas py-20 text-[#080708]">
            <div className="mx-auto max-w-6xl px-6">
              <div className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
                <h2 className="text-4xl font-medium leading-[1.04] tracking-[-0.04em] text-[#080708] sm:text-5xl md:col-span-7">
                  Deterrence engineered in Rust,
                  <br />
                  not human promises.
                </h2>
                <p className="text-base leading-relaxed text-black/65 md:col-span-5">
                  Every human blinks when asked to burn their own treasury. ScorchedEarth removes the victim
                  from the trigger by paying anonymous Detonator Bots 1% to enforce the 99% burn pit.
                </p>
              </div>

              {/* 3 Jet-Black Interactive Product Cards */}
              <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Card 1 */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0e0d0f] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#171518] p-5">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 text-xs">
                        <span className="text-stone-400">Live Duel Arena</span>
                        <span className="font-medium text-emerald-400">Real Testnet TXs</span>
                      </div>
                      <ul className="mt-3.5 space-y-2.5 text-xs text-stone-200">
                        <li className="flex items-center justify-between">
                          <span>Vault #1 Capitulation</span>
                          <span className="mono text-emerald-300">16 XLM Saved</span>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Vault #2 BlackHole Burn</span>
                          <span className="mono text-rose-300">9.90 XLM Trapped</span>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Infinite Replay Vaults</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                      </ul>
                      <button
                        onClick={() => navigate("duel")}
                        className="mt-5 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#080708] transition hover:bg-stone-200"
                      >
                        Launch Live Duel Console
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      Interactive MAD Duel
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Step directly into the hacker&apos;s shoes on Stellar Protocol 30 and execute both
                      on-chain endings live in under 20 seconds.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("duel")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Open MAD Duel</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Card 2 */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0e0d0f] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#171518] p-5">
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>Horizon Mainnet Telemetry</span>
                        <span className="text-orange-400">Live X-Ray</span>
                      </div>
                      <div className="tabular-nums mt-2 text-3xl font-medium tracking-tight text-white">
                        80% <span className="text-base font-normal text-stone-400">Nash Recovery</span>
                      </div>
                      <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5 text-xs">
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2">
                          <span className="text-stone-300">Binance · Coinbase · SDF</span>
                          <span className="mono text-rose-300 shrink-0">1-Key Risk</span>
                        </div>
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2">
                          <span className="text-stone-300">Embeddable SVG Badge</span>
                          <span className="mono text-emerald-300 shrink-0">/api/badge</span>
                        </div>
                      </div>
                      <button
                        onClick={() => navigate("mainnet")}
                        className="mt-4 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#080708] transition hover:bg-stone-200"
                      >
                        Scan any Mainnet G... wallet
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      Mainnet Extinction X-Ray
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Inspect real Stellar Mainnet exchange hot wallets and quantify exact capital saved by
                      upgrading from classic single-key custody to MAD.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("mainnet")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Open Mainnet X-Ray</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Card 3 */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0e0d0f] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#171518] p-5">
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>Immutable Burn Pit</span>
                        <span className="mono text-rose-400">451 Bytes</span>
                      </div>
                      <div className="mono mt-3 rounded-lg border border-white/10 bg-[#080708] px-3 py-2 text-xs text-stone-200">
                        BlackHole::is_black_hole() → true
                      </div>
                      <ul className="mt-4 space-y-2.5 text-xs text-stone-200">
                        <li className="flex items-center justify-between">
                          <span>Zero withdraw functions</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Zero admin / upgrade path</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Permissionless Detonator CLI</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                      </ul>
                      <button
                        onClick={() => navigate("solvency")}
                        className="mt-4 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#080708] transition hover:bg-stone-200"
                      >
                        Audit BlackHole &amp; Solvency
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      Provable Zero-Exit Burn Pit
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Separating burn custody into an audited 451-byte tombstone contract proves
                      mathematically that incinerated XLM can never be recovered.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("solvency")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Inspect Solvency</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Soroban Protocol 30 Rust Code Integration Showcase */}
              <div className="mt-16 rounded-2xl bg-[#0e0d0f] p-7 text-white shadow-2xl sm:p-9">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-5">
                  <div>
                    <div className="mono text-[11px] uppercase tracking-[0.2em] text-orange-400">
                      Production Rust · soroban-sdk 30.1.0
                    </div>
                    <h3 className="mt-1 text-2xl font-medium tracking-tight text-white">
                      {activeSnippet.title}
                    </h3>
                    <p className="mt-1 text-sm text-stone-400">{activeSnippet.desc}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {CODE_SNIPPETS.map((s, idx) => (
                      <button
                        key={s.id}
                        onClick={() => setCodeTab(idx)}
                        className={`rounded-lg px-3 py-1.5 text-xs mono transition ${
                          codeTab === idx
                            ? "bg-white text-[#080708] font-semibold"
                            : "bg-white/[0.06] text-stone-300 hover:bg-white/12"
                        }`}
                      >
                        {s.id}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(activeSnippet.code);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1600);
                      }}
                      className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs mono text-stone-300 hover:text-white inline-flex items-center gap-1"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <pre className="mt-5 overflow-x-auto rounded-xl border border-white/10 bg-[#070607] p-5 text-xs mono leading-relaxed text-stone-200">
                  <code>{activeSnippet.code}</code>
                </pre>
              </div>
            </div>
          </section>

          <div className="alabaster-to-obsidian h-20" />
        </div>
      )}

      {/* Focused Engineering Views */}
      {view !== "overview" && (
        <main className="mx-auto max-w-6xl px-5 sm:px-6 py-10">
          {view === "duel" && <MadDuelArena state={state} onRefresh={loadState} />}
          {view === "mainnet" && <MainnetRiskView />}
          {view === "attack" && <AttackLabView />}
          {view === "solvency" && <SolvencyView state={state} />}
        </main>
      )}

      {/* Minimal Architectural Footer */}
      <footer className="border-t border-white/[0.08] bg-[#080708] py-8 px-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <div className="flex items-center gap-2">
            <Flame className="h-3.5 w-3.5 text-rose-400" />
            <span>ScorchedEarth v3.0 · Zero-Burn Compliance, MadSmartAccount (__check_auth) &amp; CAP-87 ML-DSA-65 on Stellar P30</span>
          </div>
          <div className="flex items-center gap-5 mono">
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${DEPLOYMENT.contracts.blackHole}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              BlackHole ({DEPLOYMENT.contracts.blackHoleWasmBytes} B)
              <ArrowUpRight className="h-3 w-3" />
            </a>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${DEPLOYMENT.contracts.scorchedEarth}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              ScorchedEarth ({DEPLOYMENT.contracts.scorchedEarthWasmBytes} B)
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
