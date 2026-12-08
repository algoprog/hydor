/* The hero: memory flows one way, from each agent into the Hydor window, over a pool of water. Streams are drawn on
 * one canvas and the waves on another; each agent's note travels its stream only through the open space between
 * the agent and the window, so it never covers a name. It moves only while on screen. */
(() => {
  const stage = document.getElementById('hw-stage');
  const panel = document.getElementById('hw-pool');
  const canvas = document.getElementById('hw-cs');
  const water = document.getElementById('hw-cw');
  if (!stage || !panel || !canvas || !water) return;
  const streams = canvas.getContext('2d');
  const waves = water.getContext('2d');
  if (!streams || !waves) return;

  const agents = [...stage.querySelectorAll('.hw-ag')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 1120px)');
  const waveLayers = [
    ['#2182b2', .30, 1, .55],
    ['#166b98', .47, 1.4, -.75],
    ['#10587e', .72, 1.9, .95],
    ['#12374b', 1, 2.5, -1.2],
  ];
  const NOTE = 3.4; // seconds a note takes to cross
  let paths = [];
  let width = 0;
  let height = 0;
  let waveWidth = 0;
  let waveHeight = 0;
  let elapsed = 0;
  let frame = 0;
  let lastTime = 0;
  let visible = false;
  let horizontal = false;

  function size(surface, context) {
    const rect = surface.getBoundingClientRect();
    const scale = Math.min(2, devicePixelRatio || 1);
    surface.width = Math.max(1, Math.round(rect.width * scale));
    surface.height = Math.max(1, Math.round(rect.height * scale));
    context.setTransform(scale, 0, 0, scale, 0, 0);
    return rect;
  }

  function measure() {
    const base = size(canvas, streams);
    width = base.width;
    height = base.height;
    const pool = size(water, waves);
    waveWidth = pool.width;
    waveHeight = pool.height;
    horizontal = wide.matches;
    const win = panel.getBoundingClientRect();
    const shown = agents.filter(agent => agent.offsetWidth);
    paths = shown.map((agent, i) => {
      const chip = agent.querySelector('.flow-source').getBoundingClientRect();
      const box = agent.getBoundingClientRect();
      const note = agent.querySelector('.flow-note');
      const nw = note.offsetWidth;
      const nh = note.offsetHeight;
      const p = { note, nw, nh, color: agent.style.getPropertyValue('--agent'), seed: i * 1.3,
        cx: box.left + box.width / 2 - base.left, cy: box.top + box.height / 2 - base.top };
      if (horizontal) {
        const left = chip.left < win.left;
        p.x = (left ? chip.right : chip.left) - base.left;
        p.y = chip.top + chip.height / 2 - base.top;
        p.ex = (left ? win.left + 14 : win.right - 14) - base.left;
        p.ey = win.top - base.top + win.height * (.22 + (i % 3) * .26);
        const span = Math.abs(p.ex - p.x);
        p.t0 = (nw / 2 + 12) / span;
        p.t1 = 1 - (nw / 2 + 12 + 14) / span;
        p.start = (i % 3) * NOTE + (left ? 0 : NOTE / 2);
        p.cycle = 3 * NOTE;
      } else {
        p.x = chip.left + chip.width / 2 - base.left;
        p.y = chip.bottom - base.top;
        p.ex = win.left + win.width * ((i + .5) / shown.length) - base.left;
        p.ey = win.top - base.top + 6;
        const span = Math.abs(p.ey - p.y);
        p.t0 = (nh / 2 + 8) / span;
        p.t1 = 1 - (nh / 2 + 14) / span;
        p.start = i * NOTE;
        p.cycle = shown.length * NOTE;
      }
      if (p.t0 > p.t1) p.t0 = p.t1 = (p.t0 + p.t1) / 2;
      return p;
    });
    draw();
  }

  // The braid drifts across the path's normal; progress along its main axis is strictly inward.
  function point(p, t, strand, time) {
    const smooth = t * t * (3 - 2 * t);
    const envelope = Math.sin(t * Math.PI) * (horizontal ? 13 : 7);
    const offset = envelope * (strand * .13 + .5 * Math.sin(t * 7 - time * 1.4 + strand * 1.9 + p.seed));
    return horizontal
      ? [p.x + (p.ex - p.x) * t, p.y + (p.ey - p.y) * smooth + offset]
      : [p.x + (p.ex - p.x) * smooth + offset, p.y + (p.ey - p.y) * t];
  }

  function drawStreams(time) {
    streams.clearRect(0, 0, width, height);
    streams.lineCap = 'round';
    streams.lineJoin = 'round';
    paths.forEach((p, i) => {
      streams.strokeStyle = p.color;
      for (let strand = -3; strand <= 3; strand++) {
        streams.globalAlpha = strand === 0 ? .07 : .3 + .12 * Math.sin(time * .9 + strand + p.seed) ** 2;
        streams.lineWidth = strand === 0 ? (horizontal ? 20 : 12) : 1.2;
        streams.beginPath();
        for (let j = 0; j <= 32; j++) {
          const pos = point(p, j / 32, strand, time);
          if (j) streams.lineTo(pos[0], pos[1]); else streams.moveTo(pos[0], pos[1]);
        }
        streams.stroke();
      }
      // Droplets run inward along the strands.
      for (let j = 0; j < (horizontal ? 5 : 3); j++) {
        const t = (time * (.2 + .012 * j) + j * .229 + i * .137) % 1;
        const tail = Math.max(0, t - .05);
        const strand = j - 2;
        const a = point(p, tail, strand, time);
        const b = point(p, t, strand, time);
        streams.beginPath();
        streams.moveTo(a[0], a[1]);
        streams.lineTo(b[0], b[1]);
        streams.globalAlpha = Math.min(1, t * 10, (1 - t) * 9) * .9;
        streams.strokeStyle = j % 2 === 0 ? '#e1f6fc' : p.color;
        streams.lineWidth = j % 2 === 0 ? 1.9 : 2.6;
        streams.stroke();
      }
      // The agent's note crosses the open stretch of its stream once per cycle.
      const local = ((time - p.start) % p.cycle + p.cycle) % p.cycle;
      const k = local / NOTE;
      const alpha = k >= 1 ? 0 : Math.max(0, Math.min(1, k * 6, (1 - k) * 6));
      if (alpha || p.note.style.opacity !== '0') {
        p.note.style.opacity = String(alpha);
        if (alpha) {
          const e = Math.min(1, k);
          const t = p.t0 + (p.t1 - p.t0) * (e * e * (3 - 2 * e));
          const [x, y] = point(p, t, 0, time);
          const safeX = Math.max(p.nw / 2 + 4, Math.min(width - p.nw / 2 - 4, x));
          p.note.style.transform = `translate(calc(-50% + ${(safeX - p.cx).toFixed(1)}px), calc(-50% + ${(y - p.cy).toFixed(1)}px))`;
        }
      }
    });
    streams.globalAlpha = 1;
  }

  function drawWater(time) {
    const h = waveHeight;
    const width = waveWidth;
    if (!width || !h) return;
    waves.clearRect(0, 0, width, h);
    waveLayers.forEach(([color, alpha, frequency, speed], i) => {
      const y = h * (.2 + i * .105);
      const amplitude = (horizontal ? 8 : 5) * (1 - .14 * i);
      const k = .0052 * frequency;
      waves.beginPath();
      for (let x = 0; x <= width + 6; x += 6) {
        const crest = y + amplitude * (Math.sin(x * k + time * speed + 2 * i)
          + .5 * Math.sin(x * k * 2.3 - time * speed * 1.4 + i)
          + .22 * Math.sin(x * k * 4.7 + time * 1.9 + 3 * i));
        if (x) waves.lineTo(x, crest); else waves.moveTo(x, crest);
      }
      waves.globalAlpha = i === 3 ? .86 : .32;
      waves.strokeStyle = '#a9e4fa';
      waves.lineWidth = i === 3 ? 1.5 : 1;
      waves.stroke();
      waves.lineTo(width + 6, h);
      waves.lineTo(0, h);
      if (i === 3) {
        const gradient = waves.createLinearGradient(0, y - amplitude, 0, h);
        gradient.addColorStop(0, '#164966ee');
        gradient.addColorStop(1, '#05080c');
        waves.fillStyle = gradient;
      } else {
        waves.fillStyle = color;
      }
      waves.globalAlpha = alpha;
      waves.fill();
    });
    waves.globalAlpha = 1;
  }

  function draw() {
    const time = reduced.matches ? 4 : elapsed;
    drawStreams(time);
    drawWater(time);
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (lastTime) elapsed += Math.min(100, now - lastTime) / 1000;
    lastTime = now;
    draw();
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (reduced.matches) draw();
    else if (visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener?.('change', sync);
  wide.addEventListener?.('change', measure);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(stage);
  const resize = new ResizeObserver(measure);
  [stage, panel, water].forEach(element => resize.observe(element));
  document.fonts?.ready.then(measure);
  measure();
})();
