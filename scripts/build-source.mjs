// Runs DECOY on a named wallet list and writes web/data/study-<source>.json
// Usage: node scripts/build-source.mjs gmgn|pumpfun|fomo
//   gmgn    -> live from GMGN OpenAPI (KOL + Smart Money trackers)
//   pumpfun -> data/sources/pumpfun.json (pump.fun leaderboard, Traders tab)
//   fomo    -> data/sources/fomo.json (fomo app leaderboard)
import fs from 'node:fs';
import { makeClient, analyzeWallet } from '../lib/engine.mjs';
import { gmgnWallets } from './sources/gmgn.mjs';

const SRC = process.argv[2];
const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(l => l.split(/=(.*)/s).slice(0, 2)));
const client = makeClient({ key: env.COINGECKO_API_KEY });

const META = {
  gmgn: { title: 'GMGN traders', note: 'KOL and Smart Money wallets from GMGN’s trackers' },
  pumpfun: { title: 'pump.fun traders', note: 'Top of the pump.fun leaderboard (Traders, 1D profit)' },
  fomo: { title: 'FOMO traders', note: 'Top of the fomo app leaderboard by 30-day realized PnL (via Awaken), each trader’s linked Solana wallet, those trading on Solana' },
};
let list;
if (SRC === 'gmgn') list = (await gmgnWallets(500)).map(w => ({ address: w.address, name: w.name, tag: w.tag }));
else list = JSON.parse(fs.readFileSync(new URL(`../data/sources/${SRC}.json`, import.meta.url), 'utf8')).wallets;
console.error(SRC, 'wallets', list.length);

const rows = []; let queue = [...list];
for (let pass = 1; pass <= 3 && queue.length; pass++) {
  const failed = []; let i = 0;
  console.error(`pass ${pass}: ${queue.length} wallets`);
  await Promise.all(Array.from({ length: pass === 1 ? 2 : 1 }, async () => {
    while (i < queue.length) {
      const w = queue[i++];
      try {
        const r = await analyzeWallet(client, w.address, { concurrency: 5 });
      rows.push({ wallet: w.address, name: w.name || null, tag: w.tag || null, verdict: r.verdict,
        realizedPnlUsd: r.headline.realizedPnlUsd, leaderRoi: r.leaderRoi, followerRoi: r.followerRoi,
        capture2s: r.capture2s, quickDumpShare: r.quickDumpShare, trips: r.sample.trips, sizeUsd: r.sample.sizeUsd,
        from: r.sample.from, to: r.sample.to, seenOn: [] });
      console.error(rows.length, (w.name || w.address.slice(0, 6)).padEnd(18), r.verdict, r.leaderRoi == null ? '' : (100 * r.leaderRoi).toFixed(0) + '% → ' + (r.followerRoi[2] == null ? '-' : (100 * r.followerRoi[2]).toFixed(0) + '%'));
      } catch (e) { failed.push(w); console.error('retry later', w.address, e.message); }
    }
  }));
  queue = failed;
  if (queue.length) await new Promise(r => setTimeout(r, 20000));
}
if (queue.length) console.error('skipped after 3 passes', queue.length);

const valid = rows.filter(r => r.leaderRoi != null && r.followerRoi[2] != null);
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const winners = valid.filter(r => r.leaderRoi > 0);
const count = v => valid.filter(r => r.verdict === v).length;
const summary = { source: SRC, ...META[SRC], builtAt: new Date().toISOString(), listed: list.length, wallets: valid.length,
  verdicts: { DECOY: count('DECOY'), LEAKY: count('LEAKY'), COPYABLE: count('COPYABLE'), LOSING: count('LOSING') },
  winners: winners.length, winnersWhoseCopiersLost2s: winners.filter(r => r.followerRoi[2] < 0).length,
  medianLeaderRoi: med(winners.map(r => r.leaderRoi)), medianCapture2s: med(winners.map(r => r.capture2s).filter(x => x != null)),
  apiCalls: client.calls };
// keep unmeasurable wallets in the file too, so the tab can say how many had no closed trades
fs.writeFileSync(new URL(`../web/data/study-${SRC}.json`, import.meta.url), JSON.stringify({ summary,
  rows: valid.sort((a, b) => b.leaderRoi - a.leaderRoi),
  unmeasured: rows.filter(r => !valid.includes(r)).map(r => ({ wallet: r.wallet, name: r.name, verdict: r.verdict })) }, null, 1));
console.log(JSON.stringify(summary, null, 1));
