// FOMO traders by name: the fomo app's own leaderboard, as mirrored publicly by Awaken (awaken.tax/leaderboard/fomo).
// fomo has no public API; Awaken publishes the app's ranked traders (handle, followers, PnL) and each trader's
// linked Solana wallet. We rank by the last 30 days' realized PnL (traders who are active now), keep each trader's
// Solana wallet, and keep only wallets with Solana swaps on CoinGecko (many top fomo traders trade on other chains).
// (scripts/sources/fomo-onchain.mjs is the earlier, nameless method: app users found from fomo's fee account on-chain.)
// Usage: node scripts/sources/fomo.mjs [top=300] -> writes data/sources/fomo.json
import fs from 'node:fs';

const API = 'https://api.awaken.tax/fomo-leaderboard';
const TOP = Number(process.argv[2] || 300);
const env = Object.fromEntries(fs.readFileSync(new URL('../../.env', import.meta.url), 'utf8').split('\n').map(l => l.trim()).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const CG = env.COINGECKO_BASE || 'https://pro-api.coingecko.com/api/v3';
const solTrades = async w => { for (let i = 0; i < 6; i++) { const r = await fetch(`${CG}/onchain/networks/solana/wallets/${w}/trades`, { headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY } }); if (r.status === 429) { await sleep(1500 * (i + 1)); continue; } if (!r.ok) return 0; return ((await r.json()).data || []).length; } return 0; };
const UA = { 'user-agent': 'decoy-study/1.0' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = async url => {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
    if (!r.ok) return null;
    return r.json();
  }
  return null;
};
const money = x => '$' + (Math.abs(x) >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : Math.round(x / 1e3) + 'K');

const board = await get(API);
const pick = t => t.stats?.['30D']?.realizedPnl ?? -Infinity;
const allTime = t => t.stats?.ALL?.realizedPnl;
const ranked = board.traders.filter(t => Number.isFinite(pick(t))).sort((a, b) => pick(b) - pick(a)).slice(0, TOP);
console.log(`board: ${board.traders.length} traders, updated ${board.updatedAt}; fetching top ${ranked.length}`);

const wallets = [];
for (const [i, t] of ranked.entries()) {
  const h = t.handle.replace(/^@/, '');
  const d = await get(`${API}/traders/${encodeURIComponent(h)}`);
  const sol = d?.wallets?.solana;
  const n = sol ? await solTrades(sol) : 0;
  if (sol && n >= 4) wallets.push({
    address: sol, name: t.handle, tag: `${t.name && t.name !== h ? t.name + ' · ' : ''}${money(pick(t))} realized in 30d · ${t.followers.toLocaleString('en-US')} followers`,
    handle: t.handle, displayName: t.name, followers: t.followers, realizedPnl30d: pick(t), realizedPnlAllTime: allTime(t), profileUrl: t.profileUrl, boardRank: i + 1,
  });
  if (i % 25 === 24) console.log(`${i + 1}/${ranked.length}, ${wallets.length} with Solana swaps`);
  await sleep(250);
}
fs.writeFileSync(new URL('../../data/sources/fomo.json', import.meta.url), JSON.stringify({
  source: 'fomo app leaderboard (30-day realized PnL), via awaken.tax/leaderboard/fomo; wallets with Solana swaps on CoinGecko', boardUpdatedAt: board.updatedAt,
  checked: new Date().toISOString(), wallets,
}, null, 1));
console.log(`wrote ${wallets.length} wallets`);
