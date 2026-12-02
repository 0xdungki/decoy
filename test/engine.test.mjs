// Engine tests on synthetic data: no network, no key. Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWallet, verdictOf } from '../lib/engine.mjs';
import { summarize, med } from '../lib/summarize.mjs';

const W = 'WaLLet1111111111111111111111111111111111111';   // the wallet under test (base58-looking)
const SOL = 'So11111111111111111111111111111111111111112';
const T0 = 1_800_000_000;
const iso = t => new Date(t * 1000).toISOString().replace('.000', '');
// a swap row shaped like CoinGecko's trade attributes. side: buy = SOL -> token
const swap = ({ from = W, mint, pool, t, slot, side, price, qty, tx }) => ({
  pool_address: pool, pool_dex: 'pump-fun', block_number: slot, block_timestamp: iso(t), tx_hash: tx, tx_from_address: from,
  from_token_address: side === 'buy' ? SOL : mint, to_token_address: side === 'buy' ? mint : SOL,
  from_token_amount: String(side === 'buy' ? price * qty / 100 : qty), to_token_amount: String(side === 'buy' ? qty : price * qty / 100),
  price_from_in_usd: String(side === 'buy' ? 100 : price), price_to_in_usd: String(side === 'buy' ? price : 100),
  volume_in_usd: String(price * qty), is_anomalous: false,
});
// a fake CoinGecko client: wallet trades, pnl, token info and pool tapes from in-memory arrays
function mockClient(walletTrades, tapes) {
  return { calls: 0, async get(path) {
    this.calls++;
    if (path.includes('/wallets/') && path.includes('/trades')) return { data: walletTrades.map(a => ({ attributes: a })), meta: {} };
    if (path.includes('/pnl')) return { data: { attributes: { total_realized_pnl_usd: '1', token_stats: [] } } };
    if (path.includes('/tokens/')) return { data: { attributes: { symbol: 'TEST', name: 'Test' } } };
    const m = /pools\/([^/]+)\/trades\/range\?from=(\d+)&to=(\d+)/.exec(path);
    if (m) { const [, pool, from, to] = m;
      const rows = (tapes[pool] || []).filter(a => { const t = Date.parse(a.block_timestamp) / 1000; return t >= +from && t <= +to; })
        .sort((a, b) => b.block_number - a.block_number);           // newest first, like the API
      return { data: rows.map(a => ({ attributes: a })), meta: {} };
    }
    return null;
  } };
}

test('a round trip: wallet return, the +2 s copy at the next same-side trade, and the copy\'s own cost basis', async () => {
  const P = 'Pool1', M = 'Mint1';
  const lb = swap({ mint: M, pool: P, t: T0, slot: 100, side: 'buy', price: 1.0, qty: 100, tx: 'L1' });
  const ls = swap({ mint: M, pool: P, t: T0 + 60, slot: 250, side: 'sell', price: 2.0, qty: 100, tx: 'L2' });
  const tape = [lb, ls,
    swap({ from: 'X', mint: M, pool: P, t: T0 + 1, slot: 102, side: 'buy', price: 1.1, qty: 5, tx: 'A' }),   // +1 s
    swap({ from: 'Y', mint: M, pool: P, t: T0 + 2, slot: 105, side: 'sell', price: 1.15, qty: 5, tx: 'B' }), // +2 s, wrong side
    swap({ from: 'Z', mint: M, pool: P, t: T0 + 3, slot: 108, side: 'buy', price: 1.25, qty: 5, tx: 'C' }),  // +3 s same side
    swap({ from: 'Q', mint: M, pool: P, t: T0 + 62, slot: 255, side: 'sell', price: 1.6, qty: 5, tx: 'D' }), // the copy's exit
  ];
  const r = await analyzeWallet(mockClient([ls, lb], { [P]: tape }), W, { pages: 1 });
  assert.equal(r.trips.length, 1);
  assert.ok(Math.abs(r.leaderRoi - 1.0) < 1e-9, 'wallet doubled');
  const f = r.trips[0].follower[2];
  assert.equal(f.fills[0].fillTx, 'C', 'the +2 s buy uses the next same-side trade, not the sell at +2 s');
  assert.equal(f.fills[0].slots, 8);
  assert.ok(Math.abs(r.followerRoi[2] - (1.6 / 1.25 - 1)) < 1e-9, 'copy return = its exit / its entry');
  assert.equal(r.verdict, 'LEAKY');
});

test('a rebuy after a full exit starts a new trip; an unsold position is not a closed trip', async () => {
  const P = 'Pool2', M = 'Mint2';
  const ev = [
    swap({ mint: M, pool: P, t: T0, slot: 10, side: 'buy', price: 1, qty: 100, tx: 'b1' }),
    swap({ mint: M, pool: P, t: T0 + 30, slot: 80, side: 'sell', price: 1.5, qty: 100, tx: 's1' }),
    swap({ mint: M, pool: P, t: T0 + 90, slot: 230, side: 'buy', price: 1.4, qty: 100, tx: 'b2' }),
    swap({ mint: M, pool: P, t: T0 + 120, slot: 300, side: 'sell', price: 1.2, qty: 1, tx: 's2' }),   // sells 1%: still open
  ];
  const r = await analyzeWallet(mockClient(ev.slice().reverse(), { [P]: ev }), W, { pages: 1 });
  assert.equal(r.sample.tripsSeen, 1, 'only the first, fully sold trip counts');
  assert.equal(r.sample.positionsStillOpen, 1);
});

test('a quiet pool falls back to the last price, and the fill says so', async () => {
  const P = 'Pool3', M = 'Mint3';
  const b = swap({ mint: M, pool: P, t: T0, slot: 10, side: 'buy', price: 1, qty: 10, tx: 'b' });
  const s = swap({ mint: M, pool: P, t: T0 + 100, slot: 300, side: 'sell', price: 3, qty: 10, tx: 's' });
  const r = await analyzeWallet(mockClient([s, b], { [P]: [b, s] }), W, { pages: 1 });
  const k = r.trips[0].follower[2].fills.map(x => x.kind);
  assert.deepEqual(k, ['last price in a quiet pool', 'last price in a quiet pool']);
  assert.equal(r.sameSideOnly2s, null, 'the same-side-only sensitivity drops it');
});

test('verdicts and the +1% edge', () => {
  assert.equal(verdictOf(0.30, -0.10), 'DECOY');
  assert.equal(verdictOf(0.30, 0.10), 'LEAKY');
  assert.equal(verdictOf(0.30, 0.20), 'COPYABLE');
  assert.equal(verdictOf(0.005, -0.5), 'LOSING');
});

test('median and the 3-trip headline gate', () => {
  assert.equal(med([4, 1, 3, 2]), 2.5);
  assert.equal(med([3, 1, 2]), 2);
  const row = (L, f, trips) => ({ leaderRoi: L, followerRoi: { 1: f, 2: f, 3: f, 5: f, 10: f }, followerRoiAfterFees: { 2: f - .02 }, trips, verdict: verdictOf(L, f) });
  const s = summarize([row(.5, -.1, 5), row(.5, .4, 5), row(.5, -.3, 1)], { attempted: 3 });
  assert.equal(s.wallets, 2, 'the 1-trip wallet is shown but not counted');
  assert.equal(s.winnersWhoseCopiersLost2s, 1);
});

test('was it farmed: two buys behind the same earlier buyer; its one sale is counted once; a pool the API refuses is left out', async () => {
  const { farmedReport } = await import('../lib/farmed.mjs');
  const P = 'PoolF', M = 'MintF', P2 = 'PoolX', M2 = 'MintX';
  const mine1 = swap({ mint: M, pool: P, t: T0 + 100, slot: 1000, side: 'buy', price: 1.10, qty: 10, tx: 'm1' });
  const mine2 = swap({ mint: M, pool: P, t: T0 + 105, slot: 1012, side: 'buy', price: 1.20, qty: 10, tx: 'm2' });
  const mine3 = swap({ mint: M2, pool: P2, t: T0 + 200, slot: 2000, side: 'buy', price: 1, qty: 10, tx: 'm3' });
  const earlyBuy = swap({ from: 'EARLY', mint: M, pool: P, t: T0 + 96, slot: 990, side: 'buy', price: 1.0, qty: 10, tx: 'e1' });
  const earlySell = swap({ from: 'EARLY', mint: M, pool: P, t: T0 + 110, slot: 1030, side: 'sell', price: 1.3, qty: 10, tx: 'e2' });
  const client = mockClient([mine3, mine2, mine1], { [P]: [earlyBuy, mine1, mine2, earlySell] });
  const get = client.get.bind(client);
  client.get = async path => path.includes(P2) ? null : get(path);   // the API can't serve PoolX
  const r = await farmedReport(client, W, { pages: 1 });
  assert.equal(r.buysChecked, 2, 'the refused pool is not counted as "nobody ahead"');
  assert.equal(r.buysTapeIncomplete, 1);
  assert.equal(r.buysRightAfterSomeoneElse, 2);
  const lead = r.leaders.find(l => l.wallet === 'EARLY');
  assert.equal(lead.times, 2);
  assert.equal(lead.soldInto, 2);
  assert.ok(Math.abs(lead.soldUsd - 13) < 1e-9, 'one $13 sale, counted once');
});
