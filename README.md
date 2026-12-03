# DECOY

[![test](https://github.com/0xdungki/decoy/actions/workflows/test.yml/badge.svg)](https://github.com/0xdungki/decoy/actions/workflows/test.yml)

**The wallet you copy isn't the wallet you get.**

> **In 30 seconds.** Every copy-trading leaderboard ranks Solana wallets by what *they* made. DECOY replays any wallet 1–10 seconds late, trade by trade, on CoinGecko's on-chain pool tape, and shows what the *copy* made.
> - Of 44 profitable top memecoin wallets, **13 lost money for a 2-second copier**; the median wallet made +18.4%, the median copy +4.7%.
> - On pump.fun bonding curves, **55% of the wallets' winning trips became losing copies**.
> - Try it: [decoy-solana.vercel.app/w/bwamJzztZsepfkteWRChggmXuiiCQvpLqPietdNfSXa](https://decoy-solana.vercel.app/w/bwamJzztZsepfkteWRChggmXuiiCQvpLqPietdNfSXa) (a top trader labelled DECOY), or paste your own wallet and press "Was this wallet farmed?". Every fill links to its Solana transaction and can be checked against Solana itself.
> - Run it with no key: `git clone … && node server.mjs` (demo mode) · `npm test`

Paste any Solana wallet. DECOY shows what the wallet made on its own trades, and what a copy-trader who mirrored every buy and sell **2, 5 or 10 seconds later** actually got, trade by trade, every number linked to its Solana transaction.

Live: https://decoy-solana.vercel.app · Demo video (2:21): https://youtu.be/2bZmh8GwaC8 · Track: **Analytics, Data & Media** · Long Tail, the CoinGecko API hackathon on Solana

![DECOY hero](docs/hero.jpg)

## The finding

We took the wallets topping the realized-PnL lists of 309 busy Solana memecoins and copied each of them two seconds late, comparing the wallet and the copy on exactly the same round trips and the same token amounts. Headline numbers only count wallets with at least 3 closed round trips. Snapshot built 2 Dec 2026 from each wallet's last 500 swaps; rebuilding later gives a new snapshot.

- **44 of 103** wallets made more than +1% on their own closed trades. The rest made +1% or less, or lost money, whatever their lifetime PnL says.
- **13 of those 44 winners** lost money for anyone copying them 2 seconds behind; **20 of 44** after a 1% copy-tool fee.
- The median winning wallet made **+18.4%**. The median copier behind it made **+4.7%**, **+2.6%** after fees.
- **Most of the edge is already gone in the earliest replay.** The same winners copied +1 s late: median +4.7% (vs the wallets' +18.4%); +2 s: +4.7%; +3 s: +5.5%; +5 s: +6.3%; +10 s: +2.6%. Each replay fills at the next trade within 5 s of its target, so this can't place the drop inside the first second, only before the earliest copy can land. Being faster than other bots buys little back.
- **Copies lose most often on pump.fun bonding curves.** Of the wallets' winning trips that opened on a pump.fun curve, 96 of 176 (55%, across 55 wallets; 55% averaged per wallet too) became losing copies at +2 s. Meteora DBC 24 of 54 (13 wallets), Raydium LaunchLab 10 of 33 (14), LetsBonk 8 of 20 (11), PumpSwap 12 of 57 (32). Ordinary AMM pools were lower but small here (Meteora DLMM 0 of 14, Raydium CLMM 2 of 10, Raydium 3 of 9). A trip is filed under the venue it opened on; small venues are noisy.
- Robustness: pricing the copy only off same-side trades (no "quiet pool" fills), among wallets that still have 3+ such trips, 15 of 38 winners lose money for the copier and the medians are +14.8% → +4.1%.

Copy-trading tools (Kolscan, GMGN, Axiom, KOL Explorer…) rank wallets by the wallet's own PnL. That is exactly the number a follower can't get: the wallet's buy moves the price before the copy lands, and the copies themselves become the wallet's exit liquidity. DECOY measures the follower's side instead.

### By source (tabs on the site)

| Wallet list | Analysed | Counted (3+ trips) | Profitable | Copiers lose at +2s | Median wallet → median copier (+2s) |
|---|---|---|---|---|---|
| Top memecoin traders (CoinGecko top_traders) | 191 | 103 | 44 | 13 | +18.4% → +4.7% |
| GMGN traders (KOL + Smart Money, GMGN OpenAPI) | 58 | 57 | 29 | 4 | +12.1% → +6.5% |
| pump.fun traders (pump.fun leaderboard, 1D; small sample) | 25 | 7 | 4 | 2 | +16.0% → +1.6% |
| FOMO traders (fomo app leaderboard, by handle) | 84 | 33 | 4 | 3 | +5.7% → −9.7% |

Across the four lists, 22 of 81 profitable wallets lose money for a two-second copier. Every tab says how many wallets were analysed, how many had too few closed trips (shown, marked "1 trip" etc.) and how many had no closed round trip we could replay (none in the window, or no usable pool tape).

**How the FOMO list is built.** fomo has no public API, and its leaderboard lives in the app. Awaken publishes it (awaken.tax/leaderboard/fomo): each ranked trader's handle, followers, PnL and linked Solana wallet. `scripts/sources/fomo.mjs` takes the top 300 by 30-day realized PnL and keeps those whose Solana wallet has swaps on CoinGecko (many top fomo traders trade on Base, BNB or Robinhood Chain instead); wallets whose check hit a rate limit are retried, not dropped. Every trade in the app is co-signed by fomo's relayer (`AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51`) and the user, so CoinGecko attributes it to the user's own wallet. `scripts/sources/fomo-onchain.mjs` is the nameless alternative: app users read from fomo's USDC fee account over Solana RPC.

![Them vs you](docs/slope.png)

## Who it's for

Anyone about to turn on copy-trading for a "smart money" wallet: check what the copy actually paid first. And anyone writing about copy-trading on Crypto Twitter who needs a citable number.

## What it does

1. **Wallet plate.** Paste a wallet or connect Phantom / Solflare / Backpack. You get a verdict (one of four "species" below), the wallet's return vs the follower's return at +2s/+5s/+10s, and every round trip with links to the wallet's entry, its exit and the follower's fill on Solscan.
2. **Field guide.** Four species: **DECOY** (wallet wins, copiers lose), **LEAKY** (copiers keep under half), **COPYABLE** (copiers keep at least half), **LOSING** (the wallet itself loses).
3. **The blind.** A leaderboard of the study wallets with their copy returns; click any row to open its plate.
4. **Was it farmed?** For any wallet (or your own, connected): of its last buys, how many landed right after another wallet bought the same token in the same pool, how much more it paid, and how often that earlier buyer sold within 60 s (`GET /api/farmed?wallet=`, `lib/farmed.mjs`).
5. **One copy, slot by slot.** A scroll-scrubbed replay of one real MOLT pool tape around a wallet's buy (GSAP ScrollTrigger + Lenis).
6. **Share card.** A 1200×675 PNG of any plate, plus a prefilled X post.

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

- Everything measured is Solana on-chain activity: the wallet's swaps, the pool tape, the exact transactions and their **slots** (each linked to Solscan).
- **Check on Solana** (`GET /api/verify?tx=`): any fill on a plate can be checked against Solana itself over RPC `getTransaction`: slot, signer, fee and token balance changes for the wallet's trade and the copy's reference trade, and the slot gap between them. The judge doesn't have to trust our numbers.
- **Solana Action / Blink** (`/api/actions?w=`, `actions.json`): a DECOY verdict unfurls as a Blink on X; "Stamp the verdict on Solana" builds an SPL Memo transaction (`DECOY <wallet> DECOY them +31% copy+2s −17% …`) that the clicker signs, putting the verdict on-chain. The transaction is built with no dependencies in `lib/solana.mjs` and was simulated on mainnet.
- Wallet connect: Phantom, Solflare or Backpack hands the page your public key so you can read your own copy score. No signature is requested.
- Launchpad coverage across Solana venues: pump.fun bonding curves and PumpSwap, Raydium LaunchLab, Meteora DBC and DAMM v2, LetsBonk, Bags.

## Method

1. Take the wallet's last ≤500 swaps (CoinGecko wallet trades). Per token, a **round trip** opens on a buy and closes once the position is sold back down; a later rebuy starts a new trip. Sells of positions opened before the window are ignored. Trips with more than 24 swaps (bot churn) are excluded, never truncated.
2. The wallet's return per trip = token-amount-weighted sell price / buy price, on the closed amount.
3. The copy mirrors every buy and sell **D** seconds later (D = 2, 5, 10) with the same token amount. Its price is the next **same-side** trade by another wallet in the same pool within D…D+5 s; if none, the next trade of either side in that window; if no one traded in that window, the pool's last price at t+D, shown as "price unchanged" (this flatters the copy; the same-side-only sensitivity below drops these fills). Read from CoinGecko `trades/range`, paged back to the wallet's own second; anomalous trades dropped. Every fill records its lag in seconds and **Solana slots**, and its kind.
4. "After fees" adds a 1% copy-tool fee per side. Priority tips and the copy's own price impact are not modelled, so real copies do worse.
5. A verdict needs 3+ comparable trips; fewer is shown as a thin read.

Verdict: **DECOY** if the wallet's return > +1% and the 2s copy's < 0; **LEAKY** if the copy keeps under half; **COPYABLE** otherwise; **LOSING** if the wallet's own return is +1% or less (no edge to copy). "Profitable" means more than +1%.

`node scripts/inspect.mjs <wallet>` prints every trip and every fill (side, kind, lag in seconds and slots) for hand-checking.

## Run it

```bash
git clone https://github.com/0xdungki/decoy && cd decoy
node server.mjs               # http://localhost:4317  (Node 18+, no dependencies)
npm test                      # 6 engine tests on synthetic trades, no key needed (also run in GitHub Actions)
```

Without a `.env` the site runs in **demo mode**: the study tabs and two dated sample wallets (`?w=bwamJzztZsepfkteWRChggmXuiiCQvpLqPietdNfSXa`, a DECOY, and `?w=HVCKSGqdg8RopqM6JeYQW2pq7CmnLeaQjJvFHr4DRSoj`, a LEAKY MOLT trader; snapshots in `web/data/samples/`) work with no key. For live wallets:

```bash
cp .env.example .env          # add a CoinGecko API key (Analyst plan or above for trades/range + wallet endpoints)
node server.mjs
node scripts/build-study.mjs 100        # rebuild web/data/study.json
node scripts/build-source.mjs gmgn|pumpfun|fomo
```

Deploy: Vercel (static `web/` + serverless `api/*.js`; set `COINGECKO_API_KEY`, optionally `SOLANA_RPC`). `scripts/deploy.mjs` does it through the REST API.

## Files

- `lib/engine.mjs`: the analysis (wallet trades → round trips → delayed follower)
- `api/analyze.js`: `GET /api/analyze?wallet=` · `api/verify.js`: Solana RPC check of a transaction · `api/actions.js` + `web/actions.json`: the Solana Action / Blink
- `lib/summarize.mjs`: study headline numbers and coverage · `lib/solana.mjs`: base58, RPC and the memo transaction
- `web/`: the site (no framework)
- `scripts/build-study.mjs`: the 100-wallet study · `scripts/build-source.mjs gmgn|pumpfun|fomo`: the tab lists · `scripts/sources/`: GMGN OpenAPI pull and the on-chain fomo user scan · `scripts/decoy-test.mjs`: the first feasibility test · `scripts/verify.mjs`: prints every fill of one trip for hand-checking

## Built during the hackathon

Everything here was built from 1 Dec 2026.

On-chain data powered by [CoinGecko API](https://www.coingecko.com/en/api) (GeckoTerminal); attributed next to every data set on the site, per the CoinGecko attribution guide. Mallard call: Jonathon Jongsma, [xeno-canto XC62258](https://xeno-canto.org/62258), CC BY-SA 3.0. Not financial advice.
