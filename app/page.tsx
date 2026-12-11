import Link from "next/link";
import { listReceipts, leaderboard, Receipt } from "@/lib/receipts";
import { Caller, Pnl, TokenIcon } from "@/components/Bits";
import { ago, pct, usd } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  let receipts: Receipt[] = [];
  let error = "";
  try {
    receipts = await listReceipts(40);
  } catch (e: any) {
    error = e.message;
  }
  const board = leaderboard(receipts);

  return (
    <>
      <section className="hero">
        <h1>
          Did they call it,
          <br />
          or <em>dump on you?</em>
        </h1>
        <p>Every call on Receipts is signed by the caller's wallet and written onchain on Solana, so it can't be deleted or edited. We track it live with CoinGecko data and watch whether the caller sold while their followers were buying.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/check" className="btn">
            Check a caller →
          </Link>
          <Link href="/call" className="btn green">
            Make an onchain call
          </Link>
        </div>
      </section>

      <div className="how">
        <div>
          <b>1. Call it</b>
          <span>Pick any Solana token. The CoinGecko price is locked in and signed by your wallet.</span>
        </div>
        <div>
          <b>2. Share the receipt</b>
          <span>Post the link on X. Anyone can open it and see the live PnL since the call.</span>
        </div>
        <div>
          <b>3. Get checked</b>
          <span>Receipts reads the caller's wallet onchain: did they hold, or dump on followers?</span>
        </div>
      </div>

      {error && <div className="msg err">Couldn't load receipts: {error}</div>}

      <div className="grid2">
        <section>
          <h2>Latest receipts</h2>
          <div className="card">
            {receipts.length === 0 && <div className="empty">{error ? "Feed is offline for a moment. Refresh soon." : "No calls yet. Be the first to put your money where your mouth is."}</div>}
            {receipts.map((r) => (
              <Link key={r.sig} href={`/r/${r.sig}`} className="row">
                <TokenIcon src={r.token?.image} symbol={r.token?.symbol} />
                <div className="grow">
                  <div className="sym">${r.token?.symbol || r.mint.slice(0, 4)}</div>
                  <div className="sub">
                    called at {usd(r.price)} · {ago(r.blockTime)}
                    {r.note ? ` · “${r.note}”` : ""}
                  </div>
                </div>
                <Pnl v={r.pnlPct} />
              </Link>
            ))}
          </div>
        </section>
        <section>
          <h2>Top callers</h2>
          <div className="card">
            {board.length === 0 && <div className="empty">No callers yet.</div>}
            {board.map((b, i) => (
              <div key={b.wallet} className="row">
                <b style={{ width: 22 }}>{i + 1}</b>
                <div className="grow">
                  <Caller wallet={b.wallet} />
                  <div className="sub">
                    {b.calls} call{b.calls === 1 ? "" : "s"} · {b.winRate == null ? "—" : Math.round(b.winRate * 100) + "% wins"}
                  </div>
                </div>
                <span className={`pnl ${b.avgReturn != null && b.avgReturn >= 0 ? "up" : "down"}`}>{pct(b.avgReturn)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
