// Study rows and headline numbers, shared by build-study.mjs and build-source.mjs.
// Headline numbers only count wallets with at least MIN_TRIPS comparable round trips.
import { MIN_TRIPS, EDGE, DELAYS } from './engine.mjs';

export const med = a => {
  const s = a.filter(x => x != null && Number.isFinite(x)).sort((x, y) => x - y), n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;
};

export const toRow = (r, extra = {}) => ({
  wallet: r.wallet, ...extra, verdict: r.verdict, confidence: r.confidence,
  realizedPnlUsd: r.headline.realizedPnlUsd, leaderRoi: r.leaderRoi, followerRoi: r.followerRoi,
  followerRoiAfterFees: r.followerRoiAfterFees, gap2s: r.gap2s, capture2s: r.capture2s,
  quickDumpShare: r.quickDumpShare, trips: r.sample.trips, sizeUsd: r.sample.sizeUsd,
  tripsBusyExcluded: r.sample.tripsBusyExcluded, positionsStillOpen: r.sample.positionsStillOpen,
  fills2s: r.fills2s, sameSideOnly2s: r.sameSideOnly2s, leaderRoiByDelay: r.leaderRoiByDelay,
  // per comparable trip: venue and returns, for the venue breakdown
  tripsBrief: (r.trips || []).filter(t => t.follower[2]).map(t => ({ dex: t.dex, sizeUsd: t.sellUsd, L: t.leader.roi,
    f: Object.fromEntries(DELAYS.map(d => [d, t.follower[d]?.roi ?? null])) })), crowdInflowUsd: r.crowdInflowUsd, leaderSellUsd: r.leaderSellUsd, from: r.sample.from, to: r.sample.to,
});

export function summarize(all, { attempted, failed = 0 } = {}) {
  const measured = all.filter(r => r.leaderRoi != null && r.followerRoi?.[2] != null);
  const conf = measured.filter(r => r.trips >= MIN_TRIPS);
  const winners = conf.filter(r => r.leaderRoi > EDGE);
  const count = v => conf.filter(r => r.verdict === v).length;
  const fills = conf.reduce((a, r) => ({ n: a.n + (r.fills2s?.n || 0), same: a.same + (r.fills2s?.sameSide || 0), quiet: a.quiet + (r.fills2s?.quiet || 0) }), { n: 0, same: 0, quiet: 0 });
  return {
    builtAt: new Date().toISOString(), minTrips: MIN_TRIPS,
    coverage: { attempted, failedAfterRetries: failed, noClosedTrips: all.length - measured.length, fewerThanMinTrips: measured.length - conf.length, counted: conf.length },
    wallets: conf.length,
    verdicts: { DECOY: count('DECOY'), LEAKY: count('LEAKY'), COPYABLE: count('COPYABLE'), LOSING: count('LOSING') },
    winners: winners.length,
    winnersWhoseCopiersLost2s: winners.filter(r => r.followerRoi[2] < 0).length,
    winnersWhoseCopiersLost2sAfterFees: winners.filter(r => r.followerRoiAfterFees?.[2] < 0).length,
    medianLeaderRoi: med(winners.map(r => r.leaderRoi)),
    medianFollowerRoi: Object.fromEntries(DELAYS.map(d => [d, med(winners.map(r => r.followerRoi[d]))])),
    // the price of each second: same winners, the wallet vs the copy at each delay (like-for-like trips per delay)
    delayCurve: DELAYS.map(d => { const w = winners.filter(r => r.followerRoi[d] != null);
      return { d, wallets: w.length, medianLeaderRoi: med(w.map(r => r.leaderRoiByDelay?.[d] ?? r.leaderRoi)), medianFollowerRoi: med(w.map(r => r.followerRoi[d])),
        copiersLose: w.filter(r => r.followerRoi[d] < 0).length }; }),
    // by venue, per trip: how often a winning trip turns into a losing copy at +2 s
    byVenue: (() => { const m = {};
      for (const r of conf) for (const t of r.tripsBrief || []) { const k = t.dex || 'other'; (m[k] ??= []).push({ ...t, w: r.wallet }); }
      return Object.entries(m).map(([dex, ts]) => { const win = ts.filter(t => t.L > EDGE);
        // per wallet too, so one busy wallet can't carry a venue
        const per = {}; for (const t of win) (per[t.w] ??= []).push(t.f[2] < 0 ? 1 : 0);
        const rates = Object.values(per).map(a => a.reduce((x, y) => x + y, 0) / a.length);
        return { dex, trips: ts.length, winningTrips: win.length, copyLosesOnWinning: win.filter(t => t.f[2] < 0).length,
          wallets: Object.keys(per).length, walletWeightedLossRate: rates.length ? rates.reduce((x, y) => x + y, 0) / rates.length : null,
          medianLeaderRoi: med(ts.map(t => t.L)), medianFollowerRoi2s: med(ts.map(t => t.f[2])) }; })
        .filter(v => v.trips >= 20).sort((a, b) => b.trips - a.trips); })(),
    medianFollowerRoiAfterFees2s: med(winners.map(r => r.followerRoiAfterFees?.[2])),
    medianGap2s: med(winners.map(r => r.gap2s)),
    medianCapture2s: med(winners.map(r => r.capture2s)),
    // sensitivity: the +2s copy priced only off same-side trades (trips without one drop out)
    sameSideOnly: (() => { const ss = conf.filter(r => r.sameSideOnly2s && r.sameSideOnly2s.trips >= MIN_TRIPS && r.sameSideOnly2s.leaderRoi > EDGE);
      return { winners: ss.length, winnersWhoseCopiersLost2s: ss.filter(r => r.sameSideOnly2s.followerRoi < 0).length,
        medianLeaderRoi: med(ss.map(r => r.sameSideOnly2s.leaderRoi)), medianFollowerRoi2s: med(ss.map(r => r.sameSideOnly2s.followerRoi)) }; })(),
    fills2s: { total: fills.n, sameSideShare: fills.n ? fills.same / fills.n : null, quietPoolShare: fills.n ? fills.quiet / fills.n : null },
    allMeasured: { wallets: measured.length, winners: measured.filter(r => r.leaderRoi > EDGE).length,
      winnersWhoseCopiersLost2s: measured.filter(r => r.leaderRoi > EDGE && r.followerRoi[2] < 0).length },
  };
}
