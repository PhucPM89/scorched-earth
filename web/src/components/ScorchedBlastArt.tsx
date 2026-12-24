"use client";

export function ScorchedBlastArt() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1600 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-90"
      >
        <defs>
          <radialGradient id="se-ember" cx="76%" cy="40%" r="44%">
            <stop offset="0%" stopColor="#ff4d2e" stopOpacity="0.26" />
            <stop offset="45%" stopColor="#9a1b1b" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#080708" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="se-silver" cx="22%" cy="35%" r="36%">
            <stop offset="0%" stopColor="#e5dfd9" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#080708" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="se-laser" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff4d2e" stopOpacity="0" />
            <stop offset="35%" stopColor="#ff5a2f" stopOpacity="0.55" />
            <stop offset="65%" stopColor="#ffffff" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#ff4d2e" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="1600" height="900" fill="url(#se-ember)" />
        <rect width="1600" height="900" fill="url(#se-silver)" />

        {/* BlackHole Event Horizon Rings (right field) */}
        <circle cx="1210" cy="390" r="105" fill="#050405" stroke="rgba(255,90,47,0.45)" strokeWidth="1.5" />
        <circle cx="1210" cy="390" r="185" stroke="rgba(255,90,47,0.18)" strokeWidth="1" />
        <circle
          cx="1210"
          cy="390"
          r="295"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
          strokeDasharray="4 10"
        />
        <circle cx="1210" cy="390" r="430" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />
        <circle cx="1210" cy="390" r="570" stroke="rgba(255,255,255,0.025)" strokeWidth="1" />

        {/* Containment Precision Axes */}
        <line x1="1210" y1="0" x2="1210" y2="900" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        <line x1="0" y1="390" x2="1600" y2="390" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />

        {/* Diagonal MAD Containment Beam */}
        <line x1="870" y1="740" x2="1520" y2="65" stroke="url(#se-laser)" strokeWidth="1.6" />
      </svg>
    </div>
  );
}
