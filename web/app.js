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
  LOSING: { latin: 'Anas perdita', img: 4, line: 'Loses money itself. Nothing to copy.', long: 'The wallet’s own closed trades in the window lost money, whatever a leaderboard says about its lifetime PnL.' },
};

// ---------- study (precomputed)
let study = null;
async function loadStudy() {
  try { study = await (await fetch('/data/study.json', { cache: 'no-cache' })).json(); } catch { return; }
  const s = study.summary, rows = study.rows;
  $('#bigfacts').innerHTML = `
    <div><p class="v">${s.winners}</p><p class="t">of ${s.wallets} top wallets closed their trades in profit.</p></div>
    <div><p class="v">${s.winnersWhoseCopiersLost2s}</p><p class="t">of those winners lost money for anyone copying them 2 seconds late.</p></div>
    <div><p class="v">${s.medianCapture2s == null ? '—' : Math.round(s.medianCapture2s * 100) + '%'}</p><p class="t">of the wallet’s return is what the median copier keeps. Before fees.</p></div>`;
  drawSlope(rows.filter(r => r.leaderRoi > 0 && r.followerRoi[2] != null));
  const tot = Object.values(s.verdicts).reduce((a, b) => a + b, 0);
  $('#plates').innerHTML = ['DECOY', 'LEAKY', 'COPYABLE', 'LOSING'].map((k, i) => `
    <article class="plate rv ${k.toLowerCase()}">
      <span class="no">PLATE ${'I II III IV'.split(' ')[i]}</span>
      <figure><button class="call-duck" data-sp="${k}" aria-label="Hear the ${k.toLowerCase()} call"><img src="/img/sp${SPECIES[k].img}.webp" alt=""></button></figure>
      <h3>${k}</h3><p class="lat">${SPECIES[k].latin}</p>
      <p>${SPECIES[k].long}</p>
      <p class="cnt">${s.verdicts[k]}<small>of ${tot} wallets in the study</small></p>
    </article>`).join('');
  renderBoard(study, '');
  watch();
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
  $('#tabSum').innerHTML = `${s.winners} of ${s.wallets} made money on their own trades. Copying them 2s late, <b>${s.winnersWhoseCopiersLost2s} of those ${s.winners}</b> lost money. Median copier keeps <b>${s.medianCapture2s == null ? '—' : Math.round(s.medianCapture2s * 100) + '%'}</b>.`;
  $('#blindSub').textContent = src
    ? `${s.note}. ${s.listed} listed, ${s.wallets} with closed round trips we could replay${s.listed - s.wallets ? ` (the other ${s.listed - s.wallets} only hold, or traded before our window)` : ''}. Built ${new Date(s.builtAt).toUTCString().slice(5, 22)} UTC. Click a row to open its plate.`
    : `${s.wallets} wallets that topped the realized-PnL lists of ${s.tokensScanned} busy Solana memecoins (pump.fun, PumpSwap, LaunchLab, Meteora, Bonk, Bags). Built ${new Date(s.builtAt).toUTCString().slice(5, 22)} UTC. Click a row to open its plate.`;
  $('#board thead th:nth-child(2)').textContent = src ? 'Known as' : 'Seen on';
  const more = rows.length > 15;
  $('#board tbody').innerHTML = rows.map((r, i) => `
    <tr data-w="${r.wallet}"${i >= 15 ? ' class="more"' : ''}>
      <td>${short(r.wallet)}</td><td>${src ? `<span class="who">${esc(r.name || '—')}</span>${r.tag ? `<span class="tag">${esc(r.tag)}</span>` : ''}` : r.seenOn.join(', ')}</td>
      <td class="n">${usd(r.realizedPnlUsd)}</td>
      <td class="n">${pct(r.leaderRoi)}</td>
      <td class="n ${r.followerRoi[2] < 0 ? 'neg' : ''}">${pct(r.followerRoi[2])}</td>
      <td class="n">${pct(r.followerRoi[5])}</td><td class="n">${pct(r.followerRoi[10])}</td>
      <td class="n">${r.capture2s == null ? '—' : pct(r.capture2s)}</td>
      <td><span class="sp ${r.verdict}">${r.verdict}</span></td>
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
  out += rows.map((r, i) => `<path class="ln ${r.followerRoi[2] < r.leaderRoi * 0.5 ? 'down' : ''}" data-i="${i}" d="M${xL} ${y(r.leaderRoi)} C ${xL + (xR - xL) * .4} ${y(r.leaderRoi)}, ${xL + (xR - xL) * .6} ${y(r.followerRoi[2])}, ${xR} ${y(r.followerRoi[2])}"/>`).join('');
  svg.innerHTML = out;
  svg.onmousemove = e => {
    const p = e.target.closest('.ln'); svg.querySelectorAll('.ln.on').forEach(n => n.classList.remove('on'));
    if (!p) return;
    p.classList.add('on'); p.parentNode.appendChild(p);
    const r = rows[p.dataset.i];
    $('#slopeHint').innerHTML = `<b>${short(r.wallet)}</b> made ${pct(r.leaderRoi)} on its closed trades. Copying it 2s late: <b>${pct(r.followerRoi[2])}</b>. <a href="?w=${r.wallet}" data-w="${r.wallet}">Open plate</a>`;
  };
}

// ---------- analyze one wallet
async function analyze(w) {
  const box = $('#result'); box.hidden = false;
  box.innerHTML = `<div class="inner loading"><img src="/img/duck-night.webp" alt="">Following ${short(w)} two seconds behind…</div>`;
  box.scrollIntoView({ behavior: 'smooth' });
  $('.call').disabled = true;
  history.replaceState(null, '', '?w=' + w);
  try {
    const r = await fetch('/api/analyze?wallet=' + encodeURIComponent(w), { cache: 'no-cache' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'failed');
    renderResult(d);
  } catch (e) {
    box.innerHTML = `<div class="inner"><p class="err">Couldn’t read that wallet: ${e.message}</p></div>`;
  } finally { $('.call').disabled = false; }
}

function renderResult(d) {
  const sp = SPECIES[d.verdict];
  const trips = d.trips.filter(t => t.follower[2]);
  const max = Math.max(1, ...trips.flatMap(t => [Math.abs(t.leader.roi), Math.abs(t.follower[2].roi)]));
  $('#result').innerHTML = `<div class="inner">
    <p class="who">${d.wallet} · ${d.sample.trades} trades · ${d.sample.from ? new Date(d.sample.from).toUTCString().slice(5, 16) : ''} → ${d.sample.to ? new Date(d.sample.to).toUTCString().slice(5, 16) : ''}</p>
    <p class="species">${sp ? d.verdict : 'NO READ'}</p>
    <p class="latin">${sp ? sp.latin + ' — ' + sp.line : d.sample.trades ? 'Not enough closed round trips in its last ' + d.sample.trades + ' swaps to measure a copy.' : 'No Solana swaps found for this wallet.'}</p>
    <div class="duel">
      <div><p class="lab">Them</p><p class="num">${pct(d.leaderRoi)}</p><p class="note">return on ${d.sample.trips} closed round trips, ${usd(d.sample.sizeUsd)} in size</p></div>
      <div class="you"><p class="lab">You, copying 2 seconds late</p><p class="num">${pct(d.followerRoi[2])}</p><p class="note">5s late ${pct(d.followerRoi[5])} · 10s late ${pct(d.followerRoi[10])}</p></div>
    </div>
    <div class="facts">
      <span>Lifetime realized PnL on CoinGecko: <b>${usd(d.headline.realizedPnlUsd)}</b></span>
      <span>Sells within 2 min of entry: <b>${pct(d.quickDumpShare)}</b></span>
      <span>Other buyers in the 20s after its entries: <b>${usd(d.crowdInflowUsd)}</b> · it sold <b>${usd(d.leaderSellUsd)}</b></span>
    </div>
    <div class="trips"><h3>Trade by trade</h3>
      ${trips.map(t => `<div class="trip">
        <span class="sym">${esc(t.symbol)}<br><span class="dim">${t.dex}</span></span>
        <svg class="bars" viewBox="0 0 200 22" preserveAspectRatio="none">${bar(t.leader.roi, max, 2)}${bar(t.follower[2].roi, max, 13)}</svg>
        <span class="n">${pct(t.leader.roi)}</span><span class="n y">${pct(t.follower[2].roi)}</span>
        <span class="links"><a href="${solscan(t.events[0].tx)}" target="_blank" rel="noopener">entry tx</a> · <a href="${solscan(t.events.at(-1).tx)}" target="_blank" rel="noopener">exit tx</a> · <a href="${solscan(t.follower[2].fills[0].fillTx)}" target="_blank" rel="noopener">your fill</a></span>
      </div>`).join('')}
      <p class="dim" style="margin-top:12px">Bars: top = them, bottom = you at +2s. ${esc(d.method)}</p>
    </div>
    <div class="actions">
      <button class="btn solid" id="card">Download share card</button>
      <a class="btn" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(`${short(d.wallet)} shows ${pct(d.leaderRoi)} on its trades. Copying it 2 seconds late: ${pct(d.followerRoi[2])}. Species: ${d.verdict}.`)}&url=${encodeURIComponent(location.origin + '/?w=' + d.wallet)}">Post on X</a>
    </div>
  </div>`;
  $('#card').onclick = () => shareCard(d);
}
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
document.querySelectorAll('.kicker-line,.bigfacts,.slope,.ghead,.bhead,.tabs,.method ol,.method h2').forEach(n => n.classList.add('rv'));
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
    $('#wallet').value = w; analyze(w);
  } catch { /* user closed the wallet popup */ }
});
$('#showall').addEventListener('click', () => { $('.tablewrap').classList.remove('clip'); $('#showall').hidden = true; });
$('#plates').addEventListener('pointerover', e => { if (e.target.closest('.call-duck')) warm(); });
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.src); });
loadStudy();
const q = new URLSearchParams(location.search).get('w');
if (q) { $('#wallet').value = q; analyze(q); }
