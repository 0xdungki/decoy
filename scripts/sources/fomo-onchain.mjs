// FOMO traders from public on-chain data.
// fomo.family's app signs every trade with one relayer and charges its fee in USDC to one token account.
// The wallet that pays that fee is the app user. We read the fee account's recent transactions over RPC,
// credit each fee to the paying wallet, and rank wallets by fees paid (fees scale with volume).
// Source of the addresses: Bitquery's FOMO guide (docs.bitquery.io/docs/blockchain/Solana/fomo-api/), checked live below.
// Usage: node scripts/sources/fomo.mjs [maxSignatures=4000] -> writes data/sources/fomo-onchain.json
import fs from 'node:fs';

const FEE_ACCOUNT = 'HrTf9CzXR1dRH4Sof5QrpmGWwpwAf3qZzwCsEjQpXcSq';
const FEE_OWNER = 'R4rNJHaffSUotNmqSKNEfDcJE8A7zJUkaoM5Jkd7cYX';
const FOMO_SIGNER = 'AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const env = {};
for (const f of [process.env.SECRETS_FILE, new URL('../../.env', import.meta.url)].filter(Boolean)) if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^([A-Z_]+)\s*=\s*(.*)$/.exec(l); if (m) env[m[1]] ??= m[2].trim().replace(/^["']|["']$/g, ''); }
const RPC = process.env.RPC || env.HELIUS_RPC || 'https://api.mainnet-beta.solana.com';
const MAX = Number(process.argv[2] || 4000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function rpc(method, params) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    if (r.status === 429) { await sleep(800 * (i + 1)); continue; }
    const j = await r.json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result;
  }
  throw new Error('rpc rate limited');
}

// 1. recent signatures touching the fee account
const sigs = []; let before;
while (sigs.length < MAX) {
  const page = await rpc('getSignaturesForAddress', [FEE_ACCOUNT, { limit: 1000, ...(before ? { before } : {}) }]);
  if (!page.length) break;
  sigs.push(...page.filter(s => !s.err).map(s => s.signature));
  before = page[page.length - 1].signature;
}
console.error('signatures', sigs.length);

// 2. decode each: who paid USDC into the fee account, and is FOMO's relayer the signer?
const fees = new Map(); let decoded = 0, bySigner = 0, first = null, last = null;
let k = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (k < sigs.length) {
    const sig = sigs[k++];
    let tx;
    try { tx = await rpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1 }]); } catch { continue; }
    if (!tx) continue;
    decoded++;
    const t = tx.blockTime; first = Math.min(first ?? t, t); last = Math.max(last ?? t, t);
    const pre = tx.meta.preTokenBalances || [], post = tx.meta.postTokenBalances || [];
    const delta = (owner, mint) => post.filter(b => b.owner === owner && b.mint === mint).reduce((s, b) => {
      const p = pre.find(x => x.accountIndex === b.accountIndex); return s + (b.uiTokenAmount.uiAmount || 0) - (p?.uiTokenAmount.uiAmount || 0); }, 0);
    // fee = USDC reaching fomo's fee owner in this transaction
    const feeIn = delta(FEE_OWNER, USDC);
    if (!(feeIn > 0)) continue;
    // the app user co-signs every trade next to fomo's relayer
    const signers = tx.transaction.message.accountKeys.filter(a => a.signer).map(a => a.pubkey);
    if (!signers.includes(FOMO_SIGNER)) continue;
    bySigner++;
    const owner = signers.find(a => a !== FOMO_SIGNER);
    if (!owner) continue;
    const f = fees.get(owner) || { address: owner, feesUsd: 0, trades: 0, volumeUsd: 0 };
    f.feesUsd += feeIn; f.trades++; f.volumeUsd += Math.abs(delta(owner, USDC)) + feeIn; fees.set(owner, f);
  }
}));

const wallets = [...fees.values()].filter(w => w.trades >= 2).sort((a, b) => b.volumeUsd - a.volumeUsd);
const out = {
  source: 'fomo app users, from public on-chain fee payments to fomo’s USDC fee account',
  feeAccount: FEE_ACCOUNT, relayer: FOMO_SIGNER,
  window: { from: first && new Date(first * 1000).toISOString(), to: last && new Date(last * 1000).toISOString() },
  checked: { signatures: sigs.length, decoded, signedByFomoRelayer: bySigner, payingWallets: wallets.length },
  wallets: wallets.slice(0, 120).map((w, i) => ({ address: w.address, name: `fomo #${i + 1}`, tag: `$${Math.round(w.volumeUsd).toLocaleString('en-US')} volume · ${w.trades} trades`, volumeUsd: Math.round(w.volumeUsd), feesUsd: +w.feesUsd.toFixed(2), trades: w.trades })),
};
fs.mkdirSync(new URL('../../data/sources/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../../data/sources/fomo-onchain.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, wallets: out.wallets.slice(0, 8) }, null, 1));
