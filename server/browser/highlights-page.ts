// The code that runs in a page of your own browsing for highlights, in an isolated world (Tab.evaluate: the page's own
// scripts cannot see it or change what it does). It marks words by wrapping their text in <mark class="hydor-hl"> (the page's
// text is not changed, only wrapped), finds them again by their words and the words round them (a text-quote anchor), and
// takes the marks away. Text is read as a reader sees it: spaces gathered, hidden parts left out, a space between blocks,
// and as it is drawn: the words inside a web component's open shadow root where the component shows them, and what a slot
// takes in its place.
// The same finder places the marks of the reading features (reading/): each mark has a kind (a style of its own), and the
// reader view's article is marked through `root` 'reader' (its closed shadow root, which the isolated world holds as
// globalThis.__hydorReader). Every mark carries data-hydor-mark (its kind), which reader-script.ts takes out of what it
// reads, so that what is saved, asked about or sent never holds a mark.
import { HIGHLIGHT_CONTEXT, HIGHLIGHT_MAX } from '../../shared/highlights.ts';
import type { MarkKind } from '../../shared/reading.ts';

/** The class a highlight's marks have, and the attribute with the highlight's id. */
export const MARK_CLASS = 'hydor-hl';
export const MARK_ATTR = 'data-hydor-hl';
/** Every mark, a highlight's or a reading feature's: its kind, and its id. */
export const KIND_ATTR = 'data-hydor-mark';
export const ID_ATTR = 'data-hydor-id';
/** The class of the marks that are not highlights. */
export const OTHER_CLASS = 'hydor-mk';

const BARE = 'color: inherit !important; border-radius: 2px !important; padding: 0 !important; margin: 0 !important; box-decoration-break: clone !important; -webkit-box-decoration-break: clone !important;';
const LINE = (style: string, colour: string) => `background: transparent !important; ${BARE} text-decoration-line: underline !important; text-decoration-style: ${style} !important; text-decoration-color: ${colour} !important; text-decoration-thickness: 2px !important; text-underline-offset: 3px !important;`;

/** How each kind of mark looks: a claim's three results differ in the line's shape as well as its colour. */
export const MARK_CSS: Record<MarkKind, string> = {
  highlight: `background-color: rgba(255, 214, 10, 0.4) !important; ${BARE} text-shadow: none !important;`,
  'claim-supported': LINE('solid', '#2f9e44'),
  'claim-disputed': LINE('wavy', '#e8590c'),
  'claim-unclear': LINE('dotted', '#868e96'),
  term: `${LINE('dotted', 'currentColor')} cursor: help !important;`,
};

// String.raw: this is page code, not ours. It has no backticks; only the sizes and styles below are put in.
const LIB = String.raw`(function () {
  var CLS = 'hydor-hl', ATTR = 'data-hydor-hl', OTHER = 'hydor-mk', KIND = 'data-hydor-mark', ID = 'data-hydor-id';
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TEXTAREA: 1, SELECT: 1, OPTION: 1, IFRAME: 1, OBJECT: 1, CANVAS: 1, SVG: 1, MATH: 1, HEAD: 1 };
  var BLOCK = { ADDRESS: 1, ARTICLE: 1, ASIDE: 1, BLOCKQUOTE: 1, BODY: 1, CAPTION: 1, DD: 1, DETAILS: 1, DIV: 1, DL: 1, DT: 1, FIELDSET: 1, FIGCAPTION: 1, FIGURE: 1, FOOTER: 1, FORM: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, HEADER: 1, LI: 1, MAIN: 1, NAV: 1, OL: 1, P: 1, PRE: 1, SECTION: 1, SUMMARY: 1, TABLE: 1, TBODY: 1, TD: 1, TFOOT: 1, TH: 1, THEAD: 1, TR: 1, UL: 1 };
  var STYLES = ${JSON.stringify(MARK_CSS)};
  var MAXCHARS = 3000000;
  // How each mark split the text node it is in, to join it again (kept in the page's isolated world between calls).
  var SPLITS = globalThis.__hydorSplits || (globalThis.__hydorSplits = new WeakMap());

  function isSpace(c) { return c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 160; }

  // Where a node is drawn: in the slot that takes it, in its parent, or (at the top of a shadow root) in the element the root belongs to.
  function up(n) { return n.assignedSlot || n.parentElement || (n.parentNode && n.parentNode.host) || null; }

  // A node's children as they are drawn: an element with an open shadow root shows that root's, a slot what is put in it
  // (or its own when nothing is). Children of a component that no slot takes are not drawn, and not reached.
  function kids(n) {
    if (n.shadowRoot) return n.shadowRoot.childNodes;
    if (n.tagName === 'SLOT' && n.assignedNodes) { var a = n.assignedNodes(); if (a.length) return a; }
    return n.childNodes;
  }

  // Whether what is in an element is read: not a script, a box's own text or what is hidden. An element with display:
  // contents has no box of its own, so checkVisibility says no, but what is in it is drawn (a site's whole <main> can be
  // one, and a slot is): it is looked into, its children answering for themselves.
  function shown(e) {
    if (SKIP[e.tagName.toUpperCase()]) return false;
    if (e.checkVisibility && !e.checkVisibility()) return getComputedStyle(e).display === 'contents';
    return true;
  }

  // Every open shadow root of the page, those inside others too.
  function shadowRoots() {
    var out = [], todo = [document];
    for (var i = 0; i < todo.length; i++) {
      var all = todo[i].querySelectorAll('*');
      for (var k = 0; k < all.length; k++) { var r = all[k].shadowRoot; if (r) { out.push(r); todo.push(r); } }
    }
    return out;
  }

  // The reader view's article, when it shows (its closed shadow root).
  function readerRoot() { var r = globalThis.__hydorReader; return r && r.root && r.host && r.host.isConnected ? r.root : null; }

  // The page's text as a reader sees it, with where each character is: nodes[i] and offs[i] (a null node is a space put between blocks).
  // where: 'reader' for the reader view's article, else the page.
  function collect(where) {
    var root = where === 'reader' ? readerRoot() : document.body || document.documentElement;
    if (where === 'reader' && root) root = root.querySelector('.body') || root;
    if (!root) return { text: '', nodes: [], offs: [] };
    var nodes = [], offs = [], buf = '', last = true, prev = null;
    var blocks = new Map();
    var stack = [{ list: kids(root), i: 0 }];
    while (stack.length && buf.length < MAXCHARS) {
      var top = stack[stack.length - 1];
      if (top.i >= top.list.length) { stack.pop(); continue; }
      var n = top.list[top.i++];
      if (n.nodeType === 1) {
        if (shown(n)) stack.push({ list: kids(n), i: 0 });
        continue;
      }
      if (n.nodeType !== 3) continue;
      var v = n.nodeValue, p = up(n);
      var b = blocks.get(p);
      if (b === undefined) { b = p; while (b && !BLOCK[b.tagName]) b = up(b); b = b || root; blocks.set(p, b); }
      if (b !== prev) {
        if (prev && !last) { buf += ' '; nodes.push(null); offs.push(0); last = true; }
        prev = b;
      }
      for (var i = 0; i < v.length; i++) {
        var c = v.charCodeAt(i);
        if (isSpace(c)) {
          if (last) continue;
          buf += ' '; last = true;
        } else { buf += v.charAt(i); last = false; }
        nodes.push(n); offs.push(i);
      }
    }
    return { text: buf, nodes: nodes, offs: offs };
  }

  // What is selected, as a range (null when nothing is). Words inside a shadow root come as a range there: the page's
  // own selection gives only the element the root belongs to, collapsed. A selection from one tree into another (the page
  // into a component) is taken as the page has it.
  function selected(s) {
    if (!s || !s.rangeCount) return null;
    var roots = s.getComposedRanges ? shadowRoots() : [];
    if (roots.length) {
      var c = null;
      try { c = s.getComposedRanges({ shadowRoots: roots })[0]; } catch (e) { try { c = s.getComposedRanges.apply(s, roots)[0]; } catch (e2) {} }
      if (c && !c.collapsed && c.startContainer.getRootNode() === c.endContainer.getRootNode()) {
        var r = document.createRange();
        r.setStart(c.startContainer, c.startOffset);
        r.setEnd(c.endContainer, c.endOffset);
        if (!r.collapsed) return r;
      }
    }
    var d = s.getRangeAt(0);
    return d.collapsed ? null : d;
  }

  function sharedSuffix(a, b) { var i = 0; while (i < a.length && i < b.length && a.charAt(a.length - 1 - i) === b.charAt(b.length - 1 - i)) i++; return i; }
  function sharedPrefix(a, b) { var i = 0; while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i++; return i; }

  var LETTER = /[\p{L}\p{N}]/u, UNSPACED = /[฀-๿぀-ヿ㐀-鿿豈-﫿]/;
  function inWord(c) { return !!c && LETTER.test(c) && !UNSPACED.test(c); }
  // Whether the words from i stand on their own (not inside a longer word, in a script that spaces its words).
  function whole(full, i, n) { return !(inWord(full.charAt(i)) && inWord(full.charAt(i - 1))) && !(inWord(full.charAt(i + n - 1)) && inWord(full.charAt(i + n))); }

  // Where the words are, when there are several places of them the one whose surroundings fit best (h.word: whole words only).
  function find(full, h) {
    var best = -1, bestScore = -1, count = 0;
    for (var i = full.indexOf(h.text); i >= 0 && count < 500; i = full.indexOf(h.text, i + 1), count++) {
      if (h.word && !whole(full, i, h.text.length)) continue;
      var s = sharedSuffix(full.slice(Math.max(0, i - 64), i), h.prefix || '') + sharedPrefix(full.slice(i + h.text.length, i + h.text.length + 64), h.suffix || '');
      if (s > bestScore) { best = i; bestScore = s; }
    }
    return best;
  }

  // Takes one mark away: its words go back where they were, and into the text node they were cut from.
  function unmark(m) {
    var p = m.parentNode;
    if (!p) return;
    var first = m.firstChild;
    while (m.firstChild) p.insertBefore(m.firstChild, m);
    p.removeChild(m);
    var s = SPLITS.get(m);
    if (!s) { p.normalize(); return; }
    var a = first;
    if (!a || a.nodeType !== 3) return;
    if (s.head && a.previousSibling === s.head) { s.head.appendData(a.data); p.removeChild(a); a = s.head; }
    if (s.tail && a.nextSibling === s.tail) { a.appendData(s.tail.data); p.removeChild(s.tail); }
  }

  // The translation's code (translate-page.ts), when it watches this page: it is told of the splits, so that the words a
  // mark cuts are not read as new ones, and its own words come back whole.
  function quietly(change) { var tr = globalThis.__hydorTr; return tr && tr.quiet ? tr.quiet(change) : change(); }

  function mark(node, o1, o2, id, note, kind) {
    var made = null;
    function change() {
      var t = node, tail = null;
      if (o2 < t.nodeValue.length) tail = t.splitText(o2);
      var mid = o1 > 0 ? t.splitText(o1) : t;
      var m = document.createElement('mark');
      m.className = kind === 'highlight' ? CLS : OTHER;
      m.setAttribute(KIND, kind);
      m.setAttribute(ID, id);
      if (kind === 'highlight') m.setAttribute(ATTR, id);
      m.style.cssText = STYLES[kind] || STYLES.highlight;
      if (note) m.title = note;
      if (kind === 'term') { m.tabIndex = 0; m.setAttribute('role', 'button'); m.setAttribute('aria-expanded', 'false'); }
      mid.parentNode.insertBefore(m, mid);
      m.appendChild(mid);
      SPLITS.set(m, { head: mid === t ? null : t, tail: tail });
      made = m;
      var parts = [];
      if (mid !== node) parts.push(mid);
      if (tail) parts.push(tail);
      return { nodes: parts, undo: function () { unmark(m); } };
    }
    var tr = globalThis.__hydorTr;
    if (tr && tr.split) tr.split(node, change);
    else change();
    return !!made;
  }

  // Wraps the characters from a to b (not including b) of the collected text; how many marks it made.
  function wrap(c, a, b, id, note, kind) {
    var segs = [], cur = null;
    for (var i = a; i < b; i++) {
      var n = c.nodes[i];
      if (!n) { cur = null; continue; }
      if (cur && cur.n === n) cur.o2 = c.offs[i] + 1;
      else { cur = { n: n, o1: c.offs[i], o2: c.offs[i] + 1 }; segs.push(cur); }
    }
    var made = 0;
    for (var k = 0; k < segs.length; k++) {
      var s = segs[k];
      if (!s.n.nodeValue.slice(s.o1, s.o2).trim()) continue;
      if (mark(s.n, s.o1, s.o2, id, note, kind)) made++;
    }
    return made;
  }

  // The marks that fit a selector, in the page, in its open shadow roots (roots: those, when they are already found) and in the reader view.
  function all(q, roots) {
    var out = Array.prototype.slice.call(document.querySelectorAll(q));
    roots = roots || shadowRoots();
    for (var i = 0; i < roots.length; i++) out.push.apply(out, roots[i].querySelectorAll(q));
    var r = readerRoot();
    if (r) out.push.apply(out, r.querySelectorAll(q));
    return out;
  }
  function marks(id, roots) { return all('mark[' + ID + '="' + id + '"]', roots); }
  // The marks of one id in one place (the page, or the reader view's article).
  function marksIn(id, where, roots) {
    var r = readerRoot();
    return marks(id, roots).filter(function (m) { return (m.getRootNode() === r) === (where === 'reader'); });
  }

  function scroll(id) {
    var ms = marks(id);
    if (!ms.length) return false;
    ms[0].scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    for (var i = 0; i < ms.length; i++) {
      (function (m) {
        m.style.setProperty('box-shadow', '0 0 0 4px rgba(255, 214, 10, 0.85)', 'important');
        m.style.setProperty('transition', 'box-shadow 0.8s', 'important');
        setTimeout(function () { m.style.setProperty('box-shadow', '0 0 0 0 rgba(255, 214, 10, 0)', 'important'); }, 1400);
      })(ms[i]);
    }
    return true;
  }

  return {
    // Marks what is selected: { text, prefix, suffix } of it, or { error }.
    select: function (id) {
      var s = getSelection();
      var r = selected(s);
      if (!r) return { error: 'Select some words on the page first' };
      var c = collect();
      var inside = new Map();
      var si = -1, ei = -1;
      for (var i = 0; i < c.nodes.length; i++) {
        var n = c.nodes[i];
        if (!n) continue;
        var o = c.offs[i];
        if (n === r.startContainer && o < r.startOffset) continue;
        if (n === r.endContainer && o >= r.endOffset) continue;
        if (n !== r.startContainer && n !== r.endContainer) {
          var k = inside.get(n);
          if (k === undefined) { k = r.intersectsNode(n); inside.set(n, k); }
          if (!k) continue;
        }
        if (si < 0) si = i;
        ei = i;
      }
      if (si < 0) return { error: 'Select some words on the page first' };
      while (si <= ei && c.text.charAt(si) === ' ') si++;
      while (ei >= si && c.text.charAt(ei) === ' ') ei--;
      if (ei < si) return { error: 'Select some words on the page first' };
      var text = c.text.slice(si, ei + 1);
      if (text.length > ${HIGHLIGHT_MAX}) return { error: 'That is too much to highlight at once' };
      var prefix = c.text.slice(Math.max(0, si - ${HIGHLIGHT_CONTEXT}), si);
      var suffix = c.text.slice(ei + 1, ei + 1 + ${HIGHLIGHT_CONTEXT});
      if (!wrap(c, si, ei + 1, id, '', 'highlight')) return { error: 'Those words cannot be highlighted' };
      s.removeAllRanges();
      return { text: text, prefix: prefix, suffix: suffix };
    },
    // Marks the words it can find, each with its kind, in the page or (where: 'reader') the reader view's article (those
    // already marked there are left); { ids: marked or already there, missing }, and scrolls to focus.
    apply: function (list, focus, where) {
      var ids = [], missing = [];
      var c = null, roots = shadowRoots();
      for (var i = 0; i < list.length; i++) {
        var h = list[i];
        if (marksIn(h.id, where, roots).length) { ids.push(h.id); continue; }
        if (!c) c = collect(where);
        var at = find(c.text, h);
        if (at < 0) { missing.push(h.id); continue; }
        if (wrap(c, at, at + h.text.length, h.id, h.note || '', h.kind || 'highlight')) { ids.push(h.id); c = null; }
        else missing.push(h.id);
      }
      var shown = false;
      if (focus) shown = scroll(focus);
      return { ids: ids, missing: missing, shown: shown };
    },
    // Takes a mark's pieces away, the page's words as they were.
    remove: function (id) {
      var ms = marks(id), n = ms.length;
      if (n) quietly(function () { for (var i = n - 1; i >= 0; i--) unmark(ms[i]); });
      return n;
    },
    // Takes away every mark of these kinds.
    clear: function (kinds) {
      var ms = [];
      for (var k = 0; k < kinds.length; k++) ms.push.apply(ms, all('mark[' + KIND + '="' + kinds[k] + '"]'));
      if (ms.length) quietly(function () { for (var i = ms.length - 1; i >= 0; i--) unmark(ms[i]); });
      return ms.length;
    },
    note: function (id, note) { var ms = marks(id); for (var i = 0; i < ms.length; i++) { if (note) ms[i].title = note; else ms[i].removeAttribute('title'); } return ms.length; },
    scroll: scroll
  };
})()`;

/** Marks what is selected in the page with this id: `{ text, prefix, suffix }` of it, or `{ error }`. */
export const selectScript = (id: string) => `${LIB}.select(${JSON.stringify(id)})`;

/** Words to mark: where they are is found by them and the words round them. `kind` is `highlight` unless said; `word`: whole words only. */
export interface ToMark {
  id: string;
  kind?: MarkKind;
  text: string;
  prefix: string;
  suffix: string;
  note?: string;
  word?: boolean;
}

/**
 * Marks these words where they are found (and scrolls to `focus`), in the page or in the reader view's article (`root`):
 * `{ ids, missing, shown }`.
 */
export const applyScript = (list: ToMark[], focus?: string, root: 'page' | 'reader' = 'page') =>
  `${LIB}.apply(${JSON.stringify(list.map((h) => ({ id: h.id, ...(h.kind ? { kind: h.kind } : {}), text: h.text, prefix: h.prefix, suffix: h.suffix, note: h.note ?? '', ...(h.word ? { word: true } : {}) })))}, ${JSON.stringify(focus ?? '')}, ${JSON.stringify(root)})`;

/** Takes a mark's pieces away. */
export const removeScript = (id: string) => `${LIB}.remove(${JSON.stringify(id)})`;

/** Takes away every mark of these kinds (a reading feature switched off). */
export const clearScript = (kinds: MarkKind[]) => `${LIB}.clear(${JSON.stringify(kinds)})`;

/** Sets the note shown over a highlight's marks. */
export const noteScript = (id: string, note: string) => `${LIB}.note(${JSON.stringify(id)}, ${JSON.stringify(note)})`;

/** Scrolls to a highlight and lets it glow for a moment. */
export const scrollScript = (id: string) => `${LIB}.scroll(${JSON.stringify(id)})`;
