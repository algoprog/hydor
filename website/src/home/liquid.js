/* Liquid UIs: each reply is poured from a pool of water into the shape it needs (a chart, a map, a comparison or a
 * plan). One small WebGL shader draws the water: rounded boxes measured from the page once per change, blended with
 * a smooth minimum so they flow into each other while they move and stand apart once they settle. The words are page
 * text over the water, so they are translated with the page. Nothing is measured while it animates, and it draws
 * only while it is on screen and something moves. */
(() => {
  const root = document.getElementById('lq');
  if (!root) return;
  const stage = root.querySelector('.lq-stage');
  const canvas = root.querySelector('.lq-canvas');
  const panels = [...root.querySelectorAll('.lq-panel')];
  const asks = [...root.querySelectorAll('.lq-q [data-ex]')];
  const details = [...root.querySelectorAll('[data-detail]')];
  const tabs = [...document.querySelectorAll('.lq-formats [data-ex]')];
  const toggle = document.querySelector('.lq-ctrl .play-toggle');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const MAX = 8;
  const POOL = 18; // the pool's surface, above the stage's bottom (CSS px)
  const PICKS = [[5, 3], [0, 1], [1, 0], [1, 2]]; // the points each example selects while it plays
  const SECOND = 2800;
  const DRAIN = 5200;
  const NEXT = 5650;

  // WebGL
  const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform vec2 uRes;
uniform float uPx;
uniform float uTime;
uniform float uK;
uniform vec2 uPool;
uniform vec4 uBox[8];
uniform vec4 uAux[8];
float box(vec2 p, vec4 b, float r) {
  vec2 q = abs(p - b.xy) - b.zw + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float surf(float x) {
  return uPool.x + uPool.y * (0.6 * sin(x * 0.021 + uTime * 1.3) + 0.4 * sin(x * 0.049 - uTime * 1.9));
}
float boxes(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < 8; i++) {
    if (uBox[i].z > 0.0) d = smin(d, box(p, uBox[i], uAux[i].x), uK);
  }
  return d;
}
float field(vec2 p) {
  return smin(surf(p.x) - p.y, boxes(p), uK);
}
float glow(vec2 p) {
  float g = 0.0;
  for (int i = 0; i < 8; i++) {
    if (uBox[i].z > 0.0 && uAux[i].y > 0.01) g = max(g, uAux[i].y * (1.0 - smoothstep(-8.0, 1.0, box(p, uBox[i], uAux[i].x))));
  }
  return g;
}
void main() {
  vec2 p = vec2(v.x, 1.0 - v.y) * uRes;
  float db = boxes(p);
  float d = smin(surf(p.x) - p.y, db, uK);
  float a = 1.0 - smoothstep(-uPx, uPx, d);
  if (a <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float h = smoothstep(0.0, 11.0, -d);
  float hx = smoothstep(0.0, 11.0, -field(p + vec2(1.5, 0.0)));
  float hy = smoothstep(0.0, 11.0, -field(p + vec2(0.0, 1.5)));
  vec3 n = normalize(vec3((h - hx) * 5.0, (h - hy) * 5.0, 1.0));
  vec3 L = normalize(vec3(-0.55, -0.75, 1.1));
  float lam = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);
  float depth = clamp(p.y / uRes.y, 0.0, 1.0);
  vec3 col = mix(vec3(0.085, 0.40, 0.53), vec3(0.03, 0.18, 0.25), depth * 0.7 + h * 0.3);
  // Caustics: thin wavy lines of light that drift through the water.
  float c1 = sin(p.x * 0.045 + uTime * 0.8 + 1.7 * sin(p.y * 0.031 - uTime * 0.6));
  float c2 = sin(p.y * 0.052 - uTime * 0.7 + 1.7 * sin(p.x * 0.027 + uTime * 0.5));
  col += vec3(0.25, 0.6, 0.7) * (1.0 - smoothstep(0.0, 0.24, abs(c1 + c2))) * 0.1 * h;
  float rim = 1.0 - h;
  col += vec3(0.42, 0.86, 1.0) * rim * rim * 0.5;
  col *= 0.72 + 0.38 * lam;
  col += spec * 0.6;
  col += vec3(0.07, 0.24, 0.3) * glow(p);
  // The pool is a bright surface that fades into the card below it and at both ends.
  float pool = smoothstep(2.0, 14.0, db);
  float below = clamp((p.y - surf(p.x)) / 17.0, 0.0, 1.0);
  float ends = smoothstep(0.0, 0.2 * uRes.x, p.x) * smoothstep(0.0, 0.2 * uRes.x, uRes.x - p.x);
  float alpha = a * (0.9 + 0.1 * rim) * mix(1.0, ends * (1.0 - below), pool);
  gl_FragColor = vec4(col * alpha, alpha);
}`;
  let gl = null;
  let loc = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (gl) {
      const shader = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const u = name => gl.getUniformLocation(prog, name);
      loc = { res: u('uRes'), px: u('uPx'), time: u('uTime'), k: u('uK'), pool: u('uPool'), box: u('uBox'), aux: u('uAux') };
    }
  } catch {
    gl = null;
  }
  if (!gl) root.classList.add('lq-nogl');
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); gl = null; root.classList.add('lq-nogl'); });

  // Each blob of water springs toward a target box; a little overshoot makes it settle like a liquid.
  const blobs = Array.from({ length: MAX }, () => ({ x: 0, y: 0, w: 0, h: 0, r: 0, vx: 0, vy: 0, vw: 0, vh: 0, vr: 0, tx: 0, ty: 0, tw: 0, th: 0, tr: 0, g: 0, tg: 0, live: false, sink: false, from: 0, to: null, reveal: 0, slot: null }));
  const boxData = new Float32Array(MAX * 4);
  const auxData = new Float32Array(MAX * 4);
  let W = 0;
  let H = 0;
  let dpr = 1;
  let ex = 0;
  let slots = [];
  let sel = -1;
  let k = 16;
  let settleAt = 0;
  let time = 0;
  let clock = 0;
  let stepDone = 0;
  let pending = null;
  let playing = !reduced.matches;
  let visible = false;
  let started = false;
  let raf = 0;
  let last = 0;

  const poolY = () => H - POOL;
  function resize() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, coarse.matches ? 1.75 : 2);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
  }
  function measure() {
    const s = stage.getBoundingClientRect();
    return [...panels[ex].querySelectorAll('[data-slot]')].slice(0, MAX).map(el => {
      const r = el.getBoundingClientRect();
      const hw = r.width / 2;
      const hh = r.height / 2;
      const rad = el.hasAttribute('data-round') ? Math.min(hw, hh) : Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 10, hw, hh);
      return { el, point: el.closest('[data-point]'), x: r.left - s.left + hw, y: r.top - s.top + hh, w: hw, h: hh, r: rad };
    });
  }
  const target = (b, x, y, w, h, r) => Object.assign(b, { tx: x, ty: y, tw: w, th: h, tr: r });
  const place = (b, x, y, w, h, r) => Object.assign(b, { x, y, w, h, r, vx: 0, vy: 0, vw: 0, vh: 0, vr: 0 });
  function aim(b) {
    const s = b.slot;
    const grow = b.tg > 0.5 ? 3 : 0;
    target(b, s.x, s.y, s.w + grow, s.h + grow, s.r + (s.r >= Math.min(s.w, s.h) - 0.5 ? grow : 0));
  }
  function labels(on) {
    panels[ex].querySelectorAll('.is-shown').forEach(el => { if (!on) el.classList.remove('is-shown'); });
  }

  /** Pours the example's shapes out of the pool, one after another. */
  function pour(now) {
    slots = measure();
    blobs.forEach((b, i) => {
      const s = slots[i];
      if (!s) {
        if (b.live) { b.sink = true; target(b, b.x, poolY() + 16, 6, 5, 5); }
        b.slot = null;
        return;
      }
      b.slot = s;
      b.live = true;
      b.sink = false;
      if (reduced.matches) {
        place(b, s.x, s.y, s.w, s.h, s.r);
        b.to = null;
        b.reveal = now;
        return;
      }
      place(b, s.x, poolY() + 14, Math.min(s.w, 10), 7, 7);
      target(b, b.x, b.y, b.w, b.h, b.r);
      b.from = now + i * 70;
      b.to = s;
      b.reveal = b.from + 520;
    });
    k = reduced.matches ? 2.5 : 18;
    settleAt = now + (reduced.matches ? 0 : slots.length * 70 + 700);
  }
  /** Lets the shapes fall back into the pool. */
  function drain() {
    labels(false);
    blobs.forEach(b => {
      if (!b.live) return;
      b.sink = true;
      b.to = null;
      b.tg = 0;
      target(b, b.x, poolY() + 16, Math.min(b.w, 8), 6, 6);
    });
    k = Math.max(k, 12);
    settleAt = performance.now() + 900;
  }
  function select(i) {
    sel = i;
    panels[ex].querySelectorAll('[data-point]').forEach(el => el.setAttribute('aria-pressed', String(Number(el.dataset.point) === i)));
    details.forEach(d => { d.hidden = d.dataset.detail !== `${ex}-${i}`; });
    blobs.forEach(b => {
      if (!b.slot) return;
      b.tg = b.slot.point && Number(b.slot.point.dataset.point) === i ? 1 : 0;
      if (!b.to && !b.sink) aim(b);
    });
    wake();
  }
  /** Shows example n: its question, its tab, its panel, then pours it. */
  function show(n, now = performance.now()) {
    panels[ex].hidden = true;
    labels(false);
    ex = n;
    root.dataset.ex = String(n);
    panels[n].hidden = false;
    asks.forEach(q => { q.hidden = Number(q.dataset.ex) !== n; });
    tabs.forEach(t => { const on = Number(t.dataset.ex) === n; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.querySelector('.lq-tick')?.style.setProperty('--p', 0); });
    pour(now);
    select(PICKS[n][0]);
    clock = 0;
    stepDone = 0;
    wake();
  }
  /** Moves to example n the way it plays: the current shapes drain first. */
  function go(n) {
    pending = null;
    if (reduced.matches) { show(n); return; }
    drain();
    pending = { n, at: performance.now() + 420 };
    wake();
  }

  const K = 190;
  const C = 19;
  function spring(b, key, v, t, dt) {
    b[v] += (K * (t - b[key]) - C * b[v]) * dt;
    b[key] += b[v] * dt;
  }
  /** Moves every blob for dt seconds; whether anything still moves. */
  function step(dt, now) {
    let moving = false;
    if (pending && now >= pending.at) { const n = pending.n; pending = null; show(n, now); }
    if (pending) moving = true;
    const kTarget = now < settleAt ? 16 : 2.5;
    k += (kTarget - k) * (1 - Math.exp(-dt * 5));
    if (Math.abs(k - kTarget) > 0.05) moving = true;
    for (const b of blobs) {
      if (!b.live) continue;
      if (b.to && now >= b.from) { aim(b); b.to = null; }
      if (b.slot && !b.sink && b.reveal && now >= b.reveal) {
        b.reveal = 0;
        b.slot.el.classList.add('is-shown');
        b.slot.point?.classList.add('is-shown');
        b.slot.el.closest('.lq-origin')?.classList.add('is-shown');
      }
      if (b.to || b.reveal) moving = true;
      const n = dt > 1 / 50 ? 2 : 1;
      for (let s = 0; s < n; s++) {
        spring(b, 'x', 'vx', b.tx, dt / n);
        spring(b, 'y', 'vy', b.ty, dt / n);
        spring(b, 'w', 'vw', b.tw, dt / n);
        spring(b, 'h', 'vh', b.th, dt / n);
        spring(b, 'r', 'vr', b.tr, dt / n);
      }
      b.g += (b.tg - b.g) * (1 - Math.exp(-dt * 8));
      const still = Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vw) + Math.abs(b.vh) < 0.6
        && Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) + Math.abs(b.tw - b.w) + Math.abs(b.th - b.h) < 0.6
        && Math.abs(b.tg - b.g) < 0.01;
      if (b.sink && still) { b.live = false; b.sink = false; b.slot = null; }
      if (!still) moving = true;
    }
    return moving;
  }
  function draw() {
    if (!gl) return;
    for (let i = 0; i < MAX; i++) {
      const b = blobs[i];
      const on = b.live && b.w > 0.5 && b.h > 0.5;
      boxData[i * 4] = b.x;
      boxData[i * 4 + 1] = b.y;
      boxData[i * 4 + 2] = on ? b.w : 0;
      boxData[i * 4 + 3] = on ? b.h : 0;
      auxData[i * 4] = Math.max(0, Math.min(b.r, b.w, b.h));
      auxData[i * 4 + 1] = b.g;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc.res, W, H);
    gl.uniform1f(loc.px, 0.75 / dpr);
    gl.uniform1f(loc.time, time);
    gl.uniform1f(loc.k, k);
    gl.uniform2f(loc.pool, poolY(), reduced.matches ? 0 : 2.2);
    gl.uniform4fv(loc.box, boxData);
    gl.uniform4fv(loc.aux, auxData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // The examples play in turn: two points are selected, the shapes drain and the next example is poured.
  function autoplay(dt) {
    clock += dt * 1000;
    if (clock >= SECOND && stepDone < 1) { stepDone = 1; select(PICKS[ex][1]); }
    if (clock >= DRAIN && stepDone < 2) { stepDone = 2; drain(); }
    if (clock >= NEXT && stepDone < 3) { stepDone = 3; show((ex + 1) % panels.length); }
    tabs[ex]?.querySelector('.lq-tick')?.style.setProperty('--p', Math.min(1, clock / NEXT).toFixed(4));
  }
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (playing) { time += dt; autoplay(dt); }
    const moving = step(dt, now);
    draw();
    if (visible && !document.hidden && (playing || moving)) raf = requestAnimationFrame(loop);
    else last = 0;
  }
  function wake() {
    if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); }
  }
  function setPlaying(on) {
    playing = on && !reduced.matches;
    toggle?.toggleAttribute('data-paused', !playing);
    wake();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => { setPlaying(false); if (Number(tab.dataset.ex) !== ex || pending) go(Number(tab.dataset.ex)); });
    tab.addEventListener('keydown', event => {
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });
  });
  root.addEventListener('click', event => {
    const point = event.target.closest('.lq-panel [data-point]');
    if (!point) return;
    setPlaying(false);
    select(Number(point.dataset.point));
  });
  toggle?.addEventListener('click', () => {
    const on = !playing;
    setPlaying(on);
    if (on && stepDone >= 3) { clock = 0; stepDone = 0; }
  });

  new ResizeObserver(() => {
    resize();
    if (!started) return;
    slots = measure();
    blobs.forEach((b, i) => {
      const s = slots[i];
      if (!s || !b.live || b.sink) return;
      b.slot = s;
      if (!b.to) { aim(b); place(b, b.tx, b.ty, b.tw, b.th, b.tr); }
    });
    draw();
  }).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !started) { started = true; resize(); show(0); }
    if (visible) wake();
  }, { threshold: .2 }).observe(root);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener?.('change', () => setPlaying(!reduced.matches));
  if (reduced.matches) toggle?.toggleAttribute('data-paused', true);
})();
