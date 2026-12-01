// GMGN wallets: the KOL and Smart Money wallets GMGN shows in its trackers (read-only OpenAPI, X-APIKEY auth).
// Usage: node scripts/sources/gmgn.mjs  -> prints [{address, tag, name}] JSON
import fs from 'node:fs';
import crypto from 'node:crypto';

const env = {};
for (const f of ['D:/Claude/.env', new URL('../../.env', import.meta.url)]) {
  try { for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^([A-Z_]+)\s*=\s*(.*)$/.exec(l); if (m) env[m[1]] ??= m[2].trim().replace(/^["']|["']$/g, ''); } } catch {}
}
const KEY = process.env.GMGN_API_KEY || env.GMGN_API_KEY;

async function get(path, q) {
  const qs = new URLSearchParams({ ...q, timestamp: Math.floor(Date.now() / 1000), client_id: crypto.randomUUID() });
  const r = await fetch(`https://openapi.gmgn.ai${path}?${qs}`, { headers: { 'X-APIKEY': KEY } });
  const t = await r.text();
  try { return JSON.parse(t); } catch { throw new Error(`${r.status} ${t.slice(0, 200)}`); }
}

export async function gmgnWallets(limit = 200) {
  const out = new Map();
  for (const [kind, tag] of [['/v1/user/kol', 'kol'], ['/v1/user/smartmoney', 'smart money']]) {
    const d = await get(kind, { chain: 'sol', limit });
    const list = d?.data?.list || d?.data || [];
    for (const x of Array.isArray(list) ? list : []) {
      const a = x.maker || x.wallet_address || x.address || x.wallet;
      if (!a || out.has(a)) continue;
      out.set(a, { address: a, tag, name: x.maker_info?.twitter_username || x.maker_info?.name || x.twitter_username || x.name || null });
    }
  }
  return [...out.values()];
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const d = await get('/v1/user/kol', { chain: 'sol', limit: 3 });
  console.error(JSON.stringify(d).slice(0, 1200));
  const w = await gmgnWallets(200);
  console.log(JSON.stringify(w.slice(0, 5), null, 1), '\ntotal', w.length);
}
