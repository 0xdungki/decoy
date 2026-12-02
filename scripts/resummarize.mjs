// Re-applies the current verdict rule and headline summary to saved study files (no API calls).
// node scripts/resummarize.mjs
import fs from 'node:fs';
import { verdictOf } from '../lib/engine.mjs';
import { summarize } from '../lib/summarize.mjs';
for (const f of ['study', 'study-gmgn', 'study-pumpfun', 'study-fomo']) {
  const u = new URL(`../web/data/${f}.json`, import.meta.url), j = JSON.parse(fs.readFileSync(u, 'utf8'));
  for (const r of j.rows) r.verdict = verdictOf(r.leaderRoi, r.followerRoi[2]);
  const old = j.summary, unmeasured = (j.unmeasured || []).map(x => ({ ...x, leaderRoi: null, followerRoi: {} }));
  const fresh = summarize([...j.rows, ...unmeasured.length ? unmeasured : Array(old.coverage.noClosedTrips).fill({ leaderRoi: null, followerRoi: {} })],
    { attempted: old.coverage.attempted, failed: old.coverage.failedAfterRetries });
  j.summary = { ...old, ...fresh, builtAt: old.builtAt };
  fs.writeFileSync(u, JSON.stringify(j, null, 1));
  const s = j.summary; console.log(f, s.wallets, 'win', s.winners, 'lost', s.winnersWhoseCopiersLost2s, JSON.stringify(s.verdicts), (s.medianLeaderRoi * 100).toFixed(1), (s.medianFollowerRoi[2] * 100).toFixed(1), (s.medianFollowerRoiAfterFees2s * 100).toFixed(1));
}
