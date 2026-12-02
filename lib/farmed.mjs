// "Was I farmed?": the reverse of the copy study. For a wallet's own recent buys, who bought the same token in the
// same pool in the seconds just before it, how much more this wallet paid, and whether that earlier buyer sold soon after.
// It only reports the order of trades on-chain; it does not claim anyone intended to be copied.
import { QUOTES, RELAYERS, isAddress } from './engine.mjs';

const ts = s => Math.floor(Date.parse(s) / 1000);
const priceOf = (a, mint) => a.to_token_address === mint ? Number(a.price_to_in_usd) : Number(a.price_from_in_usd);
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

export const BEFORE = 10, AFTER = 60;   // seconds looked at before each buy, and after it for the earlier buyer's sell

export async function farmedReport(client, wallet, { pages = 3, maxBuys = 40, concurrency = 8 } = {}) {
  if (!isAddress(wallet)) throw new Error('not a Solana address');
  const trades = []; let cursor = '';
  for (let p = 0; p < pages; p++) {
    const d = await client.get(`/onchain/networks/solana/wallets/${wallet}/trades${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
    trades.push(...(d?.data || []).map(x => x.attributes));
    cursor = d?.meta?.next_cursor; if (!cursor) break;
  }
  const buys = trades.filter(a => QUOTES.has(a.from_token_address) && !QUOTES.has(a.to_token_address))
    .map(a => ({ mint: a.to_token_address, pool: a.pool_address, dex: a.pool_dex, t: ts(a.block_timestamp), at: a.block_timestamp,
      slot: a.block_number, p: priceOf(a, a.to_token_address), usd: Number(a.volume_in_usd), tx: a.tx_hash }))
    .filter(b => b.p > 0).slice(0, maxBuys);

  const rows = new Array(buys.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, buys.length) }, async () => {
    while (i < buys.length) {
      const k = i++, b = buys[k];
      const raw = []; let cur = '', complete = false, served = true;
      for (let pg = 0; pg < 8; pg++) {
        const d = await client.get(`/onchain/networks/solana/pools/${b.pool}/trades/range?from=${b.t - BEFORE}&to=${b.t + AFTER}${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`);
        if (d == null) { served = false; break; }                 // the API couldn't serve this pool/range
        const page = (d?.data || []).map(x => x.attributes); raw.push(...page);
        cur = d?.meta?.next_cursor; const oldest = page.length ? ts(page.at(-1).block_timestamp) : -Infinity;
        if (!cur || !page.length || oldest <= b.t - BEFORE) { complete = true; break; }
      }
      if (!served || !complete) { rows[k] = { ...b, ahead: null, tape: served ? 'truncated' : 'unavailable' }; continue; }
      const tape = raw.filter(a => !a.is_anomalous).map(a => ({ t: ts(a.block_timestamp), slot: a.block_number, from: a.tx_from_address,
        buy: a.to_token_address === b.mint, p: priceOf(a, b.mint), usd: Number(a.volume_in_usd), tx: a.tx_hash })).filter(x => x.p > 0);
      // earlier buyers: other wallets buying this token in the BEFORE seconds, strictly before this wallet's slot
      const ahead = tape.filter(x => x.buy && x.from !== wallet && !RELAYERS.has(x.from) && x.slot < b.slot && x.t >= b.t - BEFORE);
      if (!ahead.length) { rows[k] = { ...b, ahead: null, tape: 'ok' }; continue; }
      const first = ahead.reduce((a, x) => x.slot < a.slot ? x : a);
      const sold = tape.filter(x => !x.buy && x.from === first.from && x.slot > b.slot && x.t <= b.t + AFTER).sort((a, c) => a.slot - c.slot);
      rows[k] = { ...b, tape: 'ok', ahead: { wallet: first.from, slot: first.slot, t: first.t, p: first.p, tx: first.tx, buyersAhead: new Set(ahead.map(x => x.from)).size,
        premium: b.p / first.p - 1, slotsBehind: b.slot - first.slot, secondsBehind: b.t - first.t,
        soldUsd: sold.reduce((s, x) => s + x.usd, 0), sells: sold.map(x => ({ tx: x.tx, usd: x.usd })), soldWithinSec: sold.length ? sold[0].t - b.t : null, sellTx: sold[0]?.tx || null } };
    }
  }));

  const checked = rows.filter(r => r.tape === 'ok'), late = checked.filter(r => r.ahead);
  const byLeader = {};
  for (const r of late) { const k = r.ahead.wallet; (byLeader[k] ??= []).push(r); }
  const leaders = Object.entries(byLeader).map(([w, rs]) => ({ wallet: w, times: rs.length, medianPremium: med(rs.map(r => r.ahead.premium)),
    soldInto: rs.filter(r => r.ahead.soldUsd > 0).length,
    soldUsd: [...new Map(rs.flatMap(r => r.ahead.sells).map(x => [x.tx, x.usd])).values()].reduce((s, v) => s + v, 0),   // each sale once
    tokens: [...new Set(rs.map(r => r.mint))].length }))
    .sort((a, b) => b.times - a.times || b.soldUsd - a.soldUsd).slice(0, 8);
  return {
    wallet, analyzedAt: new Date().toISOString(), buysChecked: checked.length, buysTapeIncomplete: rows.length - checked.length,
    buysRightAfterSomeoneElse: late.length,
    medianPremium: med(late.map(r => r.ahead.premium)),
    medianSlotsBehind: med(late.map(r => r.ahead.slotsBehind)),
    soldIntoWithin60s: late.filter(r => r.ahead.soldUsd > 0).length,
    leaders,
    buys: rows,
    method: `For each of this wallet's last ${rows.length} buys, CoinGecko trades/range of the same pool from ${BEFORE} s before to ${AFTER} s after. "Bought just before you" = the earliest other wallet buying the same token in that pool in the ${BEFORE} s before, in an earlier slot. "Premium" = your price / theirs − 1. "Sold into you" = that wallet sold the token within ${AFTER} s after your buy. Order of trades only; not a claim about intent.`,
    apiCalls: client.calls,
  };
}
