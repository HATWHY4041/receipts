import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";
import Providers from "@/components/Providers";
import WalletButton from "@/components/WalletButton";
import { Attribution } from "@/components/Bits";

export const metadata: Metadata = {
  title: "Receipts — did they call it, or dump on you?",
  description: "Onchain, unfakeable crypto calls on Solana. Live PnL from CoinGecko, plus a check on whether the caller sold into their own followers.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <header className="top">
            <Link href="/" className="logo">
              RECEIPTS<span>.</span>
            </Link>
            <nav>
              <Link href="/check" className="btn small ghost">
                Check a caller
              </Link>
              <Link href="/call" className="btn small">
                Make a call
              </Link>
              <WalletButton />
            </nav>
          </header>
          <main>{children}</main>
          <footer className="foot">
            <Attribution />
            <span>Calls are written onchain on Solana {process.env.NEXT_PUBLIC_CLUSTER === "mainnet-beta" ? "mainnet" : "devnet"}. Not financial advice.</span>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
