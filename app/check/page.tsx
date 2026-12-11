"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

function tweetTime(url: string): number | null {
  const m = url.match(/status(?:es)?\/(\d{10,25})/);
  if (!m) return null;
  const ms = Number((BigInt(m[1]) >> BigInt(22)) + BigInt(1288834974657));
  return Math.floor(ms / 1000);
}

export default function CheckPage() {
  const router = useRouter();
  const [tweet, setTweet] = useState("");
  const [mint, setMint] = useState("");
  const [wallet, setWallet] = useState("");
  const [when, setWhen] = useState("");
  const [err, setErr] = useState("");

  const fromTweet = tweet ? tweetTime(tweet) : null;

  function go() {
    setErr("");
    const ts = fromTweet ?? (when ? Math.floor(new Date(when).getTime() / 1000) : null);
    if (!mint.trim()) return setErr("Paste the token's contract address.");
    if (!wallet.trim()) return setErr("Paste the caller's Solana wallet address.");
    if (!ts) return setErr("Paste the X post link, or pick the date and time of the call.");
    const q = new URLSearchParams({ mint: mint.trim(), wallet: wallet.trim(), ts: String(ts) });
    if (tweet) q.set("tweet", tweet.trim());
    router.push(`/check/result?${q}`);
  }

  return (
    <div className="panel">
      <h1>Check a caller</h1>
      <p className="lead">The influencer doesn't need to use Receipts. Paste their call and their wallet, and we check what really happened.</p>

      <label>Link to their X post (the call)</label>
      <input placeholder="https://x.com/someone/status/…" value={tweet} onChange={(e) => setTweet(e.target.value)} />
      {fromTweet && <p style={{ fontSize: 13, color: "var(--green)", margin: "6px 0 0" }}>✓ Posted {new Date(fromTweet * 1000).toLocaleString()} (read from the link)</p>}

      {!fromTweet && (
        <>
          <label>…or when did they post it?</label>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </>
      )}

      <label>Token contract address</label>
      <input placeholder="Paste the token's contract address" value={mint} onChange={(e) => setMint(e.target.value)} />

      <label>Caller's Solana wallet</label>
      <input placeholder="Their public wallet (Kolscan, their bio, etc.)" value={wallet} onChange={(e) => setWallet(e.target.value)} />

      <button className="btn green" style={{ width: "100%", marginTop: 18 }} onClick={go}>
        Check this call →
      </button>
      {err && <div className="msg err">{err}</div>}
    </div>
  );
}
