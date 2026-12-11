import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";
import { MAINNET_RPC, RECORD_RPC, REGISTRY } from "./config";
import { decodeMemo, CallMemo } from "./memo";

export async function fetchParsed(conn: Connection, sigs: string[], concurrency = 4) {
  const out: (ParsedTransactionWithMeta | null)[] = new Array(sigs.length).fill(null);
  let i = 0;
  async function worker() {
    while (i < sigs.length) {
      const k = i++;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          out[k] = await conn.getParsedTransaction(sigs[k], { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, sigs.length) }, worker));
  return out;
}

export const recordConn = () => new Connection(RECORD_RPC, { commitment: "confirmed", disableRetryOnRateLimit: true });
export const mainnetConn = () => new Connection(MAINNET_RPC, { commitment: "confirmed", disableRetryOnRateLimit: true });

export type RawReceipt = CallMemo & { sig: string; caller: string; blockTime: number };

function memoFromTx(tx: ParsedTransactionWithMeta): string | null {
  for (const ix of tx.transaction.message.instructions as any[]) {
    if (ix.program === "spl-memo" && typeof ix.parsed === "string") return ix.parsed;
  }
  const log = tx.meta?.logMessages?.find((l) => l.includes("Memo (len"));
  return log ? log.slice(log.indexOf('"') + 1, log.lastIndexOf('"')) : null;
}

function toRaw(sig: string, tx: ParsedTransactionWithMeta | null): RawReceipt | null {
  if (!tx || tx.meta?.err) return null;
  const memo = memoFromTx(tx);
  const decoded = memo ? decodeMemo(memo) : null;
  if (!decoded) return null;
  const caller = tx.transaction.message.accountKeys[0].pubkey.toBase58();
  // the onchain block time is the source of truth for WHEN the call was made
  return { ...decoded, sig, caller, blockTime: tx.blockTime ?? decoded.ts };
}

export async function getRawReceipt(sig: string): Promise<RawReceipt | null> {
  const tx = await recordConn().getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
  return toRaw(sig, tx);
}

// Every receipt transaction touches the public REGISTRY address, so it doubles as an index.
export async function listRawReceipts(limit = 40): Promise<RawReceipt[]> {
  const conn = recordConn();
  const sigs = await conn.getSignaturesForAddress(new PublicKey(REGISTRY), { limit });
  const ok = sigs.filter((s) => !s.err).map((s) => s.signature);
  if (!ok.length) return [];
  const out: RawReceipt[] = [];
  const txs = await fetchParsed(conn, ok);
  txs.forEach((tx, j) => {
    const r = toRaw(ok[j], tx);
    if (r) out.push(r);
  });
  return out.sort((a, b) => b.blockTime - a.blockTime);
}

// What the wallet actually holds of a token on Solana mainnet, right now.
export async function tokenBalance(owner: string, mint: string): Promise<number | null> {
  try {
    const res = await mainnetConn().getParsedTokenAccountsByOwner(new PublicKey(owner), { mint: new PublicKey(mint) });
    return res.value.reduce((s, a) => s + (a.account.data.parsed?.info?.tokenAmount?.uiAmount || 0), 0);
  } catch {
    return null;
  }
}

export function isAddress(s: string) {
  try {
    return s.length >= 32 && s.length <= 44 && !!new PublicKey(s);
  } catch {
    return false;
  }
}
