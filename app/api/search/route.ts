import { NextRequest, NextResponse } from "next/server";
import { getToken, searchTokens } from "@/lib/coingecko";
import { isAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ hits: [] });
  try {
    if (isAddress(q)) {
      const t = await getToken(q);
      return NextResponse.json({ hits: [{ mint: t.mint, name: t.name, symbol: t.symbol, image: t.image, priceUsd: t.priceUsd, liquidityUsd: t.liquidityUsd }] });
    }
    return NextResponse.json({ hits: await searchTokens(q) });
  } catch (e: any) {
    return NextResponse.json({ hits: [], error: e.message }, { status: 502 });
  }
}
