// What editing a spreadsheet live with others needs that has nothing to do with the page (web/src/lib/live-channel.ts):
// the undo history kept in step with what others did (their changes are put on an older step lazily, when Undo or Redo
// goes back to it: a change from another costs nothing per step of history, and Undo never takes back what they wrote),
// the sheet that stays open when sheets come and go, and the selection as the others are told it and as theirs is drawn.
import { parseRange, refName, type Rect, type Workbook } from '@shared/sheets';
import type { LivePeer } from '../../../lib/live-channel';
import { metaOf, type Meta, type Patch } from './ops';

/** A change of another, as the channel hands it over: the model it is made on in, the model out. */
export type Apply = (m: Workbook) => Workbook;

/** The changes of others still to put on older steps of the history, each with its number (`gen` counts them from the start). */
export interface Remotes {
  /** How many came in all: a step made now has this as its `gen`. */
  gen: number;
  /** Those a step of the history may still miss (numbers `gen - list.length` on). */
  list: Apply[];
}
export const noRemotes = (): Remotes => ({ gen: 0, list: [] });

/** A change of another comes in: kept for the steps made before it; those no step needs any longer are let go. */
export function addRemote(r: Remotes, apply: Apply, steps: Patch[]): void {
  r.list.push(apply);
  r.gen++;
  // The oldest step that has not seen them all: older changes are of no use to any of them.
  let oldest = r.gen;
  for (const p of steps) if (p.k !== 'cells' && (p.gen ?? 0) < oldest) oldest = p.gen ?? 0;
  const drop = Math.min(r.list.length, Math.max(0, oldest - (r.gen - r.list.length)));
  if (drop > 0) r.list.splice(0, drop);
}

/** A sheet's other parts with a change of another made on them (on a workbook of that one sheet); null when its sheet is gone. */
function metaWith(apply: Apply, sheet: string, meta: Meta): Meta | null {
  const stub: Workbook = { v: 1, sheets: [{ id: sheet, name: '', cells: {}, ...structuredClone(meta) }] };
  const got = apply(stub).sheets.find((s) => s.id === sheet);
  return got ? metaOf(got) : null;
}

/** A step of the history with the changes of others made on what it holds (null: the sheet it was on is gone). Cell steps hold only cells, and are as they were (on a sheet that is gone they change nothing). */
function catchUp(p: Patch, apply: Apply): Patch | null {
  if (p.k === 'cells') return p;
  if (p.k === 'meta') {
    const before = metaWith(apply, p.sheet, p.before);
    const after = metaWith(apply, p.sheet, p.after);
    return before && after ? { ...p, before, after } : null;
  }
  if (p.k === 'book') return { ...p, before: apply(structuredClone(p.before)), after: apply(structuredClone(p.after)) };
  const list = p.list.flatMap((q) => catchUp(q, apply) ?? []);
  return list.length ? { ...p, list } : null;
}

/**
 * The step brought up to date with the changes of others made since it was (or last came up to date): null when nothing of
 * it is left to go back to (its sheet was removed).
 */
export function bringUp(p: Patch, r: Remotes): Patch | null {
  const from = p.gen ?? 0;
  // A cell step holds only cells, as it does for ever: nothing of others' is to be put on it.
  if (from >= r.gen || p.k === 'cells') return p;
  // What a step missed that is no longer kept (cannot happen while addRemote keeps them): it goes as it is.
  const first = r.gen - r.list.length;
  let cur: Patch | null = p;
  for (let i = Math.max(from, first); i < r.gen && cur; i++) cur = catchUp(cur, r.list[i - first]);
  return cur ? { ...cur, gen: r.gen } : null;
}

// ---- the open sheet -----------------------------------------------------------------------------------------------

/** Where the sheet open is after sheets came, went or moved: the same sheet; or, when it was removed, the nearest one (same place, else the last). */
export function activeAfter(prevIds: string[], active: number, nextIds: string[]): number {
  const id = prevIds[active];
  const i = id === undefined ? -1 : nextIds.indexOf(id);
  if (i >= 0) return i;
  return Math.max(0, Math.min(active, nextIds.length - 1));
}

/** The sheets of a workbook as the calculator knows them (ids and names, in order): it starts again when this changes. */
export const sheetKeys = (b: Workbook): string => b.sheets.map((s) => `${s.id}\u0000${s.name}`).join('\u0001');

// ---- where people are ---------------------------------------------------------------------------------------------

/** What a browser tells the others of where it is: its sheet (by id), the range picked ("B2:D5") and the active cell ("B2"). */
export interface SheetSelection {
  sheet: string;
  range: string;
  cell: string;
}

/** A selection as it is sent. */
export function selectionJson(sheet: string, x: Rect, r: number, c: number): SheetSelection {
  const a = refName(x.r1, x.c1);
  const b = refName(x.r2, x.c2);
  return { sheet, range: a === b ? a : `${a}:${b}`, cell: refName(r, c) };
}

/** Another's selection, read with care (it comes from another browser): null when it is not one. */
export function readSelection(raw: unknown): { sheet: string; x: Rect; cell: { r: number; c: number } } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.sheet !== 'string' || typeof o.range !== 'string') return null;
  const x = parseRange(o.range);
  if (!x) return null;
  const cell = typeof o.cell === 'string' ? parseRange(o.cell) : null;
  return { sheet: o.sheet, x, cell: cell ? { r: cell.r1, c: cell.c1 } : { r: x.r1, c: x.c1 } };
}

/** What draws one of the others on a sheet: their range, their colour, their name, and whether they watch only. */
export interface PeerBox {
  key: string;
  x: Rect;
  color: string;
  name: string;
  watching: boolean;
}

/** The others (not this browser) whose selection is on the sheet `sheet`. */
export function boxesOn(peers: LivePeer[], sheet: string): PeerBox[] {
  const out: PeerBox[] = [];
  for (const p of peers) {
    if (p.self) continue;
    const s = readSelection(p.selection);
    if (s?.sheet === sheet) out.push({ key: p.peerId, x: s.x, color: p.color, name: p.name, watching: !p.canEdit });
  }
  return out;
}

/** The colours of the others on each sheet that is not the open one (for a dot on its tab), by sheet id. */
export function dotsOn(peers: LivePeer[], open: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of peers) {
    if (p.self) continue;
    const s = readSelection(p.selection);
    if (!s || s.sheet === open) continue;
    out.set(s.sheet, [...(out.get(s.sheet) ?? []), p.color]);
  }
  return out;
}
