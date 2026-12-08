/* The homepage's demos. Every example is static HTML, translated with the page; this script only plays it.
 * data-at / data-until (ms) show an element for part of a demo, data-cue / data-cue-until mark it (.cue),
 * data-stream reveals a reply word by word, data-type types a line, data-count counts up to its number, and
 * data-progress="from to" runs the CSS variable --p from 0 to 1 between those two times.
 * A demo moves only while it is on screen, the tab is visible and the reader has not paused it; with reduced
 * motion it shows its end state. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const num = (v, d) => (v == null || v === '' ? d : Number(v));
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter(document.documentElement.lang || 'en', { granularity: 'word' }) : null;

  /** The words of an element as spans (made once), inline elements kept. */
  function words(el) {
    if (el._words) return el._words;
    const texts = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);
    const out = [];
    for (const node of texts) {
      if (!node.data.trim()) continue;
      const parts = segmenter ? Array.from(segmenter.segment(node.data), s => s.segment) : node.data.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      let cur = null;
      for (const part of parts) {
        if (!part) continue;
        if (!cur || /[\p{L}\p{N}]/u.test(part)) {
          cur = document.createElement('span');
          cur.className = 'w';
          frag.append(cur);
          out.push(cur);
        }
        cur.textContent += part;
      }
      node.replaceWith(frag);
    }
    el._words = out;
    return out;
  }

  /** A demo's timed elements, and render(t) to put them in their state at t. Returns whether anything appeared,
   * disappeared or was typed (the layout may have changed). */
  function timeline(root) {
    const timed = (sel, at, until) => [...root.querySelectorAll(sel)].map(el => ({ el, at: num(el.dataset[at], 0), until: num(el.dataset[until], Infinity), on: null }));
    const items = timed('[data-at], [data-until]', 'at', 'until');
    const cues = timed('[data-cue]', 'cue', 'cueUntil');
    const streams = [...root.querySelectorAll('[data-stream]')].map(el => ({ at: num(el.dataset.at, 0), list: words(el), shown: -1 }));
    const typed = [...root.querySelectorAll('[data-type]')].map(el => {
      const target = el.querySelector('.doc-typed') || el;
      target._full ??= target.textContent;
      return { target, chars: Array.from(target._full), at: num(el.dataset.type, 0), dur: num(el.dataset.typeDur, 1200), shown: -1 };
    });
    const counts = [...root.querySelectorAll('[data-count]')].map(el => {
      el._full ??= el.textContent;
      return { el, to: Number(el._full.replace(/[^\d.]/g, '')), at: num(el.parentElement?.closest('[data-at]')?.dataset.at, 0), shown: null };
    });
    const progress = [...root.querySelectorAll('[data-progress]')].map(el => {
      const [from, to] = el.dataset.progress.split(/\s+/).map(Number);
      return { el, from, to, shown: null };
    });
    function render(t) {
      let changed = false;
      for (const it of items) {
        const on = t >= it.at && t < it.until;
        if (on !== it.on) { it.on = on; it.el.classList.toggle('is-on', on); changed = true; }
      }
      for (const it of cues) {
        const on = t >= it.at && t < it.until;
        if (on !== it.on) { it.on = on; it.el.classList.toggle('cue', on); }
      }
      for (const s of streams) {
        const n = t < s.at ? 0 : Math.min(s.list.length, Math.floor((t - s.at) / 42) + 1);
        if (n !== s.shown) { s.list.forEach((w, i) => w.classList.toggle('on', i < n)); s.shown = n; }
      }
      for (const ty of typed) {
        const n = t < ty.at ? 0 : Math.min(ty.chars.length, Math.ceil(ty.chars.length * (t - ty.at) / ty.dur));
        if (n !== ty.shown) { ty.target.textContent = ty.chars.slice(0, n).join(''); ty.shown = n; changed = true; }
      }
      for (const c of counts) {
        const k = Math.max(0, Math.min(1, (t - c.at) / 700));
        const v = k >= 1 ? c.el._full : String(Math.round(c.to * (1 - (1 - k) ** 3)));
        if (v !== c.shown) { c.el.textContent = v; c.shown = v; }
      }
      for (const p of progress) {
        const v = Math.round(Math.max(0, Math.min(1, (t - p.from) / (p.to - p.from))) * 1000) / 1000;
        if (v !== p.shown) { p.el.style.setProperty('--p', String(v)); p.shown = v; }
      }
      return changed;
    }
    return { render, items };
  }

  // One clock for every demo on screen.
  const players = new Set();
  let raf = 0;
  let last = 0;
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    let any = false;
    for (const p of players) if (p.running()) { p.advance(dt); any = true; }
    if (any) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const seen = new IntersectionObserver(entries => {
    for (const e of entries) {
      const p = e.target._player;
      if (p) { p.visible = e.isIntersecting; if (p.visible) wake(); }
    }
  }, { threshold: .15 });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  reduced.addEventListener?.('change', () => { players.forEach(p => p.draw()); wake(); });

  class Player {
    constructor(root, { toggle, onEnd, onFrame, loop = true } = {}) {
      Object.assign(this, { root, toggle, onEnd, onFrame, loop, t: 0, dur: 1, tl: null, visible: false, paused: false, held: false });
      root.classList.add('demo-ready');
      root._player = this;
      toggle?.addEventListener('click', () => this.pause(!this.paused));
      players.add(this);
      seen.observe(root);
    }
    use(tl, dur) { this.tl = tl; this.dur = dur; this.t = 0; this.held = false; this.draw(); wake(); }
    draw() {
      if (!this.tl) return;
      const t = reduced.matches ? this.dur : this.t;
      const changed = this.tl.render(t);
      this.onFrame?.(t, changed);
    }
    running() { return this.visible && !this.paused && !this.held && !document.hidden && !reduced.matches && !!this.tl; }
    advance(dt) {
      this.t += dt;
      if (this.t >= this.dur) {
        if (this.onEnd) { this.onEnd(); return; }
        if (this.loop) this.t = 0;
        else { this.t = this.dur; this.held = true; }
      }
      this.draw();
    }
    pause(paused) {
      this.paused = paused;
      this.toggle?.toggleAttribute('data-paused', paused);
      this.root.classList.toggle('is-paused', paused);
      if (!paused) wake();
    }
  }

  /** Arrow keys, Home and End move between a tab list's tabs and choose the one they reach. */
  function arrowKeys(tabs, choose) {
    tabs.forEach((tab, i) => tab.addEventListener('keydown', event => {
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      next.focus();
      choose(next);
    }));
  }

  /** A recording's waveform: speech, filler words and pauses with background noise in them. */
  function waveform(el) {
    if (el.childElementCount) return;
    const pattern = 'sssssssssffsssssssssspppppppsssssssssssffssssssssppppppsssssssssssspppppsssssss';
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let run = 0;
    [...pattern].forEach((c, i) => {
      run = c === 'p' && pattern[i - 1] === 'p' ? run + 1 : 0;
      const bar = document.createElement('i');
      const h = c === 's' ? .28 + .68 * Math.abs(Math.sin(i * .61)) * (.55 + .45 * rnd()) : c === 'f' ? .3 + .3 * rnd() : .12 + .1 * rnd();
      bar.style.setProperty('--h', h.toFixed(3));
      if (c === 'f') bar.className = 'fl';
      if (c === 'p') bar.className = run >= 2 ? 'ps nz cut' : 'ps nz';
      el.append(bar);
    });
  }

  // What do you use AI for?
  const work = document.getElementById('work');
  if (work) {
    const tabs = [...work.querySelectorAll('.work-cats [data-cat]')];
    const lists = [...work.querySelectorAll('.work-steps')];
    const steps = [...work.querySelectorAll('.work-steps [data-scene]')];
    const scenes = new Map([...work.querySelectorAll('.scene')].map(s => [s.dataset.scene, s]));
    const labels = [...work.querySelectorAll('.win-title [data-scene], .win-agent [data-scene], .work-guide[data-scene]')];
    const panel = work.querySelector('.work-panel');
    const body = work.querySelector('.win-body');
    const field = work.querySelector('.compose-field');
    const typedText = work.querySelector('.compose-text');
    const prepared = new Map();
    let current = null;
    let bar = null;
    let shownChars = -1;

    const prepare = id => {
      if (prepared.has(id)) return prepared.get(id);
      const scene = scenes.get(id);
      const bubble = scene.querySelector('[data-prompt]');
      const chars = Array.from(bubble ? bubble.textContent.trim().replace(/\s+/g, ' ') : '');
      const typeDur = Math.min(1000, chars.length * 20);
      const send = 220 + typeDur + 180;
      if (bubble) bubble.dataset.at = String(send);
      scene.querySelectorAll('[data-wave]').forEach(waveform);
      const entry = { scene, chars, typeDur, send, dur: num(scene.dataset.dur, 9000), offset: 0, tl: timeline(scene) };
      prepared.set(id, entry);
      return entry;
    };
    // Keeps the newest part of the example in view, as a session scrolls.
    const follow = e => {
      if (reduced.matches) return;
      const top = e.scene.getBoundingClientRect().top;
      let bottom = 0;
      // An element shown until a time is on from the start, but not on screen while a part around it waits to appear.
      for (const it of e.tl.items) if (it.on && it.el.getClientRects().length && !it.el.parentElement.closest('[data-at]:not(.is-on), [data-until]:not(.is-on)')) bottom = Math.max(bottom, it.el.getBoundingClientRect().bottom - top);
      const offset = Math.max(0, Math.round(bottom + 20 - body.clientHeight));
      if (Math.abs(offset - e.offset) > 2) { e.offset = offset; e.scene.style.transform = offset ? `translateY(${-offset}px)` : ''; }
    };
    const player = new Player(work, {
      toggle: work.querySelector('.work-ctrl .play-toggle'),
      onEnd: () => {
        const order = steps.map(b => b.dataset.scene);
        show(order[(order.indexOf(current) + 1) % order.length]);
      },
      onFrame: (t, changed) => {
        const e = prepared.get(current);
        const n = t < 220 || t >= e.send ? 0 : Math.min(e.chars.length, Math.ceil(e.chars.length * (t - 220) / e.typeDur));
        if (n !== shownChars) { typedText.textContent = e.chars.slice(0, n).join(''); field.classList.toggle('has-text', n > 0); shownChars = n; }
        bar?.style.setProperty('--p', Math.min(1, t / e.dur).toFixed(4));
        if (changed) follow(e);
      },
    });
    function show(id) {
      const e = prepare(id);
      const cat = steps.find(b => b.dataset.scene === id).closest('.work-steps').dataset.cat;
      current = id;
      tabs.forEach(b => { const on = b.dataset.cat === cat; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      lists.forEach(l => { l.hidden = l.dataset.cat !== cat; });
      steps.forEach(b => { if (b.dataset.scene === id) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      bar = work.querySelector('.work-steps [aria-current] .ws-bar');
      scenes.forEach((s, sid) => { s.hidden = sid !== id; });
      labels.forEach(l => { l.hidden = l.dataset.scene !== id; });
      panel.setAttribute('aria-labelledby', 'wt-' + cat);
      e.offset = 0;
      e.scene.style.transition = 'none';
      e.scene.style.transform = '';
      void e.scene.offsetHeight;
      e.scene.style.transition = '';
      body.style.overflowY = reduced.matches ? 'auto' : '';
      body.scrollTop = 0;
      shownChars = -1;
      player.use(e.tl, e.dur);
    }
    const choose = tab => show(steps.find(b => b.closest('.work-steps').dataset.cat === tab.dataset.cat).dataset.scene);
    tabs.forEach(tab => tab.addEventListener('click', () => { choose(tab); player.pause(false); }));
    arrowKeys(tabs, choose);
    steps.forEach(b => b.addEventListener('click', () => { show(b.dataset.scene); player.pause(false); }));
    // Links into the page (#goals, #swarms, #research, #editors) open their example.
    const links = { 'code/goals': 'code-goal', 'code/swarms': 'code-swarm', 'research/auto': 'res-evolve', 'docs/latex': 'docs-latex', 'media/video': 'media-video' };
    window.openHydorWorkflow = (cat, tool) => {
      const id = links[`${cat}/${tool}`] || steps.find(b => b.closest('.work-steps').dataset.cat === cat)?.dataset.scene;
      if (id) { show(id); player.pause(false); }
    };
    show('code-fix');
  }

  // Shared memory: the earlier session saves a note, the new one starts from it.
  const mem = document.getElementById('memory-handoff');
  if (mem) {
    const at = { 1: 400, 2: 1200, 3: 2500, 4: 3900, 5: 4700, 6: 5400, 7: 6900 };
    mem.querySelectorAll('[data-step]').forEach(el => {
      el.dataset.at = String(at[el.dataset.step]);
      // Each case's reply streams in word by word from the moment the reply appears.
      if (el.classList.contains('say')) el.querySelectorAll('[data-v]').forEach(p => { p.dataset.at = el.dataset.at; p.dataset.stream = ''; });
    });
    mem.querySelector('.mem-pipe-drop')?.setAttribute('data-at', '3200');
    const tabs = [...mem.querySelectorAll('.mem-tabs [data-case]')];
    const book = mem.querySelector('[data-bookmark]');
    const tl = timeline(mem.querySelector('.mem-board'));
    let auto = true;
    let touched = false;
    const save = on => {
      if (!book) return;
      book.setAttribute('aria-pressed', String(on));
      mem.querySelectorAll('[data-save-state]').forEach(s => { s.hidden = s.dataset.saveState !== String(on); });
    };
    const player = new Player(mem, {
      onEnd: () => {
        if (auto) select(tabs[(tabs.findIndex(t => t.dataset.case === mem.dataset.case) + 1) % tabs.length]);
        else { player.t = player.dur; player.held = true; player.draw(); }
      },
      onFrame: t => { if (!touched && mem.dataset.case === 'coding') save(t >= 8000); },
    });
    function select(tab) {
      mem.dataset.case = tab.dataset.case;
      tabs.forEach(b => { const on = b === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      touched = false;
      save(false);
      player.use(tl, 10400);
    }
    tabs.forEach(tab => tab.addEventListener('click', () => { auto = false; select(tab); }));
    arrowKeys(tabs, tab => { auto = false; select(tab); });
    book?.addEventListener('click', () => { touched = true; auto = false; save(book.getAttribute('aria-pressed') !== 'true'); });
    select(tabs[0]);
  }

  // The looping demos: collaboration, Browser, Boards and the model picker.
  document.querySelectorAll('.demo[data-dur]').forEach(root => {
    const player = new Player(root, { toggle: root.querySelector('.play-toggle') });
    player.use(timeline(root), num(root.dataset.dur, 10000));
  });
})();
