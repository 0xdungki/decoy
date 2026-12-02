# DECOY

**The wallet you copy isn't the wallet you get.**

Paste any Solana wallet. DECOY shows what the wallet made on its own trades, and what a copy-trader who mirrored every buy and sell **2, 5 or 10 seconds later** actually got, trade by trade, every number linked to its Solana transaction.

Live: https://decoy-solana.vercel.app · Track: **Analytics, Data & Media** · Long Tail, the CoinGecko API hackathon on Solana

![DECOY hero](docs/hero.jpg)

## The finding

We took the wallets topping the realized-PnL lists of 309 busy Solana memecoins and copied each of them two seconds late, comparing the wallet and the copy on exactly the same round trips.

- **77 of 103** wallets closed their trades in profit.
- **31 of those 77 winners** lost money for anyone copying them 2 seconds behind.
- The median winning wallet made **+26%**. The median copier behind it keeps **8%** of that. Before fees.

Copy-trading tools (Kolscan, GMGN, Axiom, KOL Explorer…) rank wallets by the wallet's own PnL. That is exactly the number a follower can't get: the wallet's buy moves the price before the copy lands, and the copies themselves become the wallet's exit liquidity. DECOY measures the follower's side instead.



### By source (tabs on the site)

| Wallet list | Measurable | Profitable | Copiers lose at +2s | Median copier keeps |
|---|---|---|---|---|
| Top memecoin traders (CoinGecko top_traders) | 103 | 77 | 31 | 8% |
| GMGN traders (KOL + Smart Money, GMGN OpenAPI) | 54 | 30 | 3 | 78% |
| pump.fun traders (pump.fun leaderboard, 1D) | 12 | 7 | 2 | 46% |
| FOMO traders (fomo app leaderboard, by handle) | 61 | 26 | 9 | 75% |

The gap is widest for the wallets that top memecoin PnL lists, mostly early buyers and snipers: copy them and you keep a sliver. KOL, smart-money and fomo wallets are far more copyable; most fomo users simply lose money on their own trades.

**How the FOMO list is built.** fomo has no public API, and its leaderboard lives in the app. Awaken publishes it (awaken.tax/leaderboard/fomo): each ranked trader's handle, followers, PnL and linked Solana wallet. `scripts/sources/fomo.mjs` takes the top 300 by 30-day realized PnL and keeps the 83 whose Solana wallet has swaps on CoinGecko (many top fomo traders trade on Base, BNB or Robinhood Chain instead). Every trade in the app is co-signed by fomo's relayer (`AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`) and the user, so CoinGecko attributes it to the user's own wallet. `scripts/sources/fomo-onchain.mjs` is the nameless alternative: app users read from fomo's USDC fee account over Solana RPC.

![Them vs you](docs/slope.png)

## Who it's for

Anyone about to turn on copy-trading for a "smart money" wallet: check what the copy actually paid first. And anyone writing about copy-trading on Crypto Twitter who needs a citable number.

## What it does

1. **Wallet plate.** Paste a wallet or connect Phantom / Solflare / Backpack. You get a verdict (one of four "species" below), the wallet's return vs the follower's return at +2s/+5s/+10s, and every round trip with links to the wallet's entry, its exit and the follower's fill on Solscan.
2. **Field guide.** Four species: **DECOY** (wallet wins, copiers lose), **LEAKY** (copiers keep under half), **COPYABLE** (copiers keep at least half), **LOSING** (the wallet itself loses).
3. **The blind.** A leaderboard of the study wallets with their copy returns; click any row to open its plate.
4. **Share card.** A 1200×675 PNG of any plate, plus a prefilled X post.

![Wallet plate](docs/plate.png)

## How CoinGecko API is used

CoinGecko data is the whole product: every price, trade and PnL comes from the CoinGecko on-chain API (Analyst plan).

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/wallets/{wallet}/trades` (cursor-paged, up to 500 trades) | The wallet's swaps across every Solana DEX and aggregator route, normalised into pool trades with USD prices |
| `GET /onchain/wallets/{wallet}/pnl?networks=solana` | Headline realized/unrealized PnL and token names |
| `GET /onchain/networks/solana/pools/{pool}/trades/range?from&to` (cursor-paged back to the wallet's second) | The market tape after each of the wallet's trades: the follower's fill at +2/+5/+10s, and the buyers that piled in after it |
| `GET /onchain/pools/megafilter?networks=solana&dexes=…` | The study universe: busiest pools on pump.fun, PumpSwap, Raydium LaunchLab, Meteora DBC / DAMM v2, LetsBonk, Bags |
| `GET /onchain/networks/solana/tokens/{mint}/top_traders` | The wallets that top realized-PnL lists, which leaderboards and copy bots surface |

All calls run server-side (`api/analyze.js`), so the key never reaches the browser. Data is attributed on the site ("Data by CoinGecko").

## How Solana is used

- Everything measured is Solana on-chain activity: the wallet's swaps, the pool tape, and the exact transactions (each linked to Solscan).
- Wallet connect: Phantom, Solflare or Backpack hands the page your public key so you can read your own copy score. No signature or transaction is requested.
- Launchpad coverage across Solana venues: pump.fun bonding curves and PumpSwap, Raydium LaunchLab, Meteora DBC and DAMM v2, LetsBonk, Bags.

## Method

1. Take the wallet's last ≤500 swaps. Keep tokens it bought and then sold inside that window (sells of positions opened earlier are ignored).
2. The wallet's return per token = volume-weighted sell price / buy price, sized at its closed size.
3. The follower mirrors each buy and sell **D** seconds later (D = 2, 5, 10) at the price of the first trade **by another wallet** in the same pool at or after t + D, read from `trades/range` (paged back to the second). Trades CoinGecko flags as anomalous are dropped.
4. Not included: fees, priority tips and the follower's own price impact. Real copy-trading does worse than these numbers, never better.

Verdict: **DECOY** if the wallet's return > 0 and the 2s follower's < 0; **LEAKY** if the follower keeps under half; **COPYABLE** otherwise; **LOSING** if the wallet's own return ≤ 0.

## Run it

```bash
git clone https://github.com/0xdungki/decoy && cd decoy
cp .env.example .env          # add your CoinGecko API key (Analyst plan or above for trades/range + wallet endpoints)
node server.mjs               # http://localhost:4317  (Node 18+, no dependencies)
node scripts/build-study.mjs 100   # rebuild web/data/study.json
```

Deploy: `vercel` (static `web/` + serverless `api/analyze.js`, set `COINGECKO_API_KEY` in the project env).

## Files

- `lib/engine.mjs`: the analysis (wallet trades → round trips → delayed follower)
- `api/analyze.js`: serverless endpoint `GET /api/analyze?wallet=`
- `web/`: the site (no framework)
- `scripts/build-study.mjs`: the 100-wallet study · `scripts/build-source.mjs gmgn|pumpfun|fomo`: the tab lists · `scripts/sources/`: GMGN OpenAPI pull and the on-chain fomo user scan · `scripts/decoy-test.mjs`: the first feasibility test · `scripts/verify.mjs`: prints every fill of one trip for hand-checking

## Built during the hackathon

Everything here was built from 1 Dec 2026.

Data by [CoinGecko](https://www.coingecko.com/en/api). Mallard call: Jonathon Jongsma, [xeno-canto XC62258](https://xeno-canto.org/62258), CC BY-SA 3.0. Not financial advice.
