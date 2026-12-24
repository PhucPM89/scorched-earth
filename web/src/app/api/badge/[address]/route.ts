import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fmtXlm(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "0 XLM";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M XLM`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K XLM`;
  return `${v.toFixed(1)} XLM`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const addr = (address || "").trim().toUpperCase();
  const { searchParams } = new URL(req.url);
  const xlmHint = Number(searchParams.get("xlm") || "NaN");

  let xlm = Number.isFinite(xlmHint) && xlmHint >= 0 ? xlmHint : 0;
  let singleKey = true;

  if (!Number.isFinite(xlmHint) && /^G[A-Z2-7]{55}$/.test(addr)) {
    try {
      const res = await fetch(`https://horizon.stellar.org/accounts/${addr}`, {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 },
      });
      if (res.ok) {
        const acct = await res.json();
        const nativeBal = acct.balances?.find((b: { asset_type: string }) => b.asset_type === "native");
        xlm = Number(nativeBal?.balance || 0);
        const signers = (acct.signers || []).filter((s: { weight: number }) => Number(s.weight) > 0);
        const med = Number(acct.thresholds?.med_threshold || 0);
        const maxW = Math.max(...signers.map((s: { weight: number }) => Number(s.weight)), 0);
        singleKey = signers.length <= 1 || maxW >= Math.max(1, med);
      }
    } catch {
      // keep fallback
    }
  }

  const savedXlm = xlm * 0.8;
  const shortAddr = addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-6)}` : addr || "STELLAR";
  const statusText = singleKey ? "SINGLE-KEY EXTINCTION RISK" : "MULTISIG · MAD READY";
  const accent = singleKey ? "#FF3B1F" : "#10B981";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="140" viewBox="0 0 520 140" fill="none">
  <rect width="520" height="140" rx="14" fill="#0B090B" stroke="#2D1917" stroke-width="1.5"/>
  <rect x="0" y="0" width="6" height="140" rx="3" fill="${accent}"/>
  <text x="24" y="30" fill="#A1A1AA" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="1.5">SCORCHED EARTH · MAD CUSTODY BADGE</text>
  <rect x="330" y="14" width="172" height="22" rx="11" fill="${singleKey ? "#2B110E" : "#0A261D"}" stroke="${accent}" stroke-opacity="0.5"/>
  <text x="416" y="29" text-anchor="middle" fill="${accent}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.5" font-weight="700">${statusText}</text>
  <text x="24" y="58" fill="#F4F4F5" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="700">${shortAddr}</text>
  <text x="24" y="88" fill="#71717A" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">CLASSIC HOT KEY BREACH</text>
  <text x="24" y="112" fill="#FF3B1F" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700">0% SAVED (${fmtXlm(xlm)} LOST)</text>
  <line x1="278" y1="74" x2="278" y2="120" stroke="#27272A" stroke-width="1"/>
  <text x="296" y="88" fill="#71717A" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">SCORCHED EARTH NASH (80/20)</text>
  <text x="296" y="112" fill="#10B981" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700">${fmtXlm(savedXlm)} SAVED</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=30",
    },
  });
}
