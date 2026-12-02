// Solana Action (Blink): GET /api/actions?w=<wallet> describes the wallet's DECOY verdict; POST builds a
// transaction that stamps that verdict on Solana as an SPL Memo signed by whoever clicks.
import fs from 'node:fs';
import path from 'node:path';
import { makeClient, analyzeWallet, isAddress } from '../lib/engine.mjs';
import { memoTx } from '../lib/solana.mjs';
export const config = { maxDuration: 60 };
const CHAIN = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
const memo = new Map();
const pct = x => x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(Math.abs(x) < .1 ? 1 : 0) + '%';
const cors = res => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('access-control-allow-headers', 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids');
  res.setHeader('access-control-expose-headers', 'X-Action-Version, X-Blockchain-Ids');
  res.setHeader('x-action-version', '2.4'); res.setHeader('x-blockchain-ids', CHAIN);
};
async function verdictOf(w) {
  const hit = memo.get(w); if (hit && Date.now() - hit.at < 10 * 60e3) return hit.d;
  if (!process.env.COINGECKO_API_KEY) {                                 // demo mode: the bundled sample only
    const f = path.join(process.cwd(), 'web', 'data', 'samples', `${w}.json`);
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
    throw new Error('demo mode: no CoinGecko key, sample wallets only');
  }
  const d = await analyzeWallet(makeClient({ key: process.env.COINGECKO_API_KEY }), w);
  memo.set(w, { at: Date.now(), d }); return d;
}
const readBody = req => new Promise(r => { if (req.body) return r(typeof req.body === 'string' ? JSON.parse(req.body) : req.body); let s = ''; req.on('data', c => s += c); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const u = new URL(req.url, 'http://x'), origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const w = (u.searchParams.get('w') || '').trim();
  const icon = `${origin}/img/og.jpg`;
  try {
    if (req.method === 'GET') {
      if (!isAddress(w)) return res.status(200).json({ type: 'action', icon, title: 'DECOY: what copying a Solana wallet really pays',
        description: 'Paste a wallet: its return on its own trades vs a copy-trader two seconds behind. Data by CoinGecko.', label: 'Check',
        links: { actions: [{ type: 'transaction', label: 'Stamp the verdict', href: `${origin}/api/actions?w={wallet}`, parameters: [{ name: 'wallet', label: 'Solana wallet to check', required: true }] }] } });
      const d = await verdictOf(w);
      const desc = d.leaderRoi == null ? 'Not enough closed round trips to measure a copy.' :
        `On ${d.sample.trips} closed trades this wallet made ${pct(d.leaderRoi)}. Copying it 2 s late: ${pct(d.followerRoi[2])} (${pct(d.followerRoiAfterFees[2])} after a 1% copy fee). Every trade is a Solana swap from CoinGecko's tape.`;
      return res.status(200).json({ type: 'action', icon, title: `${d.verdict}${d.confidence === 'low' ? ' (thin read)' : ''}: ${w.slice(0, 4)}…${w.slice(-4)}`, description: desc,
        label: 'Stamp the verdict on Solana', links: { actions: [
          { type: 'transaction', label: 'Stamp the verdict on Solana', href: `${origin}/api/actions?w=${w}` },
          { type: 'external-link', label: 'Open the full plate', href: `${origin}/?w=${w}` }] } });
    }
    if (req.method === 'POST') {
      const { account } = await readBody(req);
      if (!isAddress(account || '') || !isAddress(w)) return res.status(400).json({ message: 'need a wallet and a signer account' });
      const d = await verdictOf(w);
      const text = `DECOY ${w} ${d.verdict}${d.confidence === 'low' ? ' (thin read)' : ''} them ${pct(d.leaderRoi)} copy+2s ${pct(d.followerRoi[2])} trips ${d.sample.trips} at ${d.analyzedAt.slice(0, 16)}Z data CoinGecko`;
      return res.status(200).json({ type: 'transaction', transaction: await memoTx(account, text), message: `Stamped: ${d.verdict} for ${w.slice(0, 4)}…${w.slice(-4)}` });
    }
    res.status(405).json({ message: 'GET or POST' });
  } catch (e) { res.status(500).json({ message: String(e.message || e) }); }
}
