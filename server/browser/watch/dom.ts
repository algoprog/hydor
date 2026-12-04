// A page's HTML as a watch reads it (parse5, as a browser builds it): its elements, and its words in order with the lines
// they are on, leaving out what is not read (scripts, styles, what is marked hidden). A part of a page is remembered
// (the locator) by a CSS path (ids, test attributes and class names without hashes first, then places among siblings), its
// words and the 40 words before and after it, and found again by them: the CSS path when the words round it still match,
// else the smallest element between the words before and after, else it is lost. Selected words are a text quote, found by
// themselves and the words round them. The same code reads pages the server fetched and pages the desktop app loaded.
import { parse, type DefaultTreeAdapterTypes as T } from 'parse5';
import type { WatchLocator } from '../../../shared/watch.ts';

export interface El {
  tag: string;
  attrs: Record<string, string>;
  parent: El | null;
  kids: (El | string)[];
  /** Its words, as places in the page's list of words: from `start` up to (not including) `end`. */
  start: number;
  end: number;
  hidden: boolean;
}

export interface Doc {
  root: El;
  /** Every element, in the order they open. */
  els: El[];
  words: string[];
  /** Whether a word starts a new line. */
  breaks: boolean[];
  title: string;
}

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'math', 'head', 'iframe', 'object', 'canvas', 'select', 'textarea']);
const BLOCK = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'tfoot', 'thead', 'tr', 'ul', 'br', 'option',
]);
/** The most words of a page read. */
const MAX_WORDS = 200_000;
/** The most of a page's HTML read. */
export const MAX_HTML = 3_000_000;

const isHidden = (attrs: Record<string, string>) => 'hidden' in attrs || /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style ?? '');

/** Reads a page's HTML. */
export function readDoc(html: string): Doc {
  const tree = parse(html.slice(0, MAX_HTML));
  const doc: Doc = { root: { tag: '#root', attrs: {}, parent: null, kids: [], start: 0, end: 0, hidden: false }, els: [], words: [], breaks: [], title: '' };
  let buf = '';
  let broke = true;
  const flush = () => {
    if (!buf) return;
    if (doc.words.length < MAX_WORDS) {
      doc.words.push(buf);
      doc.breaks.push(broke);
    }
    buf = '';
    broke = false;
  };
  const newline = () => {
    flush();
    broke = true;
  };
  const text = (s: string) => {
    for (const piece of s.split(/(\s+)/)) {
      if (!piece) continue;
      if (/^\s+$/.test(piece)) flush();
      else buf += piece;
    }
  };
  // Not recursive: broken pages nest without end.
  type Step = { node: T.Node; parent: El; read: boolean } | { close: El; read: boolean };
  const stack: Step[] = [{ node: tree as unknown as T.Node, parent: doc.root, read: true }];
  while (stack.length) {
    const step = stack.pop()!;
    if ('close' in step) {
      if (step.read && BLOCK.has(step.close.tag)) newline();
      step.close.end = doc.words.length + (buf ? 1 : 0);
      continue;
    }
    const { node, parent, read } = step;
    if (node.nodeName === '#text') {
      const v = (node as T.TextNode).value;
      parent.kids.push(v);
      if (read) text(v);
      continue;
    }
    const children = (node as T.ParentNode).childNodes ?? [];
    if (!('tagName' in node)) {
      for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], parent, read });
      continue;
    }
    const e = node as T.Element;
    const attrs: Record<string, string> = {};
    for (const a of e.attrs) attrs[a.name] = a.value;
    const tag = e.tagName.toLowerCase();
    const hidden = isHidden(attrs);
    const el: El = { tag, attrs, parent, kids: [], start: 0, end: 0, hidden };
    parent.kids.push(el);
    doc.els.push(el);
    if (tag === 'title' && !doc.title) doc.title = children.map((c) => (c.nodeName === '#text' ? (c as T.TextNode).value : '')).join('').replace(/\s+/g, ' ').trim();
    const inside = read && !SKIP.has(tag) && !hidden;
    if (inside && BLOCK.has(tag)) newline();
    el.start = doc.words.length;
    stack.push({ close: el, read: inside });
    // What is not read (<head> and the like) is kept all the same: its elements hold the title, meta tags and data.
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], parent: el, read: inside });
  }
  flush();
  doc.root.end = doc.words.length;
  for (const el of doc.els) el.end = Math.min(el.end, doc.words.length);
  return doc;
}

/** Words from `a` up to `b`, with their lines. */
export function textRange(doc: Doc, a: number, b: number): string {
  let out = '';
  for (let i = Math.max(0, a); i < Math.min(b, doc.words.length); i++) out += (out ? (doc.breaks[i] ? '\n' : ' ') : '') + doc.words[i];
  return out;
}

/** The whole page's text, a line for each block. */
export const pageText = (doc: Doc): string => textRange(doc, 0, doc.words.length);

/** Crossed out: an earlier price. */
const STRUCK = new Set(['del', 's', 'strike']);

/** An element's own text (its words only, not the rest of a word it shares). `unstruck`: without what is crossed out. */
export function elText(el: El, unstruck = false): string {
  let out = '';
  let buf = '';
  let broke = false;
  const flush = () => {
    if (!buf) return;
    out += (out ? (broke ? '\n' : ' ') : '') + buf;
    buf = '';
    broke = false;
  };
  const stack: (El | string | { close: El })[] = [el];
  while (stack.length) {
    const n = stack.pop()!;
    if (typeof n === 'string') {
      for (const p of n.split(/(\s+)/)) {
        if (!p) continue;
        if (/^\s+$/.test(p)) flush();
        else buf += p;
      }
      continue;
    }
    if ('close' in n) {
      if (BLOCK.has(n.close.tag)) (flush(), (broke = true));
      continue;
    }
    if (SKIP.has(n.tag) || n.hidden || (unstruck && STRUCK.has(n.tag))) continue;
    if (BLOCK.has(n.tag)) (flush(), (broke = true));
    stack.push({ close: n });
    for (let i = n.kids.length - 1; i >= 0; i--) stack.push(n.kids[i]);
  }
  flush();
  return out;
}

// ---- the CSS path ---------------------------------------------------------------------------------------------

/** Test attributes and the like: put there to be found, so they stay as a site is redrawn. */
const DATA_ATTRS = ['data-testid', 'data-test', 'data-test-id', 'data-qa', 'data-cy', 'data-automation-id', 'itemprop'];

/** An id or class that a person wrote: not a generated one (CSS-in-JS, CSS modules' hashes, numbers). */
export function steady(name: string): boolean {
  if (!/^[A-Za-z][\w-]{0,60}$/.test(name)) return false;
  if (/\d{4,}/.test(name) || /^(?:css|sc|jsx|jss|emotion|ng|svelte|astro)-/i.test(name)) return false;
  // "Price_price__a1B2c": a CSS module's hash.
  if (/__[A-Za-z0-9-]{5,}$/.test(name) && /[A-Z0-9]/.test(name.split('__').pop()!)) return false;
  // A run of letters and digits that takes turns ("x9f3kd").
  const tail = name.split(/[-_]/).pop()!;
  if (tail.length >= 5 && (tail.match(/[a-z]\d|\d[a-z]/gi)?.length ?? 0) >= 2) return false;
  return true;
}

interface Compound {
  tag: string;
  id?: string;
  classes: string[];
  attrs: [string, string][];
  nth?: number;
}

const elementKids = (e: El): El[] => e.kids.filter((k): k is El => typeof k !== 'string');
const classesOf = (e: El) => (e.attrs.class ?? '').split(/\s+/).filter(Boolean);

function fits(e: El, c: Compound): boolean {
  if (c.tag && e.tag !== c.tag) return false;
  if (c.id && e.attrs.id !== c.id) return false;
  if (c.classes.length) {
    const have = new Set(classesOf(e));
    if (!c.classes.every((x) => have.has(x))) return false;
  }
  if (!c.attrs.every(([k, v]) => e.attrs[k] === v)) return false;
  if (c.nth !== undefined) {
    const same = e.parent ? elementKids(e.parent).filter((k) => k.tag === e.tag) : [e];
    if (same.indexOf(e) + 1 !== c.nth) return false;
  }
  return true;
}

function parsePath(css: string): Compound[] | null {
  const out: Compound[] = [];
  for (const seg of css.split(' > ')) {
    const m = /^([a-z][a-z0-9-]*)?(#[\w-]+)?((?:\.[\w-]+)*)((?:\[[\w-]+="(?:[^"\\]|\\.)*"\])*)(?::nth-of-type\((\d+)\))?$/i.exec(seg);
    if (!m || !seg) return null;
    const attrs: [string, string][] = [...m[4].matchAll(/\[([\w-]+)="((?:[^"\\]|\\.)*)"\]/g)].map((a) => [a[1], a[2].replace(/\\(.)/g, '$1')]);
    out.push({ tag: (m[1] ?? '').toLowerCase(), ...(m[2] ? { id: m[2].slice(1) } : {}), classes: m[3] ? m[3].slice(1).split('.') : [], attrs, ...(m[5] ? { nth: Number(m[5]) } : {}) });
  }
  return out;
}

/** The elements a path made by `cssPath` finds (each compound the parent of the next). */
export function query(doc: Doc, css: string): El[] {
  const chain = parsePath(css);
  if (!chain) return [];
  const last = chain[chain.length - 1];
  return doc.els.filter((e) => {
    let cur: El | null = e;
    for (let i = chain.length - 1; i >= 0; i--) {
      if (!cur || !fits(cur, i === chain.length - 1 ? last : chain[i])) return false;
      cur = cur.parent;
    }
    return true;
  });
}

const quoteAttr = (v: string) => v.replace(/[\\"]/g, '\\$&');

/** One compound for an element: its tag, then what a person put there to name it. */
function compoundOf(e: El): string {
  if (e.attrs.id && steady(e.attrs.id)) return `${e.tag}#${e.attrs.id}`;
  let out = e.tag;
  out += classesOf(e).filter(steady).slice(0, 2).map((c) => `.${c}`).join('');
  const data = DATA_ATTRS.find((a) => e.attrs[a] && e.attrs[a].length <= 80);
  if (data) out += `[${data}="${quoteAttr(e.attrs[data])}"]`;
  return out;
}

/** A CSS path to an element: as short as finds it alone. */
export function cssPath(doc: Doc, el: El): string {
  const parts: string[] = [];
  for (let cur: El | null = el; cur && cur.tag !== '#root' && cur.tag !== 'html'; cur = cur.parent) {
    let seg = compoundOf(cur);
    if (!seg.includes('#') && cur.parent) {
      const chain = parsePath(seg)![0];
      const siblings = elementKids(cur.parent);
      if (siblings.filter((s) => fits(s, chain)).length > 1) seg += `:nth-of-type(${siblings.filter((s) => s.tag === cur!.tag).indexOf(cur) + 1})`;
    }
    parts.unshift(seg);
    if (query(doc, parts.join(' > ')).length === 1) break;
  }
  return parts.join(' > ');
}

// ---- the locator ----------------------------------------------------------------------------------------------

export const CONTEXT_WORDS = 40;
const PART_TEXT_MAX = 4000;

const before = (doc: Doc, at: number) => doc.words.slice(Math.max(0, at - CONTEXT_WORDS), at).join(' ');
const after = (doc: Doc, at: number) => doc.words.slice(at, at + CONTEXT_WORDS).join(' ');

/** What a part of a page is remembered by. */
export function partLocator(doc: Doc, el: El): Extract<WatchLocator, { kind: 'part' }> {
  return { kind: 'part', css: cssPath(doc, el), tag: el.tag, text: elText(el).slice(0, PART_TEXT_MAX), before: before(doc, el.start), after: after(doc, el.end) };
}

/** A word as words round a part are compared: small letters, numbers all alike (counters and prices move), no marks. */
const tok = (w: string) => w.toLowerCase().replace(/\d+(?:[.,:]\d+)*/g, '0').replace(/[^\p{L}\p{N}€$£¥]/gu, '');
const toks = (s: string) => s.split(/\s+/).map(tok).filter(Boolean);

/** How many of the stored words are among the current ones (a share, 0 to 1; 1 when nothing was stored). */
function share(stored: string[], now: string[]): number {
  if (!stored.length) return 1;
  const have = new Map<string, number>();
  for (const w of now) have.set(w, (have.get(w) ?? 0) + 1);
  let n = 0;
  for (const w of stored) {
    const c = have.get(w) ?? 0;
    if (c > 0) (n++, have.set(w, c - 1));
  }
  return n / stored.length;
}

const NEAR = 8;

/** How well the words round a place of the page match those remembered: before and after. */
function context(doc: Doc, start: number, end: number, l: { before: string; after: string }): { before: number; after: number; bare: boolean } {
  const sb = toks(l.before).slice(-NEAR);
  const sa = toks(l.after).slice(0, NEAR);
  // Looked for in a window twice as long: a few remembered words are not found far away.
  return {
    before: share(sb, toks(doc.words.slice(Math.max(0, start - sb.length * 2), start).join(' '))),
    after: share(sa, toks(doc.words.slice(end, end + sa.length * 2).join(' '))),
    bare: !sb.length && !sa.length,
  };
}

const matches = (c: { before: number; after: number }, sameText: boolean) => (c.before >= 0.5 && c.after >= 0.5) || (sameText ? Math.max(c.before, c.after) >= 0.5 : Math.max(c.before, c.after) >= 0.9);

/** The page's words as compared, each with the place of the word it came from. */
function compared(doc: Doc): { t: string[]; at: number[] } {
  const t: string[] = [];
  const at: number[] = [];
  doc.words.forEach((w, i) => {
    const x = tok(w);
    if (x) (t.push(x), at.push(i));
  });
  return { t, at };
}

const placesOf = (hay: string[], needle: string[]): number[] => {
  const out: number[] = [];
  for (let i = 0; i + needle.length <= hay.length && out.length < 500; i++) {
    let k = 0;
    while (k < needle.length && hay[i + k] === needle[k]) k++;
    if (k === needle.length) out.push(i);
  }
  return out;
};

/** Where the words between the remembered words before and after are: from `a` up to `b` (words of the page). */
export function between(doc: Doc, l: { before: string; after: string; text: string }): { a: number; b: number } | null {
  const sb = toks(l.before);
  const sa = toks(l.after);
  if (!sb.length && !sa.length) return null;
  const size = Math.max(1, l.text.split(/\s+/).filter(Boolean).length);
  const most = Math.max(60, size * 4);
  const { t, at } = compared(doc);
  for (const k of [6, 4, 3, 2]) {
    const nb = sb.slice(-k);
    const na = sa.slice(0, k);
    const starts = nb.length ? placesOf(t, nb).map((i) => i + nb.length) : null;
    const ends = na.length ? placesOf(t, na) : null;
    let best: { s: number; e: number } | null = null;
    if (starts && ends) {
      let j = 0;
      for (const s of starts) {
        while (j < ends.length && ends[j] < s) j++;
        if (j >= ends.length) break;
        const e = ends[j];
        if (e - s <= most && (!best || e - s < best.e - best.s)) best = { s, e };
      }
    } else if (starts?.length) best = { s: starts[0], e: Math.min(t.length, starts[0] + size) };
    else if (ends?.length) best = { s: Math.max(0, ends[0] - size), e: ends[0] };
    if (best) {
      const a = best.s < at.length ? at[best.s] : doc.words.length;
      // Up to the first word of what comes after (marks that are no words stay with the part).
      const b = best.e < at.length ? at[best.e] : doc.words.length;
      return b > a ? { a, b } : null;
    }
  }
  return null;
}

export interface Found {
  value: string;
  /** The element, when the part is one. */
  el?: El;
}

/** The smallest element whose words are those from `a` up to `b`. */
function elementFor(doc: Doc, a: number, b: number): El | undefined {
  let best: El | undefined;
  for (const e of doc.els) if (e.start === a && e.end === b && !e.hidden && !SKIP.has(e.tag)) best = e;
  return best;
}

/** Between the words round it: the part's own words when they are there, else the element that holds all of what is there. */
function fromBetween(doc: Doc, l: Extract<WatchLocator, { kind: 'part' | 'quote' }>): Found | null {
  const r = between(doc, l);
  if (!r) return null;
  const value = textRange(doc, r.a, r.b);
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  const want = flat(l.text);
  // Something new came between the words before and the part: the part is still there among it.
  if (flat(value) !== want && flat(value).includes(want) && want) {
    const same = l.kind === 'part' ? doc.els.filter((e) => e.tag === l.tag && e.start >= r.a && e.end <= r.b && flat(elText(e)) === want).pop() : undefined;
    return { value: same ? elText(same) : l.text, el: same };
  }
  const el = elementFor(doc, r.a, r.b);
  return { value: el ? elText(el) : value, el };
}

/** The places quoted words are at, best first by the words round them. */
export function quotePlaces(doc: Doc, text: string, l: { before: string; after: string }): { a: number; b: number; score: number; ok: boolean }[] {
  const want = text.replace(/\s+/g, ' ').trim();
  if (!want) return [];
  const flat = doc.words.join(' ');
  // Where each word begins in the joined text.
  const begins: number[] = [];
  let p = 0;
  for (const w of doc.words) (begins.push(p), (p += w.length + 1));
  const wordAt = (c: number) => {
    let lo = 0;
    let hi = begins.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (begins[mid] <= c) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const out: { a: number; b: number; score: number; ok: boolean }[] = [];
  for (let i = flat.indexOf(want); i >= 0 && out.length < 200; i = flat.indexOf(want, i + 1)) {
    const a = wordAt(i);
    const b = wordAt(i + want.length - 1) + 1;
    const c = context(doc, a, b, l);
    out.push({ a, b, score: c.before + c.after, ok: c.bare || matches(c, true) });
  }
  return out.sort((x, y) => y.score - x.score);
}

/** The locator of selected words, taken from this page (found by the words the tab gave round them). */
export function quoteLocator(doc: Doc, text: string, round: { before: string; after: string }): Extract<WatchLocator, { kind: 'quote' }> | null {
  const place = quotePlaces(doc, text, round)[0];
  if (!place) return null;
  return { kind: 'quote', text: text.replace(/\s+/g, ' ').trim().slice(0, PART_TEXT_MAX), before: before(doc, place.a), after: after(doc, place.b) };
}

/** The part of a page a watch looks at, found again; null when it cannot be found. (A product's is in product.ts's data.) */
export function locate(doc: Doc, l: WatchLocator): Found | null {
  if (l.kind === 'page') return { value: pageText(doc) };
  if (l.kind === 'product') return null;
  if (l.kind === 'quote') {
    const place = quotePlaces(doc, l.text, l).find((p) => p.ok);
    return place ? { value: l.text } : fromBetween(doc, l);
  }
  const here = query(doc, l.css);
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  let best: { el: El; score: number } | null = null;
  for (const el of here.slice(0, 50)) {
    const c = context(doc, el.start, el.end, l);
    const same = flat(elText(el)) === flat(l.text);
    // With nothing round it (the page is the part), the path alone says which.
    if (!c.bare && !matches(c, same)) continue;
    const score = c.before + c.after + (same ? 0.5 : 0);
    if (!best || score > best.score) best = { el, score };
  }
  if (best) {
    const value = elText(best.el);
    if (value) return { value, el: best.el };
  }
  const found = fromBetween(doc, l);
  return found && found.value.trim() ? found : null;
}
