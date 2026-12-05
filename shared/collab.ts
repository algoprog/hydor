// Real-time collaborative editing primitives shared between server and web client:
// text Operational Transformation (OT), structured model patches, presence, and the WebSocket wire protocol.
import type { Patch } from './collab-model.ts';

export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** Sorted, non-overlapping changes against the same base document (CodeMirror 6 convention). */
export type TextChanges = TextChange[];

/** Validates and applies a batch of sorted, non-overlapping text changes atomically. */
export function applyTextChanges(doc: string, changes: TextChanges): string {
  if (changes.length === 0) return doc;
  let out = '';
  let cursor = 0;
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    if (!Number.isInteger(c.from) || !Number.isInteger(c.to) || c.from < 0 || c.to < c.from || c.to > doc.length) {
      throw new Error(`Invalid text change bounds [${c.from}, ${c.to}] for doc of length ${doc.length}`);
    }
    if (c.from < cursor) {
      throw new Error(`Overlapping or unsorted text change at index ${i}: ${c.from} < ${cursor}`);
    }
    if (typeof c.insert !== 'string') {
      throw new Error(`Invalid insert value at index ${i}`);
    }
    if (c.from > cursor) out += doc.slice(cursor, c.from);
    if (c.insert.length > 0) out += c.insert;
    cursor = c.to;
  }
  if (cursor < doc.length) out += doc.slice(cursor);
  return out;
}

type Op =
  | { k: 'r'; n: number }
  | { k: 'd'; n: number }
  | { k: 'i'; s: string };

function toOps(changes: TextChanges): Op[] {
  const ops: Op[] = [];
  let cursor = 0;
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    if (!Number.isInteger(c.from) || !Number.isInteger(c.to) || c.from < 0 || c.to < c.from) {
      throw new Error(`Invalid text change bounds [${c.from}, ${c.to}]`);
    }
    if (c.from < cursor) {
      throw new Error(`Overlapping or unsorted text change at index ${i}: ${c.from} < ${cursor}`);
    }
    if (c.from > cursor) ops.push({ k: 'r', n: c.from - cursor });
    if (c.to > c.from) ops.push({ k: 'd', n: c.to - c.from });
    if (c.insert.length > 0) ops.push({ k: 'i', s: c.insert });
    cursor = c.to;
  }
  return ops;
}

function fromOps(ops: Op[]): TextChanges {
  const out: TextChanges = [];
  let pos = 0;
  let pending: TextChange | null = null;
  const flush = () => {
    if (pending && (pending.to > pending.from || pending.insert.length > 0)) {
      out.push(pending);
    }
    pending = null;
  };
  for (const op of ops) {
    if (op.k === 'r') {
      if (op.n <= 0) continue;
      flush();
      pos += op.n;
    } else if (op.k === 'd') {
      if (op.n <= 0) continue;
      if (pending) pending.to += op.n;
      else pending = { from: pos, to: pos + op.n, insert: '' };
      pos += op.n;
    } else {
      if (op.s.length === 0) continue;
      if (pending) pending.insert += op.s;
      else pending = { from: pos, to: pos, insert: op.s };
    }
  }
  flush();
  return out;
}

/**
 * Transforms `a` so it applies cleanly *after* `b` has been applied to their shared base document.
 *
 * Satisfies TP1 convergence:
 *   `applyTextChanges(applyTextChanges(doc, b), transformTextChanges(a, b, 'right'))`
 *   `=== applyTextChanges(applyTextChanges(doc, a), transformTextChanges(b, a, 'left'))`
 *
 * When both insert at the same offset, `priority: 'left'` keeps `a` before `b` and `priority: 'right'`
 * places `b` before `a`.
 */
export function transformTextChanges(a: TextChanges, b: TextChanges, priority: 'left' | 'right'): TextChanges {
  if (a.length === 0) return [];
  if (b.length === 0) return a.filter((c) => c.to > c.from || c.insert.length > 0).map((c) => ({ ...c }));

  const opsA = toOps(a);
  const opsB = toOps(b);
  const outA: Op[] = [];

  let i = 0;
  let j = 0;
  let remA = 0;
  let remB = 0;

  const peekA = (): Op | null => {
    if (i >= opsA.length) return null;
    const op = opsA[i];
    if (remA === 0 || op.k === 'i') return op;
    return { k: op.k, n: remA } as Op;
  };
  const peekB = (): Op | null => {
    if (j >= opsB.length) return null;
    const op = opsB[j];
    if (remB === 0 || op.k === 'i') return op;
    return { k: op.k, n: remB } as Op;
  };
  const takeA = (n: number) => {
    const op = opsA[i];
    if (op.k === 'i') {
      i++;
      remA = 0;
      return;
    }
    const left = remA === 0 ? op.n : remA;
    if (n >= left) {
      i++;
      remA = 0;
    } else {
      remA = left - n;
    }
  };
  const takeB = (n: number) => {
    const op = opsB[j];
    if (op.k === 'i') {
      j++;
      remB = 0;
      return;
    }
    const left = remB === 0 ? op.n : remB;
    if (n >= left) {
      j++;
      remB = 0;
    } else {
      remB = left - n;
    }
  };

  while (i < opsA.length || j < opsB.length) {
    const opA = peekA();
    const opB = peekB();

    if (opA && opA.k === 'i' && (priority === 'left' || !opB || opB.k !== 'i')) {
      outA.push(opA);
      takeA(0);
      continue;
    }
    if (opB && opB.k === 'i') {
      outA.push({ k: 'r', n: opB.s.length });
      takeB(0);
      continue;
    }

    if (!opA) {
      // Implicit trailing retain on A; B's remaining deletes/retains advance past nothing A changes.
      if (!opB) break;
      if (opB.k === 'r') outA.push({ k: 'r', n: opB.n });
      takeB(opB.n);
      continue;
    }
    if (!opB) {
      // Implicit trailing retain on B; A's remaining deletes/retains emit directly.
      outA.push(opA);
      takeA(opA.k === 'i' ? 0 : opA.n);
      continue;
    }
    if (opA.k === 'i') {
      outA.push(opA);
      takeA(0);
      continue;
    }

    // Both opA and opB are 'r' or 'd'
    const len = Math.min(opA.n, opB.n);
    if (opA.k === 'r' && opB.k === 'r') {
      outA.push({ k: 'r', n: len });
    } else if (opA.k === 'd' && opB.k === 'r') {
      outA.push({ k: 'd', n: len });
    }
    // (opA = 'r', opB = 'd') and (opA = 'd', opB = 'd') emit nothing into outA.
    takeA(len);
    takeB(len);
  }

  return fromOps(outA);
}

/** Maps a character offset through a batch of sorted, non-overlapping text changes (CodeMirror 6 `mapPos` semantics). */
export function mapPosition(pos: number, changes: TextChanges, assoc: -1 | 1 = 1): number {
  let posA = 0;
  let posB = 0;
  for (const c of changes) {
    if (c.from > posA) {
      const gap = c.from - posA;
      if (posA + gap > pos) return posB + (pos - posA);
      posB += gap;
      posA = c.from;
    }
    const len = c.to - c.from;
    const ins = c.insert.length;
    const endA = posA + len;
    if (endA > pos || (endA === pos && assoc < 0 && len === 0)) {
      return pos === posA || assoc < 0 ? posB : posB + ins;
    }
    posB += ins;
    posA = endA;
  }
  return posB + (pos - posA);
}

/** Fast minimal common-prefix / common-suffix splice diff from `before` to `after`. */
export function diffToTextChanges(before: string, after: string): TextChanges {
  if (before === after) return [];
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (end < max - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) {
    end++;
  }
  return [{ from: start, to: before.length - end, insert: after.slice(start, after.length - end) }];
}

// ---- Structured Model Patches --------------------------------------------------------------------------------------

export type ModelOp =
  | { kind: 'sheet-cell'; sheetId: string; ref: string; value: unknown }
  | { kind: 'doc-block'; blockId: string; block: unknown }
  | { kind: 'doc-replace'; model: unknown }
  | { kind: 'slide-patch'; slideId: string; slide: unknown }
  | { kind: 'diagram-patch'; model: unknown }
  | { kind: 'model-replace'; model: unknown };

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Safely applies a structured model operation without mutating the input model in place. */
export function applyModelOp(model: unknown, op: ModelOp): unknown {
  switch (op.kind) {
    case 'model-replace':
    case 'doc-replace':
      return op.model;

    case 'diagram-patch': {
      if (isPlainObject(op.model) && 'pages' in op.model) return op.model;
      if (isPlainObject(model) && isPlainObject(op.model)) return { ...model, ...op.model };
      return op.model;
    }

    case 'sheet-cell': {
      const base = isPlainObject(model) ? model : { v: 1, sheets: [] };
      const rawSheets = Array.isArray(base.sheets) ? base.sheets : [];
      let matched = false;
      const sheets = rawSheets.map((s) => {
        if (!isPlainObject(s)) return s;
        if (s.id !== op.sheetId && s.name !== op.sheetId) return s;
        matched = true;
        const cells = isPlainObject(s.cells) ? { ...s.cells } : {};
        if (op.value === null || op.value === undefined) {
          delete cells[op.ref];
        } else if (isPlainObject(op.value)) {
          cells[op.ref] = op.value;
        } else if (typeof op.value === 'string' && op.value.startsWith('=') && op.value.length > 1) {
          cells[op.ref] = { f: op.value.slice(1) };
        } else {
          cells[op.ref] = { v: op.value };
        }
        return { ...s, cells };
      });
      if (!matched && op.value !== null && op.value !== undefined) {
        const cell = isPlainObject(op.value)
          ? op.value
          : typeof op.value === 'string' && op.value.startsWith('=') && op.value.length > 1
            ? { f: op.value.slice(1) }
            : { v: op.value };
        sheets.push({ id: op.sheetId, name: op.sheetId, cells: { [op.ref]: cell } });
      }
      return { ...base, sheets };
    }

    case 'doc-block': {
      const base = isPlainObject(model) ? model : { v: 1, blocks: [] };
      const rawBlocks = Array.isArray(base.blocks) ? base.blocks : [];
      if (op.block === null || op.block === undefined) {
        return { ...base, blocks: rawBlocks.filter((b) => !(isPlainObject(b) && b.id === op.blockId)) };
      }
      const nextBlock = isPlainObject(op.block) ? { ...op.block, id: op.block.id ?? op.blockId } : op.block;
      let found = false;
      const blocks = rawBlocks.map((b) => {
        if (isPlainObject(b) && b.id === op.blockId) {
          found = true;
          return nextBlock;
        }
        return b;
      });
      if (!found) blocks.push(nextBlock);
      return { ...base, blocks };
    }

    case 'slide-patch': {
      const base = isPlainObject(model) ? model : { v: 1, slides: [] };
      const rawSlides = Array.isArray(base.slides) ? base.slides : [];
      if (op.slide === null || op.slide === undefined) {
        return { ...base, slides: rawSlides.filter((s) => !(isPlainObject(s) && s.id === op.slideId)) };
      }
      let found = false;
      const slides = rawSlides.map((s) => {
        if (isPlainObject(s) && s.id === op.slideId) {
          found = true;
          return isPlainObject(op.slide) ? { ...s, ...op.slide, id: op.slideId } : op.slide;
        }
        return s;
      });
      if (!found) {
        slides.push(isPlainObject(op.slide) ? { ...op.slide, id: op.slideId } : op.slide);
      }
      return { ...base, slides };
    }
  }
}

// ---- Presence & Wire Protocol --------------------------------------------------------------------------------------

export interface CollabCursor {
  from: number;
  to: number;
  file?: string;
  blockId?: string;
  sheetId?: string;
  cell?: string;
  slideIdx?: number;
  x?: number;
  y?: number;
}

export interface CollabPeer {
  peerId: string;
  userId?: string;
  name: string;
  color: string;
  role: 'view' | 'comment' | 'edit';
  /** May change it now (role edit, and the page not locked). */
  canEdit?: boolean;
  /** May comment on it now (role comment or edit, and the page not locked): the room takes only comments from role comment. */
  canComment?: boolean;
  cursor?: CollabCursor;
  /** Where they are in a structured editor (its own JSON, at most 2 KB). */
  selection?: unknown;
  activeAt: number;
}

/** How a room's changes stand: kept (saved), being kept (saving), not kept (error: tried again), or not to be changed (readonly: the page is locked). */
export type CollabSaveState = 'saved' | 'saving' | 'error' | 'readonly';

/** The most a peer's selection may take, as JSON. */
export const SELECTION_MAX = 2048;

export type CollabRoomKind = 'file' | 'page' | 'tex';

export type CollabClientMsg =
  | { t: 'edit'; baseRev: number; clientId: string; seq: number; changes: TextChanges }
  /** A structured model's change (shared/collab-model.ts), made on revision `baseRev`. */
  | { t: 'model-patch'; baseRev: number; clientId: string; seq: number; patch: Patch }
  /** The old whole-model op: taken as the patch from the room's model to what it makes. */
  | { t: 'model-op'; baseRev: number; clientId: string; seq: number; op: ModelOp }
  | { t: 'presence'; cursor?: CollabCursor; selection?: unknown }
  /** Keep the page now (Save): the room saves at once, and the next changes start a new version. */
  | { t: 'save'; req: number }
  | { t: 'resync'; clientId?: string };

export type CollabServerMsg =
  | {
      t: 'init';
      room: string;
      kind: CollabRoomKind;
      rev: number;
      text?: string;
      model?: unknown;
      role: 'view' | 'comment' | 'edit';
      self: CollabPeer;
      peers: CollabPeer[];
      /** The last batch of this client's (by its clientId) the room took; with `epoch`, which server it was. */
      lastSeq?: number;
      epoch?: string;
      save?: CollabSaveState;
    }
  | { t: 'ack'; seq: number; rev: number }
  | { t: 'update'; rev: number; clientId: string; peerId: string; changes: TextChanges }
  | { t: 'model-patched'; rev: number; clientId: string; seq: number; peerId: string; patch: Patch }
  | { t: 'model-update'; rev: number; clientId: string; peerId: string; op: ModelOp }
  | { t: 'peers'; peers: CollabPeer[] }
  /** One peer's presence (or canEdit) changed. */
  | { t: 'peer'; peer: CollabPeer }
  | { t: 'resync'; rev: number; text?: string; model?: unknown; lastSeq?: number; epoch?: string }
  | { t: 'save-state'; state: CollabSaveState; rev: number }
  | { t: 'saved'; req: number; ok: boolean; error?: string }
  /** The room's model at `rev` hashes so (modelHash): a browser whose copy differs asks for a resync. */
  | { t: 'model-check'; rev: number; hash: string }
  /** A file room's file was written (its editor's Save): its words, by the hash (textHash) of their lines ending in \n, whether
   * they were written ending in \r\n (crlf), and the file's new mtime. */
  | { t: 'file-saved'; rev: number; hash: string; crlf?: boolean; mtime?: number; by?: string }
  | { t: 'error'; error: string };

/** A short hash of a text (FNV-1a, and its length): a file's words as saved, compared with an editor's. */
export function textHash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + ':' + s.length.toString(36);
}

/** 8 accessible, high-contrast cursor & avatar colors tuned for both dark and light themes. */
export const PEER_COLORS: readonly string[] = [
  '#2563eb',
  '#c2410c',
  '#059669',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#dc2626',
  '#4f46e5',
];

export function peerColor(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return PEER_COLORS[(h >>> 0) % PEER_COLORS.length];
}
