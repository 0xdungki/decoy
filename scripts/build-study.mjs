// Builds web/data/study.json: DECOY verdicts for the most profitable recent Solana memecoin traders.
// Usage: node scripts/build-study.mjs [wallets=100]
import fs from 'node:fs';
import { makeClient, analyzeWallet, QUOTES } from '../lib/engine.mjs';

const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(l => l.split(/=(.*)/s).slice(0, 2)));
const N = Number(process.argv[2] || 100);
const RELAYERS = new Set(['AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51']); // fomo app relayer
const client = makeClient({ key: env.COINGECKO_API_KEY });

// 1. where the money is: busiest memecoin pools per launchpad/AMM
const DEXES = ['pumpswap', 'pump-fun', 'raydium-launchlab', 'meteora-dbc', 'letsbonk-fun', 'meteora-damm-v2', 'bags-fm', 'raydium'];
const tokens = new Map();
for (const dex of DEXES) for (const page of [1, 2]) {
  const d = await client.get(`/onchain/pools/megafilter?networks=solana&dexes=${dex}&sort=h24_volume_usd_desc&page=${page}`);
  for (const p of d?.data || []) {
    const base = p.relationships.base_token.data.id.split('_')[1];
    if (!QUOTES.has(base) && !tokens.has(base)) tokens.set(base, { name: p.attributes.name, dex });
  }
}
console.error('tokens', tokens.size);

// 2. their top realized-PnL traders (the wallets leaderboards and copy bots surface)
const cand = new Map();
for (const [mint, t] of tokens) {
  const d = await client.get(`/onchain/networks/solana/tokens/${mint}/top_traders?traders=20&sort=realized_pnl_usd_desc`);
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

// 3. analyze, 4 wallets at a time
const rows = []; let i = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (i < picks.length && rows.filter(r => r.followerRoi[2] != null).length < N) {
    const w = picks[i++];
    try {
      const r = await analyzeWallet(client, w.address, { concurrency: 6 });
      if (r.leaderRoi == null) continue;
      rows.push({ wallet: w.address, seenOn: [...new Set(w.seenOn)].slice(0, 3), verdict: r.verdict,
        realizedPnlUsd: r.headline.realizedPnlUsd, leaderRoi: r.leaderRoi, followerRoi: r.followerRoi,
        capture2s: r.capture2s, quickDumpShare: r.quickDumpShare, trips: r.sample.trips, sizeUsd: r.sample.sizeUsd,
        crowdInflowUsd: r.crowdInflowUsd, leaderSellUsd: r.leaderSellUsd, from: r.sample.from, to: r.sample.to });
      console.error(rows.length, w.address.slice(0, 6), r.verdict, (100 * r.leaderRoi).toFixed(0) + '%', '→', r.followerRoi[2] == null ? '-' : (100 * r.followerRoi[2]).toFixed(0) + '%');
    } catch (e) { console.error('skip', w.address, e.message); }
  }
}));

// 4. aggregate
const valid = rows.filter(r => r.followerRoi[2] != null);
const count = v => valid.filter(r => r.verdict === v).length;
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const winners = valid.filter(r => r.leaderRoi > 0);
const summary = {
  builtAt: new Date().toISOString(), wallets: valid.length, tokensScanned: tokens.size, apiCalls: client.calls,
  verdicts: { DECOY: count('DECOY'), LEAKY: count('LEAKY'), COPYABLE: count('COPYABLE'), LOSING: count('LOSING') },
  winners: winners.length,
  winnersWhoseCopiersLost2s: winners.filter(r => r.followerRoi[2] < 0).length,
  medianLeaderRoi: med(winners.map(r => r.leaderRoi)),
  medianFollowerRoi: Object.fromEntries([2, 5, 10].map(d => [d, med(winners.map(r => r.followerRoi[d]).filter(x => x != null))])),
  medianCapture2s: med(winners.map(r => r.capture2s).filter(x => x != null)),
};
fs.mkdirSync(new URL('../web/data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../web/data/study.json', import.meta.url), JSON.stringify({ summary, rows: valid.sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd) }, null, 1));
console.log(JSON.stringify(summary, null, 1));
