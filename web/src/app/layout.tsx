import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScorchedEarth — Mutually Assured Destruction (MAD) Custody on Stellar Protocol 30",
  description:
    "Steal our private key. Return 80% or watch 99% burn forever in an immutable 0-withdraw BlackHole contract. Nash-Equilibrium Anti-Theft Custody on Stellar Protocol 30.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-orange-500/30 selection:text-orange-100">
        {children}
      </body>
    </html>
  );
}
