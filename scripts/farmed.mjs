// node scripts/farmed.mjs <wallet>  -> prints the "Was I farmed?" report
import fs from 'node:fs';
import { makeClient } from '../lib/engine.mjs';
import { farmedReport } from '../lib/farmed.mjs';
const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').map(l => l.trim()).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const r = await farmedReport(makeClient({ key: env.COINGECKO_API_KEY, base: env.COINGECKO_BASE }), process.argv[2]);
const { buys, ...rest } = r;
console.log(JSON.stringify(rest, null, 1));
console.log(buys.filter(b => b.ahead).slice(0, 6).map(b => `${b.at} ${b.dex} +${(b.ahead.premium * 100).toFixed(1)}% ${b.ahead.slotsBehind}sl behind ${b.ahead.wallet.slice(0, 6)} sold ${b.ahead.soldUsd.toFixed(0)}`).join('\n'));
