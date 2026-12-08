// What Mark up runs in your own tab of the desktop app's Browser page, in an isolated world (the page's own scripts cannot see it or change
// what it does): what is at a point (its selector, words, a short piece of HTML, size and place, and where its framework says it was made),
// and the page's size and scroll. It only reads the page; a field's typed value is never read. The text of the helper is the same as
// server/markup/lib.ts's (the web apps' and previews' pages run it too): server/markup/markup-test.ts fails when the two differ.
'use strict';

// markup-lib:begin
const MARKUP_LIB = String.raw`(function () {
  var MAXT = 160, MAXH = 400, MAXF = 6;
  function esc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'); }
  function tagOf(el) { return String(el.localName || el.tagName || '').toLowerCase(); }
  function one(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
  function generated(c) {
    return c.length > 40 || /\d{4,}/.test(c) || /^(css|sc|jsx|jss|emotion|styled|astro|svelte)-[A-Za-z0-9_]{4,}/.test(c) || (/__[A-Za-z0-9_-]{4,}$/.test(c) && /\d/.test(c)) || (/^_[A-Za-z0-9]{4,}/.test(c) && /\d/.test(c));
  }
  function stableId(el) {
    var id = el.getAttribute && el.getAttribute('id');
    return id && /^[A-Za-z_][\w-]{0,40}$/.test(id) && !/\d{3,}/.test(id) && !/^(radix|headlessui|react-|:r)/.test(id) ? id : '';
  }
  function uniq(sel, el) {
    try {
      var n = document.querySelectorAll(sel);
      return n.length === 1 && n[0] === el;
    } catch (e) {
      return false;
    }
  }
  function seg(el, nth) {
    var t = tagOf(el), id = stableId(el);
    if (id) return '#' + esc(id);
    var tid = el.getAttribute('data-testid');
    if (tid && /^[\w.:-]{1,40}$/.test(tid)) return t + '[data-testid="' + tid + '"]';
    var s = t, cl = [];
    for (var i = 0; i < el.classList.length && cl.length < 2; i++) {
      var c = el.classList[i];
      if (/^[A-Za-z_-][\w-]{0,30}$/.test(c) && !generated(c)) cl.push(c);
    }
    s += cl.map(function (c) { return '.' + esc(c); }).join('');
    if (nth && el.parentElement) {
      var sib = 0, idx = 0, kids = el.parentElement.children;
      for (var j = 0; j < kids.length; j++) if (kids[j].localName === el.localName) { sib++; if (kids[j] === el) idx = sib; }
      if (sib > 1) s += ':nth-of-type(' + idx + ')';
    }
    return s;
  }
  function selectorFor(el) {
    var parts = [];
    for (var pass = 0; pass < 2; pass++) {
      parts = [];
      for (var c = el; c && c.nodeType === 1 && c !== document.documentElement; c = c.parentElement) {
        var s = seg(c, pass === 1);
        parts.unshift(s);
        var sel = parts.join(' > ');
        if (uniq(sel, el)) return sel;
        if (s.charAt(0) === '#' || c === document.body) break;
      }
    }
    return parts.join(' > ');
  }
  var FIELD = /^(input|textarea|select)$/;
  function words(el) {
    var t = tagOf(el), s = '';
    if (t === 'input') s = /^(button|submit|reset)$/.test(el.type) ? el.value : el.getAttribute('placeholder') || '';
    else if (FIELD.test(t)) s = el.getAttribute('placeholder') || '';
    else s = el.innerText || el.textContent || '';
    if (!one(s, 1)) s = el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || '';
    return one(s, MAXT);
  }
  var KEEP = /^(class|id|href|type|name|role|aria-[\w-]+|data-testid|src|alt|placeholder|title|for|target|rel|disabled|checked|hidden)$/;
  var VOID = /^(img|input|br|hr|meta|link|source|area|base|col|embed|track|wbr)$/;
  function htmlOf(el) {
    var t = tagOf(el), a = '';
    for (var i = 0; i < el.attributes.length && i < 12; i++) {
      var at = el.attributes[i];
      if (!KEEP.test(at.name) || /^on/.test(at.name)) continue;
      a += ' ' + at.name + '="' + String(at.value).slice(0, 80).replace(/"/g, '&quot;') + '"';
    }
    var open = '<' + t + a + '>';
    if (VOID.test(t) || FIELD.test(t)) return one(open, MAXH);
    var txt = one(el.innerText || el.textContent || '', 80);
    return one(open + txt + (el.childElementCount ? ' …' : '') + '</' + t + '>', MAXH);
  }
  function parseStack(s) {
    var out = [], lines = String(s).split('\n');
    for (var i = 0; i < lines.length && out.length < MAXF; i++) {
      var m = /((?:https?:\/\/|\/)[^\s()]+?):(\d+):(\d+)\)?\s*$/.exec(lines[i]);
      if (!m || /node_modules|\/react(-dom)?[\/.]|jsx-dev-runtime|chunk-[A-Z0-9]{6,}/.test(m[1])) continue;
      out.push({ url: m[1], line: +m[2], col: +m[3] });
    }
    return out;
  }
  function framesOf(el) {
    var out = [];
    try {
      var key = null;
      for (var k in el) if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) { key = k; break; }
      if (key) {
        var f = el[key], n = 0;
        while (f && n++ < 80) {
          var ds = f._debugSource;
          if (ds && ds.fileName && !/node_modules/.test(ds.fileName)) { out.push({ url: String(ds.fileName), line: ds.lineNumber | 0, col: ds.columnNumber | 0, direct: true }); break; }
          var st = f._debugStack;
          if (st && st.stack) { var fr = parseStack(String(st.stack)); if (fr.length) { out = fr; break; } }
          f = f.return;
        }
      }
      if (!out.length) {
        var vc = el.__vueParentComponent, vf = vc && vc.type && vc.type.__file;
        if (vf) out.push({ url: String(vf), line: 0, col: 0, direct: true });
      }
      if (!out.length && el.__svelte_meta && el.__svelte_meta.loc) {
        var l = el.__svelte_meta.loc;
        out.push({ url: String(l.file), line: l.line | 0, col: l.column | 0, direct: true });
      }
    } catch (e) {}
    return out.slice(0, MAXF);
  }
  function up(el) {
    var near = el.closest && el.closest('a,button,input,select,textarea,label,h1,h2,h3,h4,h5,h6,img,video,tr,li,[role=button],[role=link],[role=tab],[role=menuitem]');
    return near || el;
  }
  function describe(el) {
    var r = el.getBoundingClientRect();
    var fr = framesOf(el);
    return { selector: selectorFor(el), tag: tagOf(el), text: words(el), html: htmlOf(el), rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, frames: fr };
  }
  function at(x, y, level) {
    var el = document.elementFromPoint(x, y);
    if (!el || el === document.documentElement || el === document.body) return null;
    el = up(el);
    for (var i = 0; i < (level | 0); i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p === document.documentElement) break;
      el = p;
    }
    return describe(el);
  }
  function view() {
    return { w: innerWidth, h: innerHeight, scrollX: Math.round(scrollX), scrollY: Math.round(scrollY), url: location.href, title: one(document.title, 160) };
  }
  return { at: at, view: view, parseStack: parseStack, htmlOf: htmlOf, selectorFor: selectorFor };
})()`;
// markup-lib:end

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
module.exports = {
  MARKUP_LIB,
  /** The code that gives what is at (x, y) of the page, `level` parts wider than the part under it. */
  pickSource: (x, y, level) => `(${MARKUP_LIB}).at(${num(x)}, ${num(y)}, ${Math.max(0, Math.min(12, Math.floor(num(level))))})`,
  /** The code that gives the page's size, scroll, address and title. */
  viewSource: () => `(${MARKUP_LIB}).view()`,
};
