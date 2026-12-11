export const CG_BASE = process.env.CG_API_BASE || "https://pro-api.coingecko.com/api/v3";
export const CG_KEY = process.env.CG_API_KEY || "";
export const RECORD_RPC = process.env.NEXT_PUBLIC_RECORD_RPC_URL || "https://api.devnet.solana.com";
export const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER || "devnet";
export const REGISTRY = process.env.NEXT_PUBLIC_REGISTRY || "F5Li41b8usGnS4RG1fN5ckKAJVax8sDkaBdCWaj631qp";
export const MAINNET_RPC = process.env.MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com";
export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const MEMO_PREFIX = "RCPT1";

export function explorerTx(sig: string) {
  const c = CLUSTER === "mainnet-beta" ? "" : `?cluster=${CLUSTER}`;
  return `https://explorer.solana.com/tx/${sig}${c}`;
}
export function solscanTx(sig: string) {
  return `https://solscan.io/tx/${sig}`;
}
