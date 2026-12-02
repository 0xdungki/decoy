// DECOY hero: a blue-hour marsh rendered in one WebGL pass.
// The word stands on the horizon; its reflection in the water is the copy: late, orange, and never quite the same shape.
// The decoy floats in front, bobbing; the cursor drags ripples across the water.
const canvas = document.getElementById('marsh');

// a real mallard: a hen's call recorded by Jonathon Jongsma (xeno-canto XC62258, CC BY-SA 3.0), cut into three takes
let actx = null, takes = null;
const TAKES = [['/audio/quack1.mp3', .4], ['/audio/quack2.mp3', .35], ['/audio/quack4.mp3', .25]];
const loadTakes = () => takes ??= Promise.all(TAKES.map(([u]) => fetch(u).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b))));
async function quack() {
  actx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  const bufs = await loadTakes();
  let r = Math.random(), i = 0; while (i < TAKES.length - 1 && (r -= TAKES[i][1]) > 0) i++;
  const src = actx.createBufferSource(); src.buffer = bufs[i];
  src.playbackRate.value = .94 + Math.random() * .14;
  const g = actx.createGain(); g.gain.value = .9;
  src.connect(g); g.connect(actx.destination); src.start();
}
const gl = canvas && canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: false });
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!gl) { document.documentElement.classList.add('no-gl'); }
else start().catch(e => { console.error(e); document.documentElement.classList.add('no-gl'); });

async function start() {
  const H = 0.507;                       // horizon line in the plate, from the top
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  await document.fonts.load('900 200px Archivo');
  const [plate, duck] = await Promise.all([load('/img/marsh.jpg'), load('/img/duck-night.webp')]);

  // the word, drawn tight into a canvas
  const wc = document.createElement('canvas'), wx = wc.getContext('2d');
  const font = '900 400px Archivo';
  wx.font = font; try { wx.fontStretch = 'extra-condensed'; } catch {}
  const m = wx.measureText('DECOY');
  const ww = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 8, wh = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 8;
  wc.width = ww; wc.height = wh;
  wx.font = font; try { wx.fontStretch = 'extra-condensed'; } catch {}
  wx.fillStyle = '#fff'; wx.fillText('DECOY', 4 + m.actualBoundingBoxLeft, 4 + m.actualBoundingBoxAscent);

  const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
  const fs = `precision highp float;
  uniform sampler2D uPlate, uDuck, uWord;
  uniform vec2 uRes, uPlateSize, uWordSize, uDuckSize, uMouse;
  uniform float uT, uH, uIntro, uScroll, uHop;
  uniform vec3 uRip[10];
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }

  // plate drawn "cover", anchored so the horizon stays put
  uniform vec2 uOff; uniform float uScale;
  vec2 plateUV(vec2 px){ return (px - uOff)/(uPlateSize*uScale); }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    float horizon = uOff.y + uH*uPlateSize.y*uScale;
    float water = step(horizon, px.y);
    float depth = clamp((px.y - horizon)/(uRes.y - horizon), 0., 1.);     // 0 at horizon, 1 at the bottom edge

    // ---------- water displacement: swell + ripples
    vec2 disp = vec2(0.);
    if (water > .5) {
      float k = mix(.9, .12, depth);
      disp.x += (sin(px.y*k + uT*1.3) + .5*sin(px.y*k*2.3 - uT*1.7))*mix(.4, 3.5, depth);
      disp.y += sin(px.x*.012 + uT*.6)*mix(.2, 1.6, depth);
      for (int i=0;i<10;i++){
        vec3 r = uRip[i]; float age = uT - r.z; if (age < 0. || age > 6.) continue;
        float fl = mix(5., 2.4, clamp((r.y - horizon)/(uRes.y-horizon),0.,1.));
        vec2 d = vec2(px.x - r.x, (px.y - r.y)*fl);
        float dist = length(d), rad = age*150.;
        float band = exp(-abs(dist-rad)*.035);
        float w = sin((dist-rad)*.09)*band*exp(-age*.75)*(1.-smoothstep(4.,6.,age));
        disp += normalize(d+1e-4)*w*14.*vec2(1.,1./fl);
      }
    }
    vec2 q = px + disp;
    vec3 col = texture2D(uPlate, plateUV(q)).rgb;

    // ---------- the word on the horizon
    float wW = min(uRes.x*.84, (horizon*.56)*uWordSize.x/uWordSize.y);
    float wH = wW*uWordSize.y/uWordSize.x;
    vec2 w0 = vec2((uRes.x - wW)*.5, horizon - wH + wH*.035);
    float rise = smoothstep(0., 1., uIntro);
    // sky: the original
    vec2 wu = (px - w0)/vec2(wW,wH);
    wu.y -= (1.-rise)*.9;
    float word = 0.;
    if (water < .5 && wu.x>0. && wu.x<1. && wu.y>0. && wu.y<1.) word = texture2D(uWord, wu).a;
    float mist = fbm(vec2(px.x*.004 + uT*.03, px.y*.012 - uT*.01));
    float lowFog = smoothstep(horizon - wH*.55, horizon, px.y);
    vec3 bone = vec3(.91,.89,.84);
    col = mix(col, bone*mix(1., .8, lowFog), word*(.95 - lowFog*mist*.75));
    // water: the copy, late and orange
    if (water > .5) {
      float my = 2.*horizon - q.y;
      float n = noise(vec2(q.y*.06 - uT*.8, uT*.3));
      float sway = (sin(q.y*.11 + uT*2.1) + .6*sin(q.y*.37 - uT*3.3) + (n-.5)*2.)*(3. + 22.*depth);
      vec2 ru = (vec2(q.x + sway, my) - w0)/vec2(wW,wH);
      ru.y -= (1.-rise)*.9;
      if (ru.x>0. && ru.x<1. && ru.y>0. && ru.y<1.) {
        float a = texture2D(uWord, ru).a;
        // break the copy into horizontal glints, like light on moving water
        float streak = smoothstep(.15, .85, .5 + .5*sin(q.y*(.32 + depth*.25) + uT*2.2 + n*9.));
        float fade = (1. - smoothstep(0., .36, depth))*.78;
        vec3 blaze = vec3(1., .36, .07);
        col = mix(col, blaze*(.95 - depth*.9), a*fade*mix(1., streak, smoothstep(.0, .12, depth)));
      }
    }

    // ---------- fog drifting along the water
    float band = exp(-pow((px.y - horizon)/(uRes.y*.10), 2.));
    float f = fbm(vec2(px.x*.0025 - uT*.025, px.y*.01)) ;
    col = mix(col, vec3(.62,.68,.70), band*smoothstep(.35,.85,f)*.55);

    // ---------- the decoy, bobbing, and its reflection
    float dW = uRes.x < uRes.y ? uRes.x*.40 : min(uRes.x*.21, uRes.y*.34);
    float dH = dW*uDuckSize.y/uDuckSize.x;
    float bob = sin(uT*1.1)*dH*.02;
    float wl = horizon + (uRes.y - horizon)*.20 + bob;          // waterline in px
    float sub = .80;                                             // waterline inside the image (fraction of height)
    vec2 d0 = vec2(uRes.x*.5 - dW*.5 + sin(uT*.35)*dW*.015, wl - dH*sub - uHop*dH*.22);
    float tilt = sin(uT*1.1 + .6)*.012 - uHop*.09;
    vec2 du = (px - d0)/vec2(dW,dH); du.y += (du.x-.5)*tilt;
    float duckIn = uIntro;
    if (px.y < wl && du.x>0. && du.x<1. && du.y>0. && du.y<1.) {
      vec4 c = texture2D(uDuck, du);
      col = mix(col, c.rgb*.92, c.a*duckIn);
    }
    if (px.y >= wl) {
      float ry = wl - (q.y - wl)*1.05;
      vec2 ru = (vec2(q.x, ry) - d0)/vec2(dW,dH); ru.y += (ru.x-.5)*tilt;
      if (ru.x>0. && ru.x<1. && ru.y>0. && ru.y<sub) {
        vec4 c = texture2D(uDuck, ru);
        float fade = 1. - smoothstep(0., dH*.9, q.y - wl);
        col = mix(col, c.rgb*vec3(.42,.5,.55), c.a*.75*fade*duckIn);
      }
      // a thin bright line where wood meets water
      float edge = exp(-abs(px.y - wl)*.6);
      float under = 0.;
      vec2 eu = (vec2(px.x, wl - 2.) - d0)/vec2(dW,dH);
      if (eu.x>0. && eu.x<1.) under = texture2D(uDuck, vec2(eu.x, sub - .01)).a;
      col += vec3(.55,.6,.6)*edge*under*.35*duckIn;
    }

    // ---------- grade: crush the foreground water so the type on top reads, vignette, grain
    col *= mix(1., .55, smoothstep(.55, 1., depth)*water);
    vec2 uv = px/uRes;
    col *= 1. - .55*pow(length((uv-.5)*vec2(1.05,1.25)), 2.2);
    col = mix(col, col*vec3(.92,.97,1.02), .5);
    col += (hash(px + fract(uT)*91.) - .5)*.03;
    col *= mix(1., .35, uScroll);
    gl_FragColor = vec4(col, 1.);
  }`;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const tex = (img, unit, name) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U(name), unit);
  };
  tex(plate, 0, 'uPlate'); tex(duck, 1, 'uDuck'); tex(wc, 2, 'uWord');
  gl.uniform2f(U('uPlateSize'), plate.width, plate.height);
  gl.uniform2f(U('uDuckSize'), duck.width, duck.height);
  gl.uniform2f(U('uWordSize'), wc.width, wc.height);
  gl.uniform1f(U('uH'), H);

  let W = 0, Hh = 0, dpr = 1, frameHz = 0;
  const resize = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1);
    W = canvas.clientWidth; Hh = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U('uRes'), canvas.width, canvas.height);
    const cw = canvas.width, ch = canvas.height;
    let sc = Math.max(cw / plate.width, ch / plate.height);
    const want = cw / ch < 1 ? .36 : cw / ch < 1.3 ? .44 : H;      // where the horizon should sit on screen
    let k = 1, oy = (ch - plate.height * sc) / 2;
    if (want < H) { k = Math.max(1, (1 - want) / (1 - H)); sc *= k; oy = want * ch - H * plate.height * sc; }
    const ox = (cw - plate.width * sc) / 2;
    gl.uniform2f(U('uOff'), ox, oy); gl.uniform1f(U('uScale'), sc);
    frameHz = (oy + H * plate.height * sc) / dpr;
  };
  resize(); addEventListener('resize', resize);

  // ripples: cursor drags them; the decoy makes its own
  const rip = new Float32Array(30).fill(-99); let ri = 0, last = 0;
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  const drop = (x, y, t = now()) => { rip.set([x * dpr, y * dpr, t], (ri++ % 10) * 3); };
  canvas.parentElement.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect(), t = now();
    if (t - last < .16) return; last = t;
    drop(e.clientX - r.left, e.clientY - r.top, t);
  });
  // the decoy answers when you poke it: a duck call, a hop, a splash
  const duckBox = () => {
    const dW = W < Hh ? W * .40 : Math.min(W * .21, Hh * .34), dH = dW * duck.height / duck.width;
    const wl = frameHz + (Hh - frameHz) * .20, x = W * .5 - dW * .5;
    return { x, y: wl - dH * .8, w: dW, h: dH * .9, wl };
  };
  const onDuck = (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, b = duckBox();
    return x > b.x + b.w * .04 && x < b.x + b.w * .98 && y > b.y && y < b.y + b.h;
  };
  let hopAt = -9;
  canvas.parentElement.addEventListener('pointerdown', e => {
    if (e.target.closest('form,a,button,input')) return;
    const r = canvas.getBoundingClientRect();
    if (onDuck(e)) {
      quack(); hopAt = now();
      const b = duckBox(), t = now();
      [0, .12, .26].forEach((dt, i) => drop(b.x + b.w * (.25 + .25 * i), b.wl, t + dt));
      if (reduce) requestAnimationFrame(frame);
      return;
    }
    drop(e.clientX - r.left, e.clientY - r.top);
  });
  canvas.parentElement.addEventListener('pointermove', e => {
    if (e.target.closest('form,a,button,input')) return;
    const on = onDuck(e); canvas.parentElement.style.cursor = on ? 'pointer' : '';
    if (on && !takes) fetch(TAKES[0][0]);
  });

  let visible = true, scroll = 0, duckDrop = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) requestAnimationFrame(frame); }).observe(canvas);
  addEventListener('scroll', () => { scroll = Math.min(1, scrollY / (Hh || 1)); }, { passive: true });

  function frame() {
    const t = reduce ? 8 : now();
    // the decoy's own bob ripple at its waterline
    if (!reduce && t - duckDrop > 2.85) {
      duckDrop = t;
      const hz = frameHz;
      const dW = W < Hh ? W * .40 : Math.min(W * .21, Hh * .34);
      drop(W * .5 + (Math.random() - .5) * dW * .5, hz + (Hh - hz) * .20, t);
    }
    gl.uniform1f(U('uT'), t);
    gl.uniform1f(U('uIntro'), reduce ? 1 : Math.min(1, Math.max(0, (t - .2) / 2.2)));
    gl.uniform1f(U('uScroll'), scroll);
    const ha = t - hopAt;                                             // a quick hop that lands with a little bounce
    gl.uniform1f(U('uHop'), ha < 0 || ha > .9 ? 0 : ha < .32 ? Math.sin(ha / .32 * Math.PI) : Math.sin((ha - .32) / .58 * Math.PI) * .18 * (1 - (ha - .32) / .58));
    gl.uniform3fv(U('uRip[0]'), rip);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    document.documentElement.classList.add('gl-on');
    if (visible && !reduce) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
