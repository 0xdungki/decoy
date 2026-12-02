// GET /api/farmed?wallet=  -> "Was I farmed?": who bought the same token just before each of this wallet's buys
import fs from 'node:fs';
import path from 'node:path';
import { makeClient, isAddress } from '../lib/engine.mjs';
import { farmedReport } from '../lib/farmed.mjs';
export const config = { maxDuration: 60 };
const memo = new Map();
export default async function handler(req, res) {
  const w = (new URL(req.url, 'http://x').searchParams.get('wallet') || '').trim();
  if (!isAddress(w)) return res.status(400).json({ error: 'Paste a Solana wallet address.' });
  const hit = memo.get(w); if (hit && Date.now() - hit.at < 10 * 60e3) return send(res, hit.d);
  if (!process.env.COINGECKO_API_KEY) {
    const f = path.join(process.cwd(), 'web', 'data', 'samples', `farmed-${w}.json`);
    if (fs.existsSync(f)) return send(res, { ...JSON.parse(fs.readFileSync(f, 'utf8')), demo: true });
    return res.status(503).json({ error: 'No COINGECKO_API_KEY set: sample wallets only.' });
  }
  try {
    const d = await farmedReport(makeClient({ key: process.env.COINGECKO_API_KEY }), w);
    memo.set(w, { at: Date.now(), d }); if (memo.size > 300) memo.delete(memo.keys().next().value);
    send(res, d);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
}
function send(res, d) { res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600'); res.status(200).json(d); }
