// Glossy water, spring surface and splash physics from the original liquidUI demo.
(() => {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');

  function liquidUI(demo) {
    const st = demo.querySelector('.lq-stage');
    const cv = st.querySelector('canvas');
    const g = cv.getContext('2d');
    if (!g) return;
    const panels = [...demo.querySelectorAll('[data-example]')];
    const questions = [...demo.querySelectorAll('[data-question]')];
    const details = [...demo.querySelectorAll('[data-detail]')];
    const formats = [...demo.querySelectorAll('[data-format]')];
    const playback = demo.querySelector('.lq-playback');
    const answer = demo.querySelector('.lq-answer .lq-stack');
    const selected = [5, 0, 1, 1];
    let shapes = [];
    let W = 0;
    let H = 0;
    let visible = false;
    let raf = 0;
    let lastFrame = null;
    let time = 0;
    let curK = 0;
    let nextK = 0;
    let playing = motion.matches;
    let phase = playing ? 'drop' : 'hold';
    let phaseStart = 0;
    let crownAlpha = 0;
    let crownX = 0;

    const NW = 130;
    const wy = new Float32Array(NW);
    const wv = new Float32Array(NW);
    const wy2 = new Float32Array(NW);
    const splashDrops = [];
    const bubbles = [];
    const ripples = [];

    // Fixed initial positions keep the reduced-motion illustration reproducible.
    for (let i = 0; i < 28; i++) {
      bubbles.push({ x: (i * 0.618 + 0.05) % 1, y: (i * 0.414 + 0.3) % 1, r: 1 + (i % 5) * 0.4, vy: 0.1 + (i % 7) * 0.02, ph: i });
    }

    function resize() {
      const bounds = st.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = bounds.width;
      H = bounds.height;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Measure the actual controls, including hidden panels, so the liquid shares
      // their geometry across screen sizes, translated text, and browser zoom.
      shapes = panels.map(panel => [...panel.querySelectorAll('[data-shape]')].map((el, idx) => {
        const box = el.getBoundingClientRect();
        const kind = el.dataset.shape;
        const point = el.closest('[data-point]');
        return {
          kind, idx, point: point ? Number(point.dataset.point) : -1,
          cx: (box.left - bounds.left + box.width / 2) / W,
          cy: (box.top - bounds.top + box.height / 2) / H,
          w: box.width / W, h: box.height / H,
          r: kind === 'pin' ? 99 : kind === 'bar' ? 12 : 15,
        };
      }));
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
        const pins = shapes[1].filter(s => s.kind === 'pin');
        const origin = pins[0];
        const destination = pins.find(s => s.point === selected[1]);
        g.save();
        g.beginPath();
        g.roundRect(W * 0.47, H * 0.05, W * 0.48, H * 0.76, 14);
        g.clip();
        g.globalAlpha = sa;
        g.fillStyle = '#749faf0e';
        g.fillRect(W * 0.47, 0, W * 0.48, H);
        // West of the lawn, the festival tents cluster around the food hall.
        // A circular plaza marks the fountain at the fork in the walking paths.
        g.save();
        g.translate(W * 0.47, H * 0.05);
        g.scale(W * 0.48, H * 0.76);
        g.lineWidth = 0.006;
        g.fillStyle = '#4eac8e38';
        g.strokeStyle = '#91d9bb50';
        g.beginPath();
        g.moveTo(0.60, 0.03);
        g.bezierCurveTo(0.76, 0.08, 0.86, -0.02, 1.02, 0.03);
        g.lineTo(1.02, 0.65);
        g.bezierCurveTo(0.81, 0.68, 0.72, 0.58, 0.61, 0.48);
        g.bezierCurveTo(0.5, 0.36, 0.53, 0.16, 0.60, 0.03);
        g.fill();
        g.stroke();
        g.fillStyle = '#95d2ab38';
        for (const [x, y] of [[0.64,0.14],[0.68,0.19],[0.88,0.12],[0.92,0.16],[0.93,0.52]]) {
          g.beginPath();
          g.ellipse(x, y, 0.018, 0.025, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#86c4dd26';
        g.strokeStyle = '#a0d8e14d';
        for (const [x, y] of [[0.08,0.2],[0.19,0.11],[0.3,0.07],[0.08,0.33],[0.25,0.35]]) {
          g.beginPath();
          g.moveTo(x - 0.047, y + 0.029);
          g.lineTo(x, y - 0.039);
          g.lineTo(x + 0.047, y + 0.029);
          g.closePath();
          g.fill();
          g.stroke();
          g.beginPath();
          g.moveTo(x, y - 0.039);
          g.lineTo(x + 0.01, y + 0.029);
          g.stroke();
        }
        g.beginPath();
        g.ellipse(0.416, 0.645, 0.10, 0.14, 0, 0, Math.PI * 2);
        g.fillStyle = '#80bcda14';
        g.fill();
        g.strokeStyle = '#a7cadc36';
        g.stroke();
        g.beginPath();
        g.moveTo(0.61, 1.02);
        g.bezierCurveTo(0.68, 0.75, 0.85, 0.88, 1.02, 0.69);
        g.lineWidth = 0.072;
        g.strokeStyle = '#73b9d627';
        g.stroke();
        g.restore();
        for (const pin of pins.slice(1)) {
          const active = pin === destination;
          g.globalAlpha = sa * (active ? 0.95 : 0.32);
          g.strokeStyle = active ? '#c3f3ff' : '#78afbd';
          g.lineWidth = active ? 2.5 : 1.3;
          g.setLineDash(active ? [4, 5] : [2, 5]);
          g.lineDashOffset = -T * 7;
          const mid = (pin.cy + origin.cy) / 2;
          g.beginPath();
          g.moveTo(origin.cx * W, origin.cy * H);
          g.bezierCurveTo(origin.cx * W, mid * H, pin.cx * W, mid * H, pin.cx * W, pin.cy * H);
          g.stroke();
        }
        g.restore();
      }
      if (k === 0 && sa > 0.05) {
        const pts = shapes[k].map(s => [s.cx * W, (s.cy - s.h / 2) * H - 7]);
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

    function drawPool(T, advance) {
      const base = poolBaseY();
      if (advance) {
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
        if (advance) b.y -= b.vy * 0.004;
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
      shapes[k].forEach((s) => {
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

    function display(el, shown) {
      el.classList.toggle('lq-current', shown);
      el.inert = !shown;
    }

    function sync() {
      demo.dataset.phase = phase;
      playback.querySelector('[data-pause]').hidden = !playing;
      playback.querySelector('[data-play]').hidden = playing;
      formats.forEach((button, i) => button.setAttribute('aria-pressed', String(i === nextK)));
      questions.forEach((el, i) => display(el, i === curK));
      const readable = phase === 'hold' || (phase === 'rise' && time - phaseStart >= 720);
      panels.forEach((panel, i) => {
        display(panel, i === curK && readable);
        for (const button of panel.querySelectorAll('[data-point]')) {
          button.setAttribute('aria-pressed', String(Number(button.dataset.point) === selected[i]));
        }
      });
      details.forEach(el => display(el, readable && el.dataset.detail === curK + '-' + selected[curK]));
    }

    function changePhase(value) {
      phase = value;
      phaseStart = time;
      sync();
    }

    function settle() {
      lastFrame = null;
      curK = nextK;
      crownAlpha = 0;
      splashDrops.length = ripples.length = 0;
      wy.fill(0);
      wv.fill(0);
      changePhase('hold');
      kick();
    }

    function pause() {
      if (!playing) return;
      playing = false;
      settle();
      answer.setAttribute('aria-live', 'polite');
    }

    function choose(index) {
      nextK = index;
      if (!motion.matches || curK === index) return settle();
      // Start each requested morph from the shapes currently in the water.
      // A second selection during a melt simply replaces its destination.
      if (phase !== 'melt') {
        spawnMeltRain(curK);
        changePhase('melt');
      } else sync();
      kick();
    }

    demo.addEventListener('pointerdown', e => {
      // Touch scrolling is navigation. A completed tap arrives as a click below.
      if (e.pointerType !== 'touch' && e.button === 0 && !playback.contains(e.target)) pause();
    }, { passive: true });
    demo.addEventListener('focusin', e => {
      if (!playback.contains(e.target) || playback.matches(':focus-visible')) pause();
    });
    demo.addEventListener('click', e => {
      const format = e.target.closest('[data-format]');
      const point = e.target.closest('[data-point]');
      if (playback.contains(e.target)) {
        if (playing) return pause();
        if (!motion.matches) return;
        playing = true;
        answer.setAttribute('aria-live', 'off');
        choose((curK + 1) % panels.length);
      } else if (format) {
        pause();
        choose(Number(format.dataset.format));
      } else if (point) {
        pause();
        selected[curK] = Number(point.dataset.point);
        sync();
        kick();
      } else pause();
    });

    function advancePhase() {
      const elapsed = time - phaseStart;
      if (phase === 'melt' && elapsed >= 520) {
        curK = nextK;
        changePhase('gather');
      } else if (phase === 'gather' && elapsed >= 420) {
        changePhase('drop');
      } else if (phase === 'drop' && elapsed >= 420) {
        crownAlpha = 1;
        crownX = W / 2;
        spawnSplash(crownX, 24, 1.05);
        changePhase('rise');
      } else if (phase === 'rise' && elapsed >= 1260) {
        if (playing) changePhase('hold');
        else settle();
      } else if (phase === 'rise' && elapsed >= 720 && panels[curK].inert) {
        sync();
      } else if (playing && phase === 'hold' && elapsed >= 5000) {
        choose((curK + 1) % panels.length);
      }
    }

    function frame(now) {
      raf = 0;
      if (!visible || document.hidden || !shapes.length) return;
      const advance = motion.matches && (playing || phase !== 'hold');
      // Only visible frames advance the clock. Offscreen time, hidden tabs and
      // long frames cannot skip an example or run its effects in the background.
      if (advance && lastFrame !== null && now - lastFrame < 1000 / 30 - 1) return kick();
      if (advance && lastFrame !== null) time += Math.min(100, now - lastFrame) * (playing ? 1 : 1.6);
      lastFrame = advance ? now : null;
      if (advance) advancePhase();
      const elapsed = time - phaseStart;
      const T = motion.matches ? time / 1000 : 2.4;
      g.clearRect(0, 0, W, H);
      const opacity = phase === 'hold' ? 1 : phase === 'rise' ? Math.max(0, Math.min(1, (elapsed - 360) / 650))
        : phase === 'melt' ? Math.max(0, 1 - elapsed / 260) : 0;
      drawBackdrop(curK, opacity, T);
      if (phase === 'gather') {
        const r = 3 + Math.min(1, elapsed / 420) * 7.5;
        g.save();
        g.fillStyle = 'rgba(125,211,252,0.45)';
        g.beginPath();
        g.moveTo(W / 2 - r * 1.8, 0);
        g.quadraticCurveTo(W / 2, r * 1.1, W / 2 + r * 1.8, 0);
        g.fill();
        g.restore();
        drawDroplet(W / 2, r * 1.05, r * 0.78, r * 1.12, 0.92);
      } else if (phase === 'drop') {
        const u = Math.min(1, elapsed / 420);
        const y = 10 + (poolBaseY() - 12) * u * u;
        drawDroplet(W / 2, y, 8.5 / (0.85 + u * 0.25), 12 * (1 + u * 0.65), 1);
      } else {
        const melt = phase === 'melt' ? Math.min(1, elapsed / 520) : 0;
        shapes[curK].forEach((s, i) => {
          const stagger = i * 52;
          const rise = phase === 'rise' ? Math.max(0, Math.min(1, (elapsed - stagger) / (1050 - stagger * 0.45))) : 1;
          s.glow = s.point === selected[curK];
          drawWaterShape(s, rise, melt, T);
        });
      }

      if (advance && crownAlpha > 0.01) {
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

      drawPool(T, advance);
      if (motion.matches && (playing || phase !== 'hold')) kick();
    }

    function kick() {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    function visibilityChanged() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = null;
      kick();
    }

    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.18;
      visibilityChanged();
    }, { threshold: [0, 0.18] }).observe(st);
    new ResizeObserver(resize).observe(st);
    document.addEventListener('visibilitychange', visibilityChanged);
    motion.addEventListener('change', () => {
      playing = false;
      settle();
    });
    sync();
    resize();
  }

  const demo = document.querySelector('#answers .lq-demo');
  if (demo) liquidUI(demo);
})();
