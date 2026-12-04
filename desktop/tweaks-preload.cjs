// The Browser's site tweaks and clean search results, inside every frame of your own tabs (the main frame and iframes). tweaks.cjs
// registers this as a frame preload of the browsing sessions and of each private context's, as adblock.cjs does with its own. The
// frame asks the app (main process) what to do with it, at once and synchronously, so a style sheet is in before the page's first
// inline script and before its first paint:
//
//   1. `sendSync('hydor:tweaks-frame')` for this frame's answer: the style sheet of the tweaks whose address patterns fit it (and
//      the hide rules of Hide AI overviews and Hide sponsored results, on a search engine's results page), the selectors whose
//      matches are counted, and, on a results page, the layout and the person's two lists. `{ off: true }` when there is nothing
//      to do here: an agent's tab, a site with no tweak, a page that is not a results page. Most frames end here.
//   2. `webFrame.insertCSS(…, { cssOrigin: 'user' })` puts the sheet in at document start (the page's Content-Security-Policy does
//      not apply to it). A style sheet cannot run code or fetch anything: the app refuses one that could.
//   3. On a results page (main frame only) a MutationObserver reads each result as it is added, takes its real address (the one
//      the layout's `url` sources and `unwrap` find, not the engine's redirect), and marks it for the sheet: `data-hydor-serp`
//      is `hidden` (a site of Never show), `first` (a site of Show first) or `pending` (hidden until its link has been parsed,
//      and only while the page is still loading). The observer runs before the next paint, so a hidden result is never seen.
//      Hiding is by style: no node is removed, so the page's own scripts still find their results. Trusted results are moved
//      up only when every result is a child of one parent. Nothing is drawn in the page.
//   4. A second after the page has settled, a tab that is not private reports numbers to the app: how many elements each hide
//      rule matched, and for a results page how many results the layout found (so a layout that no longer fits is noticed).
//      No address, no text.
//
// The page can read the marks (they are attributes of its own elements) but not the lists: nothing in them names a site.
'use strict';
(function () {
  const { ipcRenderer, webFrame } = require('electron');
  if (!/^https?:/i.test(location.href)) return;
  // eslint-disable-next-line no-undef
  const core = typeof __serpCore !== 'undefined' ? __serpCore : null;
  const isTop = window.top === window || window.parent === window;

  /** The keys of the style sheets this frame put in (to take them out again), and what the page's results look like to us now. */
  let keys = [];
  let serp = null;
  let settleTimer = 0;

  const insert = (text) => {
    if (!text) return;
    try {
      const k = webFrame.insertCSS(text, { cssOrigin: 'user' });
      if (k) keys.push(k);
    } catch {}
  };
  const insertOne = (text) => {
    if (!text) return null;
    try {
      return webFrame.insertCSS(text, { cssOrigin: 'user' }) || null;
    } catch {
      return null;
    }
  };
  const removeSheet = (k) => {
    if (!k) return;
    try {
      webFrame.removeInsertedCSS(k);
    } catch {}
  };

  function ask() {
    try {
      return ipcRenderer.sendSync('hydor:tweaks-frame');
    } catch {
      return null;
    }
  }

  // ---- search results -------------------------------------------------------------------------------------------------

  function startSerp(cfg) {
    const sites = new Map();
    for (const s of cfg.first || []) sites.set(s, 'first');
    // Never wins over Show first for the same site: the lists are kept apart by the app, so this is for a hand-made one.
    for (const s of cfg.never || []) sites.set(s, 'never');
    const rules = cfg.rules;
    const allRoots = rules.map((r) => r.root).join(', ');
    const decided = new WeakMap();
    /** Every result root seen, in the order seen. */
    const roots = [];
    const pending = new Set();
    const tries = new WeakMap();
    let hiddenKey = null;
    let dimKey = null;
    let revealed = false;
    let countSent = -1;
    let countTimer = 0;
    let reordered = 0;
    let observer = null;
    const own = location.hostname.toLowerCase();

    const hideSheet = '[data-hydor-serp="hidden"], [data-hydor-serp="pending"] { display: none !important; }';
    hiddenKey = insertOne(hideSheet);

    const ruleOf = (el) => {
      for (const r of rules) {
        try {
          if (el.matches(r.root)) return r;
        } catch {}
      }
      return null;
    };
    const first = (el, sel) => {
      try {
        return el.matches(sel) ? el : el.querySelector(sel);
      } catch {
        return null;
      }
    };
    /** The real address of a result: the first source that gives a web address that is not the engine's own page. */
    function addressOf(el, rule) {
      for (const src of rule.url) {
        const selector = typeof src === 'string' ? src : src.selector;
        const target = first(el, selector);
        if (!target) continue;
        let value = '';
        if (typeof src === 'object' && src.cite) {
          // The line printed under a result: its first run of characters is the address (or only its host).
          const m = /^\s*((?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}[^\s›»]*)/i.exec(target.textContent || '');
          if (m) value = /^https?:\/\//i.test(m[1]) ? m[1] : 'https://' + m[1];
        } else {
          const attr = typeof src === 'object' && src.attribute ? src.attribute : 'href';
          const raw = target.getAttribute(attr);
          if (!raw) continue;
          try {
            value = core.unwrapAddress(new URL(raw, location.href).href, rule.unwrap);
          } catch {
            continue;
          }
        }
        const site = core.siteOfAddress(value);
        if (!site) continue;
        // A link back into the engine's own pages is not a result's address.
        let host = '';
        try {
          host = new URL(value).hostname.toLowerCase();
        } catch {}
        if (host === own) continue;
        return { url: value, host, site };
      }
      return null;
    }

    function decide(el) {
      const had = decided.get(el);
      if (had && had.mode !== 'pending') return true;
      // A result inside a result that is decided is part of it.
      const outer = el.parentElement && el.parentElement.closest(allRoots);
      if (outer && decided.get(outer) && decided.get(outer).mode !== 'pending') {
        decided.set(el, { mode: 'inner' });
        return true;
      }
      const rule = ruleOf(el);
      if (!rule) return true;
      const a = addressOf(el, rule);
      if (!a) {
        const n = (tries.get(el) || 0) + 1;
        tries.set(el, n);
        // A root that never gets a link (it is not a result after all) is left alone after a few looks.
        if (n > 8) return true;
        if (document.readyState === 'loading') {
          // Hidden until its link has been parsed: the page is still arriving.
          if (!had) {
            decided.set(el, { mode: 'pending' });
            roots.push(el);
            el.setAttribute('data-hydor-serp', 'pending');
          }
          pending.add(el);
        } else if (!had) {
          decided.set(el, { mode: 'pending' });
          roots.push(el);
          pending.add(el);
        }
        return false;
      }
      const mode = core.modeFor(a.host, sites);
      if (!had) roots.push(el);
      decided.set(el, { mode: mode || 'plain', site: a.site, url: a.url });
      pending.delete(el);
      if (mode === 'never') el.setAttribute('data-hydor-serp', 'hidden');
      else if (mode === 'first') el.setAttribute('data-hydor-serp', 'first');
      else el.removeAttribute('data-hydor-serp');
      return true;
    }

    function scan(node) {
      if (!node || node.nodeType !== 1) return;
      try {
        const up = node.closest(allRoots);
        if (up) decide(up);
        if (node.matches(allRoots)) decide(node);
        for (const el of node.querySelectorAll(allRoots)) decide(el);
      } catch {}
    }

    function hiddenCount() {
      let n = 0;
      for (const el of roots) {
        const d = decided.get(el);
        if (d && d.mode === 'never' && !(el.parentElement && el.parentElement.closest('[data-hydor-serp="hidden"]'))) n++;
      }
      return n;
    }
    function sendCount() {
      countTimer = 0;
      const n = hiddenCount();
      if (n === countSent) return;
      countSent = n;
      try {
        ipcRenderer.send('hydor:serp-count', { hidden: n });
      } catch {}
    }
    const countLater = () => {
      if (!countTimer) countTimer = setTimeout(sendCount, 120);
    };

    /** Trusted results above the others, when every result is a child of one parent. */
    function reorder() {
      if (reordered >= 3) return;
      const all = roots.filter((el) => {
        const d = decided.get(el);
        return d && d.mode !== 'pending' && d.mode !== 'inner' && el.isConnected;
      });
      const trusted = all.filter((el) => decided.get(el).mode === 'first');
      if (!trusted.length || trusted.length === all.length) return;
      const parent = all[0].parentElement;
      if (!parent || !all.every((el) => el.parentElement === parent)) return;
      const others = all.filter((el) => decided.get(el).mode !== 'first');
      const anchor = others[0];
      let moved = false;
      for (const t of trusted) {
        if (t.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_PRECEDING) {
          parent.insertBefore(t, anchor);
          moved = true;
        }
      }
      if (moved) reordered++;
    }

    function release() {
      // The page has arrived: a root whose link never came is shown as it is.
      for (const el of [...pending]) {
        if (!decide(el)) {
          pending.delete(el);
          if (el.getAttribute('data-hydor-serp') === 'pending') el.removeAttribute('data-hydor-serp');
        }
      }
    }

    function setReveal(on) {
      on = !!on;
      if (on === revealed) return;
      revealed = on;
      if (on) {
        removeSheet(hiddenKey);
        hiddenKey = null;
        // Still hidden while pending; only what the lists hide shows, dimmed.
        hiddenKey = insertOne('[data-hydor-serp="pending"] { display: none !important; }');
        dimKey = insertOne('[data-hydor-serp="hidden"] { opacity: 0.4 !important; }');
      } else {
        removeSheet(hiddenKey);
        removeSheet(dimKey);
        dimKey = null;
        hiddenKey = insertOne(hideSheet);
      }
    }

    function batch(records) {
      for (const r of records) for (const n of r.addedNodes) scan(n);
      release2();
      countLater();
      armSettle();
    }
    const release2 = () => {
      if (document.readyState !== 'loading' && pending.size) release();
    };

    observer = new MutationObserver(batch);
    observer.observe(document, { childList: true, subtree: true });

    const onReady = () => {
      scan(document.documentElement);
      release();
      reorder();
      countLater();
      armSettle();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady, { once: true });
    else onReady();

    /** A moment after the last change the trusted results are moved up (once the page has stopped adding results). */
    function armSettle() {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(reorder, 300);
    }

    /** What the page's results came to: how many the layout found, and how many it found a root for but no address. */
    function snapshot() {
      let found = 0;
      let noAddress = 0;
      for (const el of roots) {
        const d = decided.get(el);
        if (!d || d.mode === 'inner') continue;
        if (d.mode === 'pending') noAddress++;
        else found++;
      }
      return { engine: cfg.engine, found, noAddress };
    }

    // The app asks the page what is under the pointer (the right-click menu), and shows or hides what was hidden (the chip).
    const onAt = (_e, q) => {
      let site = '';
      let url = '';
      try {
        const el = document.elementFromPoint(Number(q.x), Number(q.y));
        const root = el && el.closest(allRoots);
        const d = root && decided.get(root);
        if (d && d.site) {
          site = d.site;
          url = d.url;
        }
      } catch {}
      try {
        ipcRenderer.send('hydor:serp-at-reply', { id: q.id, site, url });
      } catch {}
    };
    ipcRenderer.on('hydor:serp-at', onAt);
    const onReveal = (_e, on) => setReveal(on);
    ipcRenderer.on('hydor:serp-reveal', onReveal);

    try {
      ipcRenderer.send('hydor:serp-count', { hidden: 0, active: true });
    } catch {}

    return {
      snapshot,
      stop() {
        clearTimeout(settleTimer);
        try {
          observer.disconnect();
        } catch {}
        clearTimeout(countTimer);
        ipcRenderer.removeListener('hydor:serp-at', onAt);
        ipcRenderer.removeListener('hydor:serp-reveal', onReveal);
        for (const el of roots) {
          try {
            el.removeAttribute('data-hydor-serp');
          } catch {}
        }
        removeSheet(hiddenKey);
        removeSheet(dimKey);
        try {
          ipcRenderer.send('hydor:serp-count', { hidden: 0, active: false });
        } catch {}
      },
    };
  }

  // ---- the counts a tab reports ------------------------------------------------------------------------------------------

  const state = { report: false, rules: [], serpWanted: false };
  let reported = false;
  let reportTimer = 0;
  let reportCap = 0;

  function countRules() {
    const out = [];
    for (const r of state.rules) {
      let n = 0;
      for (const s of r.selectors) {
        try {
          n += document.querySelectorAll(s).length;
        } catch {}
      }
      out.push({ id: r.id, i: r.i, n });
    }
    return out;
  }
  function sendReport() {
    if (reported || !state.report) return;
    reported = true;
    clearTimeout(reportTimer);
    clearTimeout(reportCap);
    const body = { rules: countRules() };
    if (serp) body.serp = serp.snapshot();
    if (!body.rules.length && !body.serp) return;
    try {
      ipcRenderer.send('hydor:tweaks-report', body);
    } catch {}
  }
  /** After the page has loaded and settled (a second after its last change, at the latest eight seconds after it loaded), once. */
  function armCounts() {
    if (!state.report || (!state.rules.length && !state.serpWanted)) return;
    let observer = null;
    const later = () => {
      clearTimeout(reportTimer);
      reportTimer = setTimeout(done, 1000);
    };
    const done = () => {
      if (observer) observer.disconnect();
      sendReport();
    };
    const go = () => {
      reportCap = setTimeout(done, 8000);
      later();
      try {
        observer = new MutationObserver(later);
        observer.observe(document, { childList: true, subtree: true });
      } catch {}
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }

  // ---- start, and start again when the app says the tweaks or the lists changed -------------------------------------------

  function stop() {
    for (const k of keys) removeSheet(k);
    keys = [];
    if (serp) {
      serp.stop();
      serp = null;
    }
    state.rules = [];
    clearTimeout(reportTimer);
    clearTimeout(reportCap);
    reported = false;
  }

  function start() {
    const a = ask();
    if (!a || a.off) return;
    insert(a.css);
    state.report = !!a.report;
    state.rules = a.rules || [];
    state.serpWanted = !!a.serp;
    if (a.serp && isTop && core) serp = startSerp(a.serp);
    armCounts();
  }

  if (core) {
    start();
    // The page changed its address without loading (a search from a results page), or a tweak or a list changed.
    const again = () => {
      stop();
      start();
    };
    ipcRenderer.on('hydor:tweaks-again', again);
  }
})();
