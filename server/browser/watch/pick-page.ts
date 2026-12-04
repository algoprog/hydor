// The code that runs in a tab of your own browsing to pick the part a watch looks at, in an isolated world (Tab.evaluate:
// the page's own scripts cannot see it). It finds the part where you clicked or the words you selected, makes it wider or
// narrower (the next element up or down; selected words by a word, a sentence, a block), draws a ring round it, and hands
// the server the page's HTML with the picked element marked, so that the part is remembered by the same code that later
// reads the page again (dom.ts).

/** The attribute the picked element has in the HTML the server gets (taken off again at once). */
export const PICK_ATTR = 'data-hydor-watch';

export interface PickAsk {
  how: 'point' | 'selection' | 'page' | 'wider' | 'narrower' | 'css' | 'find' | 'html' | 'clear';
  x?: number;
  y?: number;
  /** For `css`: the element's CSS path. */
  css?: string;
  /** For `find`: words, and the words before and after them. */
  text?: string;
  before?: string;
}

export interface PickAnswer {
  error?: string;
  kind?: 'part' | 'quote' | 'page';
  html?: string;
  /** For selected words: them, and the page's words round them. */
  text?: string;
  before?: string;
  after?: string;
  wider?: boolean;
  narrower?: boolean;
}

// String.raw: this is page code, not ours. It has no backticks.
const LIB = String.raw`function (a, ATTR) {
  var S = window.__hydorWatch || (window.__hydorWatch = { stack: [] });
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TEXTAREA: 1, SELECT: 1, IFRAME: 1, OBJECT: 1, CANVAS: 1, SVG: 1, MATH: 1, HEAD: 1 };
  var BLOCK = { ADDRESS: 1, ARTICLE: 1, ASIDE: 1, BLOCKQUOTE: 1, BODY: 1, CAPTION: 1, DD: 1, DETAILS: 1, DIV: 1, DL: 1, DT: 1, FIELDSET: 1, FIGCAPTION: 1, FIGURE: 1, FOOTER: 1, FORM: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, HEADER: 1, LI: 1, MAIN: 1, NAV: 1, OL: 1, P: 1, PRE: 1, SECTION: 1, SUMMARY: 1, TABLE: 1, TBODY: 1, TD: 1, TFOOT: 1, TH: 1, THEAD: 1, TR: 1, UL: 1 };
  var body = document.body || document.documentElement;

  function unring() { if (S.ring && S.ring.parentNode) S.ring.parentNode.removeChild(S.ring); S.ring = null; }
  function ring(r, scroll) {
    unring();
    if (!r || (!r.width && !r.height)) return;
    if (scroll && (r.bottom < 0 || r.top > innerHeight)) {
      window.scrollBy(0, r.top - innerHeight / 3);
      r = scroll();
    }
    var d = document.createElement('div');
    d.setAttribute('data-hydor-ring', '');
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:absolute!important;pointer-events:none!important;z-index:2147483647!important;box-sizing:border-box!important;margin:0!important;padding:0!important;border:2px solid #3b82f6!important;border-radius:4px!important;background:rgba(59,130,246,0.12)!important;display:block!important;' +
      'left:' + (r.left + scrollX - 4) + 'px!important;top:' + (r.top + scrollY - 4) + 'px!important;width:' + (r.width + 8) + 'px!important;height:' + (r.height + 8) + 'px!important;';
    document.documentElement.appendChild(d);
    S.ring = d;
  }

  function shown(e) {
    if (SKIP[e.tagName.toUpperCase()]) return false;
    if (e.checkVisibility && !e.checkVisibility()) return getComputedStyle(e).display === 'contents';
    return true;
  }

  // The text of an element as it is read, spaces gathered and a space between blocks, with where each character is.
  function collect(root) {
    var out = { text: '', nodes: [], offs: [] }, last = true, prev = null;
    (function walk(el, depth) {
      for (var n = el.firstChild; n && out.text.length < 1000000; n = n.nextSibling) {
        if (n.nodeType === 1) { if (depth < 300 && shown(n)) walk(n, depth + 1); continue; }
        if (n.nodeType !== 3) continue;
        var b = n.parentNode;
        while (b && b !== root && !BLOCK[b.tagName]) b = b.parentNode;
        if (b !== prev) {
          if (prev && !last) { out.text += ' '; out.nodes.push(null); out.offs.push(0); last = true; }
          prev = b;
        }
        var v = n.nodeValue;
        for (var i = 0; i < v.length; i++) {
          var c = v.charCodeAt(i);
          if (c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 160) {
            if (last) continue;
            out.text += ' '; last = true;
          } else { out.text += v.charAt(i); last = false; }
          out.nodes.push(n); out.offs.push(i);
        }
      }
    })(root, 0);
    return out;
  }

  function trim(t, a, b) {
    while (a < b && t.charAt(a) === ' ') a++;
    while (b > a && t.charAt(b - 1) === ' ') b--;
    return [a, b];
  }

  // The words (or sentences) that hold a to b, whole.
  function grown(text, a, b, granularity) {
    var from = a, to = b;
    var seg = new Intl.Segmenter(document.documentElement.lang || undefined, { granularity: granularity });
    var it = seg.segment(text)[Symbol.iterator](), s;
    while (!(s = it.next()).done) {
      var i = s.value.index, j = i + s.value.segment.length;
      if (i <= a && a < j && (granularity === 'sentence' || s.value.isWordLike)) from = i;
      if (i < b && b <= j && (granularity === 'sentence' || s.value.isWordLike)) to = j;
      // A word ends where its spaces begin: a sign beside it (a currency) is part of it.
      if (i >= b) break;
    }
    if (granularity === 'word') {
      while (from > 0 && text.charAt(from - 1) !== ' ') from--;
      while (to < text.length && text.charAt(to) !== ' ') to++;
    }
    return trim(text, from, to);
  }

  function blockOf(n) {
    while (n && n !== body && !(n.nodeType === 1 && BLOCK[n.tagName])) n = n.parentNode || n.host;
    return n || body;
  }

  // Selected words as a place in their block's text.
  function fromRange(range) {
    var root = blockOf(range.commonAncestorContainer);
    var c = collect(root), a = -1, b = -1;
    for (var i = 0; i < c.nodes.length; i++) {
      var n = c.nodes[i];
      if (!n || range.comparePoint(n, c.offs[i]) < 0 || range.comparePoint(n, c.offs[i] + 1) > 0) continue;
      if (a < 0) a = i;
      b = i + 1;
    }
    if (a < 0) return null;
    var t = trim(c.text, a, b);
    return t[1] > t[0] ? { root: root, a: t[0], b: t[1] } : null;
  }

  function rangeOf(sel) {
    var c = collect(sel.root);
    var i = sel.a, j = sel.b - 1;
    while (i < j && !c.nodes[i]) i++;
    while (j > i && !c.nodes[j]) j--;
    if (!c.nodes[i] || !c.nodes[j]) return null;
    var r = document.createRange();
    r.setStart(c.nodes[i], c.offs[i]);
    r.setEnd(c.nodes[j], c.offs[j] + 1);
    return r;
  }

  var words = function (e) { return (e.innerText === undefined ? e.textContent : e.innerText).replace(/\s+/g, ' ').trim(); };

  function upOf(el) {
    var mine = words(el);
    for (var p = el.parentElement; p && el !== body; p = p.parentElement) {
      if (words(p) !== mine || p === body) return p;
    }
    return null;
  }

  // The part inside an element with the most words that says less than all of it.
  function downOf(el) {
    var all = words(el);
    for (var depth = 0; depth < 40; depth++) {
      var best = null, n = 0;
      for (var k = el.firstElementChild; k; k = k.nextElementSibling) {
        if (!shown(k)) continue;
        var l = words(k).length;
        if (l > n) { best = k; n = l; }
      }
      if (!best) return null;
      if (words(best) !== all) return best;
      el = best;
    }
    return null;
  }

  function fewer(sel) {
    var text = collect(sel.root).text;
    var cut = text.lastIndexOf(' ', sel.b - 1);
    if (cut <= sel.a) return null;
    var t = trim(text, sel.a, cut);
    return { root: sel.root, a: t[0], b: t[1] };
  }

  function wider(now) {
    if (now.el) { var p = upOf(now.el); return p ? { el: p } : null; }
    var text = collect(now.sel.root).text, kinds = ['word', 'sentence'];
    for (var i = 0; i < kinds.length; i++) {
      var g = grown(text, now.sel.a, now.sel.b, kinds[i]);
      if (g[0] < now.sel.a || g[1] > now.sel.b) return { sel: { root: now.sel.root, a: g[0], b: g[1] } };
    }
    return { el: now.sel.root };
  }

  function narrower(now) {
    if (now.el) { var k = downOf(now.el); return k ? { el: k } : null; }
    var f = fewer(now.sel);
    return f ? { sel: f } : null;
  }

  function answer(scroll) {
    var now = S.now;
    var out = { wider: now.el ? !!upOf(now.el) : true, narrower: S.stack.length > 0 || !!narrower(now) };
    unring();
    if (now.el) {
      if (!now.el.isConnected) return { error: 'The page changed: pick the part again' };
      out.kind = 'part';
      now.el.setAttribute(ATTR, '');
      out.html = document.documentElement.outerHTML.slice(0, 3000000);
      now.el.removeAttribute(ATTR);
      var rect = function () { return now.el.getBoundingClientRect(); };
      ring(rect(), scroll && rect);
    } else {
      var r = now.sel.root.isConnected && rangeOf(now.sel);
      if (!r) return { error: 'The page changed: pick the part again' };
      var mine = collect(now.sel.root), all = collect(body);
      var i = now.sel.a;
      while (!mine.nodes[i] && i < mine.nodes.length) i++;
      var at = 0;
      for (; at < all.nodes.length; at++) if (all.nodes[at] === mine.nodes[i] && all.offs[at] === mine.offs[i]) break;
      out.kind = 'quote';
      out.text = mine.text.slice(now.sel.a, now.sel.b);
      out.before = all.text.slice(Math.max(0, at - 600), at);
      out.after = all.text.slice(at + out.text.length, at + out.text.length + 600);
      out.html = document.documentElement.outerHTML.slice(0, 3000000);
      var box = function () { return r.getBoundingClientRect(); };
      ring(box(), scroll && box);
    }
    return out;
  }

  function start(now) { S.stack = []; S.now = now; }

  if (a.how === 'clear') { unring(); S.now = null; S.stack = []; return {}; }
  if (a.how === 'html') return { html: document.documentElement.outerHTML.slice(0, 3000000) };
  if (a.how === 'page') { unring(); S.now = null; return { kind: 'page', html: document.documentElement.outerHTML.slice(0, 3000000) }; }
  if (a.how === 'point') {
    var e = document.elementFromPoint(a.x, a.y);
    while (e && e !== body && (!shown(e) || !words(e))) e = e.parentElement;
    if (!e || e === document.documentElement) e = body;
    start({ el: e });
    return answer();
  }
  if (a.how === 'selection') {
    var s = window.getSelection();
    var sel = s && s.rangeCount && !s.isCollapsed ? fromRange(s.getRangeAt(0)) : null;
    if (!sel) return { error: 'Select some words on the page first' };
    start({ sel: sel });
    return answer();
  }
  if (a.how === 'css') {
    var found = null;
    try { found = document.querySelector(a.css); } catch (x) {}
    if (!found) return { error: 'That part could not be found on the page' };
    start({ el: found });
    return answer(true);
  }
  if (a.how === 'find') {
    var page = collect(body), want = String(a.text || '').replace(/\s+/g, ' ').trim(), best = -1, score = -1;
    var pre = String(a.before || '').trim();
    if (pre) pre = (pre + ' ').slice(-60);
    for (var j = want ? page.text.indexOf(want) : -1, n = 0; j >= 0 && n < 200; j = page.text.indexOf(want, j + 1), n++) {
      var same = 0;
      while (same < pre.length && same < j && page.text.charAt(j - 1 - same) === pre.charAt(pre.length - 1 - same)) same++;
      if (same > score) { score = same; best = j; }
    }
    if (best < 0 || !page.nodes[best]) return { error: 'That part could not be found on the page' };
    var range = document.createRange();
    range.setStart(page.nodes[best], page.offs[best]);
    var end = best + want.length - 1;
    range.setEnd(page.nodes[end], page.offs[end] + 1);
    var hit = fromRange(range);
    if (!hit) return { error: 'That part could not be found on the page' };
    start({ sel: hit });
    return answer(true);
  }
  if (!S.now) return { error: 'The page changed: pick the part again' };
  if (a.how === 'wider') {
    var w = wider(S.now);
    if (w) { S.stack.push(S.now); S.now = w; }
    return answer();
  }
  if (a.how === 'narrower') {
    var back = S.stack.pop();
    S.now = back || narrower(S.now) || S.now;
    return answer();
  }
  return { error: 'Nothing to pick' };
}`;

export const pickScript = (ask: PickAsk): string => `(${LIB})(${JSON.stringify(ask)}, ${JSON.stringify(PICK_ATTR)})`;
