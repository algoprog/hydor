

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Outside the workflow tour, show the water as a still, manually selected chart.
  const still = () => true;
  const T = text => text;
  const watch = (el, cb, opts) => new IntersectionObserver(([e]) => cb(e.isIntersecting), opts).observe(el);


  function liquidUI() {
    const st = $('#hw-lqs');
    const cv = $('#hw-lq-canvas');
    const qEl = $('#hw-lqq');
    const lqk = $('#hw-lqk');
    if (!st || !cv || !qEl || !lqk) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const los = $$('.hw-lo', st);
    const btns = $$('button', lqk);
    const Q = [
      T('How did prices move this year?'),
      T('Quiet cafés near the station'),
      T('Which laptop should I buy?'),
      T('Plan three days in Lisbon'),
    ];

    let W = 640;
    let H = 390;
    let on = false;
    let raf = 0;
    let waveUntil = 0;
    const NW = 130;
    const wy = new Float32Array(NW);
    const wv = new Float32Array(NW);
    const wy2 = new Float32Array(NW);
    let splashDrops = [];
    const bubbles = [];
    const ripples = [];

    for (let i = 0; i < 28; i++) bubbles.push({ x: Math.random(), y: Math.random(), r: 0.9 + Math.random() * 2.0, vy: 0.09 + Math.random() * 0.16, ph: Math.random() * 6.28 });

    function resize() {
      const r = st.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = Math.max(280, r.width);
      H = Math.max(240, r.height);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      kick();
    }

    const poolBaseY = () => H * 0.865;
    function sampleWave(x) {
      const fx = Math.max(0, Math.min(NW - 1, (x / W) * (NW - 1)));
      const i = Math.floor(fx);
      const f = fx - i;
      return poolBaseY() + wy[i] * (1 - f) + wy[Math.min(NW - 1, i + 1)] * f;
    }
    function disturb(x, str, rad = 4) {
      const c = Math.round((x / W) * (NW - 1));
      for (let j = -rad; j <= rad; j++) {
        const idx = c + j;
        if (idx >= 0 && idx < NW) {
          const w = Math.cos((j / (rad + 1)) * Math.PI * 0.5);
          wv[idx] += str * w * w;
        }
      }
    }

    function getShapes(k) {
      const sm = W < 440;
      if (k === 0) {
        const hs = [0.28, 0.43, 0.35, 0.55, 0.47, 0.69];
        const xs = [0.13, 0.278, 0.426, 0.574, 0.722, 0.87];
        const bw = sm ? 0.095 : 0.105;
        return hs.map((h, i) => ({ kind: 'bar', cx: xs[i], cy: 0.865 - h / 2, w: bw, h, r: 13, idx: i, glow: i === 5 }));
      }
      if (k === 1) {
        const rw = sm ? 0.35 : 0.355;
        const rx = 0.22;
        return [
          { kind: 'card', cx: rx, cy: 0.24, w: rw, h: 0.19, r: 15, idx: 0 },
          { kind: 'card', cx: rx, cy: 0.49, w: rw, h: 0.19, r: 15, idx: 1 },
          { kind: 'card', cx: rx, cy: 0.74, w: rw, h: 0.19, r: 15, idx: 2 },
          { kind: 'pin', cx: 0.52, cy: 0.72, w: sm ? 0.1 : 0.078, h: sm ? 0.1 : 0.078, r: 99, idx: 3, glow: true },
          { kind: 'pin', cx: 0.6, cy: 0.29, w: sm ? 0.082 : 0.062, h: sm ? 0.082 : 0.062, r: 99, idx: 4 },
          { kind: 'pin', cx: 0.73, cy: 0.56, w: sm ? 0.082 : 0.062, h: sm ? 0.082 : 0.062, r: 99, idx: 5 },
          { kind: 'pin', cx: 0.86, cy: 0.28, w: sm ? 0.082 : 0.062, h: sm ? 0.082 : 0.062, r: 99, idx: 6 },
          { kind: 'pin', cx: 0.91, cy: 0.74, w: sm ? 0.082 : 0.062, h: sm ? 0.082 : 0.062, r: 99, idx: 7 },
        ];
      }
      if (k === 2) {
        const cw = sm ? 0.275 : 0.27;
        return [
          { kind: 'card', cx: 0.19, cy: 0.52, w: cw, h: 0.58, r: 18, idx: 0 },
          { kind: 'card', cx: 0.5, cy: 0.48, w: cw, h: 0.72, r: 20, idx: 1, glow: true },
          { kind: 'card', cx: 0.81, cy: 0.52, w: cw, h: 0.58, r: 18, idx: 2 },
        ];
      }
      const cw = sm ? 0.275 : 0.27;
      return [
        { kind: 'pipe', cx: 0.5, cy: 0.2, w: 0.62, h: 0.052, r: 14, idx: 0 },
        { kind: 'pin', cx: 0.19, cy: 0.2, w: sm ? 0.09 : 0.068, h: sm ? 0.09 : 0.068, r: 99, idx: 1, glow: true },
        { kind: 'pin', cx: 0.5, cy: 0.2, w: sm ? 0.09 : 0.068, h: sm ? 0.09 : 0.068, r: 99, idx: 2, glow: true },
        { kind: 'pin', cx: 0.81, cy: 0.2, w: sm ? 0.09 : 0.068, h: sm ? 0.09 : 0.068, r: 99, idx: 3, glow: true },
        { kind: 'card', cx: 0.19, cy: 0.62, w: cw, h: 0.46, r: 18, idx: 4 },
        { kind: 'card', cx: 0.5, cy: 0.62, w: cw, h: 0.46, r: 18, idx: 5 },
        { kind: 'card', cx: 0.81, cy: 0.62, w: cw, h: 0.46, r: 18, idx: 6 },
      ];
    }

    function drawDroplet(x, y, rx, ry, a = 1) {
      if (a <= 0.01) return;
      g.save();
      g.globalAlpha = a;
      g.translate(x, y);
      const aura = g.createRadialGradient(0, ry * 0.25, 0, 0, ry * 0.25, ry * 2);
      aura.addColorStop(0, 'rgba(125,211,252,0.32)');
      aura.addColorStop(1, 'rgba(56,189,248,0)');
      g.fillStyle = aura;
      g.beginPath();
      g.arc(0, ry * 0.2, ry * 2, 0, 6.283);
      g.fill();
      g.beginPath();
      g.moveTo(0, -ry * 1.25);
      g.bezierCurveTo(rx * 0.55, -ry * 0.55, rx, ry * 0.05, rx, ry * 0.45);
      g.bezierCurveTo(rx, ry * 1.05, rx * 0.5, ry * 1.25, 0, ry * 1.25);
      g.bezierCurveTo(-rx * 0.5, ry * 1.25, -rx, ry * 1.05, -rx, ry * 0.45);
      g.bezierCurveTo(-rx, ry * 0.05, -rx * 0.55, -ry * 0.55, 0, -ry * 1.25);
      g.closePath();
      const fl = g.createRadialGradient(-rx * 0.25, -ry * 0.25, rx * 0.08, 0, ry * 0.35, ry * 1.35);
      fl.addColorStop(0, 'rgba(220,247,255,0.42)');
      fl.addColorStop(0.32, 'rgba(16,84,128,0.48)');
      fl.addColorStop(0.72, 'rgba(56,189,248,0.52)');
      fl.addColorStop(1, 'rgba(205,244,255,0.92)');
      g.fillStyle = fl;
      g.fill();
      g.strokeStyle = 'rgba(224,247,255,0.85)';
      g.lineWidth = 1.1;
      g.stroke();
      const cs = g.createRadialGradient(0, ry * 0.78, 0, 0, ry * 0.78, rx * 0.75);
      cs.addColorStop(0, 'rgba(235,252,255,0.95)');
      cs.addColorStop(0.6, 'rgba(125,211,252,0.45)');
      cs.addColorStop(1, 'rgba(125,211,252,0)');
      g.fillStyle = cs;
      g.beginPath();
      g.ellipse(0, ry * 0.78, rx * 0.65, ry * 0.38, 0, 0, 6.283);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.94)';
      g.beginPath();
      g.ellipse(-rx * 0.36, ry * 0.05, rx * 0.22, ry * 0.36, -0.35, 0, 6.283);
      g.fill();
      g.restore();
    }

    function traceShape(x, y, w, h, r, T, wob, isBar, seed) {
      const rr = Math.min(r, w / 2, h / 2);
      if (isBar) {
        const segs = 18;
        g.beginPath();
        g.moveTo(x - w * 0.08, y + h + 10);
        g.quadraticCurveTo(x, y + h - 2, x, y + h - 12);
        g.lineTo(x, y + rr);
        g.quadraticCurveTo(x, y, x + rr, y);
        for (let i = 1; i < segs; i++) {
          const u = i / segs;
          const px = x + rr + (w - 2 * rr) * u;
          const dy = Math.sin(u * Math.PI) * (Math.sin(T * 4.2 + seed + u * 5) * 2.4 * (0.45 + wob * 2.2));
          g.lineTo(px, y + dy);
        }
        g.quadraticCurveTo(x + w, y, x + w, y + rr);
        g.lineTo(x + w, y + h - 12);
        g.quadraticCurveTo(x + w, y + h - 2, x + w * 1.08, y + h + 10);
        g.closePath();
        return;
      }
      if (r >= 50) {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const rad = Math.min(w, h) / 2;
        g.beginPath();
        for (let i = 0; i <= 32; i++) {
          const a = (i / 32) * 6.283185;
          const dr = 1 + wob * 0.14 * Math.sin(a * 3 + T * 5.5 + seed) + 0.018 * Math.sin(a * 2 - T * 2.6 + seed);
          const px = cx + Math.cos(a) * rad * dr;
          const py = cy + Math.sin(a) * rad * dr;
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.closePath();
        return;
      }
      const ox = wob * 4.5 * Math.sin(T * 6 + seed);
      const oy = wob * 3.5 * Math.cos(T * 5.2 + seed);
      g.beginPath();
      g.moveTo(x + rr, y);
      g.quadraticCurveTo(x + w / 2, y - oy, x + w - rr, y);
      g.quadraticCurveTo(x + w, y, x + w, y + rr);
      g.quadraticCurveTo(x + w + ox, y + h / 2, x + w, y + h - rr);
      g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      g.quadraticCurveTo(x + w / 2, y + h + oy, x + rr, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - rr);
      g.quadraticCurveTo(x - ox, y + h / 2, x, y + rr);
      g.quadraticCurveTo(x, y, x + rr, y);
      g.closePath();
    }

    function drawWaterShape(s, prog, melt, T) {
      const pRaw = Math.max(0, Math.min(1, prog));
      const p = pRaw >= 1 ? 1 : 1 - Math.pow(1 - pRaw, 3) * Math.cos(pRaw * Math.PI * 1.35);
      const wob = Math.sin(pRaw * Math.PI) * (1 - pRaw * 0.65) + melt * 0.75;
      const pyPool = poolBaseY();
      const sw = s.w * W;
      const sh = s.kind === 'pin' ? sw : s.h * H;
      const cx = s.cx * W;
      const targetY = s.cy * H;
      let curY;
      let curW = sw;
      let curH = sh;
      if (s.kind === 'bar') {
        const base = pyPool + 4;
        const fullH = base - (targetY - sh / 2);
        curH = Math.max(8, fullH * Math.max(0, p * (1 - melt * 0.92)));
        curY = base - curH / 2;
        curW = sw * (0.86 + 0.14 * Math.min(1, pRaw * 1.4)) * (1 - melt * 0.18);
      } else {
        const startY = pyPool + sh * 0.35;
        curY = startY + (targetY - startY) * p + melt * melt * (pyPool - targetY + 26);
        const stretch = 1 + Math.sin(pRaw * Math.PI) * 0.18 + melt * 0.35;
        curH = sh * Math.min(1.22, (0.35 + 0.65 * Math.min(1, pRaw * 1.3)) * stretch) * (1 - melt * 0.45);
        curW = sw * (0.65 + 0.35 * Math.min(1, pRaw * 1.3)) * (1 - melt * 0.35);
      }
      const x = cx - curW / 2;
      const y = curY - curH / 2;
      const alpha = Math.min(1, pRaw * 3.2) * Math.max(0, 1 - melt * 1.18);
      if (alpha <= 0.01) return;
      if (s.kind !== 'bar' && pRaw > 0.06 && pRaw < 0.76 && melt < 0.1) {
        const ns = Math.sin(((pRaw - 0.06) / 0.7) * Math.PI);
        const nt = y + curH * 0.86;
        const nb = sampleWave(cx) + 4;
        if (nb > nt + 4) {
          const nw = Math.min(curW * 0.34, 24) * ns;
          const bw = nw * 2.1;
          g.save();
          g.globalAlpha = ns * 0.65;
          g.beginPath();
          g.moveTo(cx - nw, nt);
          g.bezierCurveTo(cx - nw * 0.25, (nt + nb) * 0.5, cx - bw * 0.45, nb - 6, cx - bw, nb + 4);
          g.lineTo(cx + bw, nb + 4);
          g.bezierCurveTo(cx + bw * 0.45, nb - 6, cx + nw * 0.25, (nt + nb) * 0.5, cx + nw, nt);
          g.closePath();
          const ng = g.createLinearGradient(0, nt, 0, nb);
          ng.addColorStop(0, 'rgba(125,211,252,0.52)');
          ng.addColorStop(0.5, 'rgba(56,189,248,0.28)');
          ng.addColorStop(1, 'rgba(14,105,158,0.62)');
          g.fillStyle = ng;
          g.fill();
          g.strokeStyle = 'rgba(224,247,255,0.55)';
          g.lineWidth = 1;
          g.stroke();
          g.restore();
        }
      }
      g.save();
      g.globalAlpha = alpha;
      g.shadowColor = s.glow ? 'rgba(125,211,252,0.55)' : 'rgba(56,189,248,0.32)';
      g.shadowBlur = s.glow ? 26 : 16;
      traceShape(x, y, curW, curH, s.r, T, wob, s.kind === 'bar', s.idx * 1.7);
      const bg = g.createLinearGradient(x, y, x + curW * 0.35, y + curH);
      if (s.glow) {
        bg.addColorStop(0, 'rgba(86,204,255,0.36)');
        bg.addColorStop(0.35, 'rgba(11,64,102,0.68)');
        bg.addColorStop(0.8, 'rgba(14,88,136,0.64)');
        bg.addColorStop(1, 'rgba(125,211,252,0.42)');
      } else {
        bg.addColorStop(0, 'rgba(56,189,248,0.28)');
        bg.addColorStop(0.32, 'rgba(7,38,62,0.72)');
        bg.addColorStop(0.78, 'rgba(9,56,88,0.66)');
        bg.addColorStop(1, 'rgba(56,189,248,0.30)');
      }
      g.fillStyle = bg;
      g.fill();
      g.shadowBlur = 0;
      g.save();
      g.clip();
      g.globalCompositeOperation = 'lighter';
      for (let c = 0; c < 2; c++) {
        const cx1 = x + curW * (0.2 + 0.6 * ((Math.sin(T * 0.75 + s.idx * 1.3 + c * 2.2) + 1) / 2));
        const cy1 = y + curH * (0.25 + 0.55 * ((Math.cos(T * 0.62 + s.idx + c * 1.7) + 1) / 2));
        const cg = g.createRadialGradient(cx1, cy1, 2, cx1, cy1, Math.max(curW, curH) * 0.65);
        cg.addColorStop(0, s.glow ? 'rgba(165,235,255,0.24)' : 'rgba(125,211,252,0.16)');
        cg.addColorStop(1, 'rgba(56,189,248,0)');
        g.fillStyle = cg;
        g.fillRect(x, y, curW, curH);
      }
      const spec = g.createLinearGradient(x, y, x, y + Math.min(curH * 0.42, 38));
      spec.addColorStop(0, 'rgba(235,251,255,0.44)');
      spec.addColorStop(0.45, 'rgba(186,238,255,0.12)');
      spec.addColorStop(1, 'rgba(125,211,252,0)');
      g.fillStyle = spec;
      g.beginPath();
      g.ellipse(x + curW * 0.44, y + 2, curW * 0.58, Math.min(curH * 0.26, 22), 0, 0, Math.PI);
      g.fill();
      const bot = g.createLinearGradient(x, y + curH - 16, x, y + curH);
      bot.addColorStop(0, 'rgba(125,211,252,0)');
      bot.addColorStop(1, s.glow ? 'rgba(186,242,255,0.34)' : 'rgba(125,211,252,0.22)');
      g.fillStyle = bot;
      g.fillRect(x, y + curH - 16, curW, 16);
      g.restore();
      const rim = g.createLinearGradient(x, y, x, y + curH);
      rim.addColorStop(0, s.glow ? 'rgba(235,252,255,0.92)' : 'rgba(210,244,255,0.74)');
      rim.addColorStop(0.5, 'rgba(56,189,248,0.44)');
      rim.addColorStop(1, s.glow ? 'rgba(165,235,255,0.78)' : 'rgba(125,211,252,0.52)');
      traceShape(x, y, curW, curH, s.r, T, wob, s.kind === 'bar', s.idx * 1.7);
      g.strokeStyle = rim;
      g.lineWidth = s.glow ? 1.6 : 1.2;
      g.stroke();
      g.restore();
    }

    function drawBackdrop(k, sa, T) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const px = W * (0.15 + 0.24 * i + 0.08 * Math.sin(T * 0.45 + i * 1.9));
        const py = H * (0.28 + 0.14 * Math.cos(T * 0.38 + i * 2.3));
        const rg = g.createRadialGradient(px, py, 0, px, py, W * 0.26);
        rg.addColorStop(0, 'rgba(56,189,248,0.065)');
        rg.addColorStop(1, 'rgba(56,189,248,0)');
        g.fillStyle = rg;
        g.fillRect(0, 0, W, H);
      }
      g.restore();
      if (k === 1 && sa > 0.02) {
        g.save();
        g.globalAlpha = sa * 0.22;
        g.strokeStyle = '#7dd3fc';
        g.lineWidth = 1;
        for (let x = 24; x < W; x += 32) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, H * 0.86);
          g.stroke();
        }
        for (let y = 24; y < H * 0.86; y += 32) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(W, y);
          g.stroke();
        }
        const pts = [
          [0.52, 0.72],
          [0.6, 0.29],
          [0.73, 0.56],
          [0.86, 0.28],
          [0.91, 0.74],
        ];
        g.globalAlpha = sa * 0.85;
        g.strokeStyle = '#bfefff';
        g.lineWidth = 2.2;
        g.setLineDash([4, 7]);
        g.lineDashOffset = -T * 24;
        g.shadowColor = '#38bdf8';
        g.shadowBlur = 10;
        g.beginPath();
        pts.forEach(([nx, ny], i) => (i ? g.lineTo(nx * W, ny * H) : g.moveTo(nx * W, ny * H)));
        g.stroke();
        g.setLineDash([]);
        g.shadowBlur = 0;
        pts.forEach(([nx, ny], i) => {
          const ph = (T * 0.65 + i * 0.22) % 1;
          g.globalAlpha = sa * (1 - ph) * 0.45;
          g.strokeStyle = '#7dd3fc';
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(nx * W, ny * H, 16 + ph * 28, 0, 6.283);
          g.stroke();
        });
        g.restore();
      }
      if (k === 0 && sa > 0.05) {
        const hs = [0.28, 0.43, 0.35, 0.55, 0.47, 0.69];
        const xs = [0.13, 0.278, 0.426, 0.574, 0.722, 0.87];
        const pts = hs.map((h, i) => [xs[i] * W, (0.865 - h) * H - 8]);
        g.save();
        g.globalAlpha = sa * 0.75;
        g.strokeStyle = '#baf0ff';
        g.lineWidth = 2;
        g.shadowColor = '#38bdf8';
        g.shadowBlur = 12;
        g.beginPath();
        pts.forEach(([px, py], i) => {
          if (i === 0) g.moveTo(px, py);
          else {
            const mx = (pts[i - 1][0] + px) / 2;
            g.bezierCurveTo(mx, pts[i - 1][1], mx, py, px, py);
          }
        });
        g.stroke();
        pts.forEach(([px, py]) => {
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(px, py, 3, 0, 6.283);
          g.fill();
        });
        g.restore();
      }
    }

    function drawPool(T) {
      const base = poolBaseY();
      if (waveUntil) {
        for (let i = 0; i < NW; i++) {
          wv[i] += -0.036 * wy[i];
          wv[i] *= 0.962;
          wy[i] += wv[i];
        }
        for (let pass = 0; pass < 3; pass++) {
          for (let i = 0; i < NW; i++) {
            const l = i > 0 ? wy[i - 1] - wy[i] : 0;
            const r = i < NW - 1 ? wy[i + 1] - wy[i] : 0;
            wy2[i] = wy[i] + 0.24 * (l + r) * 0.35;
          }
          wy.set(wy2);
        }
      }
      g.save();
      g.beginPath();
      g.moveTo(0, H);
      for (let i = 0; i < NW; i++) {
        const x = (i / (NW - 1)) * W;
        const y = base - 6 + wy[NW - 1 - i] * 0.45 + Math.sin(x * 0.015 - T * 1.9) * 3.2;
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      const backG = g.createLinearGradient(0, base - 14, 0, H);
      backG.addColorStop(0, 'rgba(24,132,190,0.34)');
      backG.addColorStop(1, 'rgba(5,36,60,0.65)');
      g.fillStyle = backG;
      g.fill();

      g.beginPath();
      g.moveTo(0, H);
      for (let i = 0; i < NW; i++) {
        const x = (i / (NW - 1)) * W;
        const y = base + wy[i];
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      const frontG = g.createLinearGradient(0, base - 12, 0, H);
      frontG.addColorStop(0, 'rgba(72,198,255,0.40)');
      frontG.addColorStop(0.28, 'rgba(14,104,158,0.68)');
      frontG.addColorStop(1, 'rgba(4,28,48,0.92)');
      g.fillStyle = frontG;
      g.fill();

      g.save();
      g.clip();
      g.globalCompositeOperation = 'lighter';
      for (let c = 0; c < 7; c++) {
        const cx = (((c / 6) * W + Math.sin(T * 0.9 + c * 1.8) * 42) % W + W) % W;
        const rw = 46 + 22 * Math.sin(T * 1.4 + c);
        const cg = g.createRadialGradient(cx, base + 10, 2, cx, base + 24, rw);
        cg.addColorStop(0, 'rgba(186,242,255,0.28)');
        cg.addColorStop(1, 'rgba(56,189,248,0)');
        g.fillStyle = cg;
        g.beginPath();
        g.ellipse(cx, base + 18, rw, 22, 0, 0, 6.283);
        g.fill();
      }
      g.fillStyle = 'rgba(224,247,255,0.42)';
      for (const b of bubbles) {
        if (!still()) b.y -= b.vy * 0.004;
        if (b.y < 0) {
          b.y = 1;
          b.x = Math.random();
        }
        g.beginPath();
        g.arc(b.x * W + Math.sin(T * 2.2 + b.ph) * 4, base + 6 + b.y * (H - base - 6), b.r, 0, 6.283);
        g.fill();
      }
      g.restore();

      g.beginPath();
      for (let i = 0; i < NW; i++) {
        const x = (i / (NW - 1)) * W;
        const y = base + wy[i];
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = 'rgba(228,249,255,0.95)';
      g.lineWidth = 1.8;
      g.shadowColor = '#38bdf8';
      g.shadowBlur = 14;
      g.stroke();
      g.shadowBlur = 0;
      g.restore();
    }

    function spawnSplash(cx, count = 22, power = 1) {
      disturb(cx, 20 * power, 6);
      for (let i = 0; i < count; i++) {
        const side = (i / (count - 1)) * 2 - 1;
        const angle = -Math.PI / 2 + side * (0.85 + Math.random() * 0.32);
        const speed = (3.6 + (1 - Math.abs(side) * 0.45) * 6 + Math.random() * 2.5) * power;
        splashDrops.push({ x: cx + side * 10, y: poolBaseY() - 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 1.5 + Math.random() * 2.6, life: 1 });
      }
      ripples.push({ x: cx, y: poolBaseY() + 2, r: 6, maxR: W * 0.42, alpha: 0.85 });
    }

    function spawnMeltRain(k) {
      getShapes(k).forEach((s) => {
        const n = s.kind === 'pin' ? 2 : 4;
        for (let i = 0; i < n; i++) {
          splashDrops.push({
            x: (s.cx + (Math.random() - 0.5) * s.w * 0.8) * W,
            y: (s.cy + (Math.random() - 0.3) * s.h * 0.4) * H,
            vx: (Math.random() - 0.5) * 0.9,
            vy: 1 + Math.random() * 2.4,
            r: 1.6 + Math.random() * 2.2,
            life: 1,
          });
        }
      });
    }

    let curK = 0;
    let phase = still() ? 'hold' : 'drop';
    let phaseStart = performance.now();
    let crownAlpha = 0;
    let crownX = 0.5;
    const setUIActive = (idx) => btns.forEach((b, i) => b.classList.toggle('on', i === idx));
    const setOverlay = (idx, show) => los.forEach((o, i) => o.classList.toggle('on', show && i === idx));

    function startCycle(idx) {
      curK = idx;
      setUIActive(idx);
      qEl.textContent = Q[idx];
      phase = 'hold';
      setOverlay(idx, true);
      kick();
    }

    btns.forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.k);
        if (k !== curK || phase === 'hold') startCycle(k, false);
      }),
    );

    st.addEventListener('pointerdown', (e) => {
      if (!motion.matches || e.target.closest('button')) return;
      const bounds = st.getBoundingClientRect();
      disturb(e.clientX - bounds.left, 5, 5);
      waveUntil = performance.now() + 1800;
      kick();
    });

    function frame(now) {
      raf = 0;
      if (!W || !H) return;
      const T = still() ? 2.4 : now / 1000;
      const elapsed = now - phaseStart;
      g.clearRect(0, 0, W, H);
      const shapes = getShapes(curK);
      let sa = 0;
      if (still() || phase === 'hold') sa = 1;
      else if (phase === 'rise') sa = Math.max(0, Math.min(1, (elapsed - 360) / 650));
      else if (phase === 'melt') sa = Math.max(0, 1 - elapsed / 260);
      drawBackdrop(curK, sa, T);

      if (!still() && phase === 'type') {
        const swell = Math.min(1, elapsed / 750);
        const r = 3 + swell * 7.5;
        g.save();
        g.fillStyle = 'rgba(125,211,252,0.45)';
        g.beginPath();
        g.moveTo(W / 2 - r * 1.8, 0);
        g.quadraticCurveTo(W / 2, r * 1.1, W / 2 + r * 1.8, 0);
        g.fill();
        g.restore();
        drawDroplet(W / 2, r * 1.05, r * 0.78, r * 1.12, 0.92);
      }

      if (!still() && phase === 'drop') {
        const u = Math.min(1, elapsed / 420);
        const y = 10 + (poolBaseY() - 12) * (u * u);
        drawDroplet(W / 2, y, 8.5 / (0.85 + u * 0.25), 12 * (1 + u * 0.65), 1);
        if (u >= 1) {
          crownAlpha = 1;
          crownX = W / 2;
          spawnSplash(W / 2, 24, 1.05);
          phase = 'rise';
          phaseStart = now;
        }
      }

      if (still() || phase === 'rise' || phase === 'hold' || phase === 'melt') {
        const riseDur = 1050;
        const meltVal = !still() && phase === 'melt' ? Math.min(1, elapsed / 520) : 0;
        shapes.forEach((s, i) => {
          const stag = i * 52;
          const prog = !still() && phase === 'rise' ? Math.max(0, Math.min(1, (elapsed - stag) / (riseDur - stag * 0.45))) : 1;
          drawWaterShape(s, prog, meltVal, T);
        });
        if (!still() && phase === 'rise' && elapsed > 520) setOverlay(curK, true);
        if (!still() && phase === 'rise' && elapsed >= riseDur + 140) {
          phase = 'hold';
          phaseStart = now;
        }
      }

      if (!still() && crownAlpha > 0.01) {
        crownAlpha *= 0.91;
        const inv = 1 - crownAlpha;
        const spread = 18 + inv * 56;
        const ht = 46 * Math.sin(crownAlpha * Math.PI * 0.75);
        const by = poolBaseY() + 2;
        g.save();
        g.globalAlpha = crownAlpha * 0.85;
        g.beginPath();
        g.moveTo(crownX - spread, by);
        g.quadraticCurveTo(crownX - spread * 0.55, by - ht * 0.65, crownX - spread * 0.72, by - ht);
        g.quadraticCurveTo(crownX - spread * 0.25, by - ht * 0.35, crownX, by - ht * 1.25);
        g.quadraticCurveTo(crownX + spread * 0.25, by - ht * 0.35, crownX + spread * 0.72, by - ht);
        g.quadraticCurveTo(crownX + spread * 0.55, by - ht * 0.65, crownX + spread, by);
        g.closePath();
        const cg = g.createLinearGradient(0, by - ht * 1.25, 0, by);
        cg.addColorStop(0, 'rgba(224,249,255,0.85)');
        cg.addColorStop(0.5, 'rgba(56,189,248,0.42)');
        cg.addColorStop(1, 'rgba(14,104,158,0.15)');
        g.fillStyle = cg;
        g.fill();
        g.strokeStyle = 'rgba(235,252,255,0.9)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }

      for (let i = splashDrops.length - 1; i >= 0; i--) {
        const d = splashDrops[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.36;
        d.vx *= 0.992;
        if (phase === 'hold') d.life *= 0.92;
        const wyAt = sampleWave(d.x);
        if ((d.y >= wyAt && d.vy > 0) || d.life < 0.04) {
          if (d.y >= wyAt) disturb(d.x, Math.min(7, d.r * d.vy * 0.24), 2);
          splashDrops.splice(i, 1);
          continue;
        }
        if (d.x < -20 || d.x > W + 20 || d.y > H + 20) {
          splashDrops.splice(i, 1);
          continue;
        }
        drawDroplet(d.x, d.y, d.r * 0.85, d.r * 1.15, Math.min(1, d.life));
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.08 + 1.2;
        rp.alpha *= 0.93;
        if (rp.alpha < 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        g.save();
        g.globalAlpha = rp.alpha;
        g.strokeStyle = '#bfefff';
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(rp.x, rp.y, rp.r, rp.r * 0.24, 0, 0, 6.283);
        g.stroke();
        g.restore();
      }

      drawPool(T);
      if (waveUntil && now < waveUntil && on && !document.hidden) {
        raf = requestAnimationFrame(frame);
      } else if (waveUntil) {
        waveUntil = 0;
        wy.fill(0);
        wv.fill(0);
        raf = requestAnimationFrame(frame);
      }
    }

    function kick() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    watch(st, (v) => {
      on = v;
      if (v) {
        phaseStart = performance.now();
        kick();
      }
    });
    new ResizeObserver(resize).observe(st);
    document.addEventListener('visibilitychange', kick);
    motion.addEventListener?.('change', kick);
    qEl.textContent = Q[0];
    setUIActive(0);
    setOverlay(0, still());
    resize();
  }

    liquidUI();
})();
