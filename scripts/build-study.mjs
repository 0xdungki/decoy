// Builds web/data/study.json: DECOY verdicts for the most profitable recent Solana memecoin traders.
// Usage: node scripts/build-study.mjs [wallets=100]
import fs from 'node:fs';
import { makeClient, analyzeWallet, QUOTES, MIN_TRIPS } from '../lib/engine.mjs';
import { toRow, summarize } from '../lib/summarize.mjs';

const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(l => l.split(/=(.*)/s).slice(0, 2)));
const N = Number(process.argv[2] || 100);
const RELAYERS = new Set(['AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51']); // fomo app relayer
const client = makeClient({ key: env.COINGECKO_API_KEY });

// 1. where the money is: busiest memecoin pools per launchpad/AMM
const DEXES = ['pumpswap', 'pump-fun', 'raydium-launchlab', 'meteora-dbc', 'letsbonk-fun', 'meteora-damm-v2', 'bags-fm', 'raydium'];
const tokens = new Map();
for (const dex of DEXES) for (const page of [1, 2]) {
  let d = null;
  for (let k = 0; k < 3 && !d; k++) { try { d = await client.get(`/onchain/pools/megafilter?networks=solana&dexes=${dex}&sort=h24_volume_usd_desc&page=${page}`); } catch { await new Promise(r => setTimeout(r, 30000)); } }
  for (const p of d?.data || []) {
    const base = p.relationships.base_token.data.id.split('_')[1];
    if (!QUOTES.has(base) && !tokens.has(base)) tokens.set(base, { name: p.attributes.name, dex });
  }
}
console.error('tokens', tokens.size);

// 2. their top realized-PnL traders (the wallets leaderboards and copy bots surface)
const cand = new Map();
for (const [mint, t] of tokens) {
  let d = null;
  for (let k = 0; k < 3 && !d; k++) { try { d = await client.get(`/onchain/networks/solana/tokens/${mint}/top_traders?traders=20&sort=realized_pnl_usd_desc`); } catch { await new Promise(r => setTimeout(r, 30000)); } }
  for (const x of d?.data?.attributes?.traders || []) {
    const pnl = Number(x.realized_pnl_usd || 0), buys = x.total_buy_count || 0;
    if (pnl < 300 || buys < 1 || buys > 25) continue; // skip market makers / dust
    if (RELAYERS.has(x.address)) continue;            // app relayers sign for many users; not a trader
    const c = cand.get(x.address) || { address: x.address, pnl: 0, seenOn: [] };
    c.pnl += pnl; c.seenOn.push(t.name.split(' / ')[0]); cand.set(x.address, c);
  }
}
const picks = [...cand.values()].sort((a, b) => b.pnl - a.pnl);
console.error('candidates', cand.size, 'analyzing', picks.length);

// 3. analyze, 4 wallets at a time, until N wallets have at least MIN_TRIPS comparable trips (failures retried once)
const rows = []; let i = 0, attempted = 0; const failed = [];
const counted = () => rows.filter(r => r.followerRoi[2] != null && r.trips >= MIN_TRIPS).length;
const run = async w => {
  const r = await analyzeWallet(client, w.address, { concurrency: 6 });
  rows.push(toRow(r, { seenOn: [...new Set(w.seenOn)].slice(0, 3) }));
  console.error(rows.length, counted(), w.address.slice(0, 6), r.verdict, r.sample.trips, r.leaderRoi == null ? '' : (100 * r.leaderRoi).toFixed(0) + '% → ' + (r.followerRoi[2] == null ? '-' : (100 * r.followerRoi[2]).toFixed(0) + '%'));
};
await Promise.all(Array.from({ length: 4 }, async () => {
  while (i < picks.length && counted() < N) {
    const w = picks[i++]; attempted++;
    try { await run(w); } catch (e) { failed.push(w); console.error('retry later', w.address, e.message); }
  }
}));
let lost = 0;
if (failed.length) { await new Promise(r => setTimeout(r, 20000)); for (const w of failed) { try { await run(w); } catch { lost++; } } }

// 4. aggregate
const summary = { ...summarize(rows, { attempted, failed: lost }), tokensScanned: tokens.size, candidates: cand.size, apiCalls: client.calls };
const shown = rows.filter(r => r.leaderRoi != null && r.followerRoi[2] != null);
fs.mkdirSync(new URL('../web/data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../web/data/study.json', import.meta.url), JSON.stringify({ summary, rows: shown.sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd) }, null, 1));
console.log(JSON.stringify(summary, null, 1));
