# 🧾 Receipts — did they call it, or dump on you?

**Long Tail hackathon (CoinGecko API × Superteam) · Consumer Apps track**

On crypto X anyone can claim they "called it early", and nobody can check. Some callers also buy a token, tell followers to buy, then sell into that demand.

**Receipts** makes every call provable:

1. **Call it.** Connect a Solana wallet and pick any token, even a tiny long-tail one. The live CoinGecko price is locked in, and the call is signed by your wallet and written onchain. It can't be edited or deleted.
2. **Share the receipt.** Every call gets a page and an X preview card showing live profit or loss since the call.
3. **Get checked.** Receipts reads the caller's wallet on Solana mainnet and compares the bag they held at call time with what they hold now:
   - ✅ **Held the bag**
   - ⚠️ **Trimmed / Sold everything**
   - 🚨 **Dumped on followers** (sold 50% or more within 72h of the call)
   - 🟠 **No skin in the game** (didn't hold the token they told people to buy)
4. **Check a caller: works on any influencer, even if they never use Receipts.** Paste their X post link, the token address and their public wallet. Receipts reads the exact post time from the link (X post IDs contain their timestamp), prices the token at that minute with CoinGecko OHLCV, then reads the wallet's history in that token on Solana mainnet. Did they buy in the 48h before posting? Did they sell in the 72h after? You get a verdict and every wallet move, with Solscan links.
5. **Caller scorecard.** Every wallet gets a public track record (win rate, average return, dumps on followers) and a Trust score.

**Who it's for:** people on crypto X who follow callers and want to know who to trust, and honest callers who want proof they're right.

## Screenshots

Real screens from the live app (devnet receipts, CoinGecko data).

| Live feed + top callers | Make a call |
| --- | --- |
| ![Home feed](docs/screenshots/01-home-feed.png) | ![Make a call](docs/screenshots/02-make-a-call.png) |

| The receipt | Check a caller |
| --- | --- |
| ![Receipt](docs/screenshots/03-receipt.png) | ![Check a caller](docs/screenshots/04-check-a-caller.png) |

| Caller scorecard | Live recording: signing a call with Phantom |
| --- | --- |
| ![Scorecard](docs/screenshots/05-caller-scorecard.png) | ![Make a call live](docs/screenshots/make-a-call-live.gif) |

**Live app:** https://receipts-calls-five.vercel.app

## How the CoinGecko API is used

All market data comes from the CoinGecko API (onchain / GeckoTerminal endpoints). Without it there is no receipt.

| What | Endpoint |
| --- | --- |
| Token search when making a call | `GET /onchain/search/pools?query=…&network=solana&include=base_token` |
| Token name, logo, live price, liquidity, top pool | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` |
| Batch live prices for the feed and scorecards | `GET /onchain/simple/networks/solana/token_price/{addresses}?include_24hr_price_change=true` |
| **Price check**: was the price written on the receipt the real market price at that minute? | `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute?before_timestamp=…&token={address}` |
| Chart and peak gain since the call | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?token={address}` |
| **The caller's own buys and sells** in the token's top pool (last 24h) | `GET /onchain/networks/solana/pools/{pool}/trades` (filtered by `tx_from_address`) |
| Naira price when making a call | `GET /simple/price?ids=usd-coin&vs_currencies=ngn` |

"Data by CoinGecko API" attribution appears on every screen that shows this data.

## How Solana is used

- **Wallet history for Check a caller:** Receipts derives the wallet's token accounts for the mint (classic SPL and Token-2022), pulls their signatures, and reads pre/post token balances from each transaction. That rebuilds every in/out move of the token with onchain timestamps.

- **Wallet signing:** callers connect any Solana wallet (Phantom, Solflare, Backpack… through Wallet Standard).
- **Onchain receipt:** each call is a Solana transaction with an SPL Memo, `RCPT1|mint|priceUsd|unixTs|callerBalance|note`, signed by the caller. The block time is the official timestamp of the call.
- **Public index, no database:** every receipt transaction also makes a 0-lamport transfer to a public registry address (`NEXT_PUBLIC_REGISTRY`). The feed and scorecards are read straight from the chain with `getSignaturesForAddress` and `getParsedTransactions`. Receipts has no backend database.
- **Wallet truth check:** `getParsedTokenAccountsByOwner` on Solana mainnet reads how much of the token the caller really holds now, compared with the bag recorded in their receipt.
- Receipts are written on **devnet** by default (free to try). Set `NEXT_PUBLIC_RECORD_RPC_URL` and `NEXT_PUBLIC_CLUSTER=mainnet-beta` to write them on mainnet.

## Run it locally

You need Node.js 20 or newer.

```bash
git clone https://github.com/HATWHY4041/receipts.git
cd receipts
npm install
cp .env.example .env.local   # then put your CoinGecko key in CG_API_KEY
npm run dev                  # open http://localhost:3000
```

To make a call on devnet, your wallet needs a little devnet SOL for the fee. Use the "Get some free" button on the call page, or https://faucet.solana.com.

### Environment variables

See `.env.example`. **Never commit a real API key.** `.env*.local` is in `.gitignore`.

## Built during the hackathon

Everything in this repo was built from 11 Dec 2026, inside the Long Tail build window (1–15 Dec 2026).

## Limits (honest notes)

- The 24h trade list depends on the CoinGecko pool trades endpoint, which returns recent trades in the token's top pool only.
- "Dumped on followers" compares balances at call time and now. A wallet could move tokens to another wallet. That still counts as no longer holding.
- Check a caller reads up to the 30 most recent transactions per token account. For very busy wallets, the "bag at post time" is the balance at the start of that window.
- Not financial advice.
