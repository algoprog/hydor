// Drive the visible example through its own controls. The pointer stays inside
// the workspace. Buttons receive clicks without moving the visitor's focus.
(() => {
  const section = document.getElementById('workflows');
  const frame = document.getElementById('work-slot');
  const mount = document.getElementById('work-product');
  const toggle = section.querySelector('[data-tour-control="work"]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = document.createElement('span');
  pointer.className = 'work-pointer';
  pointer.setAttribute('aria-hidden', 'true');
  pointer.innerHTML = '<svg viewBox="0 0 22 27"><path d="M2 2l17 12-8 1-4 9z" fill="#c6f7fc" stroke="#132635" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  frame.append(pointer);
  const icons = {
    play: '<path d="m5 3 7 5-7 5z" fill="currentColor"/>',
    pause: '<path d="M5 3v10M11 3v10"/>',
    replay: '<path d="M3 7a5.3 5.3 0 1 1 1 5M2 2v5h5"/>',
  };
  const labels = { play: 'Play demo', pause: 'Pause demo', replay: 'Replay demo' };
  let playing = !motion.matches;
  let pausedByVisitor = false;
  const demonstrated = new Set();
  const takenOver = new Set();
  let finished = false;
  let localOnly = false;
  let phase = 'act';
  let timer;
  let animation;
  let target;
  let moving = false;
  let tourClick = false;
  const visible = new Map();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => visible.set(entry.target, entry));
    schedule();
  }, {threshold: [0, .25, .5, .75, 1]});
  observer.observe(frame);

  function renderButton() {
    const mode = playing ? 'pause' : finished ? 'replay' : 'play';
    if (toggle.dataset.mode === mode) return;
    toggle.title = labels[mode];
    toggle.setAttribute('aria-label', labels[mode]);
    toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16">' + icons[mode] + '</svg>';
    toggle.dataset.mode = mode;
  }
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    timer = null;
    moving = false;
    pointer.classList.remove('shown', 'pressed', 'dragging');
  }
  function stop(done = false) {
    playing = false;
    finished = done;
    cancel();
    renderButton();
  }
  function watch(node) {
    if (node === target) return;
    if (target) {
      observer.unobserve(target);
      visible.delete(target);
    }
    target = node;
    if (node) observer.observe(node);
  }
  function canRun() {
    const entry = visible.get(target);
    const stage = visible.get(frame);
    return playing && !document.hidden && !document.querySelector('dialog[open]') &&
      stage?.isIntersecting && stage.intersectionRect.height >= Math.min(145, stage.boundingClientRect.height * .5) &&
      entry?.isIntersecting && entry.intersectionRatio >= .5;
  }
  function point(node, value) {
    const rect = node.getBoundingClientRect();
    const base = frame.getBoundingClientRect();
    const offset = value == null ? Math.min(rect.width * .52, 90) : 7 + (rect.width - 14) * value / Number(node.max);
    pointer.style.setProperty('--x', rect.left - base.left + offset + 'px');
    pointer.style.setProperty('--y', rect.top - base.top + Math.min(rect.height * .52, 22) + 'px');
  }
  function controls() {
    const root = mount.shadowRoot;
    if (phase === 'result') return root.querySelector('[data-work-outcome]');
    if (phase === 'next') return section.querySelector('[data-work-next]');
    return root.querySelector('[data-work-action]');
  }
  function later(fn, delay) {
    timer = setTimeout(() => { timer = null; fn(); }, delay);
  }
  function finishStep() {
    moving = false;
    watch(controls());
    schedule();
  }
  function scrubTo(node, end) {
    const start = Number(node.value);
    const began = performance.now();
    pointer.classList.add('pressed', 'dragging');
    function update(now) {
      if (!canRun() || !node.isConnected) { cancel(); schedule(); return; }
      const fraction = motion.matches ? 1 : Math.min(1, (now - began) / 820);
      node.value = start + (end - start) * fraction;
      node.dispatchEvent(new Event('input', { bubbles: true }));
      point(node, Number(node.value));
      if (fraction < 1) { animation = requestAnimationFrame(update); return; }
      pointer.classList.remove('dragging');
      if (end === Number(node.max)) phase = 'result';
      finishStep();
    }
    animation = requestAnimationFrame(update);
  }
  function advance() {
    if (!canRun() || !target.isConnected) { cancel(); schedule(); return; }
    const node = target;
    if (phase === 'act') {
      demonstrated.add(mount.dataset.workScene);
      if (node.matches('input[type=range]')) {
        const end = Number(node.value) < 7 ? 7 : 15;
        scrubTo(node, end);
        return;
      } else {
        tourClick = true;
        try { node.click(); } finally { tourClick = false; }
        if (mount.dataset.workScene !== 'research:auto' || node.dataset.done === 'true') phase = 'result';
      }
      pointer.classList.add('pressed');
    } else if (phase === 'result') {
      if (localOnly || mount.dataset.workScene === 'media:video') { stop(true); return; }
      phase = 'next';
    } else {
      tourClick = true;
      try { node.click(); } finally { tourClick = false; }
      phase = 'act';
    }
    finishStep();
  }
  function schedule() {
    if (!playing) return;
    const control = controls();
    // Resuming a completed action must hold its outcome. In particular, never
    // undo an accepted edit or a goal instruction when playback resumes.
    if (phase === 'act' && (control?.disabled || control?.dataset.done === 'true')) phase = 'result';
    watch(controls());
    // A new target receives its first intersection entry on the next frame.
    if (target && !visible.has(target) && !document.hidden && visible.get(frame)?.isIntersecting) return;
    if (!canRun()) { cancel(); return; }
    if (timer || moving) return;
    // Leave the result and its explanation on screen before changing scenes.
    later(() => {
      if (!canRun()) { cancel(); return; }
      moving = true;
      point(target, target.matches('input[type=range]') ? Number(target.value) : null);
      pointer.classList.remove('pressed');
      pointer.classList.add('shown');
      later(advance, 640);
    }, phase === 'next' ? 3100 : phase === 'result' ? 1300 : 1450);
  }
  function genuine(event) {
    if (!event.isTrusted || tourClick) return;
    const path = event.composedPath();
    if (path.includes(toggle)) return;
    if (path.includes(mount)) takenOver.add(mount.dataset.workScene);
    if (!path.includes(mount) && !event.target.closest?.('.work-tabs, #work-scenes, #work-guide, .work-references, #work-expanded')) return;
    localOnly = true;
    stop();
  }
  for (const type of ['pointerdown', 'focusin', 'keydown', 'input']) section.addEventListener(type, genuine, true);
  section.addEventListener('workflowchoice', () => {
    cancel();
    localOnly = true;
    phase = 'act';
    finished = false;
    playing = !pausedByVisitor && !motion.matches;
    const key = mount.dataset.workScene;
    if (playing && demonstrated.has(key) && !takenOver.has(key)) {
      section.dispatchEvent(new CustomEvent('workflowreplay', { detail: { all: false } }));
    }
    renderButton();
    schedule();
  });
  section.addEventListener('workflowchange', () => {
    if (!tourClick) cancel();
    phase = 'act';
    watch(controls());
    schedule();
  });
  toggle.addEventListener('click', () => {
    if (playing) { pausedByVisitor = true; stop(); return; }
    pausedByVisitor = false;
    if (finished) {
      phase = 'act';
      tourClick = true;
      try {
        section.dispatchEvent(new CustomEvent('workflowreplay', { detail: { all: !localOnly } }));
      } finally { tourClick = false; }
    }
    playing = true;
    finished = false;
    renderButton();
    schedule();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) stop();
  });
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('resize', () => { cancel(); schedule(); }, { passive: true });
  document.addEventListener('scroll', () => { cancel(); schedule(); }, { passive: true, capture: true });
  document.addEventListener('toggle', schedule, true);
  document.addEventListener('close', schedule, true);
  renderButton();
  schedule();
})();
