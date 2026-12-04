// What Change this site… runs in a page of your own browsing, in an isolated world (the page's own scripts cannot see it or change what
// it does). It only reads the page: nothing is added to it or changed.
//
//   - The page map (`mapSource`): the page's structure for the helper model, so it can write rules without seeing the page. Elements with
//     their tag, id, classes (a class that looks made by a build step is marked), role, data-testid, the share of the screen they cover and
//     how many children they have; a landmark's label cut to 40 characters; rows of alike siblings (a mail list, a feed) as one of them and
//     how many; the shapes of the addresses its links go to on this site, ids masked and no query; the headings' levels without their
//     words; a button's label, cut to 40, only when it is not one of a repeated row. Never the page's text, a field's value, what is
//     inside a text box, or an address with a query. The server checks all of it again (shared/tweak-map.ts).
//   - The picker (`pickSource`, `rectSource`): what is under a point, and each element that holds it, with a selector for each.
//   - A trial's measure (`measureSource` before the rules go in, `afterSource` after each): how many elements each rule matches, and the
//     share of the page's area it hid.
'use strict';

/**
 * The helpers, as the page runs them. It must stand alone: nothing of this module, only the page's own globals.
 */
function pageLib() {
  const LABEL_MAX = 40;
  const SKIP = new Set(['script', 'style', 'template', 'noscript', 'br', 'hr', 'wbr', 'source', 'track', 'meta', 'link', 'head', 'title', 'base', 'option', 'optgroup']);
  /** Elements whose insides are never described: their words or values. */
  const CLOSED = new Set(['select', 'textarea', 'svg', 'iframe', 'canvas', 'math', 'object']);
  const LANDMARK_TAGS = new Set(['header', 'nav', 'main', 'aside', 'footer', 'section', 'article', 'dialog', 'form']);
  const LANDMARK_ROLES = new Set(['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'region', 'search', 'form', 'dialog', 'alertdialog', 'feed', 'list', 'grid', 'table', 'tablist', 'toolbar', 'menu', 'menubar', 'article', 'listbox', 'tabpanel', 'tree']);
  /** The landmarks whose label may be told: those that name a part of the page, not a thing in it. */
  const LABELLED_TAGS = new Set(['header', 'nav', 'main', 'aside', 'footer', 'section', 'form', 'dialog']);
  const LABELLED_ROLES = new Set(['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'region', 'search', 'form', 'dialog', 'feed', 'tablist', 'toolbar']);
  const INLINE = new Set(['span', 'b', 'i', 'em', 'strong', 'u', 's', 'small', 'sup', 'sub', 'font']);
  const UTILITY = /^-?(?:[a-z]{1,2}:)?(?:flex|grid|block|inline|hidden|contents|relative|absolute|sticky|fixed|static|items|justify|self|content|w|h|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|text|bg|font|gap|rounded|shadow|border|overflow|z|top|left|right|bottom|inset|col|row|space|max|min|leading|tracking|transition|duration|cursor|opacity|select|whitespace|truncate|order|basis|grow|shrink|object|ring|outline|fill|stroke)(?:-|$)/;

  const tagOf = (el) => String(el.localName || el.tagName || '').toLowerCase();

  /** A class or id that a build step made (a hash): it will be another one when the site is released again. */
  const generated = (c) => {
    if (c.length > 40) return true;
    if (/^(?:css|sc|jsx|jss|emotion|styled|astro|svelte)-[A-Za-z0-9_]{4,}/.test(c)) return true;
    if (/__[A-Za-z0-9_-]{4,}$/.test(c) && /\d|[a-z][A-Z]/.test(c.slice(c.lastIndexOf('__') + 2))) return true;
    if (/^_[A-Za-z0-9]{4,}/.test(c) && /\d/.test(c)) return true;
    if (/\d{4,}/.test(c)) return true;
    if (!UTILITY.test(c) && (c.match(/[A-Za-z](?=\d)|\d(?=[A-Za-z])/g) || []).length >= 2) return true;
    // A short word with capitals strewn through it (sc-bdVaJa's tail, kYxLpQ).
    if (/^[A-Za-z]{5,8}$/.test(c) && (c.slice(1).match(/[a-z][A-Z]/g) || []).length >= 2) return true;
    return false;
  };

  const classList = (el) => {
    const out = { stable: [], gen: [] };
    for (const c of el.classList || []) {
      if (c.length > 60 || /["'<>{}\\@?&=\s]/.test(c)) continue;
      (generated(c) ? out.gen : out.stable).push(c);
    }
    // Names that say what a thing is before those that only say how it is laid out.
    out.stable.sort((a, b) => Number(UTILITY.test(a)) - Number(UTILITY.test(b)));
    return out;
  };

  const stableId = (el) => {
    const id = el.getAttribute && el.getAttribute('id');
    return id && /^[A-Za-z_-][\w-]{0,40}$/.test(id) && !generated(id) && !/\d{3,}/.test(id) ? id : '';
  };

  const testId = (el) => {
    const v = el.getAttribute('data-testid') || '';
    return /^[\w.:-]{1,40}$/.test(v) && !/\d{3,}/.test(v) ? v : '';
  };

  const safeLabel = (v) => {
    const one = String(v || '').replace(/\s+/g, ' ').trim();
    if (!one || /@|:\/\/|www\.|\?\S*=|\d{5,}|[<>{}]/i.test(one)) return '';
    return one.slice(0, LABEL_MAX).trim();
  };

  const roleOf = (el) => {
    const r = String(el.getAttribute('role') || '').trim().split(/\s+/)[0].toLowerCase();
    return /^[a-z]{1,30}$/.test(r) ? r : '';
  };

  const boxOf = (el) => el.getBoundingClientRect();
  const areaOf = (el) => {
    const r = boxOf(el);
    return Math.round((Math.max(0, r.width) * Math.max(0, r.height) * 100) / Math.max(1, innerWidth * innerHeight));
  };
  const visible = (el) => {
    const r = boxOf(el);
    if (!(r.width > 0 && r.height > 0)) return false;
    return !el.checkVisibility || el.checkVisibility({ visibilityProperty: true });
  };

  const labelOf = (el) => {
    const tag = tagOf(el);
    if (!LABELLED_TAGS.has(tag) && !LABELLED_ROLES.has(roleOf(el))) return '';
    return safeLabel(el.getAttribute('aria-label'));
  };

  /** An element as the map says it. `inRow`: it is one of many alike, or inside one: nothing that names the one. */
  const describe = (el, inRow) => {
    const out = { tag: tagOf(el), area: areaOf(el), kids: CLOSED.has(tagOf(el)) ? 0 : el.children.length };
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(out.tag)) out.tag = 'div';
    const id = !inRow && stableId(el);
    if (id) out.id = id;
    const c = classList(el);
    if (c.stable.length) out.cls = c.stable.slice(0, 4);
    if (c.gen.length) out.gen = c.gen.slice(0, 2);
    const role = roleOf(el);
    if (role) out.role = role;
    const test = testId(el);
    if (test) out.test = test;
    const label = !inRow && labelOf(el);
    if (label) out.label = label;
    return out;
  };

  // ---- the shapes of addresses -----------------------------------------------------------------------------------------

  const PEOPLE = new Set(['u', 'user', 'users', 'profile', 'profiles', 'in', 'channel', 'c', 'people', 'member', 'members', 'author', 'authors', 'by', 'accounts', 'account']);
  const maskSegment = (seg, before) => {
    if (!seg) return '';
    if (/^\d+$/.test(seg)) return ':id';
    if (seg[0] === '@') return ':name';
    if (PEOPLE.has(String(before).toLowerCase())) return ':name';
    const ext = /^.+\.([a-z0-9]{1,5})$/i.exec(seg);
    if (ext) return `:file.${ext[1].toLowerCase()}`;
    // Anything with digits, signs or letters of other scripts is taken for an id.
    if (!/^[A-Za-z][A-Za-z_-]{0,19}$/.test(seg)) return ':id';
    if ((seg.match(/-/g) || []).length >= 2) return ':slug';
    if ((seg.match(/[a-z][A-Z]/g) || []).length >= 2) return ':id';
    return seg;
  };
  const segmentsOf = (pathname) => {
    const parts = pathname.split('/').slice(1);
    if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();
    return parts.slice(0, 6);
  };
  const shapeOf = (segments) => '/' + segments.map((s, i) => maskSegment(s, i ? segments[i - 1] : '')).join('/');

  /** Every link to this site with the shape of its path: element → shape. A place in the path that is different in many links is an id. */
  const linkShapes = () => {
    const found = [];
    for (const a of Array.from(document.querySelectorAll('a[href]')).slice(0, 3000)) {
      // A link written into a text box is part of what was written there.
      if (a.closest('[contenteditable]:not([contenteditable="false"])')) continue;
      let u;
      try {
        u = new URL(a.getAttribute('href'), document.baseURI);
      } catch {
        continue;
      }
      if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.host !== location.host) continue;
      const raw = segmentsOf(u.pathname);
      found.push({ a, raw, seg: raw.map((s, i) => maskSegment(s, i ? raw[i - 1] : '')) });
    }
    for (let i = 0; i < 6; i++) {
      const values = new Map();
      for (const f of found) {
        if (f.seg.length <= i || f.seg[i].startsWith(':') || !f.seg[i]) continue;
        const key = f.seg.slice(0, i).join('/');
        let set = values.get(key);
        if (!set) values.set(key, (set = new Set()));
        set.add(f.seg[i]);
      }
      const many = i === 0 ? 25 : 8;
      for (const f of found) {
        if (f.seg.length <= i || f.seg[i].startsWith(':') || !f.seg[i]) continue;
        const set = values.get(f.seg.slice(0, i).join('/'));
        if (set && set.size >= many) f.seg[i] = ':name';
      }
    }
    const out = new Map();
    for (const f of found) out.set(f.a, '/' + f.seg.join('/'));
    return out;
  };

  const topShapes = (shapes, n) => {
    const count = new Map();
    for (const s of shapes) count.set(s, (count.get(s) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, n);
  };

  const headingCounts = (el) => {
    const out = [0, 0, 0, 0, 0, 0];
    for (const h of el.querySelectorAll('h1, h2, h3, h4, h5, h6')) out[Number(h.localName[1]) - 1]++;
    return out;
  };

  // ---- the map ----------------------------------------------------------------------------------------------------------

  const closedOff = (el) => CLOSED.has(tagOf(el)) || (el.hasAttribute('contenteditable') && el.getAttribute('contenteditable') !== 'false');

  const interesting = (el, info) => {
    const tag = info.tag;
    if (LANDMARK_TAGS.has(tag) || LANDMARK_ROLES.has(info.role || '')) return true;
    if (tag === 'iframe' || tag === 'video' || tag === 'time') return true;
    if (info.test) return true;
    if (tag.includes('-') && info.area >= 1) return true;
    if (info.id && info.area >= 1) return true;
    if (info.area >= 3 && (info.cls || info.gen)) return true;
    return info.area >= 25;
  };

  const signature = (el) => {
    const c = classList(el);
    return `${tagOf(el)}|${c.stable.filter((x) => !UTILITY.test(x)).slice(0, 2).join('.')}|${roleOf(el)}`;
  };

  const map = () => {
    const shapes = linkShapes();
    const inside = (el) => {
      const out = [];
      if (el.localName === 'a' && shapes.has(el)) out.push(shapes.get(el));
      for (const a of el.querySelectorAll('a[href]')) if (shapes.has(a)) out.push(shapes.get(a));
      return out;
    };
    const rowMembers = new WeakSet();
    const regions = [];
    let visited = 0;
    const add = (el, info, depth, extra) => {
      const region = { ...info, depth };
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed' || pos === 'sticky') region.fixed = true;
      const links = extra && extra.links ? extra.links : topShapes(inside(el), 3);
      if (links.length) region.links = links;
      const h = headingCounts(el);
      if (h.some(Boolean)) region.headings = h;
      if (extra && extra.rows) region.rows = extra.rows;
      regions.push(region);
    };
    const walk = (el, depth, inRow) => {
      if (closedOff(el) || visited > 6000 || regions.length > 600 || depth > 10) return;
      const kids = Array.from(el.children).filter((c) => !SKIP.has(tagOf(c)));
      const groups = new Map();
      for (const c of kids) {
        if (INLINE.has(tagOf(c))) continue;
        const s = signature(c);
        let g = groups.get(s);
        if (!g) groups.set(s, (g = []));
        g.push(c);
      }
      const done = new Set();
      for (const c of kids) {
        visited++;
        const s = INLINE.has(tagOf(c)) ? '' : signature(c);
        const group = s ? groups.get(s) : null;
        if (group && group.length >= 4) {
          if (done.has(s)) continue;
          done.add(s);
          for (const m of group) rowMembers.add(m);
          const shown = group.filter(visible);
          if (!shown.length) continue;
          const one = shown[0];
          const info = describe(one, true);
          // Only the classes every one of them has: the others tell them apart.
          const common = (key) => (info[key] ? info[key].filter((x) => group.every((m) => m.classList.contains(x))) : []);
          for (const key of ['cls', 'gen']) {
            const keep = common(key);
            if (keep.length) info[key] = keep;
            else delete info[key];
          }
          if (info.test && !group.every((m) => testId(m) === info.test)) delete info.test;
          const total = shown.reduce((n, m) => n + areaOf(m), 0);
          if (total >= 2 || interesting(one, info)) {
            add(one, info, depth, { rows: group.length, links: topShapes(group.slice(0, 200).flatMap(inside), 4) });
            walk(one, depth + 1, true);
          }
          continue;
        }
        if (!visible(c)) {
          // display: contents has no box of its own, but its children do.
          if (c.children.length && getComputedStyle(c).display === 'contents') walk(c, depth, inRow);
          continue;
        }
        const info = describe(c, inRow);
        if (interesting(c, info)) {
          add(c, info, depth, null);
          walk(c, depth + 1, inRow);
        } else walk(c, depth, inRow);
      }
    };
    if (document.body) walk(document.body, 0, false);
    // Too many: the shallower ones are kept (what is under a part goes before the part).
    let most = 12;
    let kept = regions;
    while (kept.length > 140 && most > 0) {
      most--;
      kept = regions.filter((r) => r.depth <= most);
    }

    const inRows = (el) => {
      for (let p = el; p; p = p.parentElement) if (rowMembers.has(p)) return true;
      return false;
    };
    const buttons = [];
    for (const b of Array.from(document.querySelectorAll('button, [role="button"], summary, input[type="button"], input[type="submit"]')).slice(0, 600)) {
      if (!visible(b) || inRows(b) || b.closest('[contenteditable]:not([contenteditable="false"]), select, textarea')) continue;
      // An input's words are its value: only a label given to it is told.
      let words = b.getAttribute('aria-label') || '';
      if (!words && b.localName !== 'input') {
        const t = String(b.textContent || '').replace(/\s+/g, ' ').trim();
        // Longer than a label: it is the page's text that happens to be pressable.
        if (t.length <= 60) words = t;
      }
      const label = safeLabel(words);
      if (label) buttons.push({ label, el: b });
    }
    const times = new Map();
    for (const b of buttons) times.set(b.label, (times.get(b.label) || 0) + 1);
    return {
      host: location.host,
      path: shapeOf(segmentsOf(location.pathname)),
      screen: [innerWidth, innerHeight],
      regions: kept,
      links: topShapes(shapes.values(), 12),
      headings: headingCounts(document),
      buttons: buttons.filter((b) => times.get(b.label) < 3).slice(0, 16).map((b) => ({ label: b.label, sel: shortSelector(b.el) })),
    };
  };

  // ---- selectors -------------------------------------------------------------------------------------------------------

  const quote = (v) => `"${String(v).replace(/["\\]/g, '\\$&')}"`;
  const ownPieces = (el) => {
    const tag = CSS.escape(tagOf(el));
    const id = stableId(el);
    const c = classList(el).stable.slice(0, 3);
    const test = testId(el);
    const role = roleOf(el);
    const label = labelOf(el);
    const out = [];
    if (id) out.push(`#${CSS.escape(id)}`);
    if (test) out.push(`${tag}[data-testid=${quote(test)}]`);
    if (c.length) out.push(tag + c.map((x) => `.${CSS.escape(x)}`).join(''));
    if (tagOf(el).includes('-')) out.push(tag);
    if (label && el.getAttribute('aria-label') === label) out.push(`${tag}[aria-label=${quote(label)}]`);
    if (role) out.push(`${tag}[role=${quote(role)}]`);
    if (LANDMARK_TAGS.has(tagOf(el))) out.push(tag);
    return out;
  };
  const shortSelector = (el) => ownPieces(el)[0] || tagOf(el);

  const only = (sel, el) => {
    try {
      const all = document.querySelectorAll(sel);
      return all.length === 1 && all[0] === el;
    } catch {
      return false;
    }
  };

  /** A selector that matches this element and no other, by what is least likely to change; '' when none is short enough. */
  const selectorFor = (el, depth = 0) => {
    if (el === document.body) return 'body';
    for (const s of ownPieces(el)) if (only(s, el)) return s;
    const parent = el.parentElement;
    if (!parent || depth > 20) return '';
    const up = selectorFor(parent, depth + 1);
    if (!up) return '';
    const tag = CSS.escape(tagOf(el));
    let piece = tag + classList(el).stable.slice(0, 2).map((x) => `.${CSS.escape(x)}`).join('');
    const alike = Array.from(parent.children).filter((c) => c.matches(piece));
    if (alike.length > 1) piece += `:nth-of-type(${Array.from(parent.children).filter((c) => c.localName === el.localName).indexOf(el) + 1})`;
    const out = `${up} > ${piece}`;
    return out.length <= 400 && only(out, el) ? out : '';
  };

  // ---- the picker ---------------------------------------------------------------------------------------------------------

  const rectOf = (el) => {
    if (!el || !el.isConnected) return null;
    const r = boxOf(el);
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };

  /** What is at a point: the element there, then each that holds it, up to the body. Their elements are remembered for rectOf. */
  const pick = (x, y) => {
    let el = document.elementFromPoint(x, y);
    if (!el) return null;
    // A drawing is one thing, not its strokes.
    while (el.ownerSVGElement) el = el.ownerSVGElement;
    const chain = [];
    for (let c = el; c && c !== document.body && c !== document.documentElement; c = c.parentElement) chain.push(c);
    const named = (c) => !!(stableId(c) || testId(c) || tagOf(c).includes('-') || LANDMARK_TAGS.has(tagOf(c)));
    const same = (a, b) => {
      const p = boxOf(a);
      const q = boxOf(b);
      return Math.abs(p.left - q.left) < 3 && Math.abs(p.top - q.top) < 3 && Math.abs(p.width - q.width) < 3 && Math.abs(p.height - q.height) < 3;
    };
    // Wrappers of the same size are one step: hiding either looks the same, and the one with a name of its own is kept.
    const steps = [];
    for (const c of chain) {
      const last = steps[steps.length - 1];
      if (last && same(last, c)) {
        if (named(c) || !named(last)) steps[steps.length - 1] = c;
      } else steps.push(c);
    }
    const items = [];
    const elements = [];
    for (const c of steps) {
      const selector = selectorFor(c);
      if (!selector || selector === 'body') continue;
      const info = describe(c, false);
      // A class a build step made keeps the part of it a person wrote (Hero_hero__Lk92a: Hero_hero).
      const stem = info.gen ? /^([A-Za-z][\w-]*?)__[\w-]{4,}$/.exec(info.gen[0]) : null;
      const what = info.label || `${info.tag}${info.id ? `#${info.id}` : info.cls ? `.${info.cls[0]}` : stem ? `.${stem[1]}` : ''}`;
      items.push({ selector, what, rect: rectOf(c), info });
      elements.push(c);
      if (items.length >= 12) break;
    }
    globalThis.__hydorPick = elements;
    return items.length ? items : null;
  };

  // ---- a trial's measure ------------------------------------------------------------------------------------------------

  /** The selectors a rule is about, without the parts that only match while something is pointed at or that name a part of an element. */
  const selectorsOf = (rule) => {
    if (rule.kind === 'hide') return rule.selectors || [];
    if (rule.kind !== 'css') return [];
    const out = [];
    const walk = (list) => {
      for (const r of list) {
        if (r.selectorText) out.push(r.selectorText);
        else if (r.cssRules) walk(r.cssRules);
      }
    };
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(rule.css);
      walk(sheet.cssRules);
    } catch {}
    return out;
  };
  const plain = (s) => s.replace(/::[a-z-]+(?:\([^)]*\))?/gi, '').replace(/:(?:before|after|first-line|first-letter|hover|focus-within|focus-visible|focus|active|visited|link)(?![a-z-])/gi, '');
  const matched = (rule) => {
    const out = new Set();
    for (const s of selectorsOf(rule)) {
      let found = [];
      try {
        found = document.querySelectorAll(plain(s) || '*');
      } catch {}
      for (const e of found) if (e !== document.documentElement && e !== document.body && !e.closest('head')) out.add(e);
    }
    return Array.from(out);
  };
  /** Where an element shows on the page, or null when it does not. */
  const shown = (el, pw, ph) => {
    const r = boxOf(el);
    if (!(r.width > 0 && r.height > 0)) return null;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    const x = r.left + scrollX;
    const y = r.top + scrollY;
    if (x + r.width <= 0 || y + r.height <= 0 || x >= pw || y >= ph) return null;
    return { x, y, w: r.width, h: r.height };
  };
  const measure = (rules) => {
    const pw = Math.max(document.documentElement.scrollWidth, innerWidth);
    const ph = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0, innerHeight);
    const targets = rules.map(matched);
    const before = targets.map((list) => list.map((el) => ({ el, box: shown(el, pw, ph) })).filter((x) => x.box));
    globalThis.__hydorTrial = { before, pw, ph };
    return targets.map((t) => t.length);
  };
  /** The share of the page's area that rule `i` hid, of what it matched that showed before. */
  const after = (i) => {
    const t = globalThis.__hydorTrial;
    if (!t || !t.before[i]) return 0;
    const gone = t.before[i].filter((x) => !shown(x.el, t.pw, t.ph));
    const set = new Set(gone.map((x) => x.el));
    let area = 0;
    for (const g of gone) {
      let p = g.el.parentElement;
      while (p && !set.has(p)) p = p.parentElement;
      // Inside another that went: counted with it.
      if (p) continue;
      const w = Math.min(t.pw, g.box.x + g.box.w) - Math.max(0, g.box.x);
      const h = Math.min(t.ph, g.box.y + g.box.h) - Math.max(0, g.box.y);
      area += Math.max(0, w) * Math.max(0, h);
    }
    return Math.min(1, area / (t.pw * t.ph));
  };

  return { map, pick, rect: (i) => rectOf((globalThis.__hydorPick || [])[i]), measure, after, generated, maskSegment, selectorFor };
}

const call = (expression) => `(() => { const L = (${pageLib.toString()})(); return ${expression}; })()`;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

module.exports = {
  /** The page's map. */
  mapSource: () => call('L.map()'),
  /** What is at a point of the page (CSS pixels). */
  pickSource: (x, y) => call(`L.pick(${num(x)}, ${num(y)})`),
  /** Where the `i`th element of the last pick is now. */
  rectSource: (i) => call(`L.rect(${Math.max(0, Math.floor(num(i)))})`),
  /** Before a trial's rules go in: how many elements each matches. */
  measureSource: (rules) => call(`L.measure(${JSON.stringify(rules)})`),
  /** After rule `i` went in: the share of the page it hid. */
  afterSource: (i) => call(`L.after(${Math.max(0, Math.floor(num(i)))})`),
};
