import { PublicKey } from "@solana/web3.js";
import { getToken, ohlcv, TokenInfo } from "./coingecko";
import { mainnetConn, tokenBalance } from "./solana";
import { pnl, Verdict } from "./receipts";

const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const TOKEN_PROGRAMS = [new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"), new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")];

// X post IDs are "snowflakes": the post time is baked into the ID.
export function tweetTime(urlOrId: string): number | null {
  const m = urlOrId.match(/status(?:es)?\/(\d{10,25})/) || urlOrId.match(/^(\d{10,25})$/);
  if (!m) return null;
  try {
    const ms = Number((BigInt(m[1]) >> BigInt(22)) + BigInt(1288834974657));
    return ms > 1.3e12 && ms < Date.now() + 864e5 ? Math.floor(ms / 1000) : null;
  } catch {
    return null;
  }
}

export type Move = { ts: number; delta: number; after: number; sig: string };

// Every change to the wallet's balance of this token, read from Solana mainnet.
async function walletMoves(owner: string, mint: string): Promise<Move[] | null> {
  try {
    const conn = mainnetConn();
    const o = new PublicKey(owner), m = new PublicKey(mint);
    const atas = TOKEN_PROGRAMS.map((p) => PublicKey.findProgramAddressSync([o.toBuffer(), p.toBuffer(), m.toBuffer()], ATA_PROGRAM)[0]);
    const current = await conn.getParsedTokenAccountsByOwner(o, { mint: m }).then((r) => r.value.map((a) => a.pubkey)).catch(() => []);
    const accounts = Array.from(new Set([...atas, ...current].map((a) => a.toBase58())));
    const sigSet = new Set<string>();
    for (const a of accounts) {
      const sigs = await conn.getSignaturesForAddress(new PublicKey(a), { limit: 60 }).catch(() => []);
      sigs.filter((s) => !s.err).forEach((s) => sigSet.add(s.signature));
    }
    const sigs = Array.from(sigSet);
    const moves: Move[] = [];
    for (let i = 0; i < sigs.length; i += 20) {
      const batch = sigs.slice(i, i + 20);
      const txs = await conn.getParsedTransactions(batch, { maxSupportedTransactionVersion: 0 });
      txs.forEach((tx, j) => {
        if (!tx?.meta || !tx.blockTime) return;
        const sum = (list: any[] | null | undefined) =>
          (list || []).filter((b) => b.owner === owner && b.mint === mint).reduce((s, b) => s + (b.uiTokenAmount.uiAmount || 0), 0);
        const pre = sum(tx.meta.preTokenBalances), post = sum(tx.meta.postTokenBalances);
        if (Math.abs(post - pre) > 1e-9) moves.push({ ts: tx.blockTime, delta: post - pre, after: post, sig: batch[j] });
      });
    }
    return moves.sort((a, b) => a.ts - b.ts);
  } catch {
    return null;
  }
}

async function priceAt(pool: string, mint: string, ts: number): Promise<number | null> {
  const tries: ["minute" | "hour" | "day", number][] = [["minute", 1800], ["hour", 3 * 3600], ["day", 2 * 86400]];
  for (const [tf, tol] of tries) {
    const c = await ohlcv(pool, mint, tf, { before: ts + 60, limit: 5 }).catch(() => []);
    const hit = [...c].reverse().find((x) => x.t <= ts + 60);
    if (hit && ts - hit.t <= tol) return hit.c;
  }
  return null;
}

export type CheckResult = {
  mint: string;
  wallet: string;
  ts: number;
  tweet: string | null;
  token: TokenInfo | null;
  priceAtCall: number | null;
  priceNow: number | null;
  pnlPct: number | null;
  peakPct: number | null;
  balAtCall: number | null;
  balNow: number | null;
  boughtBefore: number; // bought in the 48h before the post
  soldAfter72h: number; // sold in the 72h after the post
  moves: Move[];
  verdict: Verdict;
  chart: { t: number; c: number }[];
};

export async function checkCaller(mint: string, wallet: string, ts: number, tweet: string | null): Promise<CheckResult> {
  const token = await getToken(mint).catch(() => null);
  const pool = token?.topPool;
  const age = Date.now() / 1000 - ts;
  const [priceAtCall, hourly, moves, balNowRpc] = await Promise.all([
    pool ? priceAt(pool, mint, ts) : Promise.resolve(null),
    pool ? ohlcv(pool, mint, age > 300 * 3600 ? "day" : "hour", { limit: 300 }).catch(() => []) : Promise.resolve([]),
    walletMoves(wallet, mint),
    tokenBalance(wallet, mint),
  ]);
  const priceNow = token?.priceUsd ?? null;
  const since = hourly.filter((c) => c.t >= ts - 3600);
  const chart = priceAtCall ? [{ t: ts, c: priceAtCall }, ...since.map((c) => ({ t: c.t, c: c.c }))] : since.map((c) => ({ t: c.t, c: c.c }));
  if (priceNow) chart.push({ t: Math.floor(Date.now() / 1000), c: priceNow });

  const balNow = balNowRpc ?? (moves && moves.length ? moves[moves.length - 1].after : moves ? 0 : null);
  let balAtCall: number | null = null;
  let boughtBefore = 0, soldAfter72h = 0;
  if (moves) {
    const before = moves.filter((m) => m.ts <= ts);
    balAtCall = before.length ? before[before.length - 1].after : 0;
    // if a later tx shows a pre-balance, it was the balance at call time
    const firstAfter = moves.find((m) => m.ts > ts);
    if (!before.length && firstAfter) balAtCall = Math.max(0, firstAfter.after - firstAfter.delta);
    boughtBefore = moves.filter((m) => m.ts <= ts && m.ts > ts - 48 * 3600 && m.delta > 0).reduce((s, m) => s + m.delta, 0);
    soldAfter72h = -moves.filter((m) => m.ts > ts && m.ts <= ts + 72 * 3600 && m.delta < 0).reduce((s, m) => s + m.delta, 0);
  }

  let verdict: Verdict;
  if (balAtCall == null || balNow == null) {
    verdict = { key: "unknown", label: "Wallet check unavailable", tone: "grey", detail: "Couldn't read this wallet's history on Solana right now. Try again in a minute." };
  } else if (balAtCall > 0 && soldAfter72h >= balAtCall * 0.5) {
    const pre = boughtBefore > 0 ? "Bought in the 48h before posting, then " : "";
    verdict = { key: "dumped", label: "Dumped on followers", tone: "red", detail: `${pre}sold ${Math.round((soldAfter72h / balAtCall) * 100)}% of their bag within 72h of the post.` };
  } else if (balAtCall <= 0) {
    verdict = balNow > 0
      ? { key: "joined", label: "Bought after posting", tone: "green", detail: "Didn't hold at post time, but holds it now." }
      : { key: "no_bag", label: "No skin in the game", tone: "amber", detail: "This wallet didn't hold the token when the call was posted." };
  } else if (balNow >= balAtCall * 0.9) {
    verdict = { key: "held", label: "Held the bag", tone: "green", detail: "Still holds what they had when they posted the call." };
  } else if (balNow <= balAtCall * 0.05) {
    verdict = { key: "exited", label: "Sold everything", tone: "amber", detail: "Fully exited, but not in the first 72h after posting." };
  } else {
    verdict = { key: "trimmed", label: "Trimmed position", tone: "amber", detail: `Holds ${Math.round((balNow / balAtCall) * 100)}% of the bag they had at post time.` };
  }

  const peak = priceAtCall ? Math.max(priceAtCall, ...since.map((c) => c.h)) : null;
  return {
    mint, wallet, ts, tweet, token, priceAtCall, priceNow,
    pnlPct: priceAtCall ? pnl(priceAtCall, priceNow) : null,
    peakPct: priceAtCall && peak ? pnl(priceAtCall, peak) : null,
    balAtCall, balNow, boughtBefore, soldAfter72h,
    moves: moves ? moves.filter((m) => m.ts > ts - 7 * 86400).reverse() : [],
    verdict, chart,
  };
}
