import Link from "next/link";
import { Tone } from "@/lib/receipts";
import { pct, short } from "@/lib/format";

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function Pnl({ v, big }: { v: number | null; big?: boolean }) {
  const cls = v == null ? "" : v >= 0 ? "up" : "down";
  return <span className={`pnl ${cls} ${big ? "big" : ""}`}>{pct(v)}</span>;
}

export function TokenIcon({ src, symbol, size = 28 }: { src: string | null | undefined; symbol?: string; size?: number }) {
  if (src) return <img src={src} alt="" width={size} height={size} className="ticon" />;
  return (
    <span className="ticon ph" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {(symbol || "?").slice(0, 2)}
    </span>
  );
}

export function Caller({ wallet }: { wallet: string }) {
  return (
    <Link href={`/c/${wallet}`} className="caller">
      {short(wallet)}
    </Link>
  );
}

export function Attribution() {
  return (
    <a className="attr" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
      Data by CoinGecko API
    </a>
  );
}

export function Spark({ points, call }: { points: { t: number; c: number }[]; call: number }) {
  if (points.length < 2) return null;
  const W = 320, H = 90, pad = 4;
  const ts = points.map((p) => p.t), cs = points.map((p) => p.c);
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  const lo = Math.min(...cs, call), hi = Math.max(...cs, call);
  const x = (t: number) => pad + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * pad);
  const y = (c: number) => H - pad - ((c - lo) / Math.max(1e-18, hi - lo)) * (H - 2 * pad);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.c).toFixed(1)}`).join(" ");
  const up = cs[cs.length - 1] >= call;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="spark" role="img" aria-label="Price since the call">
      <line x1={pad} x2={W - pad} y1={y(call)} y2={y(call)} className="callline" />
      <path d={d} className={up ? "sup" : "sdown"} />
      <circle cx={x(points[0].t)} cy={y(call)} r="4" className="calldot" />
    </svg>
  );
}
