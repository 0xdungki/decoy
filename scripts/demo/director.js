// Demo overlay layer, injected into the live site while recording. Text is part of the page's own design
// language (Archivo condensed, bone on night, blaze for "the copy"): editorial slabs, hand-drawn rings,
// field-note callouts tied to real elements, and verdict stamps.
(() => {
  const css = `
  #dir{position:fixed;inset:0;z-index:9999;pointer-events:none;font-family:Archivo,sans-serif;color:#e8e4da}
  #dir .veil{position:absolute;inset:0;background:radial-gradient(120% 90% at 30% 50%,rgba(8,13,16,.9),rgba(8,13,16,.55));opacity:0;transition:opacity .7s}
  #dir .veil.on{opacity:1}
  .slab{position:absolute;left:7vw;top:50%;transform:translateY(-50%);max-width:80vw}
  .slab .ln{display:block;overflow:hidden;font-weight:900;font-variation-settings:"wdth" 62;font-size:var(--fs,118px);line-height:.92;letter-spacing:-.005em;padding:.04em 0}
  .slab .ln>span{display:inline-block;transform:translateY(105%);transition:transform .9s cubic-bezier(.2,.85,.2,1)}
  .slab.on .ln>span{transform:none}
  .slab .ln.sm{font-size:calc(var(--fs,118px)*.32);font-weight:700;font-variation-settings:"wdth" 100;letter-spacing:0;color:#c9d2d1;line-height:1.25;margin-top:.5em}
  .slab em{font-style:italic;color:#ff5c14;font-variation-settings:"wdth" 75}
  .slab .no{position:absolute;left:-4.2vw;top:.35em;font-weight:900;font-variation-settings:"wdth" 62;font-size:28px;color:#ff5c14;opacity:0;transition:opacity .6s .3s}
  .slab.on .no{opacity:1}
  .slab.out .ln>span{transform:translateY(-105%);transition-duration:.6s}
  .slab.out .no{opacity:0}
  svg.ring{position:absolute;overflow:visible}
  svg.ring path{fill:none;stroke:#ff5c14;stroke-width:4;stroke-linecap:round;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);transition:stroke-dashoffset .9s cubic-bezier(.6,.1,.3,1)}
  svg.ring.on path{stroke-dashoffset:0}
  .note{position:absolute;font-size:24px;font-weight:600;line-height:1.22;max-width:420px;opacity:0;background:#0b1216;padding:16px 22px 18px;border-left:4px solid #ff5c14;box-shadow:0 18px 50px rgba(0,0,0,.55);color:#c9d2d1;transform:translateY(8px);transition:opacity .5s .55s,transform .5s .55s}
  .note b{display:block;font-weight:900;margin-top:-2px;font-variation-settings:"wdth" 62;font-size:46px;line-height:.95;color:#ff5c14;letter-spacing:.01em;margin-bottom:6px}
  .note.bone b{color:#e8e4da}
  .note.on{opacity:1;transform:none}
  svg.lead{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  svg.lead path{fill:none;stroke:#e8e4da;stroke-width:1.6;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);transition:stroke-dashoffset .6s .3s ease-out}
  svg.lead circle{fill:#ff5c14;opacity:0;transition:opacity .2s .9s}
  svg.lead.on path{stroke-dashoffset:0} svg.lead.on circle{opacity:1}
  .stamp{position:absolute;padding:14px 26px 10px;border:6px solid #ff5c14;color:#ff5c14;font-weight:900;font-variation-settings:"wdth" 62;font-size:96px;line-height:.9;letter-spacing:.03em;transform:rotate(-8deg) scale(2.2);opacity:0;transition:transform .35s cubic-bezier(.3,1.6,.5,1),opacity .2s;background:rgba(11,18,22,.55);mix-blend-mode:normal}
  .stamp small{display:block;font-size:22px;font-weight:700;font-variation-settings:"wdth" 100;letter-spacing:.02em;margin-top:6px}
  .stamp.on{opacity:1;transform:rotate(-8deg) scale(1)}
  .chips{position:absolute;left:7vw;bottom:12vh;display:flex;flex-direction:column;gap:12px}
  .chip{font:600 26px/1.2 ui-monospace,Consolas,monospace;color:#e8e4da;opacity:0;transform:translateX(-30px);transition:opacity .5s,transform .5s cubic-bezier(.2,.85,.2,1)}
  .chip i{font-style:normal;color:#ff5c14}
  .chip span{font:600 20px Archivo;color:#9fb0b4;margin-left:16px}
  .chips.on .chip{opacity:1;transform:none}
  .cursor{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2.5px solid #ff5c14;background:rgba(255,92,20,.18);transition:left .55s cubic-bezier(.4,.1,.2,1),top .55s cubic-bezier(.4,.1,.2,1),transform .12s;z-index:5}
  .cursor.down{transform:scale(.7)}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'dir'; root.innerHTML = '<div class="veil"></div><div class="cursor" style="left:50vw;top:60vh"></div>'; document.body.appendChild(root);
  const veil = root.querySelector('.veil'), cur = root.querySelector('.cursor');
  const later = (ms, f) => setTimeout(f, ms);
  const box = sel => (typeof sel === 'string' ? document.querySelector(sel) : sel).getBoundingClientRect();
  const parts = [];

  // a hand-drawn ellipse around an element: wobbly, overshooting, like a marker on a printout
  function ring(sel, { pad = 18, color } = {}) {
    const r = box(sel), cx = r.left + r.width / 2, cy = r.top + r.height / 2, rx = r.width / 2 + pad, ry = r.height / 2 + pad * .8;
    let d = ''; const n = 64;
    for (let i = 0; i <= n * 1.12; i++) {
      const a = -Math.PI * .7 + (i / n) * Math.PI * 2, k = 1 + .035 * Math.sin(i * .9) + (i > n ? .06 : 0);
      d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rx * k).toFixed(1) + ' ' + (cy + Math.sin(a) * ry * k).toFixed(1);
    }
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ring');
    s.style.cssText = 'left:0;top:0;width:100%;height:100%;position:absolute';
    s.innerHTML = `<path d="${d}" style="--len:${Math.ceil(2 * Math.PI * Math.max(rx, ry) * 1.3)}${color ? ';stroke:' + color : ''}"/>`;
    root.appendChild(s); parts.push(s); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('on')));
    return s;
  }
  // a field note: a leader line from the element to a two-level label
  function note(sel, head, body, { at, side = 'right', bone = false, w = 420 } = {}) {
    const r = box(sel);
    const lx = at[0] * innerWidth, ly = at[1] * innerHeight;
    const ax = lx > r.right ? r.right + 8 : lx < r.left ? r.left - 8 : r.left + r.width / 2;
    const ay = ly > r.bottom ? r.bottom + 6 : ly < r.top ? r.top - 6 : r.top + r.height / 2;
    const el = document.createElement('div'); el.className = 'note' + (bone ? ' bone' : ''); el.style.maxWidth = w + 'px';
    el.innerHTML = (head ? `<b>${head}</b>` : '') + (body || '');
    el.style.left = lx + 'px'; el.style.top = ly + 'px';
    root.appendChild(el); parts.push(el);
    const nb = el.getBoundingClientRect();
    const tx = Math.max(nb.left, Math.min(ax, nb.right)), ty = ay < nb.top ? nb.top : ay > nb.bottom ? nb.bottom : nb.top + 30;
    const ex = (ax >= nb.left && ax <= nb.right) ? ax : (ax < nb.left ? nb.left : nb.right);
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'lead');
    const len = Math.hypot(ex - ax, ty - ay) + 10;
    s.innerHTML = `<path d="M${ax} ${ay} L${ex} ${ty}" style="--len:${len}"/><circle cx="${ax}" cy="${ay}" r="5"/>`;
    root.insertBefore(s, el); parts.push(s);
    requestAnimationFrame(() => requestAnimationFrame(() => { s.classList.add('on'); el.classList.add('on'); }));
  }
  // an editorial slab: lines wipe up out of a mask, key words in blaze
  function slab(lines, { fs = 118, no = '', veilOn = true, top = '50%', left = '7vw' } = {}) {
    if (veilOn) veil.classList.add('on');
    const el = document.createElement('div'); el.className = 'slab'; el.style.setProperty('--fs', fs + 'px'); el.style.top = top; el.style.left = left;
    el.innerHTML = (no ? `<span class="no">${no}</span>` : '') + lines.map((l, i) => {
      const sm = l.startsWith('~'); return `<span class="ln${sm ? ' sm' : ''}"><span style="transition-delay:${i * 130}ms">${sm ? l.slice(1) : l}</span></span>`;
    }).join('');
    root.appendChild(el); parts.push(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    return el;
  }
  function stamp(text, small, { x = '58vw', y = '38vh' } = {}) {
    const el = document.createElement('div'); el.className = 'stamp'; el.style.left = x; el.style.top = y;
    el.innerHTML = text + (small ? `<small>${small}</small>` : ''); root.appendChild(el); parts.push(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }
  function chips(items) {
    const el = document.createElement('div'); el.className = 'chips';
    el.innerHTML = items.map((c, i) => `<div class="chip" style="transition-delay:${i * 160}ms">${c}</div>`).join('');
    root.appendChild(el); parts.push(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }
  function clear({ keepVeil = false } = {}) {
    for (const p of parts.splice(0)) {
      if (p.classList?.contains('slab')) { p.classList.add('out'); later(700, () => p.remove()); }
      else { p.style.transition = 'opacity .35s'; p.style.opacity = 0; later(400, () => p.remove()); }
    }
    if (!keepVeil) veil.classList.remove('on');
  }
  function move(x, y) { cur.style.left = x + 'px'; cur.style.top = y + 'px'; }
  function moveTo(sel, fx = .5, fy = .5) { const r = box(sel); move(r.left + r.width * fx, r.top + r.height * fy); return [r.left + r.width * fx, r.top + r.height * fy]; }
  function press() { cur.classList.add('down'); later(140, () => cur.classList.remove('down')); }
  window.dir = { ring, note, slab, stamp, chips, clear, move, moveTo, press, veil: on => veil.classList.toggle('on', on) };
})();

// ---- v2 additions: the copy cursor (2 s late), the tape scene, delayed reveals, an evidence panel
(() => {
  const root = document.getElementById('dir');
  const css = `
  .ghost{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2.5px dashed #ff5c14;transition:left .55s cubic-bezier(.4,.1,.2,1),top .55s cubic-bezier(.4,.1,.2,1),transform .12s;z-index:4;opacity:.95}
  .ghost::after{content:"you, +2s";position:absolute;left:30px;top:-4px;font:800 13px Archivo;letter-spacing:.04em;color:#ff5c14;white-space:nowrap}
  .ghost.down{transform:scale(.7)}
  .cursor::after{content:"them";position:absolute;left:30px;top:-4px;font:800 13px Archivo;letter-spacing:.04em;color:#e8e4da;white-space:nowrap}
  .tape{position:absolute;inset:0;background:#080d10;opacity:0;transition:opacity .8s}
  .tape.on{opacity:1}
  .tape .slot{position:absolute;left:7vw;top:8vh;font:900 26px Archivo;font-variation-settings:"wdth" 62;letter-spacing:.06em;color:#9fb0b4}
  .tape .slot b{display:block;font-size:92px;color:#e8e4da;letter-spacing:.01em;font-variant-numeric:tabular-nums;line-height:.95}
  .tape .pool{position:absolute;right:7vw;top:8vh;text-align:right;font:600 18px Archivo;color:#9fb0b4;line-height:1.5}
  .tape .pool b{color:#e8e4da;font:900 34px Archivo;font-variation-settings:"wdth" 62;display:block;letter-spacing:.02em}
  .tape svg{position:absolute;left:7vw;top:30vh;width:86vw;height:52vh;overflow:visible}
  .tape .dot{transition:opacity .25s,r .4s cubic-bezier(.3,1.6,.5,1)}
  .tape text{font-family:Archivo}
  .tape .cap{position:absolute;left:7vw;bottom:7vh;max-width:70vw;font:800 40px/1.1 Archivo;letter-spacing:-.02em;color:#e8e4da;opacity:0;transform:translateY(10px);transition:opacity .5s,transform .5s}
  .tape .cap em{font-style:italic;color:#ff5c14}
  .tape .cap.on{opacity:1;transform:none}
  .panel{position:absolute;right:6vw;top:16vh;width:44vw;background:#0b1216;border-left:4px solid #ff5c14;padding:28px 32px;box-shadow:0 30px 80px rgba(0,0,0,.6);opacity:0;transform:translateY(16px);transition:opacity .6s,transform .6s}
  .panel.on{opacity:1;transform:none}
  .panel h4{font:900 44px/1 Archivo;font-variation-settings:"wdth" 62;color:#e8e4da;margin-bottom:14px;letter-spacing:.01em}
  .panel p{font:600 20px/1.4 Archivo;color:#c9d2d1;margin-bottom:14px}
  .panel pre{font:500 16px/1.55 ui-monospace,Consolas,monospace;color:#9fb0b4;white-space:pre-wrap;word-break:break-all;background:#070b0d;padding:16px 18px;margin:0}
  .panel pre .l{display:block;opacity:0;transition:opacity .35s}
  .panel pre .l.on{opacity:1} .panel pre .ok{color:#ff5c14}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.style.left = '50vw'; ghost.style.top = '60vh'; root.appendChild(ghost);
  const LAG = 2000;
  const mv = dir.move, pr = dir.press;
  dir.move = (x, y) => { mv(x, y); setTimeout(() => { ghost.style.left = x + 'px'; ghost.style.top = y + 'px'; }, LAG); };
  dir.press = () => { pr(); setTimeout(() => { ghost.classList.add('down'); setTimeout(() => ghost.classList.remove('down'), 140); }, LAG); };
  dir.moveTo = (sel, fx = .5, fy = .5) => { const r = document.querySelector(sel).getBoundingClientRect(); const x = r.left + r.width * fx, y = r.top + r.height * fy; dir.move(x, y); return [x, y]; };
  dir.cursors = on => { root.querySelector('.cursor').style.opacity = on ? 1 : 0; ghost.style.opacity = on ? .95 : 0; };

  // hide an element now and bring it back LAG ms after `when` resolves (the copy's number arrives late)
  dir.hold = sel => { const s = document.createElement('style'); s.id = 'hold'; s.textContent = `${sel}{opacity:0!important;transition:none!important}`; document.head.appendChild(s); };
  dir.release = sel => { const s = document.getElementById('hold'); document.querySelectorAll(sel).forEach(n => { n.style.transition = 'opacity .5s'; }); s?.remove(); };

  // the tape: real trades in the pool around the wallet's buy, played back slot by slot
  dir.tape = (data, ms = 9000) => {
    const el = document.createElement('div'); el.className = 'tape';
    const tp = data.tape, L = tp.find(x => x.from === data.leader);
    const s0 = tp[0].slot - 3, s1 = tp.at(-1).slot + 3;
    const ps = tp.map(x => x.p), lo = Math.min(...ps) * .97, hi = Math.max(...ps) * 1.03;
    const W = innerWidth * .86, H = innerHeight * .52;
    const X = s => (s - s0) / (s1 - s0) * W, Y = p => H - (p - lo) / (hi - lo) * H;
    const you = tp.find(x => x.from !== data.leader && x.buy && x.t >= L.t + 2);
    const plus2 = L.slot + Math.round((you.slot - L.slot) * (2 / Math.max(2, you.t - L.t)));
    const early = tp.filter(x => !x.buy && tp.some(b => b.buy && b.from === x.from && b.slot <= L.slot));
    let svg = `<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="rgba(232,228,218,.25)"/>`;
    svg += `<line id="t-play" x1="0" x2="0" y1="-20" y2="${H}" stroke="rgba(232,228,218,.35)" stroke-dasharray="3 5"/>`;
    svg += `<g id="t-two" opacity="0"><line x1="${X(plus2)}" x2="${X(plus2)}" y1="-30" y2="${H}" stroke="#ff5c14" stroke-width="2"/><text x="${X(plus2) + 10}" y="-12" fill="#ff5c14" font-size="22" font-weight="900">+2 s</text></g>`;
    svg += early.map((s, i) => { const b = tp.find(x => x.buy && x.from === s.from && x.slot <= L.slot);
      return `<path class="arc" data-slot="${s.slot}" d="M${X(b.slot)} ${Y(b.p)} Q ${(X(b.slot) + X(s.slot)) / 2} ${Y(hi) - 60 - i * 30} ${X(s.slot)} ${Y(s.p)}" fill="none" stroke="#e8e4da" stroke-width="1.6" stroke-dasharray="6 6" opacity="0"/>`; }).join('');
    svg += tp.map((x, i) => {
      const r = Math.max(5, Math.min(18, Math.sqrt(x.usd) * 1.3)), me = x === L, yo = x === you;
      const fill = me ? '#e8e4da' : yo ? '#ff5c14' : x.buy ? 'rgba(232,228,218,.45)' : 'rgba(159,176,180,.0)';
      const stroke = x.buy ? 'none' : 'rgba(232,228,218,.6)';
      return `<circle class="dot" data-i="${i}" data-slot="${x.slot}" cx="${X(x.slot)}" cy="${Y(x.p)}" r="0" data-r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2" opacity="0"/>`;
    }).join('');
    const lab = (x, cls, head, sub, dx, dy) => `<g class="${cls}" opacity="0"><line x1="${X(x.slot)}" y1="${Y(x.p)}" x2="${X(x.slot) + dx}" y2="${Y(x.p) + dy}" stroke="${cls === 'lyou' ? '#ff5c14' : '#e8e4da'}" stroke-width="1.5"/>
      <text x="${X(x.slot) + dx + (dx < 0 ? -8 : 8)}" y="${Y(x.p) + dy - 6}" text-anchor="${dx < 0 ? 'end' : 'start'}" fill="${cls === 'lyou' ? '#ff5c14' : '#e8e4da'}" font-size="30" font-weight="900" style="font-variation-settings:'wdth' 62">${head}</text>
      <text x="${X(x.slot) + dx + (dx < 0 ? -8 : 8)}" y="${Y(x.p) + dy + 20}" text-anchor="${dx < 0 ? 'end' : 'start'}" fill="#c9d2d1" font-size="18" font-weight="600">${sub}</text></g>`;
    const f = p => '$' + p.toFixed(8);
    svg += lab(L, 'lme', 'THE WALLET BUYS', `slot ${L.slot} · ${f(L.p)}`, -70, 120);
    svg += lab(you, 'lyou', `YOUR FILL: +${Math.round((you.p / L.p - 1) * 100)}%`, `+2 s target · lands +${you.t - L.t} s, ${you.slot - L.slot} slots later · ${f(you.p)}`, 60, 150);
    el.innerHTML = `<div class="slot">SLOT<b id="t-slot">${s0}</b></div><div class="pool"><b>${data.symbol} · METEORA DBC</b>every trade in the pool, from CoinGecko’s on-chain tape</div>
      <svg viewBox="0 0 ${W} ${H}">${svg}</svg><div class="cap" id="t-cap"></div>`;
    root.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const t0 = performance.now() + 700, shown = new Set();
    const play = el.querySelector('#t-play'), slotEl = el.querySelector('#t-slot');
    let stage = 0;
    (function tick(now) {
      const k = Math.min(1, Math.max(0, (now - t0) / ms)), slot = Math.round(s0 + (s1 - s0) * k);
      slotEl.textContent = slot.toLocaleString('en-US').replace(/,/g, ' ');
      play.setAttribute('x1', X(slot)); play.setAttribute('x2', X(slot));
      el.querySelectorAll('.dot').forEach(c => { if (+c.dataset.slot <= slot && !shown.has(c)) { shown.add(c); c.setAttribute('opacity', 1); c.setAttribute('r', c.dataset.r); window.__tick && window.__tick(+c.dataset.i); } });
      if (stage === 0 && slot >= L.slot) { stage = 1; el.querySelector('.lme').setAttribute('opacity', 1); }
      if (stage === 1 && slot >= plus2) { stage = 2; el.querySelector('#t-two').setAttribute('opacity', 1); }
      if (stage === 2 && slot >= you.slot) { stage = 3; el.querySelector('.lyou').setAttribute('opacity', 1); }
      el.querySelectorAll('.arc').forEach(a => { if (+a.dataset.slot <= slot) a.setAttribute('opacity', .9); });
      if (k < 1) requestAnimationFrame(tick);
    })(performance.now());
    dir.tapeCap = html => { const c = el.querySelector('#t-cap'); c.classList.remove('on'); setTimeout(() => { c.innerHTML = html; c.classList.add('on'); }, 250); };
    dir.tapeOff = () => { el.style.transition = 'opacity .7s'; el.style.opacity = 0; setTimeout(() => el.remove(), 800); };
  };

  // an evidence panel: a heading, a line of text and lines that type in one by one
  dir.panel = (head, body, lines, { gap = 380 } = {}) => {
    const el = document.createElement('div'); el.className = 'panel';
    el.innerHTML = `<h4>${head}</h4><p>${body}</p><pre>${lines.map(l => `<span class="l${/success|Signed/.test(l) ? ' ok' : ''}">${l.replace(/</g, '&lt;')}</span>`).join('')}</pre>`;
    root.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    el.querySelectorAll('.l').forEach((l, i) => setTimeout(() => l.classList.add('on'), 700 + i * gap));
    return el;
  };
  dir.panelOff = () => document.querySelectorAll('#dir .panel').forEach(p => { p.style.opacity = 0; setTimeout(() => p.remove(), 600); });
})();
