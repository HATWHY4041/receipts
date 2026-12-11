import Link from "next/link";
import type { Metadata } from "next";
import { getDeepReceipt } from "@/lib/receipts";
import { Attribution, Badge, Caller, Pnl, Spark, TokenIcon } from "@/components/Bits";
import Share from "@/components/Share";
import { amount, ago, compact, pct, short, stamp, usd } from "@/lib/format";
import { explorerTx, solscanTx } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { sig: string } }): Promise<Metadata> {
  try {
    const r = await getDeepReceipt(params.sig);
    if (!r) return { title: "Receipt not found" };
    const t = `$${r.token?.symbol || "?"} ${pct(r.pnlPct)} since the call — ${r.verdict.label}`;
    return { title: t, openGraph: { title: t }, twitter: { card: "summary_large_image", title: t } };
  } catch {
    return { title: "Receipt" };
  }
}

export default async function ReceiptPage({ params }: { params: { sig: string } }) {
  let r;
  try {
    r = await getDeepReceipt(params.sig);
  } catch (e: any) {
    return <div className="panel"><div className="msg err">Couldn't load this receipt: {e.message}</div></div>;
  }
  if (!r)
    return (
      <div className="panel">
        <h1>No receipt here</h1>
        <p className="lead">This transaction isn't a Receipts call (or it hasn't confirmed yet — refresh in a few seconds).</p>
        <Link href="/" className="btn">Back to feed</Link>
      </div>
    );

  const sym = r.token?.symbol || r.mint.slice(0, 4);
  const shareText = `I called $${sym} at ${usd(r.price)} — now ${pct(r.pnlPct)}. Onchain receipt, can't be edited 🧾`;

  return (
    <>
      <div className="receipt">
        <div className="head">
          <div className="t">RECEIPT</div>
          <div className="s">#{short(r.sig, 6)} · {stamp(r.blockTime)}</div>
        </div>

        <div className="tok">
          <TokenIcon src={r.token?.image} symbol={sym} size={36} />
          <div>
            <b>${sym}</b>
            <div style={{ fontSize: 12, color: "#6b6b6b" }}>{r.token?.name}</div>
          </div>
        </div>
        {r.note && <div className="note">“{r.note}”</div>}

        <div className="line"><span>Caller</span><span><Caller wallet={r.caller} /></span></div>
        <div className="line"><span>Called</span><span>{ago(r.blockTime)}</span></div>
        <div className="line"><span>Price at call</span><span>{usd(r.price)}</span></div>
        <div className="line"><span>Price now</span><span>{usd(r.priceNow)}</span></div>
        <div className="line"><span>Peak since call</span><span>{pct(r.peakPct)}</span></div>
        <div className="line"><span>Liquidity</span><span>{compact(r.token?.liquidityUsd)}</span></div>

        <Spark points={r.chart} call={r.price} />

        <div className="sep" />
        <div className="total">
          <div style={{ fontSize: 12, color: "#6b6b6b", fontFamily: "var(--mono)" }}>SINCE THE CALL</div>
          <Pnl v={r.pnlPct} big />
        </div>
        <div className="sep" />

        <div className="line"><span>Bag at call</span><span>{amount(r.bal)}</span></div>
        <div className="line"><span>Bag now</span><span>{amount(r.balNow)}</span></div>
        <div className="verdict">
          <Badge tone={r.verdict.tone}>
            {r.verdict.tone === "green" ? "✅" : r.verdict.tone === "red" ? "🚨" : r.verdict.tone === "amber" ? "⚠️" : "•"} {r.verdict.label}
          </Badge>
          <p>{r.verdict.detail}</p>
        </div>

        {r.trades.length > 0 && (
          <>
            <div className="sep" />
            <div style={{ fontSize: 12, color: "#6b6b6b", marginBottom: 4 }}>CALLER'S TRADES IN THE TOP POOL (24H)</div>
            {r.trades.slice(0, 6).map((t) => (
              <div className="line" key={t.tx}>
                <span>
                  <a href={solscanTx(t.tx)} target="_blank" rel="noreferrer">{t.kind.toUpperCase()}</a> · {ago(t.ts)}
                </span>
                <span style={{ color: t.kind === "sell" ? "var(--red)" : "var(--green)" }}>{usd(t.usd)}</span>
              </div>
            ))}
          </>
        )}

        <div className="sep" />
        <div className="line">
          <span>Price check</span>
          <span>
            {r.priceCheck.ok == null ? "—" : r.priceCheck.ok ? `✓ matches market (${pct(r.priceCheck.diffPct)})` : `✗ off by ${pct(r.priceCheck.diffPct)}`}
          </span>
        </div>
        <div className="foot2">
          Signed by the caller&apos;s wallet, timestamped by Solana.
          <br />
          <a href={explorerTx(r.sig)} target="_blank" rel="noreferrer">View onchain proof ↗</a>
          <br />
          <br />
          <Attribution />
        </div>
      </div>

      <Share text={shareText} />
      <div className="actions">
        <Link href={`/c/${r.caller}`} className="btn ghost small">See this caller's track record</Link>
        <Link href="/call" className="btn ghost small">Make your own call</Link>
      </div>
    </>
  );
}
