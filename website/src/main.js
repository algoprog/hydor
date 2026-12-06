/* hydor.app: water streams, swells, real-water Liquid UIs, interactive showcases, downloads, tour film and language menu. No libraries, no trackers. */
(() => {
  'use strict';

  if (location.hostname === 'www.hydor.app') {
    location.replace('https://hydor.app' + location.pathname + location.search + location.hash);
    return;
  }

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const still = () => !motion.matches;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- Languages: the words this script shows come from the page (see website/i18n.mjs) ---------- */

  const I18N = (() => {
    try {
      return JSON.parse(document.getElementById('hydor-i18n').textContent);
    } catch {
      return {};
    }
  })();
  const DICT = I18N.t || {};
  const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);
  const T = (s, vars) => fill(DICT[s] ?? s, vars);
  const TH = (s, els = [], vars) =>
    (DICT[s] ?? s)
      .split(/(<\/?\d+\/?>)/)
      .map((p) => {
        const m = /^<(\/)?(\d+)(\/)?>$/.exec(p);
        if (!m) return esc(fill(p.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), vars));
        const el = els[Number(m[2])] || '';
        return m[1] ? `</${/^<([a-z][\w-]*)/i.exec(el)?.[1] || 'span'}>` : el;
      })
      .join('');
  const watch = (el, cb, opts) => new IntersectionObserver(([e]) => cb(e.isIntersecting), opts).observe(el);

  /* ---------- Which download to offer ---------- */

  const RELEASE = 'https://github.com/algoprog/hydor/releases/latest/download';
  const DMG = {
    arm: `${RELEASE}/Hydor-arm64-mac.dmg`,
    x64: `${RELEASE}/Hydor-x64-mac.dmg`,
  };
  const EXE = `${RELEASE}/Hydor-x64-win.exe`;
  const LINUX = (kind, arch) => `${RELEASE}/Hydor-${arch}-linux.${kind === 'deb' ? 'deb' : 'AppImage'}`;

  function platform() {
    const ua = navigator.userAgent;
    const p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/iPhone|iPad|iPod|Android/i.test(ua) || (/Mac/i.test(p + ua) && navigator.maxTouchPoints > 1)) return 'phone';
    if (/Mac/i.test(p) || /Mac OS X/.test(ua)) return 'mac';
    if (/Win/i.test(p + ua)) return 'windows';
    if (/Linux|X11|CrOS/i.test(p + ua)) return 'linux';
    return 'other';
  }

  async function macArch() {
    try {
      const v = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']);
      if (v?.architecture === 'x86') return 'x64';
      if (v?.architecture === 'arm') return 'arm';
    } catch {}
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : '');
      if (/Intel|AMD|Radeon|NVIDIA/i.test(gpu)) return 'x64';
    } catch {}
    return 'arm';
  }

  async function linuxBuild() {
    const ua = navigator.userAgent;
    let arch = /aarch64|arm64|armv8/i.test(ua) ? 'arm64' : 'x64';
    try {
      const v = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']);
      if (v?.architecture === 'arm') arch = 'arm64';
      else if (v?.architecture === 'x86') arch = 'x64';
    } catch {}
    return { arch, kind: /Ubuntu|Debian|Mint|Pop!_OS|elementary/i.test(ua) ? 'deb' : 'appimage' };
  }

  async function downloads() {
    const where = platform();
    const arch = where === 'mac' ? await macArch() : 'arm';
    const linux = where === 'linux' ? await linuxBuild() : null;
    const label = {
      mac: T('Download for Mac'),
      windows: T('Download for Windows'),
      linux: T('Download for Linux'),
      phone: T('Get it for your computer'),
      other: T('Download Hydor'),
    }[where];
    const href = { mac: DMG[arch], windows: EXE, linux: linux && LINUX(linux.kind, linux.arch) }[where];
    for (const a of $$('[data-get]')) {
      const lbl = $('[data-get-label]', a);
      if (lbl) lbl.textContent = label;
      a.href = href || '#download';
    }
    if (where === 'mac' && arch === 'x64') {
      const arm = $('[data-mac="arm"]');
      const x64 = $('[data-mac="x64"]');
      if (arm && x64) {
        arm.classList.add('o');
        x64.classList.remove('o');
        x64.parentNode.insertBefore(x64, arm);
      }
    }
    if (linux) {
      const deb = $('[data-linux="deb"]');
      const img = $('[data-linux="appimage"]');
      const fine = $('[data-linux-note]');
      if (deb && img) {
        deb.href = LINUX('deb', linux.arch);
        img.href = LINUX('appimage', linux.arch);
        if (linux.kind === 'appimage') {
          deb.classList.add('o');
          img.classList.remove('o');
          img.parentNode.insertBefore(img, deb);
        }
      }
      if (fine && linux.arch === 'arm64') {
        fine.innerHTML = TH('ARM · x64: <0>.deb</0> · <1>AppImage</1>', [
          `<a href="${LINUX('deb', 'x64')}">`,
          `<a href="${LINUX('appimage', 'x64')}">`,
        ]);
      }
    }
  }

  /* ---------- The header ---------- */

  function header() {
    const nav = $('[data-nav]');
    if (!nav) return;
    const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const btn = $('[data-menu]');
    const sheet = $('#nav-sheet');
    if (btn && sheet) {
      const set = (open) => {
        btn.setAttribute('aria-expanded', String(open));
        sheet.hidden = !open;
        nav.classList.toggle('menu-open', open);
      };
      btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
      sheet.addEventListener('click', (e) => e.target.closest('a') && set(false));
      addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
    }
    nav.classList.add('show-brand');
  }

  /* ---------- Ocean swells (hero, memory pool, footer) ---------- */

  // fade: when given, the front layer turns opaque that many pixels below its crests (so what sinks into it is hidden).
  function waterSwell(cv, end, tops, amp, fade) {
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    let W = 0;
    let H = 0;
    let on = true;
    let raf = 0;
    const L = [
      ['#1784bd', 0.3, 1, 0.55],
      ['#126fa5', 0.45, 1.4, -0.75],
      ['#0e5d8c', 0.7, 1.9, 0.95],
      [0, 1, 2.5, -1.2],
    ];
    function rs() {
      const d = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth;
      H = cv.clientHeight;
      if (!W || !H) return;
      cv.width = W * d;
      cv.height = H * d;
      g.setTransform(d, 0, 0, d, 0, 0);
      kick();
    }
    function draw(ms) {
      raf = 0;
      if (!W || !H) return;
      const t = still() ? 4.2 : ms / 1000;
      g.clearRect(0, 0, W, H);
      L.forEach((l, i) => {
        const y0 = H * tops[i];
        const A = amp * (1 - i * 0.14);
        const k = l[2] * 0.0052;
        const pts = [];
        for (let x = 0; x <= W + 8; x += 8) {
          pts.push(y0 + A * (Math.sin(x * k + t * l[3] + i * 2) + 0.5 * Math.sin(x * k * 2.3 - t * l[3] * 1.4 + i) + 0.22 * Math.sin(x * k * 4.7 + t * 1.9 + i * 3)));
        }
        g.beginPath();
        g.moveTo(0, H);
        pts.forEach((y, j) => g.lineTo(j * 8, y));
        g.lineTo(W, H);
        g.closePath();
        if (i === 3) {
          const gr = g.createLinearGradient(0, y0 - A * 2, 0, H);
          gr.addColorStop(0, 'rgba(15,98,146,.78)');
          gr.addColorStop(fade ? Math.min(0.7, fade / (H - y0 + A * 2)) : 0.7, end);
          gr.addColorStop(1, end);
          g.fillStyle = gr;
          g.globalAlpha = 1;
        } else {
          g.fillStyle = l[0];
          g.globalAlpha = l[1];
        }
        g.fill();
        g.beginPath();
        pts.forEach((y, j) => (j ? g.lineTo(j * 8, y) : g.moveTo(0, y)));
        g.globalAlpha = i === 3 ? 0.95 : 0.3;
        g.strokeStyle = '#c8eeff';
        g.lineWidth = i === 3 ? 1.5 : 1;
        g.shadowColor = '#7dd3fc';
        g.shadowBlur = i === 3 ? 16 : 0;
        g.stroke();
        g.shadowBlur = 0;
      });
      g.globalAlpha = 1;
      if (on && !document.hidden && !still()) raf = requestAnimationFrame(draw);
    }
    function kick() {
      if (!raf) raf = requestAnimationFrame(draw);
    }
    watch(cv, (v) => {
      on = v;
      if (v) kick();
    });
    new ResizeObserver(rs).observe(cv);
    document.addEventListener('visibilitychange', kick);
    motion.addEventListener?.('change', kick);
    rs();
  }

  /* ---------- Hero streams: braided strands of light from each agent/model into Hydor ---------- */

  function heroStreams() {
    const st = $('#hw-stage');
    const cv = $('#hw-cs');
    const win = $('#hw-pool');
    if (!st || !cv || !win) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const all = $$('.hw-ag', st);
    const notesMap = {
      'prefers short answers': T('prefers short answers'),
      'tests run with pnpm': T('tests run with pnpm'),
      'reviewer is Dana': T('reviewer is Dana'),
      'never deploy on Fridays': T('never deploy on Fridays'),
      'thesis due in March': T('thesis due in March'),
      'writes British English': T('writes British English'),
    };
    let W = 0;
    let H = 0;
    let V = false;
    let S = [];
    let P = [];
    let N = [];
    let M = [-999, -999];
    let NS = 12;
    let on = true;
    let raf = 0;

    // A pill that cycles through names keeps the width of its longest one, so the streams drawn to its edge stay
    // attached whichever name it shows.
    function fitPills() {
      for (const a of all) {
        if (!a.dataset.alt || !a.offsetParent) continue;
        const b = a.firstElementChild;
        const shown = b.textContent;
        a.style.minWidth = '';
        let m = 0;
        for (const n of [shown, ...a.dataset.alt.split('|')]) {
          b.textContent = n;
          m = Math.max(m, a.getBoundingClientRect().width);
        }
        b.textContent = shown;
        a.style.minWidth = `${Math.ceil(m)}px`;
      }
    }

    function lay() {
      fitPills();
      const q = cv.getBoundingClientRect();
      if (!q.width || !q.height) return;
      const D = Math.min(2, devicePixelRatio || 1);
      W = q.width;
      H = q.height;
      cv.width = W * D;
      cv.height = H * D;
      g.setTransform(D, 0, 0, D, 0, 0);
      V = W < 760;
      NS = V ? 7 : 12;
      const w = win.getBoundingClientRect();
      const wl = w.left - q.left;
      const wt = w.top - q.top;
      const ags = all.filter((a) => a.offsetParent);
      S = ags.map((a, i) => {
        const b = a.getBoundingClientRect();
        const left = b.left + b.width / 2 < q.left + W / 2;
        const col = getComputedStyle(a).getPropertyValue('--k').trim();
        let p0, p3, c1, c2;
        if (V) {
          const x = b.left - q.left + b.width / 2;
          p0 = [x, b.bottom - q.top];
          p3 = [Math.min(wl + w.width - 40, Math.max(wl + 40, x)), wt + 8];
          const my = (p0[1] + p3[1]) / 2;
          c1 = [p0[0], my];
          c2 = [p3[0], my];
        } else {
          p0 = [left ? b.right - q.left : b.left - q.left, b.top - q.top + b.height / 2];
          p3 = [left ? wl + 8 : wl + w.width - 8, wt + w.height * (0.2 + 0.2 * (i % 3))];
          const mx = (p0[0] + p3[0]) / 2;
          c1 = [mx, p0[1]];
          c2 = [mx, p3[1]];
        }
        return { p0, c1, c2, p3, col, note: notesMap[a.dataset.n] || a.dataset.n || '', ph: i * 1.3 };
      });
      P = [];
      S.forEach((_, i) => {
        for (let k = 0; k < (V ? 5 : 9); k++) P.push({ s: i, t: Math.random(), j: (Math.random() * NS) | 0, v: (V ? 0.006 : 0.0035) + Math.random() * 0.003 });
      });
      N = S.map((_, i) => ({ s: i, t: -i * 0.33 }));
      kick();
    }

    if (!still()) {
      all
        .filter((a) => a.dataset.alt)
        .forEach((a, j) => {
          const names = a.dataset.alt.split('|');
          const b = a.firstElementChild;
          let k = 0;
          setTimeout(
            () =>
              setInterval(() => {
                if (!on || document.hidden || still()) return;
                b.style.opacity = '0';
                setTimeout(() => {
                  k = (k + 1) % names.length;
                  b.textContent = names[k];
                  b.style.opacity = '1';
                }, 400);
              }, 3200),
            j * 900,
          );
        });
    }

    const bz = (s, t) => {
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      return [a * s.p0[0] + b * s.c1[0] + c * s.c2[0] + d * s.p3[0], a * s.p0[1] + b * s.c1[1] + c * s.c2[1] + d * s.p3[1]];
    };
    const nrm = (s, t) => {
      const a = bz(s, Math.max(0, t - 0.01));
      const b = bz(s, Math.min(1, t + 0.01));
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    const off = (s, j, t, T) => (((j + 0.5) / NS) * 2 - 1) * 0.5 + 0.5 * Math.sin(t * 6.5 - T * 1.4 + j * 1.9 + s.ph);
    function pt(s, t, o) {
      const p = bz(s, t);
      const n = nrm(s, t);
      const wd = (V ? 10 : 20) * (1 - t * 0.72) + 3;
      let x = p[0] + n[0] * o * wd;
      let y = p[1] + n[1] * o * wd;
      const mx = x - M[0];
      const my = y - M[1];
      const d = Math.hypot(mx, my);
      if (d < 110) {
        const f = (1 - d / 110) * 34;
        x += (mx / (d || 1)) * f;
        y += (my / (d || 1)) * f;
      }
      return [x, y];
    }

    function draw(ms) {
      raf = 0;
      if (!W || !H) return;
      const T = still() ? 1.5 : ms / 1000;
      g.clearRect(0, 0, W, H);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.globalCompositeOperation = 'lighter';
      for (const s of S) {
        g.strokeStyle = s.col;
        g.globalAlpha = 0.05;
        g.lineWidth = V ? 26 : 46;
        g.beginPath();
        g.moveTo(...s.p0);
        g.bezierCurveTo(...s.c1, ...s.c2, ...s.p3);
        g.stroke();
        g.globalAlpha = 0.1;
        g.lineWidth = V ? 10 : 16;
        g.stroke();
        g.lineWidth = 1.1;
        for (let j = 0; j < NS; j++) {
          g.globalAlpha = 0.16 + 0.14 * Math.sin(T * 0.9 + j + s.ph) ** 2;
          g.beginPath();
          for (let t = 0; t <= 1.001; t += 0.025) {
            const q = pt(s, t, off(s, j, t, T));
            t ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
          }
          g.stroke();
        }
        const e = s.p3;
        const gr = g.createRadialGradient(e[0], e[1], 0, e[0], e[1], 34);
        gr.addColorStop(0, s.col);
        gr.addColorStop(1, 'transparent');
        g.globalAlpha = 0.55 + 0.25 * Math.sin(T * 2 + s.ph);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(e[0], e[1], 34, 0, 7);
        g.fill();
      }
      if (!still()) {
        g.shadowBlur = 14;
        g.lineWidth = 2.4;
        for (const p of P) {
          const s = S[p.s];
          p.t += p.v;
          if (p.t > 1) {
            p.t = 0;
            p.j = (Math.random() * NS) | 0;
          }
          g.globalAlpha = Math.min(1, p.t * 8) * Math.min(1, (1 - p.t) * 6);
          g.strokeStyle = '#eaf9ff';
          g.shadowColor = s.col;
          g.beginPath();
          for (let k = 0; k <= 4; k++) {
            const t = Math.min(1, p.t + k * 0.012);
            const q = pt(s, t, off(s, p.j, t, T));
            k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
          }
          g.stroke();
        }
        g.shadowBlur = 0;
        g.globalCompositeOperation = 'source-over';
        g.font = "600 11px 'Inter', system-ui, sans-serif";
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const n of N) {
          n.t += 0.0022;
          if (n.t > 1.2) n.t = -0.8;
          if (n.t < 0 || n.t > 1 || V) continue;
          const s = S[n.s];
          const p = bz(s, n.t);
          const w = g.measureText(s.note).width + 18;
          g.globalAlpha = Math.min(1, n.t * 6) * Math.min(1, (1 - n.t) * 5);
          g.fillStyle = s.col;
          g.shadowColor = s.col;
          g.shadowBlur = 18;
          g.beginPath();
          g.roundRect(p[0] - w / 2, p[1] - 11, w, 22, 11);
          g.fill();
          g.shadowBlur = 0;
          g.fillStyle = '#04202c';
          g.fillText(s.note, p[0], p[1] + 0.5);
        }
      }
      g.globalAlpha = 1;
      if (on && !document.hidden && !still()) raf = requestAnimationFrame(draw);
    }

    function kick() {
      if (!raf) raf = requestAnimationFrame(draw);
    }
    st.addEventListener('pointermove', (e) => {
      const q = cv.getBoundingClientRect();
      M = [e.clientX - q.left, e.clientY - q.top];
    }, { passive: true });
    st.addEventListener('pointerleave', () => {
      M = [-999, -999];
    });
    watch(st, (v) => {
      on = v;
      if (v) kick();
    });
    // Again whenever a pill changes size (the web font arriving after the first layout, a language's wider name), so
    // the streams always start at its edge. fitPills sets the same width the second time, so this settles at once.
    const ro = new ResizeObserver(lay);
    ro.observe(st);
    all.forEach((a) => ro.observe(a));
    addEventListener('load', lay);
    document.fonts?.ready.then(lay);
    document.fonts?.addEventListener?.('loadingdone', lay);
    document.addEventListener('visibilitychange', kick);
    motion.addEventListener?.('change', kick);
    lay();
  }

  /* ---------- Memory-layer cycling model box ---------- */

  function memoryModels() {
    const box = $('#hw-models');
    if (!box) return;
    const items = Array.from(box.children);
    let k = 0;
    let on = false;
    watch(box, (v) => (on = v));
    setInterval(() => {
      if (!on || document.hidden || still()) return;
      k = (k + 1) % items.length;
      items.forEach((e, i) => e.classList.toggle('on', i === k));
    }, 1600);
  }

  /* ---------- Any agent, any model interactive 4-tab showcase ---------- */

  function anyModel() {
    const tabsEl = $('#hw-any-tabs');
    const cardsEl = $('#hw-any-cards');
    const footEl = $('#hw-any-foot');
    const imgEl = $('#hw-any-img');
    const tEl = $('#hw-any-title');
    const dEl = $('#hw-any-desc');
    if (!tabsEl || !cardsEl || !imgEl) return;
    const PICK = imgEl.dataset.picker || imgEl.getAttribute('src');
    const SETT = imgEl.dataset.settings || PICK;
    const DATA = [
      {
        cards: [
          ['#f0a07f', 'Claude Code', T('Your Claude Pro, Max, Team plan or API key')],
          ['#2dd4bf', 'Codex', T('Your ChatGPT Plus, Pro plan or API key')],
          ['#60a5fa', 'Gemini CLI & Antigravity', T('Google AI CLI & agentic harness')],
          ['#818cf8', 'Grok Build', T('xAI coding agent · low to xhigh effort')],
          ['#6fd39a', 'OpenCode & Qwen Code', T('Installed & updated automatically')],
          ['#5eead4', 'Kimi CLI & Auggie', T('Ready out of the box plus any ACP agent')],
        ],
        foot: [T('Auto-installed & updated'), T('Multiple accounts per provider'), T('Switches account at a usage limit')],
        img: PICK,
        title: T('Session switcher'),
        desc: T('Swap agent or model mid-conversation without losing memory'),
      },
      {
        cards: [
          ['#93c5fd', 'OpenRouter · 300+ models', T('Claude, GPT, Gemini, DeepSeek, Mistral, Qwen, Grok')],
          ['#f0a07f', T('Anthropic & OpenAI APIs'), T('Pay-as-you-go or automatic credit fallback')],
          ['#a78bfa', 'DeepSeek & Mistral', T("Frontier reasoning models in Hydor's Custom agent")],
          ['#38bdf8', T('Any OpenAI-compatible API'), T('LiteLLM, Together, Fireworks or your own proxy')],
        ],
        foot: [T('One unified memory across every API'), T('Fallback credit when subscriptions hit limits'), T('Effort controls per model')],
        img: PICK,
        title: T('Hydor Custom agent'),
        desc: T('Run any cloud API with the same tools, memory, goals and Liquid UIs'),
      },
      {
        cards: [
          ['#ece9e4', 'Ollama', T('Auto-detected local models, zero setup')],
          ['#38bdf8', 'vLLM & llama.cpp', T('High-throughput local GPU servers')],
          ['#fcd34d', T('Hugging Face one-click'), T('Search, check fit and download in Settings')],
          ['#2dd4bf', T('Hardware fit check'), T('Knows your GPU VRAM & RAM before download')],
        ],
        foot: [T('100% private & free to run'), T('On-device word suggestions included'), T('Mix local helpers with cloud leads')],
        img: SETT,
        title: T('On this machine'),
        desc: T('Detects your GPU and shows which local models fit before downloading'),
      },
      {
        cards: [
          ['#7dd3fc', T('Quick'), T('Haiku · Luna · Hydrogen — fast, cheap subagents')],
          ['#2dd4bf', T('Standard'), T('Sonnet · Terra · Neon — clear medium-sized work')],
          ['#818cf8', T('Best'), T('Opus · Sol · Neon High — plans, leads & checks')],
          ['#f0a07f', T('Max'), T('Fable · Astra · Carbon — auto-escalates when stuck')],
        ],
        foot: [T('Lead on Best, subagents on Quick'), T('Auto-escalates to Max only when stuck'), T('Works across Claude, Codex, Grok, Antigravity & Custom')],
        img: SETT,
        title: T('Automatic tiers'),
        desc: T('Spend heavy tokens only where they matter; cheap models do the rest'),
      },
    ];
    const tabs = $$('button', tabsEl);
    let cur = 0;
    let paused = false;
    let on = false;
    watch(tabsEl, (v) => (on = v));

    const panel = cardsEl.parentElement;
    function fill(d) {
      cardsEl.innerHTML = d.cards.map(([c, t, s]) => `<div class="hw-acard"><b style="--dot:${c}">${esc(t)}</b><span>${esc(s)}</span></div>`).join('');
      footEl.innerHTML = d.foot.map((f) => `<span>${esc(f)}</span>`).join('');
    }
    // The panel keeps the height of its tallest tab (6 cards against 4), so the page below does not jump on a switch.
    // All in one task, so no tab but the open one is ever painted.
    let fitW = 0;
    function fit() {
      const w = panel.clientWidth;
      if (!w || w === fitW) return;
      fitW = w;
      panel.style.minHeight = '';
      let m = 0;
      for (const d of DATA) {
        fill(d);
        m = Math.max(m, panel.offsetHeight);
      }
      fill(DATA[cur]);
      panel.style.minHeight = `${m}px`;
    }

    function render(idx) {
      cur = idx;
      tabs.forEach((b, i) => {
        b.classList.toggle('on', i === idx);
        b.setAttribute('aria-selected', String(i === idx));
      });
      const d = DATA[idx];
      fill(d);
      if (imgEl.getAttribute('src') !== d.img) {
        imgEl.style.opacity = '0.4';
        setTimeout(() => {
          imgEl.src = d.img;
          imgEl.style.opacity = '1';
        }, 100);
      }
      tEl.textContent = d.title;
      dEl.textContent = d.desc;
    }
    tabs.forEach((b) =>
      b.addEventListener('click', () => {
        paused = true;
        render(Number(b.dataset.tab));
      }),
    );
    render(0);
    fit();
    new ResizeObserver(fit).observe(panel);
    document.fonts?.ready.then(() => {
      fitW = 0;
      fit();
    });
    setInterval(() => {
      if (!paused && on && !document.hidden && !still()) render((cur + 1) % DATA.length);
    }, 5600);
  }

  /* ---------- Real-water Liquid UIs physics canvas ---------- */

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
      if (!still()) {
        for (let i = 0; i < NW; i++) {
          const amb = Math.sin(i * 0.09 + T * 1.7) * 0.028 + Math.sin(i * 0.17 - T * 2.3) * 0.016;
          wv[i] += -0.036 * wy[i] + amb;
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
    let typingTimer = null;
    let crownAlpha = 0;
    let crownX = 0.5;
    const setUIActive = (idx) => btns.forEach((b, i) => b.classList.toggle('on', i === idx));
    const setOverlay = (idx, show) => los.forEach((o, i) => o.classList.toggle('on', show && i === idx));

    function beginType(idx) {
      curK = idx;
      setUIActive(idx);
      if (still()) {
        qEl.textContent = Q[idx];
        phase = 'hold';
        setOverlay(idx, true);
        kick();
        return;
      }
      setOverlay(idx, false);
      phase = 'type';
      phaseStart = performance.now();
      const text = Q[idx];
      let n = 0;
      qEl.textContent = '';
      typingTimer = setInterval(() => {
        qEl.textContent = text.slice(0, ++n);
        if (n >= text.length) {
          clearInterval(typingTimer);
          typingTimer = null;
          phase = 'drop';
          phaseStart = performance.now();
        }
      }, 30);
    }

    function startCycle(idx, skipMelt = false) {
      if (typingTimer) {
        clearInterval(typingTimer);
        typingTimer = null;
      }
      if (!still() && !skipMelt && (phase === 'hold' || phase === 'rise')) {
        setOverlay(curK, false);
        spawnMeltRain(curK);
        phase = 'melt';
        phaseStart = performance.now();
        const nextK = idx;
        setTimeout(() => beginType(nextK), 540);
      } else {
        beginType(idx);
      }
    }

    btns.forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.k);
        if (k !== curK || phase === 'hold') startCycle(k, false);
      }),
    );

    st.addEventListener('pointermove', (e) => {
      if (still()) return;
      const r = st.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      if (py > H * 0.62) disturb(px, 2.2, 3);
      else if (Math.random() < 0.18) ripples.push({ x: px, y: py, r: 3, maxR: 38, alpha: 0.4 });
    }, { passive: true });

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
        if (!still() && phase === 'hold' && elapsed >= 4400) startCycle((curK + 1) % Q.length, false);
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
      if (on && !document.hidden && !still()) raf = requestAnimationFrame(frame);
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

  /* ---------- Built-in file editors interactive showcase ---------- */

  function editors() {
    const tabsEl = $('#hw-ed-tabs');
    const thumbsEl = $('#hw-ed-thumbs');
    const img = $('#hw-ed-img');
    const ti = $('#hw-ed-title');
    const de = $('#hw-ed-desc');
    if (!tabsEl || !thumbsEl || !img) return;
    const tabs = $$('button', tabsEl);
    const thumbs = $$('button', thumbsEl);
    const EDS = [
      { title: T('Slides editor'), desc: T('Slide-by-slide layout, themes, animations, speaker notes, present mode and PowerPoint/PDF export') },
      { title: T('Video editor'), desc: T('Multi-track timeline with clips, waveforms, colour grading and on-device speech captions') },
      { title: T('Picture editor'), desc: T('Non-destructive layers, exposure and colour curves, background removal and AI edits') },
      { title: T('Sound editor'), desc: T('Multi-track waveform studio with equaliser, noise cleanup, mixing and voice effects') },
      { title: T('Document editor'), desc: T('Rich documents with outlines, tables, tracked suggestions, AI rewrite and Word/PDF export') },
      { title: T('Code & Git'), desc: T('Review diffs, stage changes, switch branches and commit right beside your agents') },
    ];
    let cur = 0;
    let paused = false;
    let on = false;
    watch(thumbsEl, (v) => (on = v));

    function show(idx) {
      cur = idx;
      tabs.forEach((b, i) => {
        b.classList.toggle('on', i === idx);
        b.setAttribute('aria-selected', String(i === idx));
      });
      thumbs.forEach((b, i) => b.classList.toggle('on', i === idx));
      const e = EDS[idx];
      const src = thumbs[idx]?.querySelector('img')?.getAttribute('src');
      if (src && img.getAttribute('src') !== src) {
        img.style.opacity = '0.35';
        setTimeout(() => {
          img.src = src;
          img.alt = e.title;
          img.style.opacity = '1';
        }, 100);
      }
      ti.textContent = e.title;
      de.textContent = e.desc;
    }

    // The caption bar keeps the height of its longest caption (they wrap to 1–3 lines on a phone), so the page below
    // stays put as the editors take turns.
    const bar = ti.parentElement;
    let fitW = 0;
    function fit() {
      const w = bar.clientWidth;
      if (!w || w === fitW) return;
      fitW = w;
      bar.style.minHeight = '';
      let m = 0;
      for (const e of EDS) {
        ti.textContent = e.title;
        de.textContent = e.desc;
        m = Math.max(m, bar.offsetHeight);
      }
      ti.textContent = EDS[cur].title;
      de.textContent = EDS[cur].desc;
      bar.style.minHeight = `${m}px`;
    }
    fit();
    new ResizeObserver(fit).observe(bar);
    document.fonts?.ready.then(() => {
      fitW = 0;
      fit();
    });

    tabs.forEach((b) =>
      b.addEventListener('click', () => {
        paused = true;
        show(Number(b.dataset.ed));
      }),
    );
    thumbs.forEach((b) =>
      b.addEventListener('click', () => {
        paused = true;
        show(Number(b.dataset.ed));
      }),
    );
    setInterval(() => {
      if (!paused && on && !document.hidden && !still()) show((cur + 1) % EDS.length);
    }, 4600);
  }

  /* ---------- Copy buttons (home & docs) ---------- */

  function copies() {
    for (const b of $$('[data-copy]'))
      b.addEventListener('click', async () => {
        const code = $('code', b.closest('[data-copy-wrap]'));
        try {
          await navigator.clipboard.writeText(code.textContent);
        } catch {
          const r = document.createRange();
          r.selectNodeContents(code);
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(r);
          document.execCommand('copy');
          s.removeAllRanges();
        }
        const label = $('span', b);
        b.classList.add('done');
        label.textContent = T('Copied');
        setTimeout(() => {
          b.classList.remove('done');
          label.textContent = T('Copy');
        }, 1800);
      });
  }

  /* ---------- The tour film (HLS adaptive stream with mp4 fallback) ---------- */

  function tour() {
    const dlg = $('[data-tour-dialog]');
    const vid = $('[data-tour-video]');
    if (!dlg || !vid) return;
    let hls = null;
    let started = false;

    const file = () => vid.querySelector('source').src;
    const script = (src) =>
      new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = ok;
        s.onerror = no;
        document.head.append(s);
      });
    function single() {
      hls?.destroy();
      hls = null;
      vid.removeAttribute('src');
      vid.load();
    }
    async function stream() {
      if (started) return hls?.startLoad(-1);
      started = true;
      if (!vid.dataset.tourFilm) return;
      const master = new URL(`${vid.dataset.tourFilm}/master.m3u8`, file()).href;
      if (/Apple/.test(navigator.vendor) && vid.canPlayType('application/vnd.apple.mpegurl')) return void (vid.src = master);
      if (!window.MediaSource && !window.ManagedMediaSource) return;
      try {
        await script(new URL('../vendor/hls.light-1.7.4.min.js', file()).href);
        if (!window.Hls?.isSupported()) return;
        const net = navigator.connection;
        hls = new window.Hls({
          enableWorker: false,
          startLevel: -1,
          testBandwidth: false,
          abrEwmaDefaultEstimate: net?.saveData || /2g|3g/.test(net?.effectiveType ?? '') ? 1.5e6 : 14e6,
          maxBufferLength: 20,
          maxMaxBufferLength: 40,
          backBufferLength: 15,
        });
        if (net?.saveData) hls.autoLevelCapping = 1;
        hls.on(window.Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          const at = vid.currentTime;
          const playing = !vid.paused;
          single();
          vid.currentTime = at;
          if (playing) vid.play().catch(() => {});
        });
        hls.loadSource(master);
        hls.attachMedia(vid);
      } catch {
        single();
      }
    }

    for (const b of $$('[data-tour]'))
      b.addEventListener('click', async () => {
        if (typeof dlg.showModal !== 'function') return void (location.href = '/media/hydor-tour.mp4');
        dlg.showModal();
        await stream();
        vid.play().catch(() => {});
      });
    $('[data-tour-close]')?.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => e.target === dlg && dlg.close());
    dlg.addEventListener('close', () => {
      vid.pause();
      hls?.stopLoad();
    });
  }

  /* ---------- The language menu ---------- */

  function languages() {
    for (const a of $$('[data-lang]'))
      a.addEventListener('click', () => {
        try {
          localStorage.setItem('hydor.lang', a.dataset.lang);
        } catch {}
        if (location.hash && !a.getAttribute('href').includes('#')) a.href += location.hash;
      });
    for (const menu of $$('[data-lang-menu]')) {
      const links = $$('a', menu);
      const summary = $('summary', menu);
      menu.addEventListener('keydown', (e) => {
        const i = links.indexOf(document.activeElement);
        if (e.key === 'Escape' && menu.open) {
          e.preventDefault();
          menu.open = false;
          summary.focus();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          menu.open = true;
          const down = e.key === 'ArrowDown';
          links[i < 0 ? (down ? 0 : links.length - 1) : (i + (down ? 1 : -1) + links.length) % links.length].focus();
        } else if ((e.key === 'Home' || e.key === 'End') && i >= 0) {
          e.preventDefault();
          links[e.key === 'Home' ? 0 : links.length - 1].focus();
        }
      });
      menu.addEventListener('focusout', (e) => menu.open && e.relatedTarget && !menu.contains(e.relatedTarget) && (menu.open = false));
      document.addEventListener('click', (e) => menu.open && !menu.contains(e.target) && (menu.open = false));
    }
  }

  const ph = innerWidth < 760;
  languages();
  header();
  heroStreams();
  waterSwell($('#hw-cw'), '#0a4467', [0.2, 0.3, 0.4, 0.5], ph ? 6 : 10, 36);
  waterSwell($('#hw-cm'), '#06283a', [0.03, 0.06, 0.09, 0.12], 3);
  waterSwell($('#hw-cf'), '#073049', [0.2, 0.32, 0.44, 0.56], ph ? 6 : 10);
  memoryModels();
  anyModel();
  liquidUI();
  editors();
  copies();
  tour();
  downloads();
})();
