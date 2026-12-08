(() => {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Every scene owns one timer. Preserve its remaining reading time when the
  // example leaves the viewport, the page goes into the background, or a dialog opens.
  function present(root, key, steps, { reset, manual, still } = {}) {
    const control = document.querySelector('[data-cp-play="' + key + '"]');
    let index = 0;
    let remaining = steps[0].wait;
    let timeout = 0;
    let deadline = 0;
    let inView = false;
    const targets = new WeakMap();
    let paused = reduced.matches;
    let locked = false;
    const shown = () => inView && !document.hidden && !document.querySelector('dialog[open]');
    function cancel() {
      if (!timeout) return;
      clearTimeout(timeout);
      timeout = 0;
      remaining = Math.max(0, deadline - performance.now());
    }
    function updateControl() {
      const mode = index === steps.length ? 'ended' : paused ? 'paused' : 'playing';
      for (const label of control.children) label.hidden = label.dataset.when !== mode;
    }
    function schedule() {
      if (paused || locked || !shown() || index === steps.length) { cancel(); return; }
      const target = steps[index].target?.();
      if (target && !targets.has(target)) {
        targets.set(target, false);
        observer.observe(target);
      }
      if (target && !targets.get(target)) { cancel(); return; }
      if (timeout) return;
      deadline = performance.now() + remaining;
      timeout = setTimeout(() => {
        timeout = 0;
        if (!shown() || paused || locked) return;
        const advanced = steps[index].run();
        // The native React view may be mounting when a deep link opens.
        if (advanced !== false) index++;
        remaining = advanced === false ? 350 : steps[index]?.wait || 0;
        updateControl();
        schedule();
      }, remaining);
    }
    function takeover(event) {
      if (!event.isTrusted || control.contains(event.target)) return;
      if (event.type === 'pointerdown' && event.pointerType === 'touch' &&
          !event.composedPath().some(node => node.matches?.('button, a, input, select, textarea, [contenteditable]'))) return;
      cancel();
      paused = true;
      if (manual?.() === false) {
        // This document now belongs to the visitor. Only its own explicit
        // reset can replace their notes, even if they leave and come back.
        locked = true;
        control.hidden = true;
      }
      updateControl();
    }
    const surface = root.closest('.ht-feature') || root;
    for (const name of ['pointerdown', 'focusin', 'keydown', 'beforeinput', 'input']) {
      surface.addEventListener(name, takeover, { capture: true, passive: true });
    }
    control.addEventListener('click', () => {
      if (index === steps.length || (paused && root.dataset.cpManual === 'true')) {
        reset?.();
        index = 0;
        remaining = steps[0].wait;
        delete root.dataset.cpManual;
        paused = false;
      } else {
        paused = !paused;
      }
      updateControl();
      schedule();
    });
    if (!window.IntersectionObserver) {
      control.hidden = true;
      still?.();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const rect = entry.intersectionRect;
        const frame = entry.target === root;
        const visible = entry.isIntersecting && rect.height >= Math.min(entry.boundingClientRect.height * .55, frame ? 230 : 55)
          && rect.width >= Math.min(entry.boundingClientRect.width * .55, 150);
        if (frame) inView = visible;
        else targets.set(entry.target, visible);
      }
      schedule();
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    observer.observe(root);
    document.addEventListener('visibilitychange', schedule);
    document.addEventListener('toggle', schedule, true);
    document.addEventListener('close', schedule, true);
    reduced.addEventListener('change', () => {
      if (!reduced.matches || locked) return;
      paused = true;
      cancel();
      if (!root.dataset.cpManual) still?.();
      updateControl();
    });
    if (paused) still?.();
    updateControl();
    return start => {
      cancel();
      delete root.dataset.cpManual;
      index = start;
      remaining = steps[start].wait;
      paused = false;
      updateControl();
      schedule();
    };
  }

  function browserPreview() {
    const root = document.querySelector('[data-cp-browser]');
    if (!root) return;
    const find = selector => root.querySelector(selector);
    const viewTabs = [...root.querySelectorAll('[data-cp-tab]')];
    const modes = [...root.querySelectorAll('[data-cp-mode]')];
    const rows = [...root.querySelectorAll('[data-price]')];
    const filter = find('[data-cp-filter]');
    let hasAgentTab = false;
    let agentStage = 'agent';
    let guideStage = 'answer';

    function show(stage) {
      root.dataset.stage = stage;
      const agent = ['agent', 'filtered', 'result'].includes(stage);
      const ask = stage === 'reading' || stage === 'answer';
      if (agent) {
        hasAgentTab = true;
        agentStage = stage;
      } else {
        guideStage = stage;
      }
      for (const tab of viewTabs) {
        tab.hidden = tab.dataset.cpTab === 'agent' && !hasAgentTab;
        tab.setAttribute('aria-pressed', String(tab.dataset.cpTab === (agent ? 'agent' : 'guide')));
      }
      for (const mode of modes) mode.setAttribute('aria-pressed', String(mode.dataset.cpMode === (ask ? 'ask' : 'do')));
      find('[data-cp-page="guide"]').hidden = agent;
      find('[data-cp-page="shortlist"]').hidden = !agent;
      find('[data-cp-panel="ask"]').hidden = !ask;
      find('[data-cp-panel="do"]').hidden = ask;
      find('[data-cp-answer]').style.visibility = stage === 'reading' ? 'hidden' : '';
      if (ask) find('[data-cp-extract]').textContent = find('[data-cp-source]').textContent;
      find('[data-cp-run]').hidden = stage !== 'task';
      find('[data-cp-working]').hidden = stage !== 'agent' && stage !== 'filtered';
      find('[data-cp-result]').hidden = stage !== 'result';
      filter.checked = stage === 'filtered' || stage === 'result';
      for (const row of rows) {
        row.hidden = filter.checked && row.dataset.motor !== 'mid';
        row.removeAttribute('data-winner');
      }
      if (stage === 'result') {
        const candidates = rows.filter(row => !row.hidden);
        const winner = candidates.reduce((a, b) => Number(a.dataset.price) < Number(b.dataset.price) ? a : b);
        winner.setAttribute('data-winner', '');
        find('[data-cp-winner]').textContent = winner.querySelector('strong').textContent;
        find('[data-cp-price]').textContent = winner.querySelector('b').textContent;
      }
    }
    function reset() {
      hasAgentTab = false;
      agentStage = 'agent';
      show('reading');
    }
    for (const mode of modes) mode.addEventListener('click', () => show(mode.dataset.cpMode === 'ask' ? 'answer' : 'task'));
    for (const tab of viewTabs) tab.addEventListener('click', () => show(tab.dataset.cpTab === 'guide' ? guideStage : agentStage));
    filter.addEventListener('change', () => show(filter.checked ? 'result' : 'agent'));
    reset();
    const runFrom = present(root, 'browser', [
      { wait: 950, run: () => show('answer') },
      { wait: 3900, run: () => show('task') },
      { wait: 2250, run: () => show('agent') },
      { wait: 1650, run: () => show('filtered') },
      { wait: 1450, run: () => show('result') },
    ], { reset, still: () => show('answer'), manual: () => { root.dataset.cpManual = 'true'; } });
    find('[data-cp-run]').addEventListener('click', event => {
      const animated = runFrom && !reduced.matches;
      show(animated ? 'agent' : 'result');
      if (event.detail === 0) find('[data-cp-tab="agent"]').focus({ preventScroll: true });
      if (animated) runFrom(3);
    });
  }

  function boardPreview() {
    const root = document.querySelector('[data-cp-board]');
    if (!root) return;
    const find = selector => root.querySelector(selector);
    const tabs = [...root.querySelectorAll('[data-cp-view]')];
    const chart = find('.cp-chart');
    let pinned = false;
    let choosing = false;
    let view = 'session';

    function draw() {
      const board = view === 'board';
      root.dataset.view = view;
      root.dataset.pinned = String(pinned);
      tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.cpView === view)));
      find('[data-cp-question]').hidden = board;
      find('[data-cp-board-title]').hidden = !board;
      chart.hidden = board && !pinned;
      find('[data-cp-empty]').hidden = !board || pinned;
      find('[data-cp-pin-action="pick"]').hidden = board || pinned || choosing;
      find('[data-cp-choose]').hidden = board || pinned || !choosing;
      find('[data-cp-saved]').hidden = board || !pinned;
      find('[data-cp-board-actions]').hidden = !board;
      find('[data-cp-pin-action="remove"]').hidden = !pinned;
    }
    function open(next) {
      view = next;
      choosing = false;
      draw();
    }
    function choose() {
      choosing = true;
      draw();
    }
    function save() {
      pinned = true;
      choosing = false;
      draw();
      if (reduced.matches || !chart.animate) return;
      // Send a reduced copy of this exact chart into the named board tab.
      const target = tabs.find(tab => tab.dataset.cpView === 'board').getBoundingClientRect();
      const origin = chart.getBoundingClientRect();
      const copy = chart.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.classList.add('cp-flying-chart');
      const frame = root.getBoundingClientRect();
      Object.assign(copy.style, {
        position: 'absolute', left: (origin.left-frame.left)+'px', top: (origin.top-frame.top)+'px',
        width: origin.width+'px', height: origin.height+'px', pointerEvents: 'none',
        zIndex: 1, transformOrigin: 'center', margin: 0,
      });
      root.append(copy);
      const dx = target.left + target.width / 2 - origin.left - origin.width / 2;
      const dy = target.top + target.height / 2 - origin.top - origin.height / 2;
      const motion = copy.animate([
        { transform: 'scale(.92)', opacity: .85 },
        { transform: 'translate('+dx+'px,'+dy+'px) scale(.11)', opacity: .85, offset: .84 },
        { transform: 'translate('+dx+'px,'+dy+'px) scale(.08)', opacity: 0 },
      ], { duration: 600, easing: 'cubic-bezier(.36,.08,.28,1)' });
      motion.onfinish = motion.oncancel = () => copy.remove();
    }
    function reset() {
      pinned = false;
      open('session');
    }
    for (const tab of tabs) tab.addEventListener('click', () => open(tab.dataset.cpView));
    const actions = {
      pick: [choose, 'save'],
      save: [save, 'open'],
      open: [() => open('board'), 'source'],
      source: [() => open('session'), 'open'],
      remove: [() => { pinned = false; draw(); }, 'source'],
    };
    for (const button of root.querySelectorAll('[data-cp-pin-action]')) {
      const [act, next] = actions[button.dataset.cpPinAction];
      button.addEventListener('click', event => {
        act();
        if (event.detail === 0) {
          const target = next === 'open' && !pinned ? 'pick' : next;
          find('[data-cp-pin-action="' + target + '"]').focus({ preventScroll: true });
        }
      });
    }
    reset();
    present(root, 'boards', [
      { wait: 2850, run: choose },
      { wait: 2250, run: save },
      { wait: 3400, run: () => open('board') },
    ], { reset, manual: () => { root.dataset.cpManual = 'true'; } });
  }

  function teamPreview() {
    const root = document.getElementById('team-product');
    const shadow = root?.shadowRoot;
    if (!shadow || !window.mountHydorPreviewSections) {
      const control = document.querySelector('[data-cp-play="team"]');
      if (control) control.hidden = true;
      return;
    }
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/home/companion-team.css';
    shadow.append(stylesheet);
    const find = selector => shadow.querySelector(selector);
    // Mask only the untyped suffix of Maria's inserted sentence. The real
    // editor owns its full, translated text. The caret follows its line breaks.
    let caret = null;
    function clearTyping() {
      window.CSS?.highlights?.delete('cp-team-untyped');
      if (caret) caret.style.transform = '';
      caret = null;
    }
    function reveal(fraction) {
      clearTyping();
      if (fraction >= 1 || reduced.matches || !window.CSS?.highlights || !window.Highlight) return;
      const line = find('.nt-maria-line');
      const text = line?.firstChild;
      if (text?.nodeType !== Node.TEXT_NODE) return;
      const characters = Array.from(text.data);
      const offset = characters.slice(0, Math.round(fraction * characters.length)).join('').length;
      const tail = document.createRange();
      tail.setStart(text, offset);
      tail.setEnd(text, text.length);
      CSS.highlights.set('cp-team-untyped', new Highlight(tail));
      const head = tail.cloneRange();
      head.collapse(true);
      const edge = head.getBoundingClientRect();
      caret = line.querySelector('.nt-caret');
      const end = caret.getBoundingClientRect();
      caret.style.transform = 'translate(' + (edge.left - end.left) + 'px,' + (edge.bottom - end.bottom) + 'px)';
    }
    function edit() {
      const button = find('.nt-paper-action:not(.nt-reset)');
      if (!button) return !!find('.nt-edit-hint');
      button.click();
      root.dataset.cpStep = 'edit';
      requestAnimationFrame(() => {
        if (root.dataset.cpStep === 'edit') reveal(.08);
      });
    }
    function resolve() {
      const button = find('.nt-resolve');
      if (!button) return !!find('.nt-comment-reply');
      root.dataset.cpStep = 'resolved';
      button.click();
    }
    function reset() {
      // Replay is available only while this is the untouched example.
      find('.nt-reset')?.click();
      root.dataset.cpStep = 'caret';
    }
    function manual() {
      clearTyping();
      root.dataset.cpStep = 'manual';
      return false;
    }
    root.dataset.cpStep = 'caret';
    const caretLine = () => find('.nt-maria-line');
    const review = () => find('.nt-comment');
    present(root, 'team', [
      { wait: 1350, target: caretLine, run: edit },
      ...[.27, .48, .72, 1].map(fraction => ({ wait: 220, target: caretLine, run: () => reveal(fraction) })),
      { wait: 1650, target: review, run: () => { root.dataset.cpStep = 'comment'; } },
      { wait: 2850, target: review, run: () => { root.dataset.cpStep = 'review'; } },
      { wait: 1200, target: review, run: resolve },
    ], { reset, manual, still: () => { clearTyping(); root.dataset.cpStep = 'manual'; } });
  }

  browserPreview();
  boardPreview();
  teamPreview();

  const screenshots = {
    browser: ['/img/app-browser.webp', 'Hydor’s desktop Browser with the e-bike review, grouped tabs and Ask in the toolbar.', 'Hydor Browser'],
    boards: ['/img/app-boards.webp', 'A Hydor board with key shop metrics, a daily sales chart and the weather forecast.', 'Hydor Boards'],
  };
  for (const button of document.querySelectorAll('#feature-boards [data-ht-shot]')) {
    button.addEventListener('click', () => window.showHydorImage?.(...screenshots[button.dataset.htShot]));
  }
})();
