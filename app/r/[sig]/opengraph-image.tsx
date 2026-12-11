import { ImageResponse } from "next/og";
import { getDeepReceipt } from "@/lib/receipts";
import { pct, short, usd } from "@/lib/format";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const colors: Record<string, string> = { green: "#0f9d58", red: "#e5372b", amber: "#d98a00", grey: "#6b6b6b" };

export default async function Image({ params }: { params: { sig: string } }) {
  let r = null;
  try {
    r = await getDeepReceipt(params.sig);
  } catch {}
  const sym = r?.token?.symbol || "???";
  const up = (r?.pnlPct ?? 0) >= 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", padding: 50, fontFamily: "sans-serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", border: "6px solid #0b0b0b", borderRadius: 16, padding: 44, boxShadow: "14px 14px 0 #0b0b0b" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, fontWeight: 900, letterSpacing: 4 }}>
            <span>RECEIPT</span>
            <span style={{ color: "#6b6b6b", fontSize: 24, letterSpacing: 0 }}>caller {r ? short(r.caller) : ""}</span>
          </div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 900, marginTop: 24 }}>${sym}</div>
          <div style={{ display: "flex", fontSize: 32, color: "#6b6b6b", marginTop: 6 }}>
            called at {usd(r?.price)} → now {usd(r?.priceNow)}
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: "auto" }}>
            <div style={{ display: "flex", fontSize: 150, fontWeight: 900, lineHeight: 1, color: up ? "#0f9d58" : "#e5372b" }}>{pct(r?.pnlPct)}</div>
            {r && (
              <div style={{ display: "flex", fontSize: 34, fontWeight: 800, padding: "14px 26px", borderRadius: 999, border: `5px solid ${colors[r.verdict.tone]}`, color: colors[r.verdict.tone] }}>
                {r.verdict.label}
              </div>
            )}
          </div>
          <div style={{ display: "flex", fontSize: 20, color: "#6b6b6b", marginTop: 20 }}>Onchain on Solana · Data by CoinGecko API</div>
        </div>
      </div>
    ),
    size
  );
}
