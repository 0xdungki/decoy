// Minimal Solana helpers with no dependencies: base58, a JSON-RPC call, and a one-instruction
// legacy transaction (an SPL Memo signed by the user) serialized for a Solana Action.
const ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58decode(s) {
  let n = 0n; for (const c of s) { const i = ALPHA.indexOf(c); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); }
  const out = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === '1') out.unshift(0); else break; }
  return Uint8Array.from(out);
}
export const RPC = () => process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
export async function rpc(method, params) {
  const r = await fetch(RPC(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message || JSON.stringify(j.error)); return j.result;
}
const MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const cu16 = n => { const o = []; do { let b = n & 0x7f; n >>= 7; if (n) b |= 0x80; o.push(b); } while (n); return o; };
// unsigned legacy tx: payer signs, memo program is the only other account
export async function memoTx(payer, text) {
  const { value } = await rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const data = [...new TextEncoder().encode(text)];
  const msg = [1, 0, 1, ...cu16(2), ...b58decode(payer), ...b58decode(MEMO), ...b58decode(value.blockhash),
    ...cu16(1), 1, ...cu16(1), 0, ...cu16(data.length), ...data];
  const tx = Uint8Array.from([...cu16(1), ...new Array(64).fill(0), ...msg]);
  return Buffer.from(tx).toString('base64');
}
