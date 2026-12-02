// Duck calls. One real recording (a mallard hen, Jonathon Jongsma, xeno-canto XC62258, CC BY-SA 3.0),
// cut into three takes and voiced per species:
//   DECOY     the full confident call, a touch of marsh echo: sounds like the real thing
//   COPYABLE  one clean quack: what you hear is what you get
//   LEAKY     the call breaks up and loses its top end as it goes: the edge leaks out
//   LOSING    slowed and sinking, heard from under the water
let ctx = null, takes = null;
const FILES = ['/audio/quack1.mp3', '/audio/quack2.mp3', '/audio/quack4.mp3'];
const audio = () => { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
const load = () => takes ??= Promise.all(FILES.map(u => fetch(u).then(r => r.arrayBuffer()).then(b => audio().decodeAudioData(b))));
export const warm = () => { if (!takes) FILES.forEach(u => fetch(u)); };

export async function quack(kind = 'any') {
  const a = audio(), [one, two, four] = await load(), t = a.currentTime + .01;
  const out = a.createGain(); out.gain.value = .9; out.connect(a.destination);
  const play = (buf, rate, dest, at = t) => { const s = a.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(dest); s.start(at); return s; };
  const jitter = () => .96 + Math.random() * .08;

  if (kind === 'DECOY') {
    const dry = a.createGain(); dry.connect(out);
    const echo = a.createDelay(1); echo.delayTime.value = .19;
    const fb = a.createGain(); fb.gain.value = .28; const wet = a.createGain(); wet.gain.value = .32;
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    dry.connect(echo); echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(out);
    play(four, jitter(), dry);
  } else if (kind === 'COPYABLE') {
    play(one, jitter(), out);
  } else if (kind === 'LEAKY') {
    // the call chops up and its brightness drains away
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(7000, t); lp.frequency.exponentialRampToValueAtTime(700, t + 1.1);
    const gate = a.createGain(); lp.connect(gate); gate.connect(out);
    for (let k = 0; k < 14; k++) { const at = t + k * .075; gate.gain.setValueAtTime(k % 3 === 2 ? .12 : 1 - k * .045, at); }
    play(four, 1.04, lp);
  } else if (kind === 'LOSING') {
    // slow, low, muffled, with the pitch sinking as it goes under
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(260, t + 2.2); lp.Q.value = 4;
    const g = a.createGain(); g.gain.setValueAtTime(1.3, t); g.gain.linearRampToValueAtTime(.0001, t + 2.6);
    lp.connect(g); g.connect(out);
    const s = play(four, .62, lp); s.playbackRate.linearRampToValueAtTime(.48, t + 2.4);
    // bubbles
    for (let k = 0; k < 6; k++) {
      const o = a.createOscillator(), bg = a.createGain(), at = t + .9 + k * .22 + Math.random() * .1, f = 380 + Math.random() * 260;
      o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 2.2, at + .06);
      bg.gain.setValueAtTime(0, at); bg.gain.linearRampToValueAtTime(.12, at + .005); bg.gain.exponentialRampToValueAtTime(.0001, at + .07);
      o.connect(bg); bg.connect(out); o.start(at); o.stop(at + .08);
    }
  } else {
    const r = Math.random();
    play(r < .4 ? one : r < .75 ? two : four, .94 + Math.random() * .14, out);
  }
}
