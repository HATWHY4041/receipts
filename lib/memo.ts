import { MEMO_PREFIX } from "./config";

// One receipt = one Solana memo, signed by the caller's wallet:
// RCPT1|<mint>|<priceUsdAtCall>|<unixTs>|<callerBalanceAtCall>|<note>
export type CallMemo = {
  mint: string;
  price: number;
  ts: number;
  bal: number;
  note: string;
};

export function encodeMemo(c: CallMemo): string {
  const note = c.note.replace(/[|\n\r]/g, " ").trim().slice(0, 100);
  return [MEMO_PREFIX, c.mint, String(c.price), String(c.ts), String(c.bal), note].join("|");
}

export function decodeMemo(s: string): CallMemo | null {
  // parsed memos can come back as "[len] text" in logs; strip anything before the prefix
  const i = s.indexOf(MEMO_PREFIX + "|");
  if (i < 0) return null;
  const p = s.slice(i).split("|");
  if (p.length < 5) return null;
  const price = Number(p[2]);
  const ts = Number(p[3]);
  const bal = Number(p[4]);
  if (!p[1] || !isFinite(price) || price <= 0 || !isFinite(ts)) return null;
  return { mint: p[1], price, ts, bal: isFinite(bal) ? bal : 0, note: p.slice(5).join("|") };
}
