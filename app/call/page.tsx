"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Buffer } from "buffer";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { encodeMemo } from "@/lib/memo";
import { MEMO_PROGRAM_ID, REGISTRY, CLUSTER } from "@/lib/config";
import { amount, compact, ngn, usd } from "@/lib/format";
import { TokenIcon, Attribution } from "@/components/Bits";

type Hit = { mint: string; name: string; symbol: string; image: string | null; priceUsd: number | null; liquidityUsd: number | null };
type Prep = { token: Hit & { volume24hUsd: number | null; fdvUsd: number | null }; ngn: number | null; balance: number; ts: number };

export default function CallPage() {
  const router = useRouter();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { setVisible } = useWalletModal();

  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [prep, setPrep] = useState<Prep | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (picked || q.trim().length < 2) return setHits([]);
    const id = setTimeout(async () => {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`).then((r) => r.json()).catch(() => ({ hits: [] }));
      setHits(r.hits || []);
      if (r.error) setErr(r.error);
    }, 350);
    return () => clearTimeout(id);
  }, [q, picked]);

  async function prepare(mint: string): Promise<Prep | null> {
    const w = publicKey ? `&wallet=${publicKey.toBase58()}` : "";
    const r = await fetch(`/api/prepare?mint=${mint}${w}`).then((r) => r.json());
    if (r.error) {
      setErr(r.error);
      return null;
    }
    setPrep(r);
    return r;
  }

  useEffect(() => {
    if (picked) prepare(picked.mint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, publicKey]);

  async function airdrop() {
    if (!publicKey) return;
    setErr("");
    setBusy("Asking devnet for free SOL…");
    try {
      const sig = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL / 2);
      await connection.confirmTransaction(sig, "confirmed");
      setBusy("");
    } catch {
      setBusy("");
      setErr("The devnet faucet is busy. Grab free devnet SOL at faucet.solana.com, then try again.");
    }
  }

  async function makeCall() {
    if (!publicKey || !picked) return setVisible(true);
    setErr("");
    try {
      setBusy("Locking the live CoinGecko price…");
      const fresh = await prepare(picked.mint);
      if (!fresh?.token.priceUsd) throw new Error("No live price for this token");
      const memo = encodeMemo({ mint: picked.mint, price: fresh.token.priceUsd, ts: fresh.ts, bal: fresh.balance, note });
      const tx = new Transaction().add(
        new TransactionInstruction({ programId: new PublicKey(MEMO_PROGRAM_ID), keys: [{ pubkey: publicKey, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8") }),
        // 0-lamport touch on the public registry address so every receipt can be listed
        SystemProgram.transfer({ fromPubkey: publicKey, toPubkey: new PublicKey(REGISTRY), lamports: 0 })
      );
      setBusy("Sign in your wallet…");
      const latest = await connection.getLatestBlockhash();
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = publicKey;
      const sig = await sendTransaction(tx, connection);
      setBusy("Writing your receipt onchain…");
      await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
      router.push(`/r/${sig}`);
    } catch (e: any) {
      setBusy("");
      const m = String(e?.message || e);
      setErr(/insufficient|0x1|no record of a prior credit/i.test(m) ? `Your wallet needs a little SOL on ${CLUSTER} to pay the network fee.` : m);
    }
  }

  return (
    <div className="panel">
      <h1>Make a call</h1>
      <p className="lead">Your wallet signs it, Solana timestamps it, CoinGecko prices it. No deleting later.</p>

      {!picked ? (
        <>
          <label>Which Solana token?</label>
          <input placeholder="Search a name, ticker or paste a token address" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <div className="hits">
            {hits.map((h) => (
              <button key={h.mint} onClick={() => { setPicked(h); setHits([]); }}>
                <TokenIcon src={h.image} symbol={h.symbol} />
                <div style={{ flex: 1 }}>
                  <b>{h.symbol}</b> <span style={{ color: "#6b6b6b" }}>{h.name}</span>
                </div>
                <span>{usd(h.priceUsd)}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="card">
          <div className="picked">
            <TokenIcon src={picked.image} symbol={picked.symbol} size={40} />
            <div style={{ flex: 1 }}>
              <b style={{ fontSize: 20 }}>${picked.symbol}</b>
              <div style={{ color: "#6b6b6b", fontSize: 13 }}>{picked.name}</div>
            </div>
            <button className="btn ghost small" onClick={() => { setPicked(null); setPrep(null); setQ(""); }}>
              Change
            </button>
          </div>
          <div className="facts">
            <div>
              <small>Price now</small>
              <b>{usd(prep?.token.priceUsd)}</b>
              {prep?.ngn && prep.token.priceUsd ? <small>{ngn(prep.token.priceUsd * prep.ngn)}</small> : null}
            </div>
            <div>
              <small>Liquidity</small>
              <b>{compact(prep?.token.liquidityUsd)}</b>
            </div>
            <div>
              <small>You hold</small>
              <b>{publicKey ? amount(prep?.balance ?? 0) : "—"}</b>
            </div>
          </div>
          {prep && prep.token.liquidityUsd != null && prep.token.liquidityUsd < 10000 && (
            <div className="msg err">Heads up: under $10K liquidity. Thin pools are easy to move and easy to dump.</div>
          )}
          <label>Your call (optional, shows on the receipt)</label>
          <textarea maxLength={100} placeholder="e.g. Sending this to 10M this week" value={note} onChange={(e) => setNote(e.target.value)} />
          <p style={{ fontSize: 13, color: "#6b6b6b" }}>
            Your current bag ({publicKey ? amount(prep?.balance ?? 0) : "connect a wallet"}) is written into the receipt too, so anyone can see if you sell into your own call.
          </p>
          <button className="btn green" style={{ width: "100%" }} disabled={!!busy} onClick={makeCall}>
            {busy || (publicKey ? "Sign & write receipt onchain" : "Connect wallet to call")}
          </button>
          {publicKey && CLUSTER === "devnet" && (
            <button className="btn ghost small" style={{ width: "100%", marginTop: 8 }} disabled={!!busy} onClick={airdrop}>
              Need devnet SOL for the fee? Get some free
            </button>
          )}
          <div style={{ marginTop: 12, textAlign: "center" }}>
            <Attribution />
          </div>
        </div>
      )}
      {err && <div className="msg err">{err}</div>}
    </div>
  );
}
