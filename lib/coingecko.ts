import { CG_BASE, CG_KEY } from "./config";

// Every market number in Receipts comes from the CoinGecko API (onchain / GeckoTerminal endpoints).

export class CoinGeckoError extends Error {}

// Analyst/Pro keys use pro-api.coingecko.com; free Demo keys use api.coingecko.com.
// We try the configured base first and fall back to the other one if the key is rejected.
const DEMO_BASE = "https://api.coingecko.com/api/v3";
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
let activeBase = CG_BASE;

async function cgFetch(base: string, path: string, revalidate: number) {
  const header = base.includes("pro-api") ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
  return fetch(base + path, { headers: { [header]: CG_KEY, accept: "application/json" }, next: { revalidate } });
}

async function cg<T = any>(path: string, revalidate = 30): Promise<T> {
  if (!CG_KEY) throw new CoinGeckoError("CoinGecko API key missing. Add CG_API_KEY to your environment.");
  let res = await cgFetch(activeBase, path, revalidate);
  if ([400, 401, 403].includes(res.status)) {
    const other = activeBase.includes("pro-api") ? DEMO_BASE : PRO_BASE;
    const retry = await cgFetch(other, path, revalidate);
    if (retry.ok) {
      activeBase = other;
      res = retry;
    }
  }
  if (!res.ok) throw new CoinGeckoError(`CoinGecko ${res.status} on ${path.split("?")[0]}`);
  return res.json() as Promise<T>;
}

const num = (v: any): number | null => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !isFinite(n) ? null : n;
};
const stripNet = (id?: string) => (id ? id.replace(/^solana_/, "") : undefined);

export type TokenInfo = {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  fdvUsd: number | null;
  topPool?: string;
};

// GET /onchain/networks/solana/tokens/{address}?include=top_pools
export async function getToken(mint: string): Promise<TokenInfo> {
  const j = await cg(`/onchain/networks/solana/tokens/${mint}?include=top_pools`, 30);
  const a = j.data.attributes;
  const img = a.image_url && !String(a.image_url).includes("missing") ? a.image_url : null;
  return {
    mint: a.address || mint,
    name: a.name,
    symbol: a.symbol,
    image: img,
    priceUsd: num(a.price_usd),
    liquidityUsd: num(a.total_reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    fdvUsd: num(a.fdv_usd),
    topPool: stripNet(j.data.relationships?.top_pools?.data?.[0]?.id),
  };
}

// GET /onchain/simple/networks/solana/token_price/{addresses}
export async function getPrices(mints: string[]): Promise<Record<string, { price: number | null; ch24: number | null }>> {
  const out: Record<string, { price: number | null; ch24: number | null }> = {};
  const uniq = Array.from(new Set(mints));
  for (let i = 0; i < uniq.length; i += 30) {
    const chunk = uniq.slice(i, i + 30);
    const j = await cg(`/onchain/simple/networks/solana/token_price/${chunk.join(",")}?include_24hr_price_change=true`, 30);
    const tp = j.data?.attributes?.token_prices || {};
    const ch = j.data?.attributes?.h24_price_change_percentage || {};
    const lower: Record<string, string> = {};
    Object.keys(tp).forEach((k) => (lower[k.toLowerCase()] = k));
    for (const m of chunk) {
      const k = tp[m] !== undefined ? m : lower[m.toLowerCase()];
      out[m] = { price: k ? num(tp[k]) : null, ch24: k ? num(ch[k]) : null };
    }
  }
  return out;
}

export type SearchHit = { mint: string; name: string; symbol: string; image: string | null; priceUsd: number | null; liquidityUsd: number | null };

// GET /onchain/search/pools?query=..&network=solana&include=base_token
export async function searchTokens(q: string): Promise<SearchHit[]> {
  const j = await cg(`/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token`, 60);
  const included: Record<string, any> = {};
  (j.included || []).forEach((t: any) => (included[t.id] = t.attributes));
  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const p of j.data || []) {
    const id = p.relationships?.base_token?.data?.id;
    const mint = stripNet(id);
    if (!mint || seen.has(mint)) continue;
    seen.add(mint);
    const t = included[id] || {};
    hits.push({
      mint,
      name: t.name || p.attributes.name,
      symbol: t.symbol || "",
      image: t.image_url && !String(t.image_url).includes("missing") ? t.image_url : null,
      priceUsd: num(p.attributes.base_token_price_usd),
      liquidityUsd: num(p.attributes.reserve_in_usd),
    });
    if (hits.length >= 8) break;
  }
  return hits;
}

export type Trade = { ts: number; kind: "buy" | "sell"; usd: number | null; tx: string };

// GET /onchain/networks/solana/pools/{pool}/trades  (last 24h, up to 300 trades)
export async function walletTradesInPool(pool: string, wallet: string): Promise<Trade[]> {
  const j = await cg(`/onchain/networks/solana/pools/${pool}/trades`, 30);
  return (j.data || [])
    .map((t: any) => t.attributes)
    .filter((a: any) => a.tx_from_address === wallet)
    .map((a: any) => ({
      ts: Math.floor(new Date(a.block_timestamp).getTime() / 1000),
      kind: a.kind === "sell" ? "sell" : "buy",
      usd: num(a.volume_in_usd),
      tx: a.tx_hash,
    }));
}

type Candle = { t: number; o: number; h: number; l: number; c: number };

// GET /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}
export async function ohlcv(pool: string, mint: string, timeframe: "minute" | "hour" | "day", opts: { before?: number; limit?: number; aggregate?: number } = {}): Promise<Candle[]> {
  const qs = new URLSearchParams({ aggregate: String(opts.aggregate ?? 1), limit: String(opts.limit ?? 100), currency: "usd", token: mint });
  if (opts.before) qs.set("before_timestamp", String(opts.before));
  const j = await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/${timeframe}?${qs}`, 60);
  const list: number[][] = j.data?.attributes?.ohlcv_list || [];
  return list.map((r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] })).sort((a, b) => a.t - b.t);
}

// GET /simple/price?ids=usd-coin&vs_currencies=ngn  (naira view)
export async function usdToNgn(): Promise<number | null> {
  try {
    const j = await cg(`/simple/price?ids=usd-coin&vs_currencies=ngn`, 600);
    return num(j["usd-coin"]?.ngn);
  } catch {
    return null;
  }
}
