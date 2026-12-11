import Link from "next/link";
import type { Metadata } from "next";
import { checkCaller } from "@/lib/check";
import { isAddress } from "@/lib/solana";
import { Attribution, Badge, Pnl, Spark, TokenIcon } from "@/components/Bits";
import Share from "@/components/Share";
import { amount, ago, compact, pct, short, stamp, usd } from "@/lib/format";
import { solscanTx } from "@/lib/config";

export const dynamic = "force-dynamic";
type SP = { mint?: string; wallet?: string; ts?: string; tweet?: string };

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  return { title: `Call check · ${short(searchParams.wallet || "", 4)} — Receipts` };
}

export default async function CheckResult({ searchParams }: { searchParams: SP }) {
  const { mint = "", wallet = "", tweet = null } = searchParams;
  const ts = Number(searchParams.ts);
  if (!isAddress(mint) || !isAddress(wallet) || !ts)
    return (
      <div className="panel">
        <div className="msg err">Something's missing. Go back and paste the post link, token address and wallet.</div>
        <Link href="/check" className="btn">Back</Link>
      </div>
    );

  let r;
  try {
    r = await checkCaller(mint, wallet, ts, tweet);
  } catch (e: any) {
    return <div className="panel"><div className="msg err">Couldn't run the check: {e.message}</div></div>;
  }
  const sym = r.token?.symbol || mint.slice(0, 4);
  const icon = r.verdict.tone === "green" ? "✅" : r.verdict.tone === "red" ? "🚨" : r.verdict.tone === "amber" ? "⚠️" : "•";

  return (
    <>
      <div className="receipt">
        <div className="head">
          <div className="t">CALL CHECK</div>
          <div className="s">posted {stamp(ts)}</div>
        </div>
        <div className="tok">
          <TokenIcon src={r.token?.image} symbol={sym} size={36} />
          <div>
            <b>${sym}</b>
            <div style={{ fontSize: 12, color: "#6b6b6b" }}>{r.token?.name}</div>
          </div>
        </div>
        {tweet && (
          <div className="note">
            <a href={tweet} target="_blank" rel="noreferrer">View the original post ↗</a>
          </div>
        )}

        <div className="line"><span>Caller wallet</span><span><a href={`https://solscan.io/account/${wallet}`} target="_blank" rel="noreferrer">{short(wallet)}</a></span></div>
        <div className="line"><span>Posted</span><span>{ago(ts)}</span></div>
        <div className="line"><span>Price at post</span><span>{usd(r.priceAtCall)}</span></div>
        <div className="line"><span>Price now</span><span>{usd(r.priceNow)}</span></div>
        <div className="line"><span>Peak since post</span><span>{pct(r.peakPct)}</span></div>
        <div className="line"><span>Liquidity</span><span>{compact(r.token?.liquidityUsd)}</span></div>
        {r.priceAtCall && <Spark points={r.chart} call={r.priceAtCall} />}

        <div className="sep" />
        <div className="total">
          <div style={{ fontSize: 12, color: "#6b6b6b", fontFamily: "var(--mono)" }}>IF YOU BOUGHT AT THE POST</div>
          <Pnl v={r.pnlPct} big />
        </div>
        <div className="sep" />

        <div className="line"><span>Their bag at post time</span><span>{amount(r.balAtCall)}</span></div>
        <div className="line"><span>Bought 48h before post</span><span>{amount(r.boughtBefore)}</span></div>
        <div className="line"><span>Sold 72h after post</span><span style={{ color: r.soldAfter72h ? "var(--red)" : undefined }}>{amount(r.soldAfter72h)}</span></div>
        <div className="line"><span>Their bag now</span><span>{amount(r.balNow)}</span></div>
        <div className="verdict">
          <Badge tone={r.verdict.tone}>{icon} {r.verdict.label}</Badge>
          <p>{r.verdict.detail}</p>
        </div>

        {r.moves.length > 0 && (
          <>
            <div className="sep" />
            <div style={{ fontSize: 12, color: "#6b6b6b", marginBottom: 4 }}>WALLET MOVES IN THIS TOKEN (ONCHAIN)</div>
            {r.moves.slice(0, 8).map((m) => (
              <div className="line" key={m.sig}>
                <span>
                  <a href={solscanTx(m.sig)} target="_blank" rel="noreferrer">{m.delta > 0 ? "IN" : "OUT"}</a> · {m.ts <= ts ? `${ago(m.ts).replace(" ago", "")} before post` : stamp(m.ts)}
                </span>
                <span style={{ color: m.delta > 0 ? "var(--green)" : "var(--red)" }}>
                  {m.delta > 0 ? "+" : ""}{amount(m.delta)}
                </span>
              </div>
            ))}
          </>
        )}

        <div className="foot2">
          Prices from CoinGecko at the minute of the post. Wallet history read from Solana mainnet.
          <br /><br />
          <Attribution />
        </div>
      </div>

      <Share text={`Checked this $${sym} call on Receipts: ${pct(r.pnlPct)} since the post. Verdict: ${r.verdict.label} ${icon}`} />
      <div className="actions">
        <Link href="/check" className="btn ghost small">Check another caller</Link>
        <Link href="/call" className="btn ghost small">Make your own onchain call</Link>
      </div>
    </>
  );
}
