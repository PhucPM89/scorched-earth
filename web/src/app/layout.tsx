import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://scorched-earth-eosin.vercel.app"),
  title: "ScorchedEarth — You stole the hot key. Still can't steal 100%.",
  description:
    "Mutually Assured Destruction (MAD) crypto custody on Stellar Protocol 30: stolen hot keys without 2FA arm an immutable 451 B BlackHole burn pit, forcing rational hackers into an 80/20 Nash Equilibrium.",
  openGraph: {
    title: "ScorchedEarth — Mutually Assured Destruction Custody on Stellar P30",
    description:
      "Break 'Not your keys = 100% loss'. Play both live on-chain endings (80/20 Nash Capitulation vs 99% BlackHole Burn) on Stellar Protocol 30.",
    images: [{ url: "/poster.jpg", width: 1408, height: 768, alt: "ScorchedEarth Keynote Poster" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "ScorchedEarth — Mutually Assured Destruction Custody",
    images: ["/poster.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#080708] text-white antialiased selection:bg-orange-400/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
