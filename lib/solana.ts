import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";
import { MAINNET_RPC, RECORD_RPC, REGISTRY } from "./config";
import { decodeMemo, CallMemo } from "./memo";

export const recordConn = () => new Connection(RECORD_RPC, "confirmed");
export const mainnetConn = () => new Connection(MAINNET_RPC, "confirmed");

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
  for (let i = 0; i < ok.length; i += 10) {
    const batch = ok.slice(i, i + 10);
    const txs = await conn.getParsedTransactions(batch, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
    txs.forEach((tx, j) => {
      const r = toRaw(batch[j], tx);
      if (r) out.push(r);
    });
  }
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
