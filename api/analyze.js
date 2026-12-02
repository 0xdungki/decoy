import fs from 'node:fs';
import path from 'node:path';
import { makeClient, analyzeWallet, isAddress } from '../lib/engine.mjs';

export const config = { maxDuration: 60 };
const memo = new Map(); // warm-instance cache: wallet -> { at, data }

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const wallet = (url.searchParams.get('wallet') || '').trim();
  if (!isAddress(wallet)) return res.status(400).json({ error: 'Paste a Solana wallet address.' });
  const hit = memo.get(wallet);
  if (hit && Date.now() - hit.at < 10 * 60e3) return send(res, hit.data);
  if (!process.env.COINGECKO_API_KEY) {   // demo mode: no key, serve a bundled, dated sample
    const f = path.join(process.cwd(), 'web', 'data', 'samples', `${wallet}.json`);
    if (fs.existsSync(f)) return send(res, { ...JSON.parse(fs.readFileSync(f, 'utf8')), demo: true });
    return res.status(503).json({ error: 'No COINGECKO_API_KEY set. Add one to .env, or open a sample wallet from the study.' });
  }
  try {
    const client = makeClient({ key: process.env.COINGECKO_API_KEY });
    const data = await analyzeWallet(client, wallet);
    memo.set(wallet, { at: Date.now(), data });
    if (memo.size > 500) memo.delete(memo.keys().next().value);
    send(res, data);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
function send(res, data) {
  res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.status(200).json(data);
}
