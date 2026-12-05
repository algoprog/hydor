// Live editing of structured pages (documents, spreadsheets, slides, diagrams): a JSON patch between two versions of a
// model, applied, and rebased over the patches others made at the same time (operational transformation), so that every
// copy ends the same and nobody's words are lost. Model-agnostic: it knows only JSON, arrays of items with ids, strings
// and runs of formatted text. The server (server/collab/rooms.ts) orders the patches; each browser (web/src/lib/live-model.ts)
// keeps what it sent and what it has not sent yet rebased over the others' (LiveSync below).
//
// What a patch holds (each op names its place by a path of object keys, `{ id }` for an item of an array of items with
// ids, and indexes inside arrays of items without ids):
//   set   p v           the value at p (a key of an object, made if missing; an index; the whole model when p is [])
//   del   p             a key of an object taken out
//   ins   p after v     an item (with its id) put in the array at p, right after the item `after` (null: first)
//   rm    p id from     the item taken out (`from`: the item before it then, null when it was first)
//   mv    p id after from the item moved to right after `after` (`from`: the item before it then)
//   insAt p i v         an item without an id put in the array at p at index i (a paragraph of a text box, a table's row)
//   rmAt  p i           the item at index i taken out of the array at p
//   text  p c           a string changed in place (TextChanges, as CodeMirror's)
//   rich  p c           an array of runs ({ t, …look }, no id) changed in place: characters in and out with their looks,
//                       and looks changed over a range (RichStep)
// An array of objects, arrays or strings without ids is matched item by item (equal ones kept, the most alike changed in
// place, the others put in or taken out by index); other arrays (numbers, a mix) are values, set whole.
//
// A string becomes a `text` op (merged character by character with the others' typing) when it reads as words: either
// side has whitespace, or either is longer than 24 characters; but never an address (data:, https:, naget-asset:…) or a
// long token of letters, digits and +/=_-. (an id, a hash, base64). Otherwise (ids, colours, names of kinds, short
// words) it is `set`: the last one wins.
//
// Concurrent patches: positions in a text or runs move over the others' changes (two inserts at one place: the one the
// server took first stays first); a set or del wins over everything inside what it replaces; two sets of the same place:
// the later in the server's order wins; anything inside an item someone removed is dropped; inserts and moves are anchored
// by ids, and an anchor removed or moved away takes the place it had (the item before it). Indexes in arrays without ids
// move with what others put in or took out before them (two put in at one index: the one the server took first stays
// first), so a paragraph split in a text box or a row added to a table keeps another's typing in the rest of it.
import { applyTextChanges, mapPosition, transformTextChanges, type TextChanges } from './collab.ts';

export type Seg = string | number | { id: string };
export type Path = Seg[];

/** A run of formatted words: its words `t` and how they look (any other keys). */
export type RichRun = { t: string } & Record<string, unknown>;

/** A step of a rich-text change, in characters of the runs' words: keep n (changing these looks: null takes one off), take out n, or put runs in. */
export type RichStep = { r: number; a?: Record<string, unknown> } | { d: number } | { i: RichRun[] };

export type PatchOp =
  | { o: 'set'; p: Path; v: unknown }
  | { o: 'del'; p: Path }
  | { o: 'ins'; p: Path; after: string | null; v: { id: string } & Record<string, unknown> }
  | { o: 'rm'; p: Path; id: string; from: string | null }
  | { o: 'mv'; p: Path; id: string; after: string | null; from: string | null }
  | { o: 'insAt'; p: Path; i: number; v: unknown }
  | { o: 'rmAt'; p: Path; i: number }
  | { o: 'text'; p: Path; c: TextChanges }
  | { o: 'rich'; p: Path; c: RichStep[] };

export type Patch = PatchOp[];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

// ---- equality, a stable form, a hash ---------------------------------------------------------------------------------

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ao = a as Obj;
  const bo = b as Obj;
  let n = 0;
  for (const k in ao) {
    if (ao[k] === undefined) continue;
    n++;
    if (!hasOwn(bo, k) || !deepEqual(ao[k], bo[k])) return false;
  }
  for (const k in bo) if (bo[k] !== undefined) n--;
  return n === 0;
}

/** JSON with the keys of every object in order: the same for equal models, whatever order their keys were made in. */
export function stableJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return v === undefined ? 'null' : JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stableJson(x))).join(',')}]`;
  const keys = Object.keys(v as Obj)
    .filter((k) => (v as Obj)[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson((v as Obj)[k])}`).join(',')}}`;
}

/** A short hash of a model (FNV-1a of its stable JSON): the server and each browser compare theirs now and then. */
export function modelHash(v: unknown): string {
  const s = stableJson(v);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + ':' + s.length.toString(36);
}

// ---- sequence diff (Myers) -------------------------------------------------------------------------------------------

interface Hunk {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

/** Where two sequences differ, as hunks (a[a0,a1) replaced by b[b0,b1)), in order. Past `maxD` edits: one hunk. */
function diffSeq(n: number, m: number, same: (i: number, j: number) => boolean, maxD = 1200): Hunk[] {
  let pre = 0;
  while (pre < n && pre < m && same(pre, pre)) pre++;
  let suf = 0;
  while (suf < n - pre && suf < m - pre && same(n - 1 - suf, m - 1 - suf)) suf++;
  const N = n - pre - suf;
  const M = m - pre - suf;
  if (N === 0 && M === 0) return [];
  if (N === 0 || M === 0) return [{ a0: pre, a1: pre + N, b0: pre, b1: pre + M }];
  const eq = (i: number, j: number) => same(pre + i, pre + j);
  const lim = Math.min(maxD, N + M);
  const off = lim + 1;
  const v = new Int32Array(2 * lim + 3);
  v[off + 1] = 0;
  const trace: Int32Array[] = [];
  let D = -1;
  for (let d = 0; d <= lim && D < 0; d++) {
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && eq(x, y)) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x >= N && y >= M) {
        D = d;
        break;
      }
    }
    trace.push(v.slice(off - d, off + d + 1));
  }
  if (D < 0) return [{ a0: pre, a1: pre + N, b0: pre, b1: pre + M }];
  // Back from the end: each step is one element taken out of a or put in from b.
  const edits: { x: number; y: number; del: boolean }[] = [];
  let x = N;
  let y = M;
  for (let d = D; d > 0; d--) {
    const prev = trace[d - 1];
    const get = (kk: number) => prev[kk + d - 1];
    const k = x - y;
    const down = k === -d || (k !== d && get(k - 1) < get(k + 1));
    const pk = down ? k + 1 : k - 1;
    const px = get(pk);
    const py = px - pk;
    edits.push({ x: px, y: py, del: !down });
    x = px;
    y = py;
  }
  edits.reverse();
  const hunks: Hunk[] = [];
  for (const e of edits) {
    const last = hunks[hunks.length - 1];
    const ax = pre + e.x;
    const by = pre + e.y;
    if (last && last.a1 === ax && last.b1 === by) {
      if (e.del) last.a1++;
      else last.b1++;
    } else hunks.push({ a0: ax, a1: ax + (e.del ? 1 : 0), b0: by, b1: by + (e.del ? 0 : 1) });
  }
  return hunks;
}

/** The changes from one string to another, as few as the diff finds (several hunks where the words between are the same). */
export function diffText(a: string, b: string): TextChanges {
  if (a === b) return [];
  return diffSeq(a.length, b.length, (i, j) => a.charCodeAt(i) === b.charCodeAt(j)).map((h) => ({ from: h.a0, to: h.a1, insert: b.slice(h.b0, h.b1) }));
}

// ---- which strings are merged as text: by the field first, by what they hold only for fields in neither list ---------

/**
 * Fields people type in together, merged as text whatever they hold (two people typing in one label or in the speaker
 * notes at once both keep their words): slides' notes, diagram items' text and their ends' (fromText, toText), notes,
 * captions, alt text, titles. The kinds share these names (shared/slides.ts, diagram.ts, docs.ts, comments.ts).
 */
const TEXT_FIELDS = new Set(['notes', 'text', 'fromText', 'toText', 'note', 'caption', 'alt', 'title']);
/**
 * Fields set whole, the last one written winning, whatever they hold: ids and references, colours, kinds and other
 * values from a list, fonts, addresses, styles, a formula's source, labels and bookmarks.
 */
const SET_FIELDS = new Set([
  'id', 'parent', 'group', 'el', 'key', 'page', 'sheet', 'range', 'cell', 'source', 'bm', 'label',
  'color', 'fill', 'fill2', 'stroke', 'line', 'gradient', 'background', 'bg', 'fg', 'head', 'muted', 'accent', 'accentFg', 'soft', 'tint', 'hl', 'headColor',
  'font', 'headFont', 'src', 'link', 'href', 'url', 'icon', 'kind', 'type', 'shape', 'style', 'align', 'valign', 'ph', 'lang',
  'mask', 'frame', 'hover', 'cap', 'side', 'dir', 'ratio', 'fmt', 'f', 'v', 'tex', 'a', 'b',
]);
/** Containers whose values are all set whole: a sheet's cells (an input or a formula merged as text would be garbage). */
const SET_UNDER = new Set(['cells']);
/** Lists whose strings are each merged as text: a diagram item's rows, a slide table's cells. */
const TEXT_LISTS = new Set(['rows']);

/** Whether a string at `path` changes as text (merged) or is set whole (the last writer wins). */
export function textField(path: Path, a: string, b: string): boolean {
  return fieldRule(path) ?? isProse(a, b);
}

/** What the field at `path` says of its strings: merged as text (true), set whole (false), or nothing (null: by what they hold). */
function fieldRule(path: Path): boolean | null {
  const key = path[path.length - 1];
  if (path.some((s) => typeof s === 'string' && SET_UNDER.has(s))) return false;
  if (typeof key === 'string') {
    if (SET_FIELDS.has(key)) return false;
    if (TEXT_FIELDS.has(key)) return true;
    // A diagram page's name.
    if (key === 'name' && path.length === 3 && path[0] === 'pages') return true;
  } else {
    // A string in a list: merged when the list is one people type in (at any depth: a table's rows of cells).
    for (let i = path.length - 2; i >= 0; i--) {
      const s = path[i];
      if (typeof s === 'string') {
        if (TEXT_LISTS.has(s)) return true;
        break;
      }
    }
  }
  return null;
}

/** For fields in neither list: whether a string's change is merged character by character (words) or set whole (ids, colours, addresses, short tokens). */
export function isProse(a: string, b: string): boolean {
  const tokenish = (s: string) => /^(data|https?|blob|naget-asset|file|mailto|tel):/i.test(s) || (s.length > 24 && /^[A-Za-z0-9+/=_.-]+$/.test(s));
  if (tokenish(a) || tokenish(b)) return false;
  return /\s/.test(a) || /\s/.test(b) || a.length > 24 || b.length > 24;
}

// ---- rich text: runs as characters with looks -----------------------------------------------------------------------

/** Runs that stand for something whole (maths, a footnote's mark, a citation, a cross-reference): never joined to their neighbours. */
export function isAtomRun(r: Obj): boolean {
  return !!(r.math || r.fn || r.cite || r.xref);
}

export function isRuns(v: unknown[]): boolean {
  for (const x of v) if (!isObj(x) || typeof x.t !== 'string' || hasOwn(x, 'id')) return false;
  return true;
}

function lookOf(r: Obj): Obj {
  const o: Obj = {};
  for (const k in r) if (k !== 't' && r[k] !== undefined) o[k] = r[k];
  return o;
}

interface Unit {
  c: string;
  a: Obj;
  /** -1: a plain character; else which atom run it belongs to (its characters stay one run). */
  atom: number;
}

let atomSeq = 0;
function unitsOf(runs: unknown[]): Unit[] {
  const out: Unit[] = [];
  for (const r of runs) {
    if (!isObj(r) || typeof r.t !== 'string' || !r.t) continue;
    const a = lookOf(r);
    const atom = isAtomRun(r) ? ++atomSeq : -1;
    for (let i = 0; i < r.t.length; i++) out.push({ c: r.t[i], a, atom });
  }
  return out;
}

function runsOf(units: Unit[]): RichRun[] {
  const out: RichRun[] = [];
  const keys = new Map<Obj, string>();
  const keyOf = (a: Obj) => {
    let k = keys.get(a);
    if (k === undefined) keys.set(a, (k = stableJson(a)));
    return k;
  };
  let last: RichRun | null = null;
  let lastAtom = -2;
  let lastKey = '';
  for (const u of units) {
    const k = keyOf(u.a);
    if (last && u.atom === lastAtom && k === lastKey) last.t += u.c;
    else {
      last = { t: u.c, ...u.a };
      out.push(last);
      lastAtom = u.atom;
      lastKey = k;
    }
  }
  return out;
}

const richLen = (runs: RichRun[]) => runs.reduce((n, r) => n + r.t.length, 0);
const stepLen = (s: RichStep) => ('r' in s ? s.r : 'd' in s ? s.d : richLen(s.i));

function pushStep(out: RichStep[], s: RichStep) {
  if (stepLen(s) <= 0) return;
  const last = out[out.length - 1];
  if (last) {
    if ('r' in s && 'r' in last && stableJson(last.a ?? null) === stableJson(s.a ?? null)) {
      last.r += s.r;
      return;
    }
    if ('d' in s && 'd' in last) {
      last.d += s.d;
      return;
    }
    if ('i' in s && 'i' in last) {
      last.i = runsOf(unitsOf([...last.i, ...s.i]));
      return;
    }
  }
  out.push('r' in s ? (s.a ? { r: s.r, a: s.a } : { r: s.r }) : 'd' in s ? { d: s.d } : { i: s.i });
}

function trimSteps(out: RichStep[]): RichStep[] {
  while (out.length && 'r' in out[out.length - 1] && !(out[out.length - 1] as { a?: unknown }).a) out.pop();
  return out;
}

/** A look's change from one to another: the keys that differ (null: taken off). */
function lookDiff(a: Obj, b: Obj): Obj | null {
  let out: Obj | null = null;
  for (const k in a) if (!hasOwn(b, k) || b[k] === undefined) (out ??= {})[k] = null;
  for (const k in b) if (b[k] !== undefined && !deepEqual(a[k], b[k])) (out ??= {})[k] = b[k];
  return out;
}

/** The rich change from runs to runs: characters (an atom run as a whole) matched, then looks compared. */
export function diffRich(before: unknown[], after: unknown[]): RichStep[] {
  // Tokens: a plain character, or a whole atom run (its characters in or out together).
  type Tok = { key: string; units: Unit[] };
  const toks = (runs: unknown[]): Tok[] => {
    const out: Tok[] = [];
    const units = unitsOf(runs);
    for (let i = 0; i < units.length; ) {
      const u = units[i];
      if (u.atom < 0) {
        out.push({ key: u.c, units: [u] });
        i++;
        continue;
      }
      let j = i;
      while (j < units.length && units[j].atom === u.atom) j++;
      const group = units.slice(i, j);
      out.push({ key: '\u0001' + stableJson({ t: group.map((x) => x.c).join(''), ...u.a }), units: group });
      i = j;
    }
    return out;
  };
  const A = toks(before);
  const B = toks(after);
  const hunks = diffSeq(A.length, B.length, (i, j) => A[i].key === B[j].key);
  const out: RichStep[] = [];
  const keep = (a0: number, a1: number, b0: number) => {
    const memo = new Map<Obj, Map<Obj, string | null>>();
    for (let i = a0, j = b0; i < a1; i++, j++) {
      const ua = A[i].units[0].a;
      const ub = B[j].units[0].a;
      let inner = memo.get(ua);
      if (!inner) memo.set(ua, (inner = new Map()));
      let k = inner.get(ub);
      let patch: Obj | null = null;
      if (k === undefined) {
        patch = ua === ub ? null : lookDiff(ua, ub);
        k = patch ? JSON.stringify(patch) : null;
        inner.set(ub, k);
      } else if (k) patch = JSON.parse(k) as Obj;
      const n = A[i].units.length;
      pushStep(out, patch ? { r: n, a: patch } : { r: n });
    }
  };
  let ai = 0;
  let bi = 0;
  for (const h of hunks) {
    keep(ai, h.a0, bi);
    const dn = A.slice(h.a0, h.a1).reduce((s, t) => s + t.units.length, 0);
    if (dn) pushStep(out, { d: dn });
    if (h.b1 > h.b0) pushStep(out, { i: runsOf(B.slice(h.b0, h.b1).flatMap((t) => t.units)) });
    ai = h.a1;
    bi = h.b1;
  }
  keep(ai, A.length, bi);
  return trimSteps(out);
}

/** Runs after a rich change. Steps past the end are cut short (a change made on another text does no harm). */
export function applyRich(runs: unknown[], steps: RichStep[]): RichRun[] {
  const units = unitsOf(runs);
  const out: Unit[] = [];
  let pos = 0;
  for (const s of steps) {
    if ('r' in s) {
      const end = Math.min(units.length, pos + s.r);
      if (s.a) {
        const cache = new Map<Obj, Obj>();
        for (let k = pos; k < end; k++) {
          const u = units[k];
          let a = cache.get(u.a);
          if (!a) {
            a = { ...u.a };
            for (const key in s.a) {
              if (s.a[key] === null || s.a[key] === undefined) delete a[key];
              else a[key] = s.a[key];
            }
            cache.set(u.a, a);
          }
          out.push({ c: u.c, a, atom: u.atom });
        }
      } else for (let k = pos; k < end; k++) out.push(units[k]);
      pos = end;
    } else if ('d' in s) pos = Math.min(units.length, pos + s.d);
    else out.push(...unitsOf(s.i));
  }
  for (let k = pos; k < units.length; k++) out.push(units[k]);
  const res = runsOf(out);
  // A text left with no words keeps its one empty run when it had one (slides' paragraphs keep [{ t: '' }]).
  if (!res.length && runs.length && isObj(runs[0]) && runs[0].t === '') return [{ ...(runs[0] as RichRun) }];
  return res;
}

class StepIter {
  i = 0;
  used = 0;
  constructor(private steps: RichStep[]) {}
  type(): 'r' | 'd' | 'i' | null {
    const s = this.steps[this.i];
    return !s ? null : 'r' in s ? 'r' : 'd' in s ? 'd' : 'i';
  }
  len(): number {
    const s = this.steps[this.i];
    return s ? stepLen(s) - this.used : 0;
  }
  attrs(): Obj | undefined {
    const s = this.steps[this.i];
    return s && 'r' in s ? s.a : undefined;
  }
  insert(): RichRun[] {
    const s = this.steps[this.i] as { i: RichRun[] };
    this.i++;
    this.used = 0;
    return s.i;
  }
  take(n: number) {
    this.used += n;
    if (this.used >= stepLen(this.steps[this.i])) {
      this.i++;
      this.used = 0;
    }
  }
}

/** `a` rebased over `b` (both made on the same runs); `aLater`: a comes after b in the server's order (its inserts go after b's at one place, its looks win). */
export function transformRich(a: RichStep[], b: RichStep[], aLater: boolean): RichStep[] {
  const out: RichStep[] = [];
  const ia = new StepIter(a);
  const ib = new StepIter(b);
  for (;;) {
    const ta = ia.type();
    const tb = ib.type();
    if (ta === 'i' && (!aLater || tb !== 'i')) {
      pushStep(out, { i: ia.insert() });
      continue;
    }
    if (tb === 'i') {
      pushStep(out, { r: richLen(ib.insert()) });
      continue;
    }
    if (ta === null) break;
    if (tb === null) {
      const n = ia.len();
      if (ta === 'r') {
        const at = ia.attrs();
        pushStep(out, at ? { r: n, a: at } : { r: n });
      } else pushStep(out, { d: n });
      ia.take(n);
      continue;
    }
    const n = Math.min(ia.len(), ib.len());
    if (ta === 'r' && tb === 'r') {
      let at = ia.attrs();
      const bt = ib.attrs();
      if (at && bt && !aLater) {
        const kept: Obj = {};
        let any = false;
        for (const k in at) if (!hasOwn(bt, k)) ((kept[k] = at[k]), (any = true));
        at = any ? kept : undefined;
      }
      pushStep(out, at ? { r: n, a: at } : { r: n });
    } else if (ta === 'd' && tb === 'r') pushStep(out, { d: n });
    ia.take(n);
    ib.take(n);
  }
  return trimSteps(out);
}

/** A rich change as text changes over the same characters (for mapping offsets). */
function richAsText(steps: RichStep[]): TextChanges {
  const out: TextChanges = [];
  let pos = 0;
  for (const s of steps) {
    if ('r' in s) pos += s.r;
    else if ('d' in s) {
      out.push({ from: pos, to: pos + s.d, insert: '' });
      pos += s.d;
    } else {
      const ins = s.i.map((r) => r.t).join('');
      const last = out[out.length - 1];
      if (last && last.to === pos) last.insert += ins;
      else out.push({ from: pos, to: pos, insert: ins });
    }
  }
  return out;
}

// ---- diff -----------------------------------------------------------------------------------------------------------

function isIdArray(v: unknown[]): boolean {
  const seen = new Set<string>();
  for (const x of v) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id || seen.has(x.id)) return false;
    seen.add(x.id);
  }
  return true;
}

const structured = (v: unknown[]) => v.every((x) => typeof x === 'object' && x !== null);
const strings = (v: unknown[]) => v.every((x) => typeof x === 'string');

/** The patch that makes `next` of `base`: applyPatch(base, diffModel(base, next)) equals next (runs as their characters and looks). */
export function diffModel(base: unknown, next: unknown): Patch {
  const out: Patch = [];
  diffValue(base, next, [], out);
  return out;
}

function diffValue(a: unknown, b: unknown, p: Path, out: Patch) {
  if (a === b) return;
  if (isObj(a) && isObj(b)) {
    // A field people type in (notes, a label) is the same empty or not there (empty notes, a new shape's label): its first
    // words are text put into an empty one, and clearing it takes its words out, so two people starting it, or one
    // clearing it while another types, both keep what they typed.
    const typed = (k: string, v: unknown): v is string => typeof v === 'string' && fieldRule([...p, k]) === true;
    for (const k in a) {
      if (a[k] === undefined || (hasOwn(b, k) && b[k] !== undefined)) continue;
      if (typed(k, a[k])) {
        const c = diffText(a[k] as string, '');
        if (c.length) out.push({ o: 'text', p: [...p, k], c });
      } else out.push({ o: 'del', p: [...p, k] });
    }
    for (const k in b) {
      if (b[k] === undefined) continue;
      if (!hasOwn(a, k) || a[k] === undefined) {
        const v = b[k];
        if (typed(k, v)) {
          const c = diffText('', v);
          if (c.length) out.push({ o: 'text', p: [...p, k], c });
        } else out.push({ o: 'set', p: [...p, k], v });
      } else diffValue(a[k], b[k], [...p, k], out);
    }
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length + b.length === 0) return;
    if (isRuns(a) && isRuns(b)) {
      const c = diffRich(a, b);
      if (c.length) out.push({ o: 'rich', p, c });
      return;
    }
    if (isIdArray(a) && isIdArray(b)) {
      diffList(a as Obj[], b as Obj[], p, out);
      return;
    }
    // Items without ids (objects and lists, or strings, each by its field's rule): matched by index.
    if ((structured(a) && structured(b)) || (strings(a) && strings(b))) {
      diffItems(a, b, p, out);
      return;
    }
    if (!deepEqual(a, b)) out.push({ o: 'set', p, v: b });
    return;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    if (textField(p, a, b)) {
      const c = diffText(a, b);
      if (c.length) out.push({ o: 'text', p, c });
    } else out.push({ o: 'set', p, v: b });
    return;
  }
  if (!deepEqual(a, b)) out.push({ o: 'set', p, v: b });
}

/** An array of items with ids: what was taken out, put in and moved (the longest run kept in order stays), then each kept item's own changes. */
function diffList(a: Obj[], b: Obj[], p: Path, out: Patch) {
  const inB = new Map<string, Obj>(b.map((x) => [x.id as string, x]));
  const inA = new Map<string, Obj>(a.map((x) => [x.id as string, x]));
  const order = a.map((x) => x.id as string);
  for (const x of a) {
    const id = x.id as string;
    if (inB.has(id)) continue;
    const at = order.indexOf(id);
    out.push({ o: 'rm', p, id, from: at > 0 ? order[at - 1] : null });
    order.splice(at, 1);
  }
  const common = b.filter((x) => inA.has(x.id as string)).map((x) => x.id as string);
  const was = order.filter((id) => inB.has(id));
  const stay = new Set<string>();
  for (const h of diffSeqKeep(was, common)) stay.add(h);
  let prev: string | null = null;
  for (const x of b) {
    const id = x.id as string;
    if (!inA.has(id)) {
      out.push({ o: 'ins', p, after: prev, v: x as { id: string } & Obj });
      order.splice(prev === null ? 0 : order.indexOf(prev) + 1, 0, id);
    } else if (!stay.has(id)) {
      const at = order.indexOf(id);
      const from = at > 0 ? order[at - 1] : null;
      if (from !== prev) {
        out.push({ o: 'mv', p, id, after: prev, from });
        order.splice(at, 1);
        order.splice(prev === null ? 0 : order.indexOf(prev) + 1, 0, id);
      }
    }
    prev = id;
  }
  for (const x of b) {
    const id = x.id as string;
    const old = inA.get(id);
    if (old) diffValue(old, x, [...p, { id }], out);
  }
}

/**
 * An array of items without ids (a text box's paragraphs, a table's rows and a row's cells, a list of strings): the
 * longest run of equal items kept; in each stretch that differs, the items most alike paired and changed in place, the
 * others taken out (rmAt) and put in (insAt). Each index is the array's as that op finds it.
 */
function diffItems(a: unknown[], b: unknown[], p: Path, out: Patch) {
  const ka: string[] = [];
  const kb: string[] = [];
  const keyA = (i: number) => (ka[i] ??= stableJson(a[i]));
  const keyB = (j: number) => (kb[j] ??= stableJson(b[j]));
  const hunks = diffSeq(a.length, b.length, (i, j) => a[i] === b[j] || keyA(i) === keyB(j), 600);
  let shift = 0;
  for (const h of hunks) {
    const pairs = pairUp(h, keyA, keyB);
    const withA = new Set(pairs.map((x) => x[0]));
    const withB = new Set(pairs.map((x) => x[1]));
    for (let i = h.a1 - 1; i >= h.a0; i--) if (!withA.has(i)) out.push({ o: 'rmAt', p, i: i + shift });
    for (let j = h.b0; j < h.b1; j++) if (!withB.has(j)) out.push({ o: 'insAt', p, i: j, v: b[j] });
    for (const [i, j] of pairs) diffValue(a[i], b[j], [...p, j], out);
    shift += h.b1 - h.b0 - (h.a1 - h.a0);
  }
}

/** How alike two items are, 0 to 1: their JSON's common start and end over the longer. */
function alike(x: string, y: string): number {
  const n = Math.min(x.length, y.length);
  let s = 0;
  while (s < n && x.charCodeAt(s) === y.charCodeAt(s)) s++;
  let e = 0;
  while (e < n - s && x.charCodeAt(x.length - 1 - e) === y.charCodeAt(y.length - 1 - e)) e++;
  return (s + e) / Math.max(x.length, y.length, 1);
}

/**
 * The items of a stretch that differs changed in place, in order, [index in a, index in b]: every item of the shorter
 * side, each with the one most alike of the other (one taken out of a paragraph split in two pairs with the part most
 * like it, so the other's typing in it stays). A long stretch: in order.
 */
function pairUp(h: Hunk, keyA: (i: number) => string, keyB: (j: number) => string): [number, number][] {
  const n = h.a1 - h.a0;
  const m = h.b1 - h.b0;
  const k = Math.min(n, m);
  if (!k) return [];
  if (n === m || n * m > 4096) return Array.from({ length: k }, (_, x) => [h.a0 + x, h.b0 + x] as [number, number]);
  // Each item of the shorter side (s) with one of the longer (l), in order, the sum of how alike they are the most.
  const short = n < m;
  const sim = (s: number, l: number) => (short ? alike(keyA(h.a0 + s), keyB(h.b0 + l)) : alike(keyA(h.a0 + l), keyB(h.b0 + s)));
  const L = Math.max(n, m);
  const best: Float64Array[] = Array.from({ length: k + 1 }, () => new Float64Array(L + 1).fill(-Infinity));
  best[0].fill(0);
  for (let s = 1; s <= k; s++)
    for (let l = s; l <= L; l++) best[s][l] = Math.max(best[s][l - 1], best[s - 1][l - 1] + sim(s - 1, l - 1));
  const pairs: [number, number][] = [];
  for (let s = k, l = L; s > 0; l--) {
    if (best[s][l] === best[s][l - 1] && l - 1 >= s) continue;
    pairs.push(short ? [h.a0 + s - 1, h.b0 + l - 1] : [h.a0 + l - 1, h.b0 + s - 1]);
    s--;
  }
  return pairs.reverse();
}

/** The ids kept in their order between two orders of the same ids (the longest common run). */
function diffSeqKeep(a: string[], b: string[]): string[] {
  const hunks = diffSeq(a.length, b.length, (i, j) => a[i] === b[j], 600);
  const kept: string[] = [];
  let ai = 0;
  for (const h of hunks) {
    for (let i = ai; i < h.a0; i++) kept.push(a[i]);
    ai = h.a1;
  }
  for (let i = ai; i < a.length; i++) kept.push(a[i]);
  return kept;
}

// ---- apply ----------------------------------------------------------------------------------------------------------

type Owned = WeakSet<object>;
function own<T extends object>(x: T, owned: Owned): T {
  if (owned.has(x)) return x;
  const c = (Array.isArray(x) ? x.slice() : { ...x }) as T;
  owned.add(c);
  return c;
}

function locate(node: unknown, seg: Seg): string | number | null {
  if (typeof seg === 'string') return isObj(node) && hasOwn(node, seg) ? seg : null;
  if (!Array.isArray(node)) return null;
  if (typeof seg === 'number') return Number.isInteger(seg) && seg >= 0 && seg < node.length ? seg : null;
  const i = node.findIndex((x) => isObj(x) && x.id === seg.id);
  return i >= 0 ? i : null;
}

/** Copy-on-write to the node at `path`; `plan` looks at it and says how to change it (null: leave the model as it is). */
function edit(root: unknown, path: Path, owned: Owned, plan: (node: unknown) => ((mine: any) => void) | null): unknown {
  const keys: (string | number)[] = [];
  let n: unknown = root;
  for (const seg of path) {
    const k = locate(n, seg);
    if (k === null) return root;
    keys.push(k);
    n = (n as any)[k];
  }
  const fn = plan(n);
  if (!fn) return root;
  if (typeof root !== 'object' || root === null) return root;
  const top = own(root as object, owned);
  let cur: any = top;
  for (const k of keys) {
    const child = cur[k];
    if (typeof child !== 'object' || child === null) return root;
    cur[k] = own(child, owned);
    cur = cur[k];
  }
  fn(cur);
  return top;
}

function anchorIndex(arr: unknown[], after: string | null): number {
  if (after === null) return 0;
  const i = arr.findIndex((x) => isObj(x) && x.id === after);
  return i < 0 ? arr.length : i + 1;
}

function applyOp(root: unknown, op: PatchOp, owned: Owned): unknown {
  const p = op.p;
  switch (op.o) {
    case 'set': {
      if (p.length === 0) return op.v;
      const last = p[p.length - 1];
      return edit(root, p.slice(0, -1), owned, (parent) => {
        if (typeof last === 'string') return isObj(parent) ? (m) => void (m[last] = op.v) : null;
        const k = locate(parent, last);
        return k === null ? null : (m) => void (m[k] = op.v);
      });
    }
    case 'del': {
      const last = p[p.length - 1];
      if (typeof last !== 'string') return root;
      return edit(root, p.slice(0, -1), owned, (parent) => (isObj(parent) && hasOwn(parent, last) ? (m) => void delete m[last] : null));
    }
    case 'text':
    case 'rich': {
      if (p.length === 0) return root;
      const last = p[p.length - 1];
      return edit(root, p.slice(0, -1), owned, (parent) => {
        // Text put into a field of an object that is not there yet starts from an empty one (diffValue above).
        const k = locate(parent, last) ?? (op.o === 'text' && typeof last === 'string' && isObj(parent) ? last : null);
        if (k === null) return null;
        const cur = (parent as any)[k] ?? (op.o === 'text' ? '' : undefined);
        let next: unknown;
        if (op.o === 'text') {
          if (typeof cur !== 'string') return null;
          try {
            next = applyTextChanges(cur, op.c);
          } catch {
            return null;
          }
        } else {
          if (!Array.isArray(cur)) return null;
          next = applyRich(cur, op.c);
        }
        // A field people type in, emptied, is taken out (empty and not there are the same: diffValue above), so every
        // copy of the model ends the same whichever way it got there.
        if (next === '' && typeof k === 'string' && fieldRule(p) === true) return (m) => void delete m[k];
        return (m) => void (m[k] = next);
      });
    }
    case 'insAt':
      return edit(root, p, owned, (arr) => (Array.isArray(arr) ? (m: unknown[]) => void m.splice(Math.min(op.i, m.length), 0, op.v) : null));
    case 'rmAt':
      return edit(root, p, owned, (arr) => (Array.isArray(arr) && op.i < arr.length ? (m: unknown[]) => void m.splice(op.i, 1) : null));
    case 'ins':
    case 'rm':
    case 'mv':
      return edit(root, p, owned, (arr) => {
        if (!Array.isArray(arr)) return null;
        const id = op.o === 'ins' ? op.v.id : op.id;
        const at = arr.findIndex((x) => isObj(x) && x.id === id);
        if (op.o === 'ins') {
          if (at >= 0) return (m: unknown[]) => void (m[at] = op.v);
          return (m: unknown[]) => void m.splice(anchorIndex(m, op.after), 0, op.v);
        }
        if (at < 0) return null;
        if (op.o === 'rm') return (m: unknown[]) => void m.splice(at, 1);
        return (m: unknown[]) => {
          const [item] = m.splice(at, 1);
          m.splice(anchorIndex(m, op.after), 0, item);
        };
      });
  }
  return root;
}

/** The model with the patch made on it (the model given is left as it is). Ops whose place is gone are left out. */
export function applyPatch<M>(model: M, patch: Patch): M {
  if (!patch.length) return model;
  const owned: Owned = new WeakSet();
  let root: unknown = model;
  for (const op of patch) root = applyOp(root, op, owned);
  return root as M;
}

// ---- transform ------------------------------------------------------------------------------------------------------

const segEq = (x: Seg, y: Seg) => (typeof x === 'object' ? typeof y === 'object' && x.id === y.id : x === y);
function isPrefix(p: Path, q: Path): boolean {
  if (p.length > q.length) return false;
  for (let i = 0; i < p.length; i++) if (!segEq(p[i], q[i])) return false;
  return true;
}
const pathEq = (p: Path, q: Path) => p.length === q.length && isPrefix(p, q);

type ListOp = Extract<PatchOp, { o: 'ins' | 'rm' | 'mv' }>;
const isList = (op: PatchOp): op is ListOp => op.o === 'ins' || op.o === 'rm' || op.o === 'mv';
const itemOf = (op: ListOp) => (op.o === 'ins' ? op.v.id : op.id);
const noopMove = (op: PatchOp) => op.o === 'mv' && op.after === op.from;

/** Where an item put right after `after` goes once `b` is made: its anchor removed or moved away gives the place it had; a tie at one anchor puts the later one after. */
function fixAfter(after: string | null, b: ListOp, aLater: boolean): string | null {
  if (b.o === 'ins') return after === b.after && aLater ? b.v.id : after;
  if (b.o === 'rm') return after === b.id ? b.from : after;
  if (after === b.id) return b.from;
  if (after === b.after && aLater) return b.id;
  return after;
}

/** The item before one (`from`) once `b` is made. */
function fixFrom(from: string | null, b: ListOp): string | null {
  if (b.o === 'ins') return from === b.after ? b.v.id : from;
  if (b.o === 'rm') return from === b.id ? b.from : from;
  if (from === b.id) return b.from;
  if (from === b.after) return b.id;
  return from;
}

function transformList(a: ListOp, b: ListOp, aLater: boolean): PatchOp | null {
  if (noopMove(a)) return null;
  if (noopMove(b)) return a;
  const aId = itemOf(a);
  const bId = itemOf(b);
  if (aId === bId) {
    // The same item put in by both (a batch sent again after a reconnect): where the earlier put it, as the later made it.
    if (a.o === 'ins' && b.o === 'ins') {
      if (aLater) return { o: 'set', p: [...a.p, { id: aId }], v: a.v };
      return a.after === b.after ? null : { o: 'mv', p: a.p, id: aId, after: a.after, from: b.after };
    }
    if (a.o === 'ins' || b.o === 'ins') return a;
    if (b.o === 'rm') return null;
    // b moved the same item.
    if (a.o === 'rm') return { ...a, from: b.after };
    if (!aLater) return null;
    const r = { ...a, from: b.after };
    return r.after === r.from ? null : r;
  }
  if (a.o === 'ins') return { ...a, after: fixAfter(a.after, b, aLater) };
  if (a.o === 'rm') return { ...a, from: fixFrom(a.from, b) };
  const from = fixFrom(a.from, b);
  let after = fixAfter(a.after, b, aLater);
  if (after === a.id) after = from;
  return after === from ? null : { ...a, after, from };
}

type IndexOp = Extract<PatchOp, { o: 'insAt' | 'rmAt' }>;
const isIndex = (op: PatchOp): op is IndexOp => op.o === 'insAt' || op.o === 'rmAt';

/**
 * Where the place at `path` is once `op` is made: an index in a list without ids moves with an item put in or taken out
 * before it (put in at its index: the new one goes before it); null when op took out the item it is in. Other ops move
 * nothing (the same path back).
 */
function follow(path: Path, op: PatchOp): Path | null {
  if (!isIndex(op)) return path;
  const n = op.p.length;
  if (path.length <= n || typeof path[n] !== 'number' || !isPrefix(op.p, path)) return path;
  const k = path[n] as number;
  if (op.o === 'rmAt' && k === op.i) return null;
  const to = op.o === 'insAt' ? (k >= op.i ? k + 1 : k) : k > op.i ? k - 1 : k;
  if (to === k) return path;
  const out = path.slice();
  out[n] = to;
  return out;
}

/** `a` once `b` put in or took out an item by index: its own index in that list, or the one its path goes through, moves; inside the item taken out, it is dropped. */
function overIndex(a: PatchOp, b: IndexOp, aLater: boolean): PatchOp | null {
  if (isIndex(a) && pathEq(a.p, b.p)) {
    if (b.o === 'insAt') return a.i > b.i || (a.i === b.i && (a.o === 'rmAt' || aLater)) ? { ...a, i: a.i + 1 } : a;
    if (a.o === 'rmAt' && a.i === b.i) return null;
    return a.i > b.i ? { ...a, i: a.i - 1 } : a;
  }
  const p = follow(a.p, b);
  if (p === null) return null;
  return p === a.p ? a : { ...a, p };
}

/** One op rebased over another made on the same model (null: it has nothing left to do). */
export function transformOp(a: PatchOp, b: PatchOp, aLater: boolean): PatchOp | null {
  if (isIndex(b)) return overIndex(a, b, aLater);
  if (b.o === 'set' || b.o === 'del') {
    if (a.o === 'set' || a.o === 'del') {
      if (pathEq(a.p, b.p)) return aLater ? a : null;
      return isPrefix(b.p, a.p) ? null : a;
    }
    return isPrefix(b.p, a.p) ? null : a;
  }
  if (b.o === 'rm') {
    if ((a.o === 'rm' || a.o === 'mv') && a.id === b.id && pathEq(a.p, b.p)) return null;
    if (isPrefix([...b.p, { id: b.id }], a.p)) return null;
    return isList(a) && pathEq(a.p, b.p) ? transformList(a, b, aLater) : a;
  }
  if (b.o === 'ins' || b.o === 'mv') return isList(a) && pathEq(a.p, b.p) ? transformList(a, b, aLater) : a;
  if (b.o === 'text') {
    if (a.o !== 'text' || !pathEq(a.p, b.p)) return a;
    const c = transformTextChanges(a.c, b.c, aLater ? 'right' : 'left');
    return c.length ? { ...a, c } : null;
  }
  // b.o === 'rich'
  if (a.o !== 'rich' || !pathEq(a.p, b.p)) return a;
  const c = transformRich(a.c, b.c, aLater);
  return c.length ? { ...a, c } : null;
}

/**
 * Two patches made on the same model, each rebased over the other: [a after b, b after a]. `aLater`: a comes after b in
 * the server's order. Both orders end in the same model.
 */
export function transformPatches(a: Patch, b: Patch, aLater: boolean): [Patch, Patch] {
  let bs = b;
  const outA: Patch = [];
  for (const a0 of a) {
    let x: PatchOp | null = a0;
    const nextB: Patch = [];
    for (const y of bs) {
      if (!x) {
        nextB.push(y);
        continue;
      }
      const x2 = transformOp(x, y, aLater);
      const y2 = transformOp(y, x, !aLater);
      x = x2;
      if (y2) nextB.push(y2);
    }
    bs = nextB;
    if (x) outA.push(x);
  }
  return [outA, bs];
}

/** `incoming` rebased over `concurrent` (the server: a client's patch over those it took since the client's revision). */
export function transformPatch(incoming: Patch, concurrent: Patch, incomingLater = true): Patch {
  return transformPatches(incoming, concurrent, incomingLater)[0];
}

// ---- what a change did, for carets ----------------------------------------------------------------------------------

/** What is at `rest` inside a value (keys, ids, indexes), or undefined. */
function inside(v: unknown, rest: Path): unknown {
  let n = v;
  for (const seg of rest) {
    const k = locate(n, seg);
    if (k === null) return undefined;
    n = (n as any)[k];
  }
  return n;
}

const textLength = (v: unknown) => (typeof v === 'string' ? v.length : Array.isArray(v) ? v.reduce((s: number, r) => s + (isObj(r) && typeof r.t === 'string' ? r.t.length : 0), 0) : -1);

/**
 * Where `offset` in the text at `path` (a string, or runs counted in characters of their words) is after the patch: -1
 * when that text was taken away. A text replaced whole keeps the offset, as far as its new length.
 */
export function mapOffset(patch: Patch, path: Path, offset: number, assoc: -1 | 1 = 1): number {
  let pos = offset;
  let at: Path | null = path;
  for (const op of patch) {
    // The text in an item of a list without ids: followed as items are put in or taken out before it.
    if (isIndex(op)) {
      at = follow(at, op);
      if (at === null) return -1;
      continue;
    }
    if (op.o === 'del' && isPrefix(op.p, at)) return -1;
    if (op.o === 'rm' && isPrefix([...op.p, { id: op.id }], at)) return -1;
    if (op.o === 'set' && isPrefix(op.p, at)) {
      const len = textLength(inside(op.v, at.slice(op.p.length)));
      if (len < 0) return -1;
      pos = Math.min(pos, len);
      continue;
    }
    if (op.o === 'text' && pathEq(op.p, at)) pos = mapPosition(pos, op.c, assoc);
    else if (op.o === 'rich' && pathEq(op.p, at)) pos = mapPosition(pos, richAsText(op.c), assoc);
  }
  return pos;
}

/**
 * Where the part at `path` is after the patch: indexes in lists without ids moved by what was put in or taken out before
 * them (a paragraph put in above the caret's); null when it was taken out (or replaced by a value without it).
 */
export function mapPath(patch: Patch, path: Path): Path | null {
  let at: Path | null = path;
  for (const op of patch) {
    if (op.o === 'del' && isPrefix(op.p, at)) return null;
    if (op.o === 'rm' && isPrefix([...op.p, { id: op.id }], at)) return null;
    if (op.o === 'set' && op.p.length < at.length && isPrefix(op.p, at) && inside(op.v, at.slice(op.p.length)) === undefined) return null;
    at = follow(at, op);
    if (at === null) return null;
  }
  return at;
}

/** Whether the patch changed (or took away, or replaced with an ancestor) what is at `path` or anything inside it. */
export function touched(patch: Patch, path: Path): boolean {
  let at: Path | null = path;
  for (const op of patch) {
    // A move changes the list it is in (its order), not the item moved: its path by id still leads to it as it was.
    if (op.o === 'mv') {
      if (isPrefix(at, op.p)) return true;
      continue;
    }
    // An item put in or taken out by index changes its list; the items after it only move (followed, not touched).
    if (isIndex(op)) {
      if (isPrefix(at, op.p)) return true;
      at = follow(at, op);
      if (at === null) return true;
      continue;
    }
    const target = isList(op) ? [...op.p, { id: itemOf(op) }] : op.p;
    if (isPrefix(target, at) || isPrefix(at, target)) return true;
  }
  return false;
}

// ---- comments -------------------------------------------------------------------------------------------------------

/** Where a page keeps its comments: its own list (a document's, a LaTeX document's) or one of its parts' (a slide's, a sheet's). */
const inComments = (p: Path) => p[0] === 'comments' || ((p[0] === 'slides' || p[0] === 'sheets') && typeof p[1] === 'object' && p[2] === 'comments');

/**
 * A change that only comments, as someone who may comment and not edit may make: in the comment lists, or the comment
 * marks of words (a rich change of `cm` alone: no words in or out, no other look). Who wrote each comment is the
 * server's to keep (server/collab/index.ts).
 */
export function commentOp(op: PatchOp): boolean {
  if (op.o === 'rich') return op.c.every((s) => 'r' in s && (!s.a || Object.keys(s.a).every((k) => k === 'cm')));
  return inComments(op.p);
}

export const commentOnly = (patch: Patch) => patch.every(commentOp);

// ---- a browser's side: what it sent, what it has not sent yet -------------------------------------------------------

/**
 * One editor's copy of a room's model, as the server orders the changes: `shadow` is the room's model at `rev` as this
 * browser knows it; `inflight` was sent and waits for its ack; `pending` waits to be sent; `local` is what the editor
 * shows (shadow + inflight + pending). Remote patches rebase both; a reset (joining, coming back, a resync) takes the
 * difference between what it knew and the room's model as the others' change. No timers or sockets: the caller sends.
 */
export class LiveSync<M = unknown> {
  shadow: M;
  local: M;
  rev = -1;
  inflight: { seq: number; patch: Patch } | null = null;
  pending: Patch = [];
  private seq = 0;

  constructor(initial: M) {
    // Copies of its own: an editor may go on changing its model in place (the spreadsheet does).
    const m = structuredClone(initial);
    this.shadow = m;
    this.local = m;
  }

  /** Joined (rev ≥ 0). */
  get joined() {
    return this.rev >= 0;
  }

  /** Something here not yet taken by the server. */
  get busy() {
    return !!this.inflight || this.pending.length > 0;
  }

  /**
   * The editor's model as it is now: what changed since the last is added to what is to be sent. Never by identity: the
   * same object changed in place since is a change too; what is kept (and sent) is a copy of it as it is now.
   */
  edit(next: M, only?: (op: PatchOp) => boolean): Patch {
    const n = structuredClone(next);
    const d = diffModel(this.local, n);
    if (!only) {
      this.local = n;
      if (d.length) this.pending.push(...d);
      return d;
    }
    // Only the changes it may send (someone who may comment and not edit: their comments): the rest stays in the
    // editor alone, left out again each time.
    const kept = d.filter(only);
    if (kept.length) {
      this.local = applyPatch(this.local, kept);
      this.pending.push(...kept);
    }
    return kept;
  }

  /** The next batch to send (one at a time, once joined), or null. */
  outgoing(): { seq: number; baseRev: number; patch: Patch } | null {
    if (this.inflight || !this.pending.length || !this.joined) return null;
    this.inflight = { seq: ++this.seq, patch: this.pending };
    this.pending = [];
    return { seq: this.inflight.seq, baseRev: this.rev, patch: this.inflight.patch };
  }

  /** The server took the batch in flight as revision `rev`. */
  ack(seq: number, rev: number): boolean {
    if (!this.inflight || this.inflight.seq !== seq) return false;
    this.shadow = applyPatch(this.shadow, this.inflight.patch);
    this.inflight = null;
    this.rev = rev;
    return true;
  }

  /** Another's patch (revision `rev`): returns it as it applies to `local` (rebased over what is not taken yet). */
  remote(patch: Patch, rev: number): Patch {
    this.shadow = applyPatch(this.shadow, patch);
    this.rev = rev;
    let r = patch;
    if (this.inflight) [r, this.inflight.patch] = transformPatches(r, this.inflight.patch, false);
    if (this.pending.length) [r, this.pending] = transformPatches(r, this.pending, false);
    this.local = applyPatch(this.local, r);
    return r;
  }

  /**
   * The room's model at `rev` (joining, back after a break, a resync): what differs from what this browser knew of it
   * comes back as a remote change for `local`, and what is not taken yet is rebased over it. `lastSeq`: the last batch
   * of this browser's the server took (unknown: whichever reading of the batch in flight is nearer the room's model).
   */
  reset(model: M, rev: number, lastSeq?: number): Patch {
    let base = this.shadow;
    let mine = this.pending;
    if (this.inflight) {
      const withIt = applyPatch(this.shadow, this.inflight.patch);
      const taken = lastSeq !== undefined ? lastSeq >= this.inflight.seq : stableJson(diffModel(withIt, model)).length <= stableJson(diffModel(this.shadow, model)).length;
      if (taken) base = withIt;
      else mine = [...this.inflight.patch, ...this.pending];
      this.inflight = null;
    }
    const d = diffModel(base, model);
    const [r, rest] = transformPatches(d, mine, false);
    this.shadow = model;
    this.rev = rev;
    this.pending = rest;
    this.local = applyPatch(this.local, r);
    return r;
  }

  /** Whether this browser's copy of the room at `rev` hashes as the server's (true when it cannot tell: another revision). */
  inStep(rev: number, hash: string): boolean {
    return rev !== this.rev || modelHash(this.shadow) === hash;
  }
}

/** The server's side: a patch made at `baseRev` rebased over the ones taken since (oldest first). */
export function rebase(patch: Patch, since: Patch[]): Patch {
  let p = patch;
  for (const h of since) {
    if (!p.length) break;
    p = transformPatch(p, h, true);
  }
  return p;
}

/** A patch as it arrives from a browser: well formed, or null. */
export function cleanPatch(v: unknown): Patch | null {
  if (!Array.isArray(v)) return null;
  const okPath = (p: unknown) => Array.isArray(p) && p.every((s) => typeof s === 'string' || (typeof s === 'number' && Number.isInteger(s) && s >= 0) || (isObj(s) && typeof s.id === 'string'));
  const okId = (s: unknown) => typeof s === 'string' && s.length > 0;
  const okAnchor = (s: unknown) => s === null || okId(s);
  for (const op of v) {
    if (!isObj(op) || !okPath(op.p)) return null;
    switch (op.o) {
      case 'set':
        if (!hasOwn(op, 'v')) return null;
        break;
      case 'del':
        if (!(op.p as Path).length) return null;
        break;
      case 'ins':
        if (!okAnchor(op.after) || !isObj(op.v) || !okId(op.v.id)) return null;
        break;
      case 'rm':
        if (!okId(op.id) || !okAnchor(op.from)) return null;
        break;
      case 'mv':
        if (!okId(op.id) || !okAnchor(op.after) || !okAnchor(op.from)) return null;
        break;
      case 'insAt':
        if (!Number.isInteger(op.i) || (op.i as number) < 0 || !hasOwn(op, 'v') || op.v === undefined) return null;
        break;
      case 'rmAt':
        if (!Number.isInteger(op.i) || (op.i as number) < 0) return null;
        break;
      case 'text':
        if (!Array.isArray(op.c) || !op.c.every((c) => isObj(c) && Number.isInteger(c.from) && Number.isInteger(c.to) && typeof c.insert === 'string')) return null;
        break;
      case 'rich':
        if (
          !Array.isArray(op.c) ||
          !op.c.every((s) => isObj(s) && ((Number.isInteger(s.r) && (s.a === undefined || isObj(s.a))) || Number.isInteger(s.d) || (Array.isArray(s.i) && isRuns(s.i))))
        )
          return null;
        break;
      default:
        return null;
    }
  }
  return v as Patch;
}
