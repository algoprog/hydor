// The first frame shows the handoff. Only the play button starts the water and moving notes.
(() => {
  const stage = document.getElementById('hw-stage');
  const panel = document.getElementById('hw-pool');
  const button = stage.querySelector('.flow-play');
  const canvas = stage.querySelector('#hw-cs');
  const water = stage.querySelector('#hw-cw');
  const streams = canvas.getContext('2d');
  const waves = water.getContext('2d');
  if (!streams || !waves) return;

  const agents = [...stage.querySelectorAll('.hw-ag')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 759px)');
  let paths = [];
  let width = 0;
  let waveHeight = 0;
  let frame = 0;
  let elapsed = 0;
  let lastTime = 0;
  let visible = false;
  let playing = false;

  function size(surface, context) {
    const rect = surface.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 2);
    surface.width = Math.round(rect.width * scale);
    surface.height = Math.round(rect.height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    return rect;
  }

  function measure() {
    const base = size(canvas, streams);
    waveHeight = size(water, waves).height;
    width = base.width;
    const win = panel.getBoundingClientRect();
    paths = agents.filter(agent => agent.offsetWidth).map((agent, i) => {
      const pos = agent.getBoundingClientRect();
      const left = pos.left < win.left;
      const x = (phone.matches ? pos.left + pos.width / 2 : left ? pos.right : pos.left) - base.left;
      const y = (phone.matches ? pos.bottom : pos.top + pos.height / 2) - base.top;
      const ex = (phone.matches ? win.left + win.width * ((i + 1) / 4) : left ? win.left : win.right) - base.left;
      const ey = (phone.matches ? win.top : win.top + win.height * (.22 + (i % 3) * .26)) - base.top;
      return {x, y, ex, ey, color: agent.style.getPropertyValue('--agent'), note: agent.querySelector('.flow-note').textContent.trim()};
    });
    draw();
  }

  function position(path, t, strand = 0) {
    const smooth = t * t * (3 - 2 * t);
    const spread = Math.sin(Math.PI * t) * (phone.matches ? 4 : 10);
    const offset = spread * (Math.sin(t * 7 + strand * .9 - elapsed) * .55 + strand / 6);
    if (phone.matches) return [path.x + (path.ex - path.x) * smooth + offset, path.y + (path.ey - path.y) * t];
    return [path.x + (path.ex - path.x) * t, path.y + (path.ey - path.y) * smooth + offset];
  }

  function drawStreams() {
    streams.clearRect(0, 0, width, stage.clientHeight);
    streams.lineCap = 'round';
    paths.forEach((path, i) => {
      for (let strand = -3; strand <= 3; strand++) {
        streams.beginPath();
        streams.strokeStyle = path.color;
        streams.globalAlpha = strand === 0 ? .15 : .45;
        streams.lineWidth = strand === 0 ? 8 : 1;
        for (let j = 0; j <= 40; j++) {
          const point = position(path, j / 40, strand);
          if (j) streams.lineTo(...point); else streams.moveTo(...point);
        }
        streams.stroke();
      }
      streams.globalAlpha = .9;
      streams.lineWidth = 1.8;
      const t = (elapsed * .24 + .31 + i * .21) % .95;
      streams.beginPath();
      streams.moveTo(...position(path, t));
      streams.lineTo(...position(path, t + .045));
      streams.stroke();
    });
    streams.globalAlpha = 1;
    // One example on a phone, two on a wide screen. Keep translated labels inside the canvas.
    const examples = phone.matches ? [1] : [Math.floor(elapsed / 3) % 3, 3 + (Math.floor(elapsed / 3) + 1) % 3];
    for (const i of examples) {
      const path = paths[i];
      if (!path) continue;
      const t = .49 + .25 * Math.sin(elapsed * 1.1);
      let [x, y] = position(path, t);
      streams.font = '550 11px Inter, system-ui, sans-serif';
      const w = Math.min(width - 12, streams.measureText(path.note).width + 16);
      x = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, x));
      streams.fillStyle = '#0b1b26';
      streams.beginPath();
      streams.roundRect(x - w / 2, y - 10, w, 20, 10);
      streams.fill();
      streams.strokeStyle = path.color;
      streams.lineWidth = 1;
      streams.stroke();
      streams.fillStyle = '#eaf3f5';
      streams.textAlign = 'center';
      streams.textBaseline = 'middle';
      streams.fillText(path.note, x, y, w - 12);
    }
  }

  function drawWater() {
    const h = waveHeight;
    waves.clearRect(0, 0, width, h);
    ['#18537677', '#174e6dcc', '#143c51', '#102533'].forEach((color, i) => {
      const height = x => h * (.19 + i * .13) + h * .055 * (
        Math.sin(x * .009 + elapsed * (.7 + i * .12) + i * 2) +
        .55 * Math.sin(x * .023 - elapsed * .82 + .5 * i));
      waves.beginPath();
      for (let x = 0; x <= width + 5; x += 5) {
        if (x) waves.lineTo(x, height(x)); else waves.moveTo(x, height(x));
      }
      waves.strokeStyle = i === 3 ? '#8bdbe8' : '#568497';
      waves.lineWidth = i === 3 ? 1.3 : .8;
      waves.stroke();
      waves.lineTo(width + 5, h);
      waves.lineTo(0, h);
      waves.fillStyle = color;
      waves.fill();
    });
  }

  function draw() { drawStreams(); drawWater(); }
  function tick(now) {
    frame = 0;
    if (!playing || !visible || document.hidden) { lastTime = 0; return; }
    if (lastTime) elapsed += Math.min(now - lastTime, 64) / 1000;
    lastTime = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    button.hidden = reduced.matches;
    if (reduced.matches) playing = false;
    button.setAttribute('aria-pressed', String(playing));
    button.querySelector('[data-flow-start]').hidden = playing;
    button.querySelector('[data-flow-stop]').hidden = !playing;
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  button.addEventListener('click', () => { playing = !playing; sync(); });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(stage);
  const resize = new ResizeObserver(measure);
  [stage, panel, ...agents].forEach(element => resize.observe(element));
  document.fonts?.ready.then(measure);
  measure();
  sync();
})();
