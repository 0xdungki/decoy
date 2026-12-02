// "One copy, slot by slot": the real trades in one MOLT pool around a wallet's buy, scrubbed by scroll
// (GSAP ScrollTrigger pins the section; Lenis smooths the wheel). Data: CoinGecko trades/range, saved in data/tape-molt.json.
const $ = s => document.querySelector(s);
const sec = $('#tape');
if (sec) init();

async function init() {
  const data = await fetch('/data/tape-molt.json').then(r => r.json());
  const tp = data.tape, L = tp.find(x => x.from === data.leader);
  const you = tp.find(x => x.from !== data.leader && x.buy && x.t >= L.t + 2);
  const early = tp.filter(x => !x.buy && tp.some(b => b.buy && b.from === x.from && b.slot <= L.slot));
  const s0 = tp[0].slot - 3, s1 = tp.at(-1).slot + 3;
  const narrow = innerWidth < 700, W = narrow ? 520 : 1000, H = narrow ? 520 : 440, ps = tp.map(x => x.p), lo = Math.min(...ps) * .97, hi = Math.max(...ps) * 1.03;
  const X = s => (s - s0) / (s1 - s0) * W, Y = p => H - (p - lo) / (hi - lo) * H;
  const plus2 = L.slot + Math.round((you.slot - L.slot) * (2 / Math.max(2, you.t - L.t)));
  const f = p => '$' + p.toFixed(8), up = Math.round((you.p / L.p - 1) * 100);
  let svg = `<line x1="0" x2="${W}" y1="${H}" y2="${H}" class="base"/><line id="tp-play" x1="0" x2="0" y1="-20" y2="${H}" class="play"/>`;
  svg += `<g id="tp-two" class="hide"><line x1="${X(plus2)}" x2="${X(plus2)}" y1="-34" y2="${H}" class="two"/><text x="${X(plus2) + 10}" y="-16" class="twol">+2 s</text></g>`;
  svg += early.map((s, i) => { const b = tp.find(x => x.buy && x.from === s.from && x.slot <= L.slot);
    return `<path class="arc hide" data-slot="${s.slot}" d="M${X(b.slot)} ${Y(b.p)} Q ${(X(b.slot) + X(s.slot)) / 2} ${Y(hi) - 50 - i * 26} ${X(s.slot)} ${Y(s.p)}"/>`; }).join('');
  svg += tp.map((x, i) => `<circle class="dot ${x === L ? 'me' : x === you ? 'you' : x.buy ? 'b' : 's'}" data-slot="${x.slot}" cx="${X(x.slot)}" cy="${Y(x.p)}" r="${Math.max(4, Math.min(15, Math.sqrt(x.usd) * 1.1))}"/>`).join('');
  const lab = (x, cls, head, sub, dx, dy) => `<g class="lab ${cls} hide"><line x1="${X(x.slot)}" y1="${Y(x.p)}" x2="${X(x.slot) + dx}" y2="${Y(x.p) + dy}"/>
    <text x="${X(x.slot) + dx + (dx < 0 ? -8 : 8)}" y="${Y(x.p) + dy - 6}" text-anchor="${dx < 0 ? 'end' : 'start'}" class="h">${head}</text>
    <text x="${X(x.slot) + dx + (dx < 0 ? -8 : 8)}" y="${Y(x.p) + dy + 16}" text-anchor="${dx < 0 ? 'end' : 'start'}" class="s">${sub}</text></g>`;
  svg += lab(L, 'lme', 'THE WALLET BUYS', narrow ? f(L.p) : `slot ${L.slot} · ${f(L.p)}`, narrow ? 40 : -60, narrow ? 70 : 100);
  svg += lab(you, 'lyou', `THE COPY: +${up}%`, narrow ? `+${you.t - L.t} s · ${you.slot - L.slot} slots later` : `+2 s target · lands +${you.t - L.t} s, ${you.slot - L.slot} slots later · ${f(you.p)}`, 50, narrow ? 110 : 120);
  $('#tp-chart').innerHTML = `<svg viewBox="-20 -60 ${W + 40} ${H + 80}" preserveAspectRatio="xMidYMid meet">${svg}</svg>`;
  const caps = [
    [0, 'Every dot is a real trade in one Solana memecoin pool, in slot order.'],
    [L.slot, 'A wallet buys. Anyone copying it is now racing.'],
    [you.slot, `Aim two seconds behind: the next buy lands ${you.slot - L.slot} slots later, <em>${up}% higher</em>.`],
    [early.length ? Math.min(...early.map(e => e.slot)) : s1, 'Then the wallets that bought before it <em>start selling</em>.'],
  ];
  const slotEl = $('#tp-slot'), play = $('#tp-play'), cap = $('#tp-cap');
  let lastCap = -1;
  const render = k => {
    const slot = Math.round(s0 + (s1 - s0) * k);
    slotEl.textContent = slot.toLocaleString('en-US').replace(/,/g, ' ');
    play.setAttribute('x1', X(slot)); play.setAttribute('x2', X(slot));
    sec.querySelectorAll('.dot').forEach(c => c.classList.toggle('on', +c.dataset.slot <= slot));
    sec.querySelectorAll('.arc').forEach(a => a.classList.toggle('hide', +a.dataset.slot > slot));
    $('#tp-two').classList.toggle('hide', slot < plus2);
    sec.querySelector('.lme').classList.toggle('hide', slot < L.slot);
    sec.querySelector('.lyou').classList.toggle('hide', slot < you.slot);
    let ci = 0; caps.forEach(([s], i) => { if (slot >= s) ci = i; });
    if (ci !== lastCap) { lastCap = ci; cap.classList.remove('on'); requestAnimationFrame(() => { cap.innerHTML = caps[ci][1]; cap.classList.add('on'); }); }
  };
  render(0);
  const g = window.gsap, ST = window.ScrollTrigger;
  if (window.Lenis && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const lenis = new window.Lenis({ lerp: .11, anchors: true }); window.__lenis = lenis;
    if (g) { lenis.on('scroll', () => ST && ST.update()); g.ticker.add(t => lenis.raf(t * 1000)); g.ticker.lagSmoothing(0); }
    else { const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
  }
  if (g && ST) {
    g.registerPlugin(ST);
    ST.create({ trigger: sec, start: 'top top', end: '+=220%', pin: true, scrub: .6, onUpdate: s => render(s.progress) });
  } else {                                                          // no GSAP: play once when it scrolls into view
    new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); const t0 = performance.now();
      (function step(n) { const k = Math.min(1, (n - t0) / 9000); render(k); if (k < 1) requestAnimationFrame(step); })(t0); }, { threshold: .5 }).observe(sec);
  }
}
