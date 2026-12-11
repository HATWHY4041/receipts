import { NextResponse } from "next/server";
import { getDeepReceipt } from "@/lib/receipts";

export const dynamic = "force-dynamic";

// Public JSON for any receipt, so anyone (or any bot) can verify it.
export async function GET(_: Request, { params }: { params: { sig: string } }) {
  try {
    const r = await getDeepReceipt(params.sig);
    if (!r) return NextResponse.json({ error: "Not a Receipts transaction" }, { status: 404 });
    return NextResponse.json({ ...r, attribution: "Data by CoinGecko API" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
