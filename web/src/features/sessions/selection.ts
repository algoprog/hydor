// Picking several sessions in the sidebar's list to apply one action to all of them (SelectionBar.tsx): which are
// picked, the one a range starts from, and the order the rows show now. The helpers are pure, to be tested
// (selection-test.ts); the store and the order are what the list and the bar share.
import { create } from 'zustand';

export interface Selection {
  /** The picked sessions' keys, in the order they were picked. */
  keys: string[];
  /** Where a range starts: the row last picked by itself (a click on its box, Ctrl/⌘+click), or the one that began a range. */
  anchor: string | null;
}

export const EMPTY: Selection = { keys: [], anchor: null };

/** The keys with one added, or taken out when there. */
export function toggleKey(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
}

/**
 * The keys from `from` to `to`, both in, in the order the rows show (top to bottom, whichever of the two is first).
 * A start that is not among the rows gives `to` alone, and so does a `to` that is not.
 */
export function rangeKeys(order: readonly string[], from: string | null | undefined, to: string): string[] {
  const a = from ? order.indexOf(from) : -1;
  const b = order.indexOf(to);
  if (a < 0 || b < 0) return [to];
  return order.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** The picked keys with a range added: those already picked keep their places, the new ones follow. */
export function addRange(keys: readonly string[], range: readonly string[]): string[] {
  const have = new Set(keys);
  return [...keys, ...range.filter((k) => !have.has(k))];
}

/** Each key once, the first of each kept. */
export const unique = (keys: readonly string[]): string[] => [...new Set(keys)];

/** The picked keys that still count: sessions that left the list (deleted, archived) drop out. */
export function pruneKeys(keys: readonly string[], alive: (key: string) => boolean): string[] {
  return keys.filter(alive);
}

/** How a row was clicked: with Ctrl or ⌘ (toggle), Shift (range), both (add a range), or neither. */
export type RowClick = 'plain' | 'toggle' | 'range' | 'addRange';

export const clickKind = (e: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }): RowClick => {
  const mod = !!(e.ctrlKey || e.metaKey);
  return mod && e.shiftKey ? 'addRange' : mod ? 'toggle' : e.shiftKey ? 'range' : 'plain';
};

/**
 * What a click on a row does to the selection, and whether it then opens the session. `order`: the rows showing, top
 * to bottom; `open`: the session open now (where a range with no anchor starts, when it is listed); `touchTap`: on a
 * touch screen a tap picks rows instead of opening them while any is picked.
 */
export function clickRow(sel: Selection, key: string, how: RowClick, order: readonly string[], open?: string | null, touchTap = false): { sel: Selection; open: boolean } {
  if (how === 'toggle' || (how === 'plain' && touchTap && sel.keys.length)) return { sel: { keys: toggleKey(sel.keys, key), anchor: key }, open: false };
  if (how === 'plain') return { sel: sel.keys.length ? EMPTY : sel, open: true };
  // A range: from the anchor, else the open session when it is among the rows, else the row alone.
  const start = sel.anchor && order.includes(sel.anchor) ? sel.anchor : open && order.includes(open) ? open : key;
  const range = rangeKeys(order, start, key);
  return { sel: { keys: how === 'addRange' ? addRange(sel.keys, range) : range, anchor: start }, open: false };
}

// ---- what the list and the bar share --------------------------------------------------------------------------

export const useSelection = create<Selection>(() => EMPTY);

export const selectedKeys = (): string[] => useSelection.getState().keys;
export const clearSelection = () => {
  if (useSelection.getState().keys.length) useSelection.setState(EMPTY);
};
export const setSelection = (keys: string[], anchor: string | null = null) => useSelection.setState({ keys: unique(keys), anchor });
/** Picks one more session (a row's menu on a touch screen), and makes it the anchor. */
export const selectRow = (key: string) => useSelection.setState((s) => ({ keys: s.keys.includes(key) ? s.keys : [...s.keys, key], anchor: key }));
/** A row's box: this row alone is picked or let go. */
export const toggleRow = (key: string) => useSelection.setState((s) => ({ keys: toggleKey(s.keys, key), anchor: key }));

/** The rows the list shows now, top to bottom, each session once, and the session open: set by the list, read when a range is picked. */
let rows: { order: string[]; open: string | null } = { order: [], open: null };
export const setRows = (order: string[], open: string | null) => {
  if (open === rows.open && order.length === rows.order.length && order.every((k, i) => k === rows.order[i])) return;
  rows = { order, open };
};
export const getRows = () => rows;

/**
 * A click on a row (or Enter on it): picks, ranges or clears as `clickRow` says. True when the row was only picked, and the
 * session is not to be opened.
 */
export function rowClicked(key: string, e: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }, touchTap = false): boolean {
  const sel = useSelection.getState();
  const r = clickRow({ keys: sel.keys, anchor: sel.anchor }, key, clickKind(e), rows.order, rows.open, touchTap);
  if (r.sel !== sel && (r.sel.keys !== sel.keys || r.sel.anchor !== sel.anchor)) useSelection.setState(r.sel);
  return !r.open;
}
