import Link from "next/link";
import { getScorecard } from "@/lib/receipts";
import { Badge, Pnl, TokenIcon } from "@/components/Bits";
import { ago, pct, short, usd } from "@/lib/format";
import { isAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export default async function CallerPage({ params }: { params: { wallet: string } }) {
  if (!isAddress(params.wallet)) return <div className="panel"><div className="msg err">That's not a Solana wallet address.</div></div>;
  let s;
  try {
    s = await getScorecard(params.wallet);
  } catch (e: any) {
    return <div className="panel"><div className="msg err">Couldn't load this caller: {e.message}</div></div>;
  }
  const tone = s.trust == null ? "" : s.trust >= 65 ? "up" : s.trust >= 40 ? "" : "down";

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <h1 style={{ letterSpacing: "-0.04em", marginBottom: 4 }}>Caller {short(s.wallet, 5)}</h1>
      <p style={{ color: "#6b6b6b", marginTop: 0, wordBreak: "break-all", fontSize: 13 }}>{s.wallet}</p>

      <div className="card" style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div className={`trust pnl ${tone}`}>{s.trust ?? "—"}</div>
        <div>
          <b>Trust score</b>
          <div style={{ color: "#6b6b6b", fontSize: 14 }}>Win rate, how often they hold what they call, and how often they dump on followers.</div>
        </div>
      </div>

      <div className="stats">
        <div><small>Calls</small><b>{s.calls}</b></div>
        <div><small>Win rate</small><b>{s.winRate == null ? "—" : Math.round(s.winRate * 100) + "%"}</b></div>
        <div><small>Avg return</small><b>{pct(s.avgReturn)}</b></div>
        <div><small>Dumps on followers</small><b style={{ color: s.dumps ? "var(--red)" : undefined }}>{s.dumps}</b></div>
      </div>

      <h2>Every call, no deletes</h2>
      <div className="card">
        {s.receipts.length === 0 && <div className="empty">This wallet hasn't made a call yet.</div>}
        {s.receipts.map((r) => (
          <Link key={r.sig} href={`/r/${r.sig}`} className="row">
            <TokenIcon src={r.token?.image} symbol={r.token?.symbol} />
            <div className="grow">
              <div className="sym">${r.token?.symbol || r.mint.slice(0, 4)}</div>
              <div className="sub">called at {usd(r.price)} · {ago(r.blockTime)}</div>
              <div style={{ marginTop: 6 }}>
                <Badge tone={r.verdict.tone}>{r.verdict.label}</Badge>
              </div>
            </div>
            <Pnl v={r.pnlPct} />
          </Link>
        ))}
      </div>
    </div>
  );
}
