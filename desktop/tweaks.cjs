// Site tweaks and clean search results, in the main process: the index that answers the frame preload (tweaks-preload.cjs), and
// what comes back from the frames. How it hooks in, as the ad blocker's does (adblock.cjs):
//
//   - The server sends the index (`browser-tweaks`, at each change and once when your browser starts): the tweaks that are on, each
//     as address patterns and rules already checked and compiled by the server (`css` and `hide`, nothing else), the switches
//     (Run site tweaks, and the sites whose tweaks are off), and, for clean search results, the engines' layouts with the two lists
//     of sites and the two switches. Whatever makes a tweak (Change this site…, the picker, a layout) puts it in that one index:
//     this file knows no source. `setIndex` makes it ready to answer in memory: patterns as regular expressions, by host.
//   - A second frame preload (tweaks-preload.cjs, put together with serp-core.cjs into one file of the app's data folder, since a
//     sandboxed preload can only require 'electron') is registered on the browsing session and on each private context's, and
//     asks here synchronously (`hydor:tweaks-frame`) for its frame's answer. A host with no tweak is a few map misses. The answer
//     is `{ off: true }` for an agent's tab (it shares the browsing partition) and for a frame with nothing to do. A private tab
//     gets the tweaks and the lists as any tab does, and `report: false`: nothing it counts leaves the tab.
//   - The sheets that go into frames cannot run code or fetch anything: a style sheet with `@import`, a font, or a function that
//     fetches (`url()` but for a data: picture, `image-set()`…) is refused here again, whatever the server sent.
//   - What a frame counts comes back as numbers only (`hydor:tweaks-report`): how many elements each hide rule matched, how many
//     results a search page's layout found. They are kept as a batch and handed on (`onReport`) every ten seconds, to the server,
//     which keeps the last eight of each and says when a rule has stopped matching.
//   - Redirects (a later feature) run in the main process on navigation events: `redirect` rules are in the index's tweak, and
//     `redirectFor(url)` answers for an address; browser.cjs calls it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const core = require('./serp-core.cjs');

const REPORT_MS = 10_000;
const MAX_CSS = 20 * 1024;
const MAX_TWEAKS = 500;
const MAX_SITES = 5000;

/** The forms a style sheet may not have: something that fetches, imports, or runs. Whatever the server checked, the frame gets none of these. */
const REFUSED_CSS = /@import|@font-face|@namespace|@charset|expression\s*\(|(?<![\w-])(?:-ms-)?behavior\s*:|-moz-binding|image-set\s*\(|cross-fade\s*\(|\bsrc\s*\(|url\s*\(\s*(?!["']?data:image\/)/i;
const cssOk = (css) => typeof css === 'string' && css.length <= MAX_CSS && !REFUSED_CSS.test(css) && !/[<]\/?style/i.test(css);
const selectorOk = (s) => typeof s === 'string' && s.length > 0 && s.length <= 400 && !/[{};<]|\/\*|\*\/|\\0/.test(s) && !/^\s*@/.test(s);

const hostOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
};

/** The host a pattern is for: the exact host, a suffix ("*.example.com" → example.com), or null for any host (or a wildcard TLD). */
function bucketOf(pattern) {
  const m = /^(?:\*|https?|wss?):\/\/([^/?#]*)/.exec(String(pattern));
  if (!m) return null;
  // A port in a pattern is checked by the pattern (patternRegex); the bucket is by name.
  const host = m[1].toLowerCase().replace(/:\d+$/, '');
  if (host === '*' || host.endsWith('.*')) return { any: true };
  if (host.startsWith('*.')) return { suffix: host.slice(2) };
  return { exact: host };
}

/** A map from hosts to the lists of entries whose patterns can match them. */
function makeBuckets() {
  const exact = new Map();
  const suffix = new Map();
  const any = [];
  const push = (map, key, entry) => {
    const l = map.get(key);
    if (l) {
      if (!l.includes(entry)) l.push(entry);
    } else map.set(key, [entry]);
  };
  return {
    add(pattern, entry) {
      const b = bucketOf(pattern);
      if (!b) return;
      if (b.any) {
        if (!any.includes(entry)) any.push(entry);
      } else if (b.suffix) push(suffix, b.suffix, entry);
      else push(exact, b.exact, entry);
    },
    /** Every entry that could match this host (the patterns still decide). */
    get(host) {
      const out = [];
      const e = exact.get(host);
      if (e) out.push(...e);
      for (let h = host; h; ) {
        const s = suffix.get(h);
        if (s) out.push(...s);
        const dot = h.indexOf('.');
        h = dot < 0 ? '' : h.slice(dot + 1);
      }
      if (any.length) out.push(...any);
      return out;
    },
    get size() {
      return exact.size + suffix.size + any.length;
    },
  };
}

/** The index the server sent, made ready: tweaks (their sheets and counted selectors) and layouts, by host. */
function compile(msg) {
  const m = msg && typeof msg === 'object' ? msg : {};
  const out = { on: m.on !== false, offSites: [], tweaks: makeBuckets(), redirects: [], serp: null, tweakCount: 0 };
  out.offSites = Array.isArray(m.offSites) ? [...new Set(m.offSites.map(core.normalizeSite).filter(Boolean))] : [];
  for (const t of (Array.isArray(m.tweaks) ? m.tweaks : []).slice(0, MAX_TWEAKS)) {
    if (!t || typeof t.id !== 'string' || !Array.isArray(t.matches) || !Array.isArray(t.rules)) continue;
    const regexes = t.matches.map(core.patternRegex).filter(Boolean);
    if (!regexes.length) continue;
    let css = '';
    const counted = [];
    t.rules.forEach((r, i) => {
      if (!r || typeof r !== 'object') return;
      if (r.kind === 'css' && cssOk(r.css)) css += r.css + '\n';
      else if (r.kind === 'hide' && Array.isArray(r.selectors)) {
        const sels = r.selectors.filter(selectorOk).slice(0, 200);
        // One rule for each selector: one a page's browser does not take must not stop the others.
        for (const s of sels) css += core.rule(s);
        if (sels.length) counted.push({ id: t.id, i, selectors: sels });
      } else if (r.kind === 'redirect' && r.from && r.to) out.redirects.push({ id: t.id, regexes, from: String(r.from), to: String(r.to) });
    });
    if (!css.length || css.length > MAX_CSS) continue;
    const entry = { id: t.id, source: String(t.source || ''), regexes, css, counted };
    for (const p of t.matches) out.tweaks.add(p, entry);
    out.tweakCount++;
  }
  const s = m.serp;
  if (s && typeof s === 'object' && Array.isArray(s.layouts)) {
    const buckets = makeBuckets();
    for (const layout of s.layouts) {
      if (!layout || typeof layout.engine !== 'string' || !Array.isArray(layout.pages)) continue;
      for (const p of layout.pages) {
        if (!p || !Array.isArray(p.matches) || !Array.isArray(p.results)) continue;
        let excludeRe = null;
        try {
          excludeRe = p.exclude ? new RegExp(p.exclude) : null;
        } catch {
          continue;
        }
        const page = {
          engine: layout.engine,
          regexes: p.matches.map(core.patternRegex).filter(Boolean),
          excludeRe,
          rules: p.results.filter((r) => r && selectorOk(r.root) && Array.isArray(r.url)).map((r) => ({ root: r.root, url: r.url, ...(r.unwrap ? { unwrap: r.unwrap } : {}) })),
          ai: (p.ai || []).filter(selectorOk),
          sponsored: (p.sponsored || []).filter(selectorOk),
        };
        if (!page.rules.length || !page.regexes.length) continue;
        for (const pat of p.matches) buckets.add(pat, page);
      }
    }
    const list = (a) => (Array.isArray(a) ? [...new Set(a.map(core.normalizeSite).filter(Boolean))].slice(0, MAX_SITES) : []);
    out.serp = { pages: buckets, never: list(s.never), first: list(s.first), hideAi: !!s.hideAi, hideSponsored: s.hideSponsored !== false };
  }
  return out;
}

/** What a frame asks over: one handler for the app, which finds the instance that owns the session asking (a check makes several). */
const peers = new Set();
let wired = false;
function electron() {
  try {
    return require('electron');
  } catch {
    return {};
  }
}
function wireIpc() {
  const { ipcMain } = electron();
  if (!ipcMain || wired === peers.size > 0) return;
  wired = peers.size > 0;
  const ownerOf = (event) => [...peers].find((p) => p.owns(event.sender.session));
  if (wired) {
    ipcMain.on('hydor:tweaks-frame', (event) => {
      let r = { off: true };
      try {
        const p = ownerOf(event);
        if (p) r = p.onFrame(event);
      } catch {}
      event.returnValue = r;
    });
    ipcMain.on('hydor:tweaks-report', (event, body) => {
      try {
        const p = ownerOf(event);
        if (p) p.onReport(event, body);
      } catch {}
    });
    ipcMain.on('hydor:serp-count', (event, body) => {
      try {
        const p = ownerOf(event);
        if (p) p.onCount(event, body);
      } catch {}
    });
    ipcMain.on('hydor:serp-at-reply', (event, body) => {
      try {
        const p = ownerOf(event);
        if (p) p.onAtReply(event, body);
      } catch {}
    });
  } else {
    for (const ch of ['hydor:tweaks-frame', 'hydor:tweaks-report', 'hydor:serp-count', 'hydor:serp-at-reply']) electron().ipcMain.removeAllListeners(ch);
  }
}

/**
 * @param {object} o
 * @param {(...what: any[]) => void} o.log
 * @param {string} o.dir                         where the frame preload is written (made when needed)
 * @param {(wc: import('electron').WebContents) => ({ private: boolean } | null)} o.tabOf   what a web contents is: one of your own tabs (not an agent's), and whether it is private
 * @param {(wc: import('electron').WebContents, msg: { hidden: number, active?: boolean }) => void} o.onCount   a results page says how many results it hid
 * @param {(reports: { id: string, rule: number, counts: number[] }[]) => void} o.onReport   what frames counted, as a batch
 * @param {() => number} [o.now]
 */
function createTweaks({ log, dir, tabOf, onCount, onReport, now = Date.now }) {
  let index = compile(null);
  const attached = new Map();
  /** What frames reported and has not been handed on: `${id}|${rule}` → counts. */
  let batch = new Map();
  let timer = null;
  let preload = null;
  const metrics = { frames: 0, ms: 0, samples: [] };
  /** A tab that leaves one tweak out while it is being written again (tweaks-live.cjs): its web contents → the tweak's id. */
  const left = new WeakMap();
  /** Open asks of a page for what is under the pointer: id → resolve. */
  const asks = new Map();
  let askSeq = 0;
  let closed = false;

  function preloadFile() {
    if (preload !== null) return preload || null;
    preload = '';
    try {
      const coreText = fs.readFileSync(path.join(__dirname, 'serp-core.cjs'), 'utf8');
      const own = fs.readFileSync(path.join(__dirname, 'tweaks-preload.cjs'), 'utf8');
      const text = `'use strict';\nconst __serpCore = (function () {\nconst module = { exports: {} };\n${coreText}\n;return module.exports;\n})();\n${own}`;
      const hash = crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
      const file = path.join(dir, `tweaks-preload-${hash}.cjs`);
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) fs.writeFileSync(file, text);
      for (const n of fs.readdirSync(dir)) if (/^tweaks-preload-[0-9a-f]+\.cjs$/.test(n) && n !== path.basename(file)) fs.rmSync(path.join(dir, n), { force: true });
      preload = file;
    } catch (e) {
      log('the site tweaks’ frame preload could not be made', String((e && e.message) || e));
    }
    return preload || null;
  }

  const siteOff = (host) => {
    for (let h = host; h; ) {
      if (index.offSites.includes(h)) return true;
      const dot = h.indexOf('.');
      h = dot < 0 ? '' : h.slice(dot + 1);
    }
    return false;
  };

  /** The frame's address: a blank frame has its parent's. */
  function frameUrl(frame) {
    let f = frame;
    let url = f.url;
    while ((!url || url === 'about:blank' || url === 'about:srcdoc') && f.parent) {
      f = f.parent;
      url = f.url;
    }
    return url;
  }

  function answer(event) {
    const info = tabOf(event.sender);
    if (!info) return { off: true };
    const frame = event.senderFrame;
    if (!frame) return { off: true };
    const url = frameUrl(frame);
    if (!/^https?:/i.test(url || '')) return { off: true };
    const host = hostOf(url);
    if (!host) return { off: true };
    let css = '';
    const rules = [];
    if (index.on && index.tweaks.size && !siteOff(host)) {
      const skip = left.get(event.sender);
      for (const t of index.tweaks.get(host)) {
        if (t.id === skip || !core.matchesAny(t.regexes, url)) continue;
        css += t.css;
        rules.push(...t.counted);
      }
    }
    let serp = null;
    if (index.on && index.serp && !frame.parent && !siteOff(host)) {
      const lookup = index.serp;
      for (const page of lookup.pages.get(host)) {
        if (!core.matchesAny(page.regexes, url) || (page.excludeRe && page.excludeRe.test(url))) continue;
        serp = { engine: page.engine, rules: page.rules, never: lookup.never, first: lookup.first };
        // What the layout hides whole goes in with the first answer: the sheet is in before the first paint.
        const hide = [...(lookup.hideAi ? page.ai : []), ...(lookup.hideSponsored ? page.sponsored : [])];
        for (const s of hide) css += core.rule(s);
        break;
      }
    }
    if (!css && !rules.length && !serp) return { off: true };
    return { css, rules, serp, report: !info.private };
  }

  function onFrame(event) {
    const t0 = process.hrtime.bigint();
    let reply = { off: true };
    try {
      reply = answer(event);
    } catch (e) {
      log('site tweaks could not answer a frame', String((e && e.message) || e));
    }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    metrics.frames++;
    metrics.ms += ms;
    // Timings only: no address of a page (a private tab's either) is kept.
    if (metrics.samples.length < 2000) metrics.samples.push(ms);
    return reply;
  }

  // ---- what frames report ----------------------------------------------------------------------------------------------

  function note(id, rule, n) {
    if (typeof id !== 'string' || id.length > 120 || !Number.isInteger(rule) || rule < 0 || rule > 1000 || !Number.isFinite(n) || n < 0) return;
    const k = `${id}|${rule}`;
    const l = batch.get(k) || [];
    l.push(Math.min(Math.floor(n), 1e6));
    batch.set(k, l.slice(-8));
    if (!timer && !closed) {
      timer = setTimeout(flush, REPORT_MS);
      timer.unref?.();
    }
  }
  function onReportMsg(event, body) {
    const info = tabOf(event.sender);
    // A private tab, and anything that is not one of your tabs, reports nothing.
    if (!info || info.private || !body || typeof body !== 'object') return;
    for (const r of Array.isArray(body.rules) ? body.rules.slice(0, 500) : []) if (r) note(r.id, r.i, Number(r.n));
    const s = body.serp;
    if (s && typeof s.engine === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(s.engine)) {
      // A page that found roots but no address for any is as out of date as one that found no roots: it reports 0.
      note(`serp:${s.engine}`, 0, Number(s.found) || 0);
    }
  }
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!batch.size) return;
    const reports = [...batch].map(([k, counts]) => {
      const cut = k.lastIndexOf('|');
      return { id: k.slice(0, cut), rule: Number(k.slice(cut + 1)), counts };
    });
    batch = new Map();
    try {
      onReport(reports);
    } catch (e) {
      log('site tweaks’ counts could not be sent', String((e && e.message) || e));
    }
  }

  function onCountMsg(event, body) {
    const info = tabOf(event.sender);
    if (!info || !body || typeof body !== 'object') return;
    // Only the main frame of a page talks about its results.
    try {
      if (event.senderFrame && event.senderFrame.parent) return;
    } catch {}
    onCount(event.sender, { hidden: Math.max(0, Math.min(1e5, Number(body.hidden) || 0)), active: body.active === undefined ? undefined : !!body.active });
  }

  /** What is under the pointer in a tab's results page: { site, url } ('' when it is not a result). Resolves in `ms` at the latest. */
  function at(wc, x, y, ms = 300) {
    return new Promise((resolve) => {
      const id = ++askSeq;
      const done = (v) => {
        clearTimeout(t);
        asks.delete(id);
        resolve(v);
      };
      const t = setTimeout(() => done({ site: '', url: '' }), ms);
      asks.set(id, { done, wc });
      try {
        wc.send('hydor:serp-at', { id, x, y });
      } catch {
        done({ site: '', url: '' });
      }
    });
  }
  function onAtReply(event, body) {
    if (!body || typeof body !== 'object') return;
    const a = asks.get(body.id);
    if (!a || a.wc !== event.sender) return;
    a.done({ site: core.normalizeSite(body.site), url: typeof body.url === 'string' ? body.url.slice(0, 2000) : '' });
  }

  // ---- sessions ---------------------------------------------------------------------------------------------------------

  const peer = { owns: (ses) => attached.has(ses), onFrame, onReport: onReportMsg, onCount: onCountMsg, onAtReply };
  const listen = () => (attached.size > 0 ? peers.add(peer) : peers.delete(peer), wireIpc());

  return {
    /** A session whose frames ask here: your browsing's and each private context's. */
    attach(ses) {
      if (attached.has(ses)) return;
      const file = preloadFile();
      let id = null;
      if (file) {
        try {
          id = ses.registerPreloadScript({ type: 'frame', filePath: file });
        } catch (e) {
          log('the site tweaks’ preload did not register', String((e && e.message) || e));
        }
      }
      attached.set(ses, id);
      listen();
    },
    detach(ses) {
      const id = attached.get(ses);
      attached.delete(ses);
      try {
        if (id) ses.unregisterPreloadScript(id);
      } catch {}
      listen();
    },
    /** The server's index (`browser-tweaks`). Returns what changed for the frames: true when any of it did. */
    setIndex(msg) {
      index = compile(msg);
      return true;
    },
    /** For a check: a frame's answer for an address, as a tab would get it (`own`: false is an agent's tab). */
    describe: () => ({ on: index.on, offSites: [...index.offSites], tweaks: index.tweakCount, serp: !!index.serp, never: index.serp ? index.serp.never.length : 0, first: index.serp ? index.serp.first.length : 0 }),
    /** The redirect rules of the tweaks that are on, for browser.cjs's navigation events: the address to go to instead, or null. */
    redirectFor(url) {
      if (!index.on || !index.redirects.length) return null;
      const host = hostOf(url);
      if (!host || siteOff(host)) return null;
      for (const r of index.redirects) {
        if (!core.matchesAny(r.regexes, url)) continue;
        const next = applyRedirect(r, url);
        if (next && next !== url) return next;
      }
      return null;
    },
    at,
    /** Leaves one tweak out of a tab (null: none), for a trial of it written again. Whether that changed; the tab's frames ask again with `again`. */
    except(wc, id) {
      const had = left.get(wc) || null;
      if (id) left.set(wc, id);
      else left.delete(wc);
      return had !== (id || null);
    },
    /** Shows (or hides again) what a tab's page hid, dimmed in place. */
    reveal(wc, on) {
      try {
        wc.send('hydor:serp-reveal', !!on);
      } catch {}
    },
    /** Tells a tab's page that the tweaks or the lists changed (or that it changed its address without loading): its frame asks again. */
    again(wc) {
      try {
        wc.send('hydor:tweaks-again');
      } catch {}
    },
    flush,
    metrics: () => metrics,
    close() {
      closed = true;
      flush();
      clearTimeout(timer);
      for (const ses of [...attached.keys()]) {
        try {
          this.detach(ses);
        } catch {}
      }
    },
  };
}

/** `from` and `to` as patterns with named parts (`https://www.youtube.com/shorts/:id` → `https://www.youtube.com/watch?v=:id`), on the same site. */
function applyRedirect(r, url) {
  try {
    const names = [];
    const re = new RegExp('^' + r.from.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z_]\w*)/g, (_m, n) => (names.push(n), '([^/?#]+)')) + '(?:[?#].*)?$', 'i');
    const m = re.exec(url);
    if (!m) return null;
    let to = r.to;
    names.forEach((n, i) => (to = to.split(':' + n).join(m[i + 1])));
    // On the same site only: a redirect cannot send you somewhere else.
    if (hostOf(to) !== hostOf(url)) return null;
    return to;
  } catch {
    return null;
  }
}

module.exports = { createTweaks, compile, cssOk, selectorOk, applyRedirect, REFUSED_CSS };
