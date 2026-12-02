// DECOY engine: what a copy-trader actually got behind a Solana wallet.
// Leader = the wallet. Follower = someone who mirrors each of its buys/sells D seconds later,
// filled at the price of the first real trade in the same pool at or after t + D.
// All prices come from CoinGecko on-chain trade data; every event keeps its tx hash.

export const QUOTES = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB',  // USD1
]);
// app relayers sign swaps for many users at once; never treat them as one trader
export const RELAYERS = new Set(['AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51']);   // fomo
export const DELAYS = [1, 2, 3, 5, 10];   // seconds behind the wallet; one tape per trade covers all of them
const ts = s => Math.floor(Date.parse(s) / 1000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function makeClient({ key, base = 'https://pro-api.coingecko.com/api/v3', cache = new Map() }) {
  let calls = 0;
  async function get(path) {
    if (cache.has(path)) return cache.get(path);
    for (let i = 0; i < 12; i++) {
      calls++;
      let r;
      try { r = await fetch(base + path, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' } }); }
      catch { await sleep(600 * (i + 1)); continue; }
      if (r.status === 429 || r.status === 408 || r.status >= 500) {   // rate limit, timeout or server error: back off and retry
        const ra = Number(r.headers.get('retry-after')) || 0;
        await sleep(Math.max(ra * 1000, Math.min(6000, 800 * (i + 1)))); continue;
      }
      if (r.status === 404 || r.status === 400) { cache.set(path, null); return null; } // no data for this pool/range: skip it, never fail the whole report
      if (!r.ok) throw new Error(`CoinGecko ${r.status} on ${path.split('?')[0]}`);
      const j = await r.json();
      cache.set(path, j);
      return j;
    }
    throw new Error('CoinGecko is rate limiting right now, try again in a minute');
  }
  return { get, get calls() { return calls; } };
}

// run fn over items with limited concurrency
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const priceOf = (a, mint) => a.to_token_address === mint ? Number(a.price_to_in_usd)
  : a.from_token_address === mint ? Number(a.price_from_in_usd) : NaN;

export function isAddress(s) { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || ''); }

/**
 * Analyze a wallet.
 * @param client  makeClient()
 * @param wallet  base58 address
 * @param opts    { pages: wallet-trade pages (100 each), maxTrips, maxEventsPerTrip, concurrency, window }
 */
export const FEE = 0.01, MIN_TRIPS = 3, EDGE = 0.01;   // EDGE: a wallet needs > +1% on its trips to count as profitable   // copy-tool fee per side (after-fees view); trips needed for a confident verdict

export const verdictOf = (L, f2) =>
  L > EDGE && f2 < 0 ? 'DECOY'                  // wallet wins, its copiers lose
  : L > EDGE && f2 < L * 0.5 ? 'LEAKY'          // copiers keep under half the edge
  : L > EDGE ? 'COPYABLE' : 'LOSING';           // LOSING: the wallet itself has no edge (+1% or less)

export async function analyzeWallet(client, wallet, opts = {}) {
  const { pages = 5, maxTrips = 15, maxEventsPerTrip = 24, concurrency = 12, window = 20 } = opts;
  if (!isAddress(wallet)) throw new Error('not a Solana address');

  // 1. wallet trade history (CoinGecko normalises every DEX + aggregator route into pool trades)
  const trades = []; let cursor = '';
  for (let p = 0; p < pages; p++) {
    const d = await client.get(`/onchain/networks/solana/wallets/${wallet}/trades${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
    trades.push(...(d?.data || []).map(x => x.attributes));
    cursor = d?.meta?.next_cursor; if (!cursor) break;
  }
  // headline PnL + token names
  const pnl = await client.get(`/onchain/wallets/${wallet}/pnl?networks=solana`);
  const pa = pnl?.data?.attributes;
  const names = {};
  for (const t of pa?.token_stats || []) names[t.address] = { symbol: t.symbol, name: t.name, realized: Number(t.realized_pnl_usd || 0) };

  // 2. round trips per token, in token quantities: a trip opens on a buy and closes once the position is
  //    sold back down (a later rebuy starts a new trip). Prices are volume-weighted by token amount.
  const byTok = new Map();
  for (const a of trades) {
    let mint, side, q;
    if (QUOTES.has(a.from_token_address) && !QUOTES.has(a.to_token_address)) { mint = a.to_token_address; side = 'buy'; q = Number(a.to_token_amount); }
    else if (QUOTES.has(a.to_token_address) && !QUOTES.has(a.from_token_address)) { mint = a.from_token_address; side = 'sell'; q = Number(a.from_token_amount); }
    else continue;
    const e = { side, t: ts(a.block_timestamp), slot: a.block_number, at: a.block_timestamp, pool: a.pool_address, dex: a.pool_dex,
      usd: Number(a.volume_in_usd), q, p: priceOf(a, mint), tx: a.tx_hash };
    if (!(e.p > 0) || !(e.usd > 0) || !(q > 0)) continue;
    if (!byTok.has(mint)) byTok.set(mint, []);
    byTok.get(mint).push(e);
  }
  let trips = [], busy = 0, openOnly = 0;
  for (const [mint, all] of byTok) {
    all.sort((a, b) => a.slot - b.slot || a.t - b.t);              // chain order: slot, not wall-clock second
    let cur = [], inv = 0, peak = 0;
    const close = () => {
      const b = cur.filter(e => e.side === 'buy'), s = cur.filter(e => e.side === 'sell');
      const closed = inv <= peak * .02;                           // a trip counts only once it is sold back down
      if (b.length && s.length && closed) {
        if (cur.length > maxEventsPerTrip) busy++;                 // bot-like churn: excluded, never truncated
        else trips.push({ mint, evs: cur, lastT: cur.at(-1).t });
      } else if (b.length) openOnly++;
      cur = []; inv = 0; peak = 0;
    };
    for (const e of all) {
      if (e.side === 'buy') {
        if (cur.some(x => x.side === 'sell') && inv <= peak * .02) close();
        cur.push(e); inv += e.q; peak = Math.max(peak, inv);
      } else {
        if (!cur.length) continue;                                  // sell of a position opened before our window
        cur.push(e); inv = Math.max(0, inv - e.q);
      }
    }
    if (cur.length) close();
  }
  trips.sort((a, b) => b.lastT - a.lastT);
  trips = trips.slice(0, maxTrips);

  // token names the PnL endpoint didn't cover
  await pool(trips.filter(t => !names[t.mint]), 6, async t => {
    const d = await client.get(`/onchain/networks/solana/tokens/${t.mint}`).catch(() => null);
    const a = d?.data?.attributes; if (a) names[t.mint] = { symbol: a.symbol, name: a.name };
  });

  // 3. market tape after each leader event (one range call per event, paged back to the leader's own second)
  const SLACK = 5;                                                  // a fill must land within D..D+5 s
  const jobs = trips.flatMap(tr => tr.evs.map(e => ({ tr, e })));
  await pool(jobs, concurrency, async ({ tr, e }) => {
    const raw = []; let cur = '';
    for (let pg = 0; pg < 12; pg++) {
      const d = await client.get(`/onchain/networks/solana/pools/${e.pool}/trades/range?from=${e.t}&to=${e.t + window}${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`);
      const page = (d?.data || []).map(x => x.attributes);
      raw.push(...page);
      cur = d?.meta?.next_cursor;
      const oldest = page.length ? ts(page[page.length - 1].block_timestamp) : -Infinity;
      if (!cur || !page.length || oldest <= e.t + 1) break;
    }
    e.tape = raw.filter(a => !a.is_anomalous).map(a => ({
      t: ts(a.block_timestamp), slot: a.block_number, p: priceOf(a, tr.mint), from: a.tx_from_address,
      buy: a.to_token_address === tr.mint, usd: Number(a.volume_in_usd), tx: a.tx_hash,
    })).filter(x => x.p > 0).sort((a, b) => a.t - b.t || a.slot - b.slot);
  });

  // the copy's price D seconds after the wallet: the next same-side trade by someone else inside D..D+5 s,
  // else the next trade of either side in that window, else the pool's last price at t+D (a quiet pool)
  const sameSideFill = (e, d) => (e.tape || []).find(x => x.from !== wallet && x.t >= e.t + d && x.t <= e.t + d + SLACK && x.buy === (e.side === 'buy')) || null;
  const fillFor = (e, d) => {
    const tape = e.tape || [], buy = e.side === 'buy';
    const win = tape.filter(x => x.from !== wallet && x.t >= e.t + d && x.t <= e.t + d + SLACK);
    let hit = win.find(x => x.buy === buy), kind = 'next same-side trade';
    if (!hit) { hit = win[0]; kind = 'next trade'; }
    if (!hit) {
      const before = tape.filter(x => x.t <= e.t + d && (x.slot > e.slot || (x.slot === e.slot && x.tx !== e.tx) || x.tx === e.tx));
      hit = before.at(-1); kind = 'last price in a quiet pool';
      if (!hit && tape.length === 0) return null;
      if (!hit) hit = { p: e.p, t: e.t, slot: e.slot, tx: e.tx }, kind = 'last price in a quiet pool';
    }
    return { ...hit, kind };
  };

  // 4. leader vs follower, on exactly the same trips and the same token amounts
  const vwap = (arr, price) => arr.reduce((s, x) => s + x.q * price(x), 0) / arr.reduce((s, x) => s + x.q, 0);
  const strict = { cost: 0, ret: 0, lcost: 0, lret: 0, trips: 0 };
  const tot = { leader: { cost: 0, ret: 0 }, ...Object.fromEntries(DELAYS.map(d => [d, { cost: 0, ret: 0, lcost: 0, lret: 0, fee: 0 }])) };
  let quick = 0, nSells = 0, crowdIn = 0, leaderOut = 0, openUsd = 0;
  const outTrips = trips.map(({ mint, evs }) => {
    const buys = evs.filter(e => e.side === 'buy'), sells = evs.filter(e => e.side === 'sell');
    const qb = buys.reduce((s, e) => s + e.q, 0), qs = sells.reduce((s, e) => s + e.q, 0);
    const lb = vwap(buys, e => e.p), ls = vwap(sells, e => e.p);
    const closedQ = Math.min(qb, qs), size = closedQ * lb;
    openUsd += Math.max(0, qb - qs) * lb;
    const leaderRoi = ls / lb - 1;
    tot.leader.cost += size; tot.leader.ret += size * (1 + leaderRoi);
    const first = buys[0];
    for (const s of sells) { nSells++; if (s.t - first.t <= 120) quick++; }
    const inflow = buys.reduce((s, e) => s + (e.tape || []).filter(x => x.buy && x.from !== wallet && x.t > e.t && x.t <= e.t + window).reduce((a, x) => a + x.usd, 0), 0);
    crowdIn += inflow; leaderOut += sells.reduce((s, e) => s + e.usd, 0);
    const follower = {};
    for (const d of DELAYS) {
      const fills = evs.map(e => ({ e, hit: fillFor(e, d) }));
      if (fills.some(f => !f.hit)) { follower[d] = null; continue; }
      const fb = fills.filter(f => f.e.side === 'buy'), fs = fills.filter(f => f.e.side === 'sell');
      const fp = arr => arr.reduce((s, f) => s + f.e.q * f.hit.p, 0) / arr.reduce((s, f) => s + f.e.q, 0);
      const roi = fp(fs) / fp(fb) - 1;
      const roiFees = (1 + roi) * (1 - FEE) / (1 + FEE) - 1;
      follower[d] = { roi, roiAfterFees: roiFees, entry: fp(fb), exit: fp(fs),
        fills: fills.map(f => ({ side: f.e.side, leaderTx: f.e.tx, leaderSlot: f.e.slot, fillTx: f.hit.tx, fillSlot: f.hit.slot,
          lag: f.hit.t - f.e.t, slots: f.hit.slot && f.e.slot ? f.hit.slot - f.e.slot : null, kind: f.hit.kind, leaderP: f.e.p, fillP: f.hit.p })) };
      // the copy's own cash: it buys and sells the same closed token amount at its own prices
      const cCost = closedQ * fp(fb), cRet = closedQ * fp(fs);
      tot[d].cost += cCost; tot[d].ret += cRet; tot[d].fee += cRet * (1 - FEE) / (1 + FEE);
      tot[d].lcost += size; tot[d].lret += size * (1 + leaderRoi);
    }
    { // sensitivity: +2s copy priced only off same-side trades; the trip drops out if any fill has none
      const sf = evs.map(e => ({ e, hit: sameSideFill(e, 2) }));
      if (sf.every(f => f.hit)) {
        const q = arr => arr.reduce((s, f) => s + f.e.q * f.hit.p, 0) / arr.reduce((s, f) => s + f.e.q, 0);
        strict.cost += closedQ * q(sf.filter(f => f.e.side === 'buy')); strict.ret += closedQ * q(sf.filter(f => f.e.side === 'sell'));
        strict.lcost += size; strict.lret += size * (1 + leaderRoi); strict.trips++;
      }
    }
    const info = names[mint] || {};
    return { mint, symbol: info.symbol || mint.slice(0, 4), name: info.name || '', pool: evs[0].pool, dex: evs[0].dex,
      openedAt: first.at, holdSec: sells[sells.length - 1].t - first.t, buyUsd: buys.reduce((s, e) => s + e.usd, 0), sellUsd: sells.reduce((s, e) => s + e.usd, 0),
      closedShare: qb ? closedQ / qb : null,
      leader: { roi: leaderRoi, entry: lb, exit: ls }, follower, crowdInflowUsd: inflow,
      events: evs.map(e => ({ side: e.side, at: e.at, slot: e.slot, usd: e.usd, q: e.q, p: e.p, tx: e.tx })) };
  });

  const roi = x => x.cost ? x.ret / x.cost - 1 : null;
  const F = Object.fromEntries(DELAYS.map(d => [d, roi(tot[d])]));
  const FF = Object.fromEntries(DELAYS.map(d => [d, tot[d].cost ? tot[d].fee / tot[d].cost - 1 : null]));
  const LD = Object.fromEntries(DELAYS.map(d => [d, tot[d].lcost ? tot[d].lret / tot[d].lcost - 1 : null]));
  const L = LD[2];                       // the wallet on the same trips the +2s follower could copy
  const f2 = F[2];
  const comparable = outTrips.filter(t => t.follower[2]).length;
  let verdict = 'NOT ENOUGH DATA';
  if (L != null && f2 != null) {
    verdict = verdictOf(L, f2);
  }
  const lags = outTrips.flatMap(t => t.follower[2]?.fills || []);
  return {
    wallet, analyzedAt: new Date().toISOString(),
    headline: { realizedPnlUsd: Number(pa?.total_realized_pnl_usd || 0), unrealizedPnlUsd: Number(pa?.total_unrealized_pnl_usd || 0), tokens: pa?.total_tokens || 0 },
    sample: { trades: trades.length, from: trades.at(-1)?.block_timestamp || null, to: trades[0]?.block_timestamp || null, trips: comparable, tripsSeen: outTrips.length,
      tripsBusyExcluded: busy, positionsStillOpen: openOnly, openUsd, sizeUsd: tot[2].lcost },
    confidence: comparable >= MIN_TRIPS ? 'ok' : 'low',
    sameSideOnly2s: strict.cost ? { followerRoi: strict.ret / strict.cost - 1, leaderRoi: strict.lret / strict.lcost - 1, sizeUsd: strict.lcost, trips: strict.trips } : null,
    leaderRoi: L, leaderRoiByDelay: LD, leaderRoiAllTrips: roi(tot.leader), followerRoi: F, followerRoiAfterFees: FF, verdict,
    gap2s: L != null && f2 != null ? f2 - L : null,                 // percentage points the copy loses vs the wallet
    capture2s: L >= .05 && f2 != null ? f2 / L : null,              // share of the edge a +2s copier keeps (only when there is an edge)
    fills2s: { n: lags.length, sameSide: lags.filter(f => f.kind === 'next same-side trade').length, quiet: lags.filter(f => f.kind.startsWith('last')).length,
      medianSlots: (s => s.length ? s[Math.floor(s.length / 2)] : null)(lags.map(f => f.slots).filter(x => x != null).sort((a, b) => a - b)) },
    quickDumpShare: nSells ? quick / nSells : null,                  // sells within 2 min of entry
    crowdInflowUsd: crowdIn, leaderSellUsd: leaderOut,               // copy buys that arrived right after its entries vs what it sold
    trips: outTrips,
    method: `Trips are matched in token amounts: a trip opens on a buy and closes once the position is sold back down. The copy mirrors every buy and sell ${DELAYS.join('/')}s later, at the next same-side trade by another wallet in the same pool within 5 s of that moment (else the next trade, else the pool's last price), from CoinGecko trades/range. Same trips, same token amounts. "After fees" adds a ${FEE * 100}% copy-tool fee per side; priority tips and the copy's own price impact are not modelled.`,
    apiCalls: client.calls,
  };
}

