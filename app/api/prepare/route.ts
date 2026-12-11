import { NextRequest, NextResponse } from "next/server";
import { getToken, usdToNgn } from "@/lib/coingecko";
import { isAddress, tokenBalance } from "@/lib/solana";

export const dynamic = "force-dynamic";

// Called right before the caller signs: live CoinGecko price + what the caller's wallet holds on mainnet.
export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint") || "";
  const wallet = req.nextUrl.searchParams.get("wallet") || "";
  if (!isAddress(mint)) return NextResponse.json({ error: "Bad token address" }, { status: 400 });
  try {
    const [token, ngn, bal] = await Promise.all([
      getToken(mint),
      usdToNgn(),
      wallet && isAddress(wallet) ? tokenBalance(wallet, mint) : Promise.resolve(null),
    ]);
    if (!token.priceUsd) return NextResponse.json({ error: "CoinGecko has no live price for this token yet" }, { status: 404 });
    return NextResponse.json({ token, ngn, balance: bal ?? 0, ts: Math.floor(Date.now() / 1000) });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
