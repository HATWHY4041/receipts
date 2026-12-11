import { getToken, getPrices, ohlcv, walletTradesInPool, TokenInfo, Trade } from "./coingecko";
import { getRawReceipt, listRawReceipts, tokenBalance, RawReceipt } from "./solana";

export type Tone = "green" | "amber" | "red" | "grey";
export type Verdict = { key: string; label: string; tone: Tone; detail: string };

export type Receipt = RawReceipt & {
  token: TokenInfo | null;
  priceNow: number | null;
  pnlPct: number | null;
};

export type DeepReceipt = Receipt & {
  balNow: number | null;
  verdict: Verdict;
  trades: Trade[];
  priceCheck: { ok: boolean | null; cgPrice: number | null; diffPct: number | null };
  chart: { t: number; c: number }[];
  peakPct: number | null;
};

export const pnl = (call: number, now: number | null) => (now == null ? null : ((now - call) / call) * 100);

export function verdictOf(balAtCall: number, balNow: number | null, ageHours: number): Verdict {
  if (balNow == null)
    return { key: "unknown", label: "Wallet check unavailable", tone: "grey", detail: "Could not read the caller's wallet on Solana mainnet right now." };
  if (balAtCall <= 0) {
    if (balNow > 0) return { key: "joined", label: "Bought after calling", tone: "green", detail: "Didn't hold at call time, but holds it now." };
    return { key: "no_bag", label: "No skin in the game", tone: "amber", detail: "The caller didn't hold this token when they called it, and still doesn't." };
  }
  const kept = balNow / balAtCall;
  if (kept >= 0.9) return { key: "held", label: "Held the bag", tone: "green", detail: `Still holds ${Math.round(Math.min(kept, 9.99) * 100)}% of the bag they had at call time.` };
  if (kept <= 0.5 && ageHours <= 72)
    return { key: "dumped", label: "Dumped on followers", tone: "red", detail: `Sold ${Math.round((1 - kept) * 100)}% of their bag within ${Math.max(1, Math.round(ageHours))}h of telling people to buy.` };
  if (kept <= 0.05) return { key: "exited", label: "Sold everything", tone: "amber", detail: "Has fully exited since the call." };
  return { key: "trimmed", label: "Trimmed position", tone: "amber", detail: `Sold ${Math.round((1 - kept) * 100)}% of the bag since the call.` };
}

async function tokensFor(mints: string[]) {
  const map: Record<string, TokenInfo | null> = {};
  await Promise.all(
    Array.from(new Set(mints)).map(async (m) => {
      try {
        map[m] = await getToken(m);
      } catch {
        map[m] = null;
      }
    })
  );
  return map;
}

export async function listReceipts(limit = 40): Promise<Receipt[]> {
  const raws = await listRawReceipts(limit);
  if (!raws.length) return [];
  const mints = raws.map((r) => r.mint);
  const [tokens, prices] = await Promise.all([tokensFor(mints), getPrices(mints).catch(() => ({} as Record<string, any>))]);
  return raws.map((r) => {
    const priceNow = prices[r.mint]?.price ?? tokens[r.mint]?.priceUsd ?? null;
    return { ...r, token: tokens[r.mint], priceNow, pnlPct: pnl(r.price, priceNow) };
  });
}

export async function getDeepReceipt(sig: string): Promise<DeepReceipt | null> {
  const raw = await getRawReceipt(sig);
  if (!raw) return null;
  const token = await getToken(raw.mint).catch(() => null);
  const priceNow = token?.priceUsd ?? null;
  const ageHours = (Date.now() / 1000 - raw.blockTime) / 3600;

  const pool = token?.topPool;
  const [balNow, trades, minute, hourly] = await Promise.all([
    tokenBalance(raw.caller, raw.mint),
    pool ? walletTradesInPool(pool, raw.caller).catch(() => []) : Promise.resolve([] as Trade[]),
    pool ? ohlcv(pool, raw.mint, "minute", { before: raw.blockTime + 60, limit: 5 }).catch(() => []) : Promise.resolve([]),
    pool ? ohlcv(pool, raw.mint, ageHours > 300 ? "day" : "hour", { limit: 300 }).catch(() => []) : Promise.resolve([]),
  ]);

  // Was the price written on the receipt the real market price at that moment?
  const candle = [...minute].reverse().find((c) => c.t <= raw.blockTime) || minute[minute.length - 1];
  const cgPrice = candle ? candle.c : null;
  const diffPct = cgPrice ? (Math.abs(raw.price - cgPrice) / cgPrice) * 100 : null;
  const priceCheck = { ok: diffPct == null ? null : diffPct <= 10, cgPrice, diffPct };

  const since = hourly.filter((c) => c.t >= raw.blockTime - 3600);
  const chart = [{ t: raw.blockTime, c: raw.price }, ...since.filter((c) => c.t > raw.blockTime).map((c) => ({ t: c.t, c: c.c }))];
  if (priceNow) chart.push({ t: Math.floor(Date.now() / 1000), c: priceNow });
  const peak = Math.max(raw.price, ...since.map((c) => c.h));
  const peakPct = pnl(raw.price, peak);

  return {
    ...raw,
    token,
    priceNow,
    pnlPct: pnl(raw.price, priceNow),
    balNow,
    verdict: verdictOf(raw.bal, balNow, ageHours),
    trades: trades.sort((a, b) => b.ts - a.ts),
    priceCheck,
    chart,
    peakPct,
  };
}

export type Scorecard = {
  wallet: string;
  receipts: (Receipt & { verdict: Verdict })[];
  calls: number;
  winRate: number | null;
  avgReturn: number | null;
  best: number | null;
  dumps: number;
  heldRate: number | null;
  trust: number | null;
};

export function trustScore(calls: number, winRate: number | null, heldRate: number | null, dumps: number) {
  if (!calls) return null;
  const s = 40 * (winRate ?? 0) + 40 * (heldRate ?? 0.5) + 20 * (Math.min(calls, 10) / 10) - 25 * dumps;
  return Math.max(0, Math.min(100, Math.round(s)));
}

export async function getScorecard(wallet: string): Promise<Scorecard> {
  const all = await listReceipts(100);
  const mine = all.filter((r) => r.caller === wallet);
  const bals: Record<string, number | null> = {};
  await Promise.all(Array.from(new Set(mine.map((r) => r.mint))).map(async (m) => (bals[m] = await tokenBalance(wallet, m))));
  const receipts = mine.map((r) => ({ ...r, verdict: verdictOf(r.bal, bals[r.mint], (Date.now() / 1000 - r.blockTime) / 3600) }));
  const priced = receipts.filter((r) => r.pnlPct != null);
  const wins = priced.filter((r) => (r.pnlPct as number) > 0).length;
  const withBag = receipts.filter((r) => r.bal > 0 && r.verdict.key !== "unknown");
  const held = withBag.filter((r) => r.verdict.key === "held").length;
  const dumps = receipts.filter((r) => r.verdict.key === "dumped").length;
  const winRate = priced.length ? wins / priced.length : null;
  const heldRate = withBag.length ? held / withBag.length : null;
  return {
    wallet,
    receipts,
    calls: receipts.length,
    winRate,
    avgReturn: priced.length ? priced.reduce((s, r) => s + (r.pnlPct as number), 0) / priced.length : null,
    best: priced.length ? Math.max(...priced.map((r) => r.pnlPct as number)) : null,
    dumps,
    heldRate,
    trust: trustScore(receipts.length, winRate, heldRate, dumps),
  };
}

export function leaderboard(receipts: Receipt[]) {
  const by: Record<string, Receipt[]> = {};
  receipts.forEach((r) => (by[r.caller] ||= []).push(r));
  return Object.entries(by)
    .map(([wallet, rs]) => {
      const p = rs.filter((r) => r.pnlPct != null);
      return {
        wallet,
        calls: rs.length,
        winRate: p.length ? p.filter((r) => (r.pnlPct as number) > 0).length / p.length : null,
        avgReturn: p.length ? p.reduce((s, r) => s + (r.pnlPct as number), 0) / p.length : null,
      };
    })
    .sort((a, b) => (b.avgReturn ?? -1e9) - (a.avgReturn ?? -1e9))
    .slice(0, 10);
}
