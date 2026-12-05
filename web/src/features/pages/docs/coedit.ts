// What editing a document live with others needs that has nothing to do with the page: where words are in the model's
// own paths (live-channel.ts), a place mapped through a change somebody else made (and moved to the nearest block that is
// left when its own went), the selection as the others are told it, and the undo history kept in step with what others
// did (their changes are put on every older version lazily: nothing is made until Undo or Redo goes back to one, so a
// change from another costs nothing per step of history, and undo never takes back what they wrote).
import type { Doc } from '@shared/docs';
import type { LivePath, RemoteInfo } from '../../../lib/live-channel';
import * as ops from './ops';
import type { Pos } from './ops';

/** A change of another, as the channel hands it over: the model it is made on in, the model out. */
export type Patch = (m: Doc) => Doc;

/** Where a place's words are in the model: a paragraph's or an item's runs, or a table cell's. */
export function runsPath(p: { b: string; c?: [number, number]; o?: number }): LivePath {
  return p.c ? ['blocks', { id: p.b }, 'rows', p.c[0], p.c[1], 'runs'] : ['blocks', { id: p.b }, 'runs'];
}

/** A block's place for words when its own went: the end of the nearest block before it that is left, else the start of the next. */
export function nearestLeft(old: Doc, next: Doc, id: string): Pos {
  const i = ops.indexOf(old, id);
  for (let k = 1; k < old.blocks.length; k++) {
    for (const side of [-1, 1]) {
      const b = old.blocks[i + side * k];
      const j = b ? ops.indexOf(next, b.id) : -1;
      if (j < 0) continue;
      const p = ops.nearPos(next, j, side < 0);
      if (ops.boxRuns(next, p.b, p.c)) return p;
    }
  }
  return ops.firstPos(next);
}

/** A place in the document before a change of another's, as it is in the document after it. */
export function mapPos(p: Pos, old: Doc, next: Doc, info: Pick<RemoteInfo, 'mapOffset' | 'mapPath'>): Pos {
  if (!ops.blockOf(next, p.b)) return nearestLeft(old, next, p.b);
  // A caret is (mapPath, mapOffset): a table cell's row and column move with the rows and cells put in or taken out before it.
  let c = p.c;
  if (c) {
    const to = info.mapPath(runsPath(p));
    const r = to && to[3];
    const k = to && to[4];
    if (typeof r !== 'number' || typeof k !== 'number') return ops.nearPos(next, ops.indexOf(next, p.b));
    c = [r, k];
  }
  const o = info.mapOffset(runsPath(p), p.o);
  const at: Pos = c ? { ...p, c } : p;
  const runs = ops.boxRuns(next, at.b, at.c);
  // Its block is there but not those words (a cell that went, a paragraph made a picture): the block's own start.
  if (!runs) return ops.nearPos(next, ops.indexOf(next, p.b));
  return { ...at, o: o < 0 ? 0 : Math.min(o, ops.lenOf(runs)) };
}

/** What others are told of where this browser is: a place and, for a stretch of words, where it ends. */
export interface SelJson {
  block: string;
  offset: number;
  /** In a table: the cell (row, column) of the place, and of the end of the stretch. */
  cell?: [number, number];
  focusBlock?: string;
  focusOffset?: number;
  focusCell?: [number, number];
  /** A picture, a line or another block of its own picked, rather than words. */
  picked?: boolean;
}

/** The selection as it is told to others (null: nothing). */
export function selectionJson(sel: { a: Pos; f: Pos } | null, picked?: string | null): SelJson | null {
  if (picked) return { block: picked, offset: 0, picked: true };
  if (!sel) return null;
  const j: SelJson = { block: sel.a.b, offset: sel.a.o, ...(sel.a.c ? { cell: sel.a.c } : {}) };
  if (!ops.samePos(sel.a, sel.f)) {
    j.focusBlock = sel.f.b;
    j.focusOffset = sel.f.o;
    if (sel.f.c) j.focusCell = sel.f.c;
  }
  return j;
}

const cellOk = (c: unknown): c is [number, number] => Array.isArray(c) && c.length === 2 && c.every((n) => Number.isInteger(n) && n >= 0);

/** What another's editor told (anything, from the network) as a selection: the anchor and the focus, or null when it is none. */
export function parseSelection(x: unknown): { a: Pos; f: Pos; picked: boolean } | null {
  if (!x || typeof x !== 'object') return null;
  const j = x as Record<string, unknown>;
  if (typeof j.block !== 'string' || typeof j.offset !== 'number' || !Number.isFinite(j.offset)) return null;
  const a: Pos = { b: j.block, o: Math.max(0, Math.floor(j.offset)), ...(cellOk(j.cell) ? { c: j.cell } : {}) };
  const hasF = typeof j.focusBlock === 'string' && typeof j.focusOffset === 'number' && Number.isFinite(j.focusOffset);
  const f: Pos = hasF ? { b: j.focusBlock as string, o: Math.max(0, Math.floor(j.focusOffset as number)), ...(cellOk(j.focusCell) ? { c: j.focusCell } : {}) } : a;
  return { a, f, picked: j.picked === true };
}

/** Another's selection (their editor's JSON) through a change, so it stays where their words are until their editor says otherwise. */
export function mapSelection(x: unknown, old: Doc, next: Doc, info: Pick<RemoteInfo, 'mapOffset' | 'mapPath'>): unknown {
  const s = parseSelection(x);
  if (!s || s.picked) return x;
  return selectionJson({ a: mapPos(s.a, old, next, info), f: mapPos(s.f, old, next, info) });
}

/** A place that is there in this document: clamped to its words, or, its block gone, the start of the nearest one. */
export function placeIn(doc: Doc, p: Pos): Pos | null {
  if (!ops.blockOf(doc, p.b)) return null;
  const runs = ops.boxRuns(doc, p.b, p.c);
  return runs ? { ...p, o: Math.min(p.o, ops.lenOf(runs)) } : null;
}

// ---- the undo history ----------------------------------------------------------------------------------------------

/** A step of the history: a version of the document, and the changes of others made since it, still to be put on it. */
export interface Step {
  doc: Doc;
  later?: Patch[];
}

/** Most changes of others kept lazily on a step: past that, they are put on it (so a long session holds no long lists). */
export const LATER_MAX = 40;

/** The step with a change of another's to go on its document. */
export function patched<S extends Step>(s: S, p: Patch): S {
  const later = [...(s.later ?? []), p];
  if (later.length <= LATER_MAX) return { ...s, later };
  return { ...s, doc: settle({ ...s, later }), later: undefined };
}

/** A step's document with every change of others on it. */
export function settle(s: Step): Doc {
  return (s.later ?? []).reduce((d, p) => ops.fixDoc(p(d)), s.doc);
}
