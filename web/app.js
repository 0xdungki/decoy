import { quack, warm } from './quack.js';
// DECOY front end
const $ = s => document.querySelector(s);
const pct = (x, d) => { if (x == null) return '—'; const a = Math.abs(x * 100); d ??= a < 9.95 ? 1 : 0; const v = a.toFixed(d); return (+v === 0 ? '' : x > 0 ? '+' : '−') + v + '%'; };
const usd = x => x == null ? '—' : (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 });
const short = a => a.slice(0, 4) + '…' + a.slice(-4);
const solscan = tx => `https://solscan.io/tx/${tx}`;

const SPECIES = {
  DECOY: { latin: 'Anas illusoria', img: 1, line: 'Wins on paper. Everyone two seconds behind it loses.', long: 'Flawless on the leaderboard. Its own trades are profitable, yet a follower copying every buy and sell two seconds late ends up negative. It eats the move its copiers create.' },
  LEAKY: { latin: 'Anas perforata', img: 2, line: 'Profitable, but most of the edge leaks before you arrive.', long: 'Copiers still make money, but less than half of what the wallet makes. The edge lives in the first second.' },
  COPYABLE: { latin: 'Anas sincera', img: 3, line: 'What you see is roughly what you get.', long: 'A two-second copier keeps at least half of the wallet’s return. Rare. Still before fees.' },
  LOSING: { latin: 'Anas perdita', img: 4, line: 'No edge of its own. Nothing to copy.', long: 'The wallet’s own closed trades in the window made +1% or less, whatever a leaderboard says about its lifetime PnL.' },
};

// ---------- study (precomputed)
let study = null;
async function loadStudy() {
  try { study = await (await fetch('/data/study.json', { cache: 'no-cache' })).json(); } catch { return; }
  const s = study.summary, rows = study.rows;
  $('#bigfacts').innerHTML = `
    <div><p class="v">${s.winners}</p><p class="t">of ${s.wallets} top wallets closed their trades in profit (each with ${s.minTrips}+ closed round trips).</p></div>
    <div><p class="v">${s.winnersWhoseCopiersLost2s}</p><p class="t">of those winners lost money for anyone copying them 2 seconds late. ${s.winnersWhoseCopiersLost2sAfterFees} after a 1% copy fee.</p></div>
    <div><p class="v">${pct(s.medianFollowerRoi[2])}</p><p class="t">is what the median copier of a winning wallet makes (${pct(s.medianFollowerRoiAfterFees2s)} after fees). The wallet itself: ${pct(s.medianLeaderRoi)}.</p></div>`;
  drawSlope(rows.filter(r => r.leaderRoi > 0 && r.followerRoi[2] != null && r.confidence !== 'low'));
  const tot = Object.values(s.verdicts).reduce((a, b) => a + b, 0);
  $('#plates').innerHTML = ['DECOY', 'LEAKY', 'COPYABLE', 'LOSING'].map((k, i) => `
    <article class="plate rv ${k.toLowerCase()}">
      <span class="no">PLATE ${'I II III IV'.split(' ')[i]}</span>
      <figure><button class="call-duck" data-sp="${k}" aria-label="Hear the ${k.toLowerCase()} call"><img src="/img/sp${SPECIES[k].img}.webp" alt=""></button></figure>
      <h3>${k}</h3><p class="lat">${SPECIES[k].latin}</p>
      <p>${SPECIES[k].long}</p>
      <p class="cnt">${s.verdicts[k]}<small>of ${tot} wallets in the study (${s.minTrips}+ trips)</small></p>
    </article>`).join('');
  renderBoard(study, '');
  if (s.delayCurve?.length && s.byVenue?.length) { $('#more2').hidden = false; drawCurve(s.delayCurve); drawVenues(s.byVenue); }
  watch();
}

// the price of each second: x = how late, y = median return (the wallet itself at 0)
function drawCurve(c) {
  const svg = $('#curve'), W = 560, H = 300, pts = [{ d: 0, v: c[0].medianLeaderRoi, lab: 'the wallet' }, ...c.map(p => ({ d: p.d, v: p.medianFollowerRoi, lose: p.copiersLose, n: p.wallets }))];
  const vmax = Math.max(...pts.map(p => p.v)) * 1.15, vmin = Math.min(0, ...pts.map(p => p.v)) - .02;
  const ix = d => pts.findIndex(p => p.d === d), X = d => 40 + ix(d) / (pts.length - 1) * (W - 80), Y = v => 20 + (H - 60) * (1 - (v - vmin) / (vmax - vmin));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  let o = `<line class="zero" x1="30" x2="${W - 20}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  o += `<path class="cl" d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p.d) + ' ' + Y(p.v)).join('')}"/>`;
  o += pts.map((p, i) => `<circle class="${i ? 'cp' : 'wp'}" cx="${X(p.d)}" cy="${Y(p.v)}" r="${i ? 6 : 8}"/>
    <text class="cv ${i ? 'y' : ''}" x="${X(p.d)}" y="${Y(p.v) - 14}" text-anchor="middle">${pct(p.v)}</text>
    <text class="cx" x="${X(p.d)}" y="${H - 14}" text-anchor="middle">${i ? '+' + p.d + ' s' : 'wallet'}</text>`).join('');
  svg.innerHTML = o;
}
function drawVenues(v) {
  const names = { 'pump-fun': 'pump.fun curve', 'pumpswap': 'PumpSwap', 'meteora-dbc': 'Meteora DBC', 'meteora-damm-v2': 'Meteora DAMM v2', 'raydium-launchlab': 'Raydium LaunchLab', 'raydium': 'Raydium', 'raydium-clmm': 'Raydium CLMM', 'letsbonk-fun': 'LetsBonk', 'bags-fm': 'Bags', 'meteora': 'Meteora DLMM', 'orca': 'Orca' };
  $('#venues').innerHTML = v.filter(x => x.winningTrips >= 8).sort((a, b) => b.copyLosesOnWinning / b.winningTrips - a.copyLosesOnWinning / a.winningTrips).slice(0, 8).map(x => { const share = x.copyLosesOnWinning / x.winningTrips;
    return `<div class="vrow"><span class="vn">${names[x.dex] || x.dex}</span><span class="vbar"><i style="width:${(share * 100).toFixed(1)}%"></i></span><span class="vs">${Math.round(share * 100)}%</span><span class="vt">${x.copyLosesOnWinning} of ${x.winningTrips} winning trips · ${x.wallets} wallets · ${Math.round(x.walletWeightedLossRate * 100)}% per wallet</span></div>`; }).join('');
}

// ---------- the blind: one tab per wallet source
const boards = {};
async function showTab(src) {
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.src === src)));
  if (!src) return renderBoard(study, '');
  if (!(src in boards)) boards[src] = await fetch(`/data/study-${src}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  renderBoard(boards[src], src);
}
function renderBoard(data, src) {
  if (!data) {
    $('#tabSum').innerHTML = 'This list isn’t in yet.';
    $('#blindSub').textContent = ''; $('#board tbody').innerHTML = ''; return;
  }
  const s = data.summary, rows = data.rows;
  $('#tabSum').innerHTML = s.winners
    ? `${s.winners} of ${s.wallets} made money on their own trades. Copying them 2s late, <b>${s.winnersWhoseCopiersLost2s} of those ${s.winners}</b> lost money. The median copier makes <b>${pct(s.medianFollowerRoi[2])}</b> while the wallet makes <b>${pct(s.medianLeaderRoi)}</b>.`
    : `None of the ${s.wallets} made money on their own closed trades.`;
  const c = s.coverage || {};
  const cov = `Counted: wallets with ${s.minTrips}+ closed round trips (${c.counted}). Also analysed: ${c.fewerThanMinTrips} with fewer trips (shown, marked), ${c.noClosedTrips} with no closed, replayable round trips in their last 500 swaps${c.failedAfterRetries ? `, ${c.failedAfterRetries} failed on rate limits` : ''}.`;
  $('#blindSub').textContent = (src
    ? `${s.note}. ${s.listed} listed. `
    : `Wallets topping the realized-PnL lists of ${s.tokensScanned} busy Solana memecoins (pump.fun, PumpSwap, LaunchLab, Meteora, Bonk, Bags). `) + cov + ` Built ${new Date(s.builtAt).toUTCString().slice(5, 22)} UTC. Click a row to open its plate.`;
  $('#board thead th:nth-child(2)').textContent = src ? 'Known as' : 'Seen on';
  const more = rows.length > 15;
  $('#board tbody').innerHTML = rows.map((r, i) => `
    <tr data-w="${r.wallet}"${i >= 15 ? ' class="more"' : ''}>
      <td>${short(r.wallet)}</td><td>${src ? `<span class="who">${esc(r.name || '—')}</span>${r.tag ? `<span class="tag">${esc(r.tag)}</span>` : ''}` : r.seenOn.join(', ')}</td>
      <td class="n">${usd(r.realizedPnlUsd)}</td>
      <td class="n">${pct(r.leaderRoi)}</td>
      <td class="n ${r.followerRoi[2] < 0 ? 'neg' : ''}">${pct(r.followerRoi[2])}</td>
      <td class="n">${pct(r.followerRoi[5])}</td><td class="n">${pct(r.followerRoi[10])}</td>
      <td class="n">${r.gap2s == null ? '—' : pct(r.gap2s)}</td>
      <td><span class="sp ${r.verdict}">${r.verdict}</span>${r.confidence === 'low' ? `<span class="thinrow" title="fewer than 3 closed trips">${r.trips} trip${r.trips === 1 ? '' : 's'}</span>` : ''}</td>
    </tr>`).join('');
  const tw = $('.tablewrap'); tw.classList.toggle('clip', more);
  $('#showall').hidden = !more; $('#showall').textContent = `Show all ${rows.length} wallets`;
}

// slope chart: them (left) vs you +2s (right), symlog-ish scale so +500% and −20% both read
function drawSlope(rows) {
  const svg = $('#slope'); const W = svg.clientWidth || 1100, H = svg.clientHeight || 560;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const f = x => Math.sign(x) * Math.log10(1 + Math.abs(x) * 10);
  const vals = rows.flatMap(r => [r.leaderRoi, r.followerRoi[2]]);
  const lo = Math.min(-0.5, ...vals), hi = Math.max(1, ...vals);
  const y = x => 30 + (H - 60) * (1 - (f(x) - f(lo)) / (f(hi) - f(lo)));
  const xL = 90, xR = W - 90;
  const ticks = [-0.5, -0.2, 0, 0.5, 1, 3, 10].filter(t => t >= lo && t <= hi);
  let out = ticks.map(t => `<text x="${xL - 14}" y="${y(t) + 4}" text-anchor="end">${pct(t, 0)}</text><text x="${xR + 14}" y="${y(t) + 4}">${pct(t, 0)}</text>`).join('');
  out += `<line class="ax" x1="${xL}" x2="${xL}" y1="20" y2="${H - 20}"/><line class="ax" x1="${xR}" x2="${xR}" y1="20" y2="${H - 20}"/>`;
  out += `<line class="zero" x1="${xL}" x2="${xR}" y1="${y(0)}" y2="${y(0)}"/>`;
  out += rows.map((r, i) => `<path class="hit" data-i="${i}" d="M${xL} ${y(r.leaderRoi)} C ${xL + (xR - xL) * .4} ${y(r.leaderRoi)}, ${xL + (xR - xL) * .6} ${y(r.followerRoi[2])}, ${xR} ${y(r.followerRoi[2])}"/>`).join('');
  out += rows.map((r, i) => `<path class="ln ${r.followerRoi[2] < r.leaderRoi * 0.5 ? 'down' : ''}" data-i="${i}" d="M${xL} ${y(r.leaderRoi)} C ${xL + (xR - xL) * .4} ${y(r.leaderRoi)}, ${xL + (xR - xL) * .6} ${y(r.followerRoi[2])}, ${xR} ${y(r.followerRoi[2])}"/>`).join('');
  svg.innerHTML = out;
  svg.onmousemove = e => {
    const h = e.target.closest('.ln,.hit'); const p = h && svg.querySelector(`.ln[data-i="${h.dataset.i}"]`); svg.querySelectorAll('.ln.on').forEach(n => n.classList.remove('on'));
    if (!p) return;
    p.classList.add('on'); p.parentNode.appendChild(p);
    const r = rows[p.dataset.i];
    $('#slopeHint').innerHTML = `<b>${short(r.wallet)}</b> made ${pct(r.leaderRoi)} on its closed trades. Copying it 2s late: <b>${pct(r.followerRoi[2])}</b>. <a href="?w=${r.wallet}" data-w="${r.wallet}">Open plate</a>`;
  };
}

// ---------- analyze one wallet
async function analyze(w) {
  const box = $('#result'); box.hidden = false;
  box.innerHTML = `<div class="inner loading"><img src="/img/duck-night.webp" alt=""><div><p>Following ${short(w)} two seconds behind…</p><ol class="steps">
    <li>Reading its last 500 swaps from CoinGecko</li><li>Rebuilding its round trips, token by token</li>
    <li>Pulling each pool’s tape around every trade</li><li>Replaying the copy at +1, +2, +3, +5 and +10 s</li></ol></div></div>`;
  const steps = [...box.querySelectorAll('.steps li')]; let si = 0; steps[0].className = 'on';
  const stepTimer = setInterval(() => { if (si < steps.length - 1) { steps[si].className = 'done'; steps[++si].className = 'on'; } }, 2600);
  window.ScrollTrigger?.refresh();
  window.__lenis ? window.__lenis.scrollTo(box, { offset: -10 }) : box.scrollIntoView({ behavior: 'smooth' });
  $('.call').disabled = true;
  history.replaceState(null, '', '/w/' + w);
  try {
    const r = await fetch('/api/analyze?wallet=' + encodeURIComponent(w), { cache: 'no-cache' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'failed');
    clearInterval(stepTimer); renderResult(d);
  } catch (e) {
    clearInterval(stepTimer);
    box.innerHTML = `<div class="inner"><p class="err">Couldn’t read that wallet: ${e.message}</p></div>`;
  } finally { $('.call').disabled = false; }
}

const plain = x => x == null ? '—' : Math.round(x * 100) + '%';
const blink = w => `https://dial.to/?action=${encodeURIComponent('solana-action:' + location.origin + '/api/actions?w=' + w)}`;
function renderResult(d) {
  const sp = SPECIES[d.verdict];
  const trips = d.trips.filter(t => t.follower[2]);
  const max = Math.max(1, ...trips.flatMap(t => [Math.abs(t.leader.roi), Math.abs(t.follower[2].roi)]));
  const f2 = d.fills2s || {};
  $('#result').innerHTML = `<div class="inner">
    <p class="who">${d.wallet} · ${d.sample.trades} swaps · ${d.sample.from ? new Date(d.sample.from).toUTCString().slice(5, 16) : ''} → ${d.sample.to ? new Date(d.sample.to).toUTCString().slice(5, 16) : ''}${d.demo ? ' · <b>sample snapshot</b>' : ''}</p>
    <p class="species">${sp ? d.verdict : 'NO READ'}</p>
    ${sp && d.confidence === 'low' ? `<p class="thin">Thin read: ${d.sample.trips} closed round trip${d.sample.trips === 1 ? '' : 's'}. A hint, not a verdict.</p>` : ''}
    <p class="latin">${sp ? sp.latin + ' — ' + sp.line : d.sample.trades ? 'Not enough closed round trips in its last ' + d.sample.trades + ' swaps to measure a copy.' : 'No Solana swaps found for this wallet.'}</p>
    <div class="duel">
      <div><p class="lab">Them</p><p class="num">${pct(d.leaderRoi)}</p><p class="note">on ${d.sample.trips} closed round trips, ${usd(d.sample.sizeUsd)} in size</p></div>
      <div class="you"><p class="lab">You, copying 2 seconds late</p><p class="num">${pct(d.followerRoi[2])}</p><p class="note">${pct(d.followerRoiAfterFees?.[2])} after a 1% copy fee · 5s late ${pct(d.followerRoi[5])} · 10s late ${pct(d.followerRoi[10])}</p></div>
    </div>
    <div class="facts">
      <span>Lifetime realized PnL on CoinGecko: <b>${usd(d.headline.realizedPnlUsd)}</b></span>
      <span>Sells within 2 min of entry: <b>${plain(d.quickDumpShare)}</b></span>
      <span>Other buyers in the 20s after its entries: <b>${usd(d.crowdInflowUsd)}</b> · it sold <b>${usd(d.leaderSellUsd)}</b></span>
      ${d.sample.positionsStillOpen ? `<span>Not counted: <b>${d.sample.positionsStillOpen}</b> position${d.sample.positionsStillOpen === 1 ? '' : 's'} still open or only partly sold</span>` : ''}
      ${f2.n ? `<span>Your fills landed a median <b>${f2.medianSlots} slots</b> after the wallet · ${f2.sameSide} of ${f2.n} at the next same-side trade${f2.quiet ? `, ${f2.quiet} at the pool's last price (quiet pool)` : ''}</span>` : ''}
    </div>
    <div class="trips"><h3>Trade by trade</h3>
      ${trips.map((t, k) => `<div class="trip">
        <span class="sym">${esc(t.symbol)}<br><span class="dim">${t.dex}</span></span>
        <svg class="bars" viewBox="0 0 200 22" preserveAspectRatio="none">${bar(t.leader.roi, max, 2)}${bar(t.follower[2].roi, max, 13)}</svg>
        <span class="n">${pct(t.leader.roi)}</span><span class="n y">${pct(t.follower[2].roi)}</span>
        <button class="open" data-k="${k}" aria-expanded="false">${t.events.length} fills ↓</button>
      </div>
      <div class="fills" id="fills-${k}" hidden>
        ${t.follower[2].fills.map((f, j) => `<div class="fill">
          <span class="side ${f.side}">${f.side}</span>
          <a href="${solscan(f.leaderTx)}" target="_blank" rel="noopener">wallet · slot ${f.leaderSlot ?? '—'}</a>
          ${f.kind.startsWith('last') ? `<span class="arrow quiet">→ no swap from +2 s to +7 s: price unchanged since →</span>
          <a href="${solscan(f.fillTx)}" target="_blank" rel="noopener">the pool's last trade</a>` : `<span class="arrow">→ +${f.lag}s · ${f.slots ?? '?'} slots →</span>
          <a href="${solscan(f.fillTx)}" target="_blank" rel="noopener">your fill · ${f.kind}</a>`}
          <span class="px">${fmtP(f.leaderP)} → ${fmtP(f.fillP)}</span>
          <button class="verify" data-a="${f.leaderTx}" data-b="${f.fillTx}">Check on Solana</button>
          <span class="vout"></span>
        </div>`).join('')}
      </div>`).join('')}
      <p class="dim" style="margin-top:12px">Bars: top = them, bottom = you at +2s. ${esc(d.method)}</p>
      <p class="attr">On-chain data powered by <a href="https://www.coingecko.com/en/api?utm_source=decoy&utm_medium=referral" target="_blank" rel="noopener">CoinGecko API</a> (GeckoTerminal)</p>
    </div>
    <div class="actions">
      <button class="btn solid" id="card">Download share card</button>
      <a class="btn" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(`${short(d.wallet)} made ${pct(d.leaderRoi)} on ${d.sample.trips} trades. Copying it 2 seconds late: ${pct(d.followerRoi[2])}. Species: ${d.verdict}${d.confidence === 'low' ? ' (thin read)' : ''}.`)}&url=${encodeURIComponent(location.origin + '/w/' + d.wallet)}">Post on X</a>
      <a class="btn" target="_blank" rel="noopener" href="${blink(d.wallet)}">Stamp it on Solana (Blink)</a>
      <button class="btn" id="farmBtn">Was this wallet farmed?</button>
    </div>
    <div class="farmed" id="farmed" hidden></div>
  </div>`;
  $('#farmBtn').onclick = () => farmed(d.wallet);
  if (autoFarm === d.wallet) farmed(d.wallet);
  $('#card').onclick = () => shareCard(d);
  requestAnimationFrame(() => window.ScrollTrigger?.refresh());
  $('#result').onclick = async e => {
    const o = e.target.closest('.open');
    if (o) { const box = $('#fills-' + o.dataset.k); box.hidden = !box.hidden; o.setAttribute('aria-expanded', String(!box.hidden)); return; }
    const v = e.target.closest('.verify'); if (!v) return;
    e.stopPropagation(); v.disabled = true; v.textContent = 'Asking Solana…';
    const out = v.nextElementSibling;
    try {
      const [a, b] = await Promise.all([v.dataset.a, v.dataset.b].map(tx => fetch('/api/verify?tx=' + tx).then(r => r.json())));
      if (a.error || b.error) throw new Error(a.error || b.error);
      const net = (x, w) => (x.tokenChanges || []).filter(c => c.owner === w).sort((p, q) => Math.abs(q.change) - Math.abs(p.change))[0];
      const na = net(a, a.signers[0]), nb = net(b, b.signers[0]);
      out.innerHTML = `slot ${a.slot} → ${b.slot} (<b>${b.slot - a.slot >= 0 ? '+' : ''}${b.slot - a.slot} slots</b>) · signed by ${short(a.signers[0])} → ${short(b.signers[0])}` +
        `${na ? ` · wallet ${na.change > 0 ? '+' : ''}${Math.round(na.change).toLocaleString('en-US')} of ${short(na.mint)}` : ''}${nb ? ` · reference ${nb.change > 0 ? '+' : ''}${Math.round(nb.change).toLocaleString('en-US')} of ${short(nb.mint)}` : ''}` +
        ` · fees ${a.feeLamports} + ${b.feeLamports} lamports · both ${a.ok && b.ok ? 'succeeded' : 'checked'}`;
      v.textContent = 'Checked on Solana ✓';
    } catch (err) { out.textContent = 'RPC said: ' + err.message; v.disabled = false; v.textContent = 'Check on Solana'; }
  };
}
// ---------- was I farmed? who bought just before this wallet's own buys
let autoFarm = null;
async function farmed(w) {
  const box = $('#farmed'); box.hidden = false; $('#farmBtn').disabled = true;
  box.innerHTML = `<p class="dim">Reading the seconds before each of its buys…</p>`;
  try {
    const r = await fetch('/api/farmed?wallet=' + w).then(x => x.json());
    if (r.error) throw new Error(r.error);
    const n = r.buysRightAfterSomeoneElse;
    box.innerHTML = `<h3>Was it farmed?</h3>
      <p class="fhead">Of its last <b>${r.buysChecked}</b> buys with a complete pool tape${r.buysTapeIncomplete ? ` (${r.buysTapeIncomplete} more had none and are left out)` : ''}, <b>${n}</b> came within 10 s after another wallet bought the same token in the same pool${n ? `, a median <b>${pct(r.medianPremium)}</b> higher and <b>${Math.round(r.medianSlotsBehind)}</b> slots later. <b>${r.soldIntoWithin60s}</b> times that earlier buyer sold within 60 s of this wallet’s buy` : ''}.</p>
      ${r.leaders.length ? `<table class="ftab"><thead><tr><th>Bought just before it</th><th class="n">Times</th><th class="n">It paid more</th><th class="n">Sold into it</th><th class="n">Their sells</th></tr></thead><tbody>
      ${r.leaders.map(l => `<tr><td><a href="?w=${l.wallet}" data-w="${l.wallet}">${short(l.wallet)}</a></td><td class="n">${l.times}</td><td class="n ${l.medianPremium > 0 ? 'neg' : ''}">${pct(l.medianPremium)}</td><td class="n">${l.soldInto}</td><td class="n">${usd(l.soldUsd)}</td></tr>`).join('')}
      </tbody></table>` : ''}
      <p class="dim">${esc(r.method)}</p><p class="attr">On-chain data powered by <a href="https://www.coingecko.com/en/api?utm_source=decoy&utm_medium=referral" target="_blank" rel="noopener">CoinGecko API</a> (GeckoTerminal)</p>`;
  } catch (e) { box.innerHTML = `<p class="err">Couldn’t read it: ${esc(e.message)}</p>`; $('#farmBtn').disabled = false; }
}
const fmtP = p => p >= 1 ? '$' + p.toFixed(2) : '$' + p.toPrecision(3);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function bar(v, max, y) {
  const lg = x => Math.log10(1 + Math.abs(x) * 10);
  const w = Math.min(100, lg(v) / lg(max) * 100);
  return `<rect x="${v >= 0 ? 100 : 100 - w}" y="${y}" width="${Math.max(1, w)}" height="8" fill="${y > 10 ? '#ff5c14' : '#e8e4da'}" opacity="${v >= 0 ? 1 : .55}"/><line x1="100" x2="100" y1="0" y2="22" stroke="rgba(232,228,218,.4)" stroke-width=".6"/>`;
}

// ---------- share card (1200x675 PNG)
async function shareCard(d) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 675;
  const x = c.getContext('2d');
  await document.fonts.load('900 100px Archivo');
  const bg = new Image(); bg.src = '/img/marsh.jpg'; await bg.decode();
  x.drawImage(bg, 0, 0, 1200, 675); x.fillStyle = 'rgba(8,14,17,.72)'; x.fillRect(0, 0, 1200, 675);
  const img = new Image(); img.src = '/img/duck-night.webp'; await img.decode();
  x.drawImage(img, 640, 330, 500, 500 * img.height / img.width);
  x.fillStyle = '#e8e4da';
  x.font = '900 150px Archivo'; x.fillText(d.verdict, 56, 180);
  if (d.confidence === 'low') { x.font = '700 26px Archivo'; x.fillText(`thin read: ${d.sample.trips} closed trip${d.sample.trips === 1 ? '' : 's'}`, 60, 276); }
  x.font = '600 30px Archivo'; x.fillText(short(d.wallet) + ' on Solana', 60, 236);
  x.font = '700 34px Archivo'; x.fillText('Them', 60, 330); x.fillText('You, 2s late', 60, 470);
  x.font = '900 110px Archivo'; x.fillText(pct(d.leaderRoi), 56, 430); x.fillStyle = '#ff5c14'; x.fillText(pct(d.followerRoi[2]), 56, 570); x.fillStyle = '#9fb0b4';
  x.font = '600 24px Archivo'; x.fillText('decoy · data by CoinGecko · before fees', 60, 640);
  const a = document.createElement('a'); a.download = `decoy-${d.wallet.slice(0, 6)}.png`; a.href = c.toDataURL('image/png'); a.click();
}

// ---------- chrome: solid bar after the hero, reveal on scroll
const topbar = $('.bar');
addEventListener('scroll', () => topbar.classList.toggle('solid', scrollY > innerHeight * .8), { passive: true });
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
const watch = () => document.querySelectorAll('.rv:not(.in)').forEach(n => io.observe(n));
document.querySelectorAll('.kicker-line,.bigfacts,.slope,.ghead,.bhead').forEach(n => n.classList.add('rv'));
watch();

// ---------- wiring
$('#ask').addEventListener('submit', e => { e.preventDefault(); const w = $('#wallet').value.trim(); if (w) analyze(w); });
document.addEventListener('click', e => {
  const cd = e.target.closest('.call-duck');
  if (cd) { quack(cd.dataset.sp); cd.classList.remove('hop'); void cd.offsetWidth; cd.classList.add('hop'); return; }
  const a = e.target.closest('[data-w]'); if (!a) return;
  e.preventDefault(); $('#wallet').value = a.dataset.w; analyze(a.dataset.w);
});
// connect a Solana wallet (Phantom, Solflare, Backpack all inject a provider) and read its own copy score
$('#connect').addEventListener('click', async e => {
  e.preventDefault();
  const p = window.phantom?.solana || window.solflare || window.backpack || window.solana;
  if (!p) { window.open('https://phantom.app/', '_blank', 'noopener'); return; }
  try {
    const r = await p.connect();
    const w = (r?.publicKey || p.publicKey).toString();
    $('#wallet').value = w; autoFarm = w; analyze(w);
  } catch { /* user closed the wallet popup */ }
});
$('#showall').addEventListener('click', () => { $('.tablewrap').classList.remove('clip'); $('#showall').hidden = true; });
$('#plates').addEventListener('pointerover', e => { if (e.target.closest('.call-duck')) warm(); });
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.src); });
loadStudy();
const q = new URLSearchParams(location.search).get('w') || (location.pathname.match(/^\/w\/([1-9A-HJ-NP-Za-km-z]{32,44})/) || [])[1];
if (q) { $('#wallet').value = q; analyze(q); }
