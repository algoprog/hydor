// Streams keep their origin, destination and clock across resizes. Only visible time advances them.
(() => {
  const stage = document.getElementById('hw-stage');
  const panel = document.getElementById('hw-pool');
  const canvas = document.getElementById('hw-cs');
  const water = document.getElementById('hw-cw');
  const streams = canvas.getContext('2d');
  const waves = water.getContext('2d');
  if (!streams || !waves) return;

  const agents = [...stage.querySelectorAll('.hw-ag')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const vertical = matchMedia('(max-width: 899px)');
  const waveLayers = [
    ['#2182b2', .30, 1, .55],
    ['#166b98', .47, 1.4, -.75],
    ['#10587e', .72, 1.9, .95],
    ['#12374b', 1, 2.5, -1.2],
  ];
  const notePhases = [.14, .77, .46, .61, .29, .94];
  let paths = [];
  let width = 0;
  let height = 0;
  let waveHeight = 0;
  let elapsed = 0;
  let frame = 0;
  let lastTime = 0;
  let visible = false;
  let paused = false;

  function size(surface, context) {
    const rect = surface.getBoundingClientRect();
    const scale = Math.min(2, devicePixelRatio || 1);
    surface.width = Math.round(rect.width * scale);
    surface.height = Math.round(rect.height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    return rect;
  }

  function measure() {
    const base = size(canvas, streams);
    width = base.width;
    height = base.height;
    waveHeight = size(water, waves).height;
    const win = panel.getBoundingClientRect();
    paths = agents.filter(agent => agent.offsetWidth).map((agent, i) => {
      const rect = agent.getBoundingClientRect();
      const left = rect.left < win.left;
      const cx = rect.left + rect.width / 2 - base.left;
      const cy = rect.top + rect.height / 2 - base.top;
      const x = vertical.matches ? cx : (left ? rect.right : rect.left) - base.left;
      const y = vertical.matches ? rect.bottom - base.top : cy;
      const ex = vertical.matches
        ? win.left + win.width * (.19 + i * .31) - base.left
        : (left ? win.left + 14 : win.right - 14) - base.left;
      const ey = vertical.matches ? win.top - base.top + 12 : win.top - base.top + win.height * (.20 + i % 3 * .25);
      const note = agent.querySelector('.flow-note');
      return { x, y, ex, ey, cx, cy, color: agent.style.getPropertyValue('--agent'), note, half: note.offsetWidth / 2 };
    });
    draw();
  }

  // The braid drifts across the path's normal. Progress along its main axis is strictly inward.
  function point(p, t, strand, seed, time) {
    const smooth = t * t * (3 - 2 * t);
    const envelope = Math.sin(t * Math.PI) * (vertical.matches ? 7 : 13);
    const offset = envelope * (strand * .13 + .50 * Math.sin(t * 7 - time * 1.4 + strand * 1.9 + seed));
    return vertical.matches
      ? [p.x + (p.ex - p.x) * smooth + offset, p.y + (p.ey - p.y) * t]
      : [p.x + (p.ex - p.x) * t, p.y + (p.ey - p.y) * smooth + offset];
  }

  function drawStreams(time) {
    streams.clearRect(0, 0, width, height);
    streams.lineCap = 'round';
    streams.lineJoin = 'round';
    const upright = vertical.matches;
    paths.forEach((p, i) => {
      const seed = i * 1.3;
      streams.strokeStyle = p.color;
      for (let strand = -3; strand <= 3; strand++) {
        streams.globalAlpha = strand === 0 ? .065 : .34 + .12 * Math.sin(time * .9 + strand + seed) ** 2;
        streams.lineWidth = strand === 0 ? (upright ? 12 : 20) : 1.2;
        streams.beginPath();
        for (let j = 0; j <= 32; j++) {
          const pos = point(p, j / 32, strand, seed, time);
          if (j) streams.lineTo(...pos); else streams.moveTo(...pos);
        }
        streams.stroke();
      }

      for (let j = 0; j < (upright ? 3 : 5); j++) {
        const t = (time * (.19 + .012 * j) + j * .229 + i * .137) % 1;
        const tail = Math.max(0, t - .045);
        const strand = j - 2;
        streams.beginPath();
        streams.moveTo(...point(p, tail, strand, seed, time));
        streams.lineTo(...point(p, t, strand, seed, time));
        streams.globalAlpha = Math.min(1, t * 10, (1 - t) * 9) * .9;
        streams.strokeStyle = j % 2 === 0 ? '#e1f6fc' : p.color;
        streams.lineWidth = j % 2 === 0 ? 1.9 : 2.6;
        streams.stroke();
      }

      // Each note crosses once per cycle, then stays invisible until its own node emits it again.
      const cycle = upright ? 10.8 : 9.4;
      const phase = upright ? [.16, .82, .49][i] : notePhases[i];
      const progress = ((time / cycle + phase) % 1) / (upright ? .32 : .46);
      const alpha = Math.max(0, Math.min(1, progress * 7, (1 - progress) * 5));
      if (alpha || p.note.style.opacity !== '0') {
        p.note.style.opacity = String(alpha);
        if (alpha) {
          const t = Math.min(1, progress);
          const smooth = t * t * (3 - 2 * t);
          const x = p.x + (p.ex - p.x) * (upright ? smooth : t);
          const y = p.y + (p.ey - p.y) * (upright ? t : smooth);
          const safeX = Math.max(p.half + 4, Math.min(width - p.half - 4, x));
          p.note.style.transform = `translate(calc(-50% + ${safeX - p.cx}px),calc(-50% + ${y - p.cy}px))`;
        }
      }
    });
    streams.globalAlpha = 1;
  }

  function drawWater(time) {
    const h = waveHeight;
    if (!width || !h) return;
    waves.clearRect(0, 0, width, h);
    waveLayers.forEach(([color, alpha, frequency, speed], i) => {
      const y = h * (.20 + i * .105);
      const amplitude = (vertical.matches ? 5 : 8) * (1 - .14 * i);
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
        gradient.addColorStop(0, '#164966dd');
        gradient.addColorStop(1, '#101c25');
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
    const time = reduced.matches ? 0 : elapsed;
    drawStreams(time);
    drawWater(time);
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - lastTime < 1000 / 32) return;
    if (lastTime) elapsed += Math.min(100, now - lastTime) / 1000;
    lastTime = now;
    draw();
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (reduced.matches) draw();
    else if (visible && !document.hidden && !paused) frame = requestAnimationFrame(tick);
  }

  // Tapping the illustration lets the reader inspect it without any movement.
  stage.addEventListener('click', event => {
    if (event.isTrusted) { paused = true; sync(); }
  });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(stage);
  const resize = new ResizeObserver(measure);
  [stage, panel, ...agents].forEach(element => resize.observe(element));
  document.fonts?.ready.then(measure);
  measure();
})();
