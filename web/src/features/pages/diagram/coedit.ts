// What editing a diagram live with others needs that has nothing to do with the page (web/src/lib/live-channel.ts):
// the undo history kept in step with what others did (their changes are put on an older snapshot lazily, when Undo or
// Redo goes back to it: a change from another costs nothing per step of history, and Undo never takes back what they
// drew), the page that stays open when pages come and go, what a gesture does to the changes others made while it ran,
// and the selection as the others are told it and as theirs is drawn.
import { isShape, type Diagram, type DiagramItem, type DiagramPage } from '@shared/diagram';
import type { LivePeer } from '../../../lib/live-channel';

/** A change of another, as the channel hands it over: the model it is made on in, the model out (it may change what it is given). */
export type Apply = (m: Diagram) => Diagram;

// ---- the undo history -----------------------------------------------------------------------------------------------

/** The changes of others still to put on older snapshots of the history, each with its number (`gen` counts them from the start). */
export interface Remotes {
  /** How many came in all: a snapshot made now is up to date as of this number. */
  gen: number;
  /** Those a snapshot may still miss (numbers `gen - list.length` on). */
  list: Apply[];
  /** The number each snapshot of the history is up to date as of (a snapshot not in here has seen none). */
  at: WeakMap<Diagram, number>;
}
export const noRemotes = (): Remotes => ({ gen: 0, list: [], at: new WeakMap() });

/** A model that is shown (or put in the history now) has every change of others in it. */
export function stamp(r: Remotes, d: Diagram): void {
  r.at.set(d, r.gen);
}

/** A change of another comes in, and `shown` is the model with it made: kept for the snapshots made before it; those no snapshot needs any longer are let go. */
export function addRemote(r: Remotes, apply: Apply, shown: Diagram, history: Diagram[]): void {
  r.list.push(apply);
  r.gen++;
  stamp(r, shown);
  let oldest = r.gen;
  for (const s of history) oldest = Math.min(oldest, r.at.get(s) ?? 0);
  const drop = Math.min(r.list.length, Math.max(0, oldest - (r.gen - r.list.length)));
  if (drop > 0) r.list.splice(0, drop);
}

/** A snapshot of the history with the changes of others made on it since it was made (a copy; the snapshot itself is never changed). */
export function bringUp(d: Diagram, r: Remotes): Diagram {
  const from = r.at.get(d) ?? 0;
  if (from >= r.gen) return d;
  const first = r.gen - r.list.length;
  let cur = d;
  let copied = false;
  for (let i = Math.max(from, first); i < r.gen; i++) {
    cur = r.list[i - first](copied ? cur : structuredClone(cur));
    copied = true;
  }
  stamp(r, cur);
  return cur;
}

// ---- keeping what did not change ------------------------------------------------------------------------------------

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const y = b as unknown[];
    if (a.length !== y.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], y[i])) return false;
    return true;
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const kx = Object.keys(x).filter((k) => x[k] !== undefined);
  const ky = Object.keys(y).filter((k) => y[k] !== undefined);
  if (kx.length !== ky.length) return false;
  for (const k of kx) if (!same(x[k], y[k])) return false;
  return true;
}

/**
 * `next` (a change of another made on a copy of `prev`) with every item, page and list that is the same as in `prev` being
 * `prev`'s own object: what the canvas draws is kept by object, so only what changed is drawn again.
 */
export function reuse(prev: Diagram, next: Diagram): Diagram {
  const was = new Map(prev.pages.map((p) => [p.id, p]));
  let allSame = next.pages.length === prev.pages.length && same({ ...next, pages: 0 }, { ...prev, pages: 0 });
  const pages = next.pages.map((p, i) => {
    const old = was.get(p.id);
    if (!old) {
      allSame = false;
      return p;
    }
    if (old !== prev.pages[i]) allSame = false;
    const oldItems = new Map(old.items.map((it) => [it.id, it]));
    let itemsSame = p.items.length === old.items.length;
    const items = p.items.map((it, j) => {
      const o = oldItems.get(it.id);
      const keep = o && same(o, it) ? o : it;
      if (keep !== old.items[j]) itemsSame = false;
      return keep;
    });
    const rest = same({ ...p, items: 0 }, { ...old, items: 0 });
    if (rest && itemsSame) return old;
    allSame = false;
    return rest ? { ...old, items } : { ...p, items };
  });
  return allSame ? prev : { ...next, pages };
}

// ---- the open page --------------------------------------------------------------------------------------------------

/** Where the page open is after pages came, went or moved: the same page; or, when it was removed, the nearest one (same place, else the last). */
export function activeAfter(prevIds: string[], active: number, nextIds: string[]): number {
  const id = prevIds[active];
  const i = id === undefined ? -1 : nextIds.indexOf(id);
  if (i >= 0) return i;
  return Math.max(0, Math.min(active, nextIds.length - 1));
}

/** The picked ids that are still on the page (the same array when all are). */
export function keepPicked(sel: string[], page: DiagramPage | undefined): string[] {
  if (!sel.length) return sel;
  const ids = new Set(page?.items.map((it) => it.id));
  const keep = sel.filter((id) => ids.has(id));
  return keep.length === sel.length ? sel : keep;
}

// ---- a gesture while others draw ----------------------------------------------------------------------------------------

/**
 * What others did to the open page since this browser last changed it. A drag or a resize works on the page as it was
 * when it began and hands that page up when it ends: put on the page as it is then, the gesture wins for the items it
 * changed, and what others did to the rest stays.
 */
export interface Gesture {
  /** An item as it was before another changed it (or removed it: null) → what it became. */
  moved: WeakMap<DiagramItem, DiagramItem | null>;
  /** The ids others put on the page, and those they took off. */
  added: Set<string>;
  removed: Set<string>;
}
export const noGesture = (): Gesture => ({ moved: new WeakMap(), added: new Set(), removed: new Set() });

/** A change of another on the open page. */
export function noteRemote(g: Gesture, prev: DiagramPage | undefined, next: DiagramPage | undefined): void {
  if (!prev || !next || prev === next) return;
  const now = new Map(next.items.map((it) => [it.id, it]));
  const was = new Set<string>();
  for (const it of prev.items) {
    was.add(it.id);
    const n = now.get(it.id);
    if (n !== it) g.moved.set(it, n ?? null);
    if (!n) g.removed.add(it.id);
  }
  for (const it of next.items)
    if (!was.has(it.id)) {
      g.added.add(it.id);
      g.removed.delete(it.id);
    }
}

/** This browser changed the page: everything on it is as it wants it, and what others did before is part of it. */
export function settle(g: Gesture): void {
  g.added.clear();
  g.removed.clear();
}

/** The page a gesture hands up (`made`), put on the page as it is now (`cur`): the page itself is `cur`'s, the gesture's items win. */
export function mergePage(g: Gesture, made: DiagramPage, cur: DiagramPage): DiagramPage {
  if (made === cur) return cur;
  const here = new Map(cur.items.map((it) => [it.id, it]));
  const out: DiagramItem[] = [];
  const have = new Set<string>();
  for (const it of made.items) {
    let x: DiagramItem | null = it;
    // An item as it was before another changed it, and not touched by the gesture: it is as it is now (or gone).
    while (x && g.moved.has(x)) x = g.moved.get(x) ?? null;
    if (!x) continue;
    // Removed by another while the gesture went on: it stays removed.
    if (g.removed.has(x.id) && !here.has(x.id)) continue;
    out.push(x);
    have.add(x.id);
  }
  // What others put on the page meanwhile.
  for (const it of cur.items) if (!have.has(it.id) && g.added.has(it.id)) out.push(it);
  if (out.length === cur.items.length && out.every((it, i) => it === cur.items[i])) return cur;
  return { ...cur, items: out };
}

// ---- where people are -----------------------------------------------------------------------------------------------

/** What a browser tells the others of where it is: the page open (by id) and the items picked on it. */
export interface DiagramSelection {
  page: string;
  items: string[];
}

/** A selection as it is sent (always the open page, so the others see which page this browser is on; no items when nothing is picked). */
export function selectionJson(page: string | undefined, items: string[]): DiagramSelection | null {
  return page ? { page, items: items.slice(0, 200) } : null;
}

/** Another's selection, read with care (it comes from another browser): null when it is not one. */
export function readSelection(raw: unknown): DiagramSelection | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.page !== 'string' || !Array.isArray(o.items)) return null;
  return { page: o.page, items: o.items.filter((x): x is string => typeof x === 'string').slice(0, 200) };
}

/** What draws one of the others on a page: their picked items, their colour, their name, and whether they watch only. */
export interface PeerBox {
  key: string;
  ids: string[];
  color: string;
  name: string;
  watching: boolean;
}

/** The others (not this browser) who have something picked on the page `page`. */
export function boxesOn(peers: LivePeer[], page: string): PeerBox[] {
  const out: PeerBox[] = [];
  for (const p of peers) {
    if (p.self) continue;
    const s = readSelection(p.selection);
    if (s?.page === page && s.items.length) out.push({ key: p.peerId, ids: s.items, color: p.color, name: p.name, watching: !p.canEdit });
  }
  return out;
}

/** The colours of the others on each page that is not the open one (for a dot on its tab), by page id. */
export function dotsOn(peers: LivePeer[], open: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of peers) {
    if (p.self) continue;
    const s = readSelection(p.selection);
    if (!s || s.page === open) continue;
    out.set(s.page, [...(out.get(s.page) ?? []), p.color]);
  }
  return out;
}

// ---- words typed in place, live -----------------------------------------------------------------------------------------

/** The words typed in place: an item's words (`text`) or a class's, entity's or table's rows (one to a line). */
export interface LabelEdit {
  id: string;
  part: 'text' | 'rows';
  value: string;
  end?: boolean;
}

/** What an item holds in the part being typed in, as one string. */
export const wordsOf = (it: DiagramItem, part: 'text' | 'rows'): string => (part === 'rows' ? (isShape(it) ? (it.rows ?? []).join('\n') : '') : (it.text ?? ''));

/**
 * The words being typed in after another changed the item (`was` before, `now` after), with the caret (`from`, `to`) where
 * it belongs. While typing live every keystroke is in the item at once, so the draft is the item's words as they were
 * and takes the new words whole (the others' characters among them): the next keystroke then makes the item's words the
 * draft with one character more, and the others' are not taken back. A draft that is not the words as they were (typed
 * and not yet in the item) is left as it is, and null is returned. `map` says where an offset of the old words went
 * (-1: nowhere: the end).
 */
export function followWords(e: LabelEdit, was: DiagramItem, now: DiagramItem, caret: { from: number; to: number }, map: (offset: number) => number): { edit: LabelEdit; from: number; to: number } | null {
  if (was === now) return null;
  const before = wordsOf(was, e.part);
  const after = wordsOf(now, e.part);
  if (e.value !== before || after === before) return null;
  const at = (o: number) => {
    const m = e.part === 'text' ? map(o) : o;
    return m < 0 ? after.length : Math.min(after.length, m);
  };
  return { edit: { ...e, value: after, end: undefined }, from: at(caret.from), to: at(caret.to) };
}
