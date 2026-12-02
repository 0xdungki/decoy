// Prints every trip of one wallet with each fill (side, how it was chosen, lag in seconds and slots).
// node scripts/inspect.mjs <wallet>
import fs from 'node:fs';
import { makeClient, analyzeWallet } from '../lib/engine.mjs';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split('\n').map(l => l.trim()).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const d = await analyzeWallet(makeClient({ key: env.COINGECKO_API_KEY, base: env.COINGECKO_BASE }), process.argv[2]);
const pc = x => x == null ? '   —' : (x * 100).toFixed(1).padStart(7);
console.log(d.verdict, d.confidence, 'L', pc(d.leaderRoi), 'F2', pc(d.followerRoi[2]), 'F2+fees', pc(d.followerRoiAfterFees[2]), 'gap', pc(d.gap2s), JSON.stringify(d.fills2s), JSON.stringify(d.sample));
for (const t of d.trips) {
  const f = t.follower[2];
  console.log(t.symbol.padEnd(10), 'L', pc(t.leader.roi), 'F', pc(f?.roi), 'closed', ((t.closedShare || 0) * 100).toFixed(0).padStart(3) + '%', 'ev', t.events.length,
    f ? f.fills.map(x => `${x.side[0]}:${x.kind.split(' ')[0]}/${x.lag}s/${x.slots}sl`).join(' ') : '');
}
