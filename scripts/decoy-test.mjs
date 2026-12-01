// DECOY day-1 kill test: leader PnL vs a follower who copies every buy/sell D seconds late.
// Usage: node scripts/decoy-test.mjs [wallets=20]
import fs from 'node:fs';

const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(l => l.split(/=(.*)/s).slice(0, 2)));
const CG = env.COINGECKO_BASE, KEY = env.COINGECKO_API_KEY;
const N_WALLETS = Number(process.argv[2] || 20);
const DELAYS = [2, 5, 10];
const QUOTES = new Set(['So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let calls = 0;
async function cg(path) {
  for (let i = 0; i < 5; i++) {
    calls++;
    const r = await fetch(CG + path, { headers: { 'x-cg-pro-api-key': KEY } });
    if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
    if (!r.ok) return null;
    return r.json();
  }
  return null;
}
const ts = s => Math.floor(Date.parse(s) / 1000);

// ---- 1. candidate wallets: top realized-PnL traders on busy recent memecoin pools
const DEXES = ['pumpswap', 'pump-fun', 'raydium-launchlab', 'meteora-dbc', 'letsbonk-fun', 'meteora-damm-v2'];
const tokens = new Map();
for (const dex of DEXES) {
  const d = await cg(`/onchain/pools/megafilter?networks=solana&dexes=${dex}&sort=h24_volume_usd_desc&page=1`);
  for (const p of d?.data?.slice(0, 6) || []) {
    const base = p.relationships.base_token.data.id.split('_')[1];
    if (!QUOTES.has(base)) tokens.set(base, p.attributes.name);
  }
}
console.error(`tokens ${tokens.size}`);
const cand = new Map();
for (const [mint, name] of tokens) {
  const d = await cg(`/onchain/networks/solana/tokens/${mint}/top_traders?traders=30&sort=realized_pnl_usd_desc`);
  for (const t of d?.data?.attributes?.traders || []) {
    const pnl = Number(t.realized_pnl_usd || 0), buys = t.total_buy_count || 0;
    // skip market-maker style bots (hundreds of fills) and dust
    if (pnl < 200 || buys < 1 || buys > 25) continue;
    const c = cand.get(t.address) || { address: t.address, pnl: 0, from: [] };
    c.pnl += pnl; c.from.push(name); cand.set(t.address, c);
  }
}
const wallets = [...cand.values()].sort((a, b) => b.pnl - a.pnl).slice(0, N_WALLETS);
console.error(`candidate wallets ${cand.size}, testing ${wallets.length}`);

// ---- helpers
const priceOf = (a, mint) => a.to_token_address === mint ? Number(a.price_to_in_usd)
  : a.from_token_address === mint ? Number(a.price_from_in_usd) : NaN;
const rangeCache = new Map();
// first trade in pool at or after time t (within maxWait s) that touches mint; returns {price, t}
async function priceAfter(pool, mint, t, maxWait = 120) {
  const key = `${pool}:${t}`;
  let trades = rangeCache.get(key);
  if (!trades) {
    const d = await cg(`/onchain/networks/solana/pools/${pool}/trades/range?from=${t}&to=${t + maxWait}`);
    trades = (d?.data || []).map(x => x.attributes)
      .map(a => ({ t: ts(a.block_timestamp), p: priceOf(a, mint), from: a.tx_from_address, kind: a.kind, usd: Number(a.volume_in_usd) }))
      .filter(x => Number.isFinite(x.p) && x.p > 0).sort((a, b) => a.t - b.t);
    rangeCache.set(key, trades);
  }
  return trades;
}

// ---- 2. per wallet: round trips + delayed follower
const results = [];
for (const w of wallets) {
  let trades = [], cursor = '';
  for (let page = 0; page < 3; page++) {
    const d = await cg(`/onchain/networks/solana/wallets/${w.address}/trades${cursor ? `?cursor=${cursor}` : ''}`);
    trades.push(...(d?.data || []).map(x => x.attributes));
    cursor = d?.meta?.next_cursor; if (!cursor) break;
  }
  // group by token
  const byTok = new Map();
  for (const a of trades) {
    let mint, side;
    if (QUOTES.has(a.from_token_address) && !QUOTES.has(a.to_token_address)) { mint = a.to_token_address; side = 'buy'; }
    else if (QUOTES.has(a.to_token_address) && !QUOTES.has(a.from_token_address)) { mint = a.from_token_address; side = 'sell'; }
    else continue;
    const e = { side, t: ts(a.block_timestamp), pool: a.pool_address, usd: Number(a.volume_in_usd), p: priceOf(a, mint) };
    if (!(e.p > 0)) continue;
    (byTok.get(mint) || byTok.set(mint, []).get(mint)).push(e);
  }
  const trips = [];
  for (const [mint, evs] of byTok) {
    evs.sort((a, b) => a.t - b.t);
    if (!evs.some(e => e.side === 'buy') || !evs.some(e => e.side === 'sell')) continue;
    if (evs[0].side !== 'buy') continue; // need the entry inside our window
    trips.push({ mint, evs });
  }
  trips.splice(12); // bound API calls
  const agg = { leader: { cost: 0, ret: 0 }, ...Object.fromEntries(DELAYS.map(d => [d, { cost: 0, ret: 0, miss: 0 }])) };
  let quickDumps = 0, sells = 0;
  for (const { mint, evs } of trips) {
    const buyUsd = evs.filter(e => e.side === 'buy').reduce((s, e) => s + e.usd, 0);
    const sellUsd = evs.filter(e => e.side === 'sell').reduce((s, e) => s + e.usd, 0);
    // leader ROI per trip (sold fraction treated as the closed position)
    const lBuyP = evs.filter(e => e.side === 'buy').reduce((s, e) => s + e.p * e.usd, 0) / buyUsd;
    const lSellP = evs.filter(e => e.side === 'sell').reduce((s, e) => s + e.p * e.usd, 0) / sellUsd;
    const size = Math.min(buyUsd, sellUsd);
    agg.leader.cost += size; agg.leader.ret += size * (lSellP / lBuyP);
    // dump-on-followers: leader sells while others are buying right after its entry
    const firstBuy = evs.find(e => e.side === 'buy');
    for (const s of evs.filter(e => e.side === 'sell')) { sells++; if (s.t - firstBuy.t <= 120) quickDumps++; }
    for (const d of DELAYS) {
      let ok = true, bp = 0, bw = 0, sp = 0, sw = 0;
      for (const e of evs) {
        const tr = await priceAfter(e.pool, mint, e.t);
        const hit = tr.find(x => x.t >= e.t + d);
        if (!hit) { ok = false; break; }
        if (e.side === 'buy') { bp += hit.p * e.usd; bw += e.usd; } else { sp += hit.p * e.usd; sw += e.usd; }
      }
      if (!ok) { agg[d].miss++; continue; }
      agg[d].cost += size; agg[d].ret += size * ((sp / sw) / (bp / bw));
    }
  }
  const roi = x => x.cost ? +(100 * (x.ret / x.cost - 1)).toFixed(1) : null;
  const r = { wallet: w.address, topTraderOn: w.from.slice(0, 3), trades: trades.length, trips: trips.length,
    leaderRoiPct: roi(agg.leader), ...Object.fromEntries(DELAYS.map(d => [`f${d}sRoiPct`, roi(agg[d])])),
    quickDumpShare: sells ? +(quickDumps / sells).toFixed(2) : null };
  results.push(r);
  console.error(JSON.stringify(r));
}

// ---- 3. verdict
const valid = results.filter(r => r.leaderRoiPct != null && r.f2sRoiPct != null);
const gap = valid.filter(r => r.leaderRoiPct > 0 && (r.f2sRoiPct < 0 || r.leaderRoiPct - r.f2sRoiPct >= 20));
const out = { at: new Date().toISOString(), apiCalls: calls, wallets: results.length, measurable: valid.length,
  clearGap: gap.length, pass: gap.length >= 4, results };
fs.mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../data/decoy-test.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, results: undefined }, null, 1));
