import fs from 'node:fs';
import { makeClient, analyzeWallet } from '../lib/engine.mjs';
const env = Object.fromEntries(fs.readFileSync('.env','utf8').split(/\r?\n/).filter(Boolean).map(l=>l.split(/=(.*)/s).slice(0,2)));
const r = await analyzeWallet(makeClient({ key: env.COINGECKO_API_KEY }), process.argv[2]);
const t = r.trips[Number(process.argv[3]||0)];
console.log(t.symbol, t.mint, t.pool, t.dex);
for (const f of t.follower[2].fills) console.log(f.side.padEnd(4), 'lag', f.lag, 'leaderP', f.leaderP.toExponential(3), 'fillP', f.fillP.toExponential(3), 'x', (f.fillP/f.leaderP).toFixed(2), f.leaderTx.slice(0,12), f.fillTx.slice(0,12));
for (const e of t.events) console.log(e.side, e.at, '$'+e.usd.toFixed(0), e.p.toExponential(3), e.tx.slice(0,16));
