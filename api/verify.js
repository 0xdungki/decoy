// GET /api/verify?tx=<signature>&wallet=<owner>  -> what Solana itself says about one swap:
// slot, block time, signers, fee, and the wallet's token balance changes. Lets a judge check a fill without trusting us.
import { rpc } from '../lib/solana.mjs';
export const config = { maxDuration: 20 };
const SIG = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x'), tx = u.searchParams.get('tx') || '', owner = u.searchParams.get('wallet') || '';
  if (!SIG.test(tx)) return res.status(400).json({ error: 'not a transaction signature' });
  try {
    const t = await rpc('getTransaction', [tx, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]);
    if (!t) return res.status(404).json({ error: 'transaction not found' });
    const keys = t.transaction.message.accountKeys.map(k => typeof k === 'string' ? { pubkey: k } : k);
    const signers = keys.filter(k => k.signer).map(k => k.pubkey);
    const pre = t.meta.preTokenBalances || [], post = t.meta.postTokenBalances || [];
    const delta = {};                                                 // sum every token account an owner holds for a mint
    const add = (b, sign) => { const k = b.owner + ':' + b.mint; (delta[k] ??= { owner: b.owner, mint: b.mint, change: 0 }).change += sign * Number(b.uiTokenAmount.uiAmountString || 0); };
    for (const b of post) add(b, 1);
    for (const b of pre) add(b, -1);
    const changes = Object.values(delta).filter(d => Math.abs(d.change) > 1e-9 && (!owner || d.owner === owner));
    const ix = t.transaction.message.instructions || [];
    const cuPrice = ix.find(i => i.programId === 'ComputeBudget111111111111111111111111111111' && i.parsed?.type === 'setComputeUnitPrice')?.parsed?.info?.microLamports ?? null;
    res.setHeader('cache-control', 'public, s-maxage=86400');
    res.status(200).json({ tx, slot: t.slot, blockTime: t.blockTime, signers, feeLamports: t.meta.fee, computeUnitPriceMicroLamports: cuPrice,
      ok: t.meta.err == null, tokenChanges: changes });
  } catch (e) { res.status(502).json({ error: String(e.message || e) }); }
}
