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
export const DELAYS = [2, 5, 10];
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
      if (r.status === 429 || r.status >= 500) {
        const ra = Number(r.headers.get('retry-after')) || 0;
        await sleep(Math.max(ra * 1000, Math.min(6000, 800 * (i + 1)))); continue;
      }
      if (r.status === 404) { cache.set(path, null); return null; } // genuinely no data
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
export async function analyzeWallet(client, wallet, opts = {}) {
  const { pages = 5, maxTrips = 15, maxEventsPerTrip = 16, concurrency = 12, window = 20 } = opts;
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

  // 2. round trips per token
  const byTok = new Map();
  for (const a of trades) {
    let mint, side;
    if (QUOTES.has(a.from_token_address) && !QUOTES.has(a.to_token_address)) { mint = a.to_token_address; side = 'buy'; }
    else if (QUOTES.has(a.to_token_address) && !QUOTES.has(a.from_token_address)) { mint = a.from_token_address; side = 'sell'; }
    else continue;
    const e = { side, t: ts(a.block_timestamp), at: a.block_timestamp, pool: a.pool_address, dex: a.pool_dex,
      usd: Number(a.volume_in_usd), p: priceOf(a, mint), tx: a.tx_hash };
    if (!(e.p > 0) || !(e.usd > 0)) continue;
    if (!byTok.has(mint)) byTok.set(mint, []);
    byTok.get(mint).push(e);
  }
  let trips = [];
  for (const [mint, all] of byTok) {
    all.sort((a, b) => a.t - b.t);
    // drop sells of a position opened before our window: the round trip starts at the first buy we can see
    const firstBuy = all.findIndex(e => e.side === 'buy');
    if (firstBuy < 0) continue;
    const evs = all.slice(firstBuy);
    const buys = evs.filter(e => e.side === 'buy'), sells = evs.filter(e => e.side === 'sell');
    if (!buys.length || !sells.length) continue;
    const keep = evs.length > maxEventsPerTrip
      ? [...evs].sort((a, b) => b.usd - a.usd).slice(0, maxEventsPerTrip).sort((a, b) => a.t - b.t) : evs;
    if (!keep.some(e => e.side === 'buy') || !keep.some(e => e.side === 'sell')) continue;
    trips.push({ mint, evs: keep, lastT: evs[evs.length - 1].t });
  }
  trips.sort((a, b) => b.lastT - a.lastT);
  trips = trips.slice(0, maxTrips);

  // 3. market tape after each leader event (one range call per event)
  const jobs = trips.flatMap(tr => tr.evs.map(e => ({ tr, e })));
  await pool(jobs, concurrency, async ({ tr, e }) => {
    // trades/range returns newest first, 100 per page: page back until we reach the leader's own second
    const fetchTape = async w => {
      const raw = []; let cur = '';
      for (let pg = 0; pg < 12; pg++) {
        const d = await client.get(`/onchain/networks/solana/pools/${e.pool}/trades/range?from=${e.t}&to=${e.t + w}${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`);
        const page = (d?.data || []).map(x => x.attributes);
        raw.push(...page);
        cur = d?.meta?.next_cursor;
        const oldest = page.length ? ts(page[page.length - 1].block_timestamp) : -Infinity;
        if (!cur || !page.length || oldest <= e.t + 1) break;
      }
      return raw.filter(a => !a.is_anomalous).map(a => ({
        t: ts(a.block_timestamp), p: priceOf(a, tr.mint), from: a.tx_from_address,
        buy: a.to_token_address === tr.mint, usd: Number(a.volume_in_usd), tx: a.tx_hash,
      })).filter(x => x.p > 0).sort((a, b) => a.t - b.t);
    };
    e.tape = await fetchTape(window);
    // quiet pool: no other trade after the longest delay yet -> look further (few trades, so cheap)
    if (!e.tape.some(x => x.t >= e.t + DELAYS.at(-1) && x.from !== wallet)) e.tape = await fetchTape(180);
  });

  // 4. leader vs follower
  // per delay, the wallet and the follower are compared on exactly the same round trips
  const tot = { leader: { cost: 0, ret: 0 }, ...Object.fromEntries(DELAYS.map(d => [d, { cost: 0, ret: 0, lcost: 0, lret: 0 }])) };
  let quick = 0, nSells = 0, crowdIn = 0, leaderOut = 0;
  const outTrips = trips.map(({ mint, evs }) => {
    const buys = evs.filter(e => e.side === 'buy'), sells = evs.filter(e => e.side === 'sell');
    const bUsd = buys.reduce((s, e) => s + e.usd, 0), sUsd = sells.reduce((s, e) => s + e.usd, 0);
    const wavg = arr => arr.reduce((s, e) => s + e.p * e.usd, 0) / arr.reduce((s, e) => s + e.usd, 0);
    const lb = wavg(buys), ls = wavg(sells);
    const size = Math.min(bUsd, sUsd);
    const leaderRoi = ls / lb - 1;
    tot.leader.cost += size; tot.leader.ret += size * (1 + leaderRoi);
    const first = buys[0];
    for (const s of sells) { nSells++; if (s.t - first.t <= 120) quick++; }
    // buyers that piled in within the window after the leader's entries (not the leader itself)
    const inflow = buys.reduce((s, e) => s + (e.tape || []).filter(x => x.buy && x.from !== wallet && x.t > e.t).reduce((a, x) => a + x.usd, 0), 0);
    crowdIn += inflow; leaderOut += sUsd;
    const follower = {};
    for (const d of DELAYS) {
      const fills = evs.map(e => ({ e, hit: (e.tape || []).find(x => x.t >= e.t + d && x.from !== wallet) }));
      if (fills.some(f => !f.hit)) { follower[d] = null; continue; }
      const fb = fills.filter(f => f.e.side === 'buy'), fs = fills.filter(f => f.e.side === 'sell');
      const fp = arr => arr.reduce((s, f) => s + f.hit.p * f.e.usd, 0) / arr.reduce((s, f) => s + f.e.usd, 0);
      const roi = fp(fs) / fp(fb) - 1;
      follower[d] = { roi, entry: fp(fb), exit: fp(fs), fills: fills.map(f => ({ side: f.e.side, leaderTx: f.e.tx, fillTx: f.hit.tx, lag: f.hit.t - f.e.t, leaderP: f.e.p, fillP: f.hit.p })) };
      tot[d].cost += size; tot[d].ret += size * (1 + roi);
      tot[d].lcost += size; tot[d].lret += size * (1 + leaderRoi);
    }
    const info = names[mint] || {};
    return { mint, symbol: info.symbol || mint.slice(0, 4), name: info.name || '', pool: evs[0].pool, dex: evs[0].dex,
      openedAt: first.at, holdSec: sells[sells.length - 1].t - first.t, buyUsd: bUsd, sellUsd: sUsd,
      leader: { roi: leaderRoi, entry: lb, exit: ls }, follower, crowdInflowUsd: inflow,
      events: evs.map(e => ({ side: e.side, at: e.at, usd: e.usd, p: e.p, tx: e.tx })) };
  });

  const roi = x => x.cost ? x.ret / x.cost - 1 : null;
  const F = Object.fromEntries(DELAYS.map(d => [d, roi(tot[d])]));
  const LD = Object.fromEntries(DELAYS.map(d => [d, tot[d].lcost ? tot[d].lret / tot[d].lcost - 1 : null]));
  const L = LD[2];                       // the wallet on the same trips the +2s follower could copy
  const f2 = F[2];
  const comparable = outTrips.filter(t => t.follower[2]).length;
  let verdict = 'NOT ENOUGH DATA';
  if (L != null && f2 != null) {
    if (L > 0 && f2 < 0) verdict = 'DECOY';                       // wallet wins, its copiers lose
    else if (L > 0 && f2 < L * 0.5) verdict = 'LEAKY';           // copiers keep under half the edge
    else if (L > 0) verdict = 'COPYABLE';
    else verdict = 'LOSING';
  }
  return {
    wallet, analyzedAt: new Date().toISOString(),
    headline: { realizedPnlUsd: Number(pa?.total_realized_pnl_usd || 0), unrealizedPnlUsd: Number(pa?.total_unrealized_pnl_usd || 0), tokens: pa?.total_tokens || 0 },
    sample: { trades: trades.length, from: trades.at(-1)?.block_timestamp || null, to: trades[0]?.block_timestamp || null, trips: comparable, tripsSeen: outTrips.length, sizeUsd: tot[2].lcost },
    leaderRoi: L, leaderRoiByDelay: LD, leaderRoiAllTrips: roi(tot.leader), followerRoi: F, verdict,
    capture2s: L > 0 && f2 != null ? f2 / L : null,                // share of the edge a +2s copier keeps
    quickDumpShare: nSells ? quick / nSells : null,                  // sells within 2 min of entry
    crowdInflowUsd: crowdIn, leaderSellUsd: leaderOut,               // copy buys that arrived right after its entries vs what it sold
    trips: outTrips,
    method: `Follower mirrors every buy and sell of the wallet ${DELAYS.join('/')}s later at the price of the first trade by another wallet in the same pool (CoinGecko trades/range). Position sized like the wallet's closed size. Before fees, priority tips and the follower's own price impact, so real copy results are worse.`,
    apiCalls: client.calls,
  };
}
