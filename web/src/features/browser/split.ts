// Split view: two pages side by side in the Browser page's page area, or your page beside an agent's. What the Browser page
// remembers for the window's lifetime (it is not saved between starts) and the small rules about it: how much room it needs,
// how the divider's ratio is kept, which side the address bar follows, and what closes it. It stores no page, only tab ids.
import { create } from 'zustand';

/** Each pane is at least this wide (CSS px): a page below it is not usable, and the column beside the page leaves the page this much. */
export const MIN_PANE = 360;
/** The strip between the pages (CSS px). It is its own box, not over a page: a native page covers whatever is over it. */
export const DIVIDER = 6;
/** Under this window width split view is not offered. */
export const MIN_WINDOW = 900;
/** One press of ← or → on the focused divider moves it this much of the width. */
export const RATIO_STEP = 0.02;

export type SplitSide = 'left' | 'right';

/** The page on the right is another of your tabs, or an agent's browser you watch (its key; drawn off screen, shown as pictures). */
export type SplitRight = { tab: string } | { agent: string };

export interface Split {
  left: string;
  right: SplitRight;
  /** The left pane's share of the width (the divider's place), 0.5 at first. */
  ratio: number;
  /** The side you used last: the address bar, find, zoom and the keys follow it. */
  side: SplitSide;
}

/** The room split view has: the page area's width and the window's, both in CSS px (0 while not measured yet: no objection). */
export function splitRoom(areaWidth: number, windowWidth: number): { ok: boolean; why?: string } {
  if (windowWidth > 0 && windowWidth < MIN_WINDOW) return { ok: false, why: 'Split view needs a wider window' };
  if (areaWidth > 0 && areaWidth < 2 * MIN_PANE + DIVIDER) return { ok: false, why: 'Split view needs more room: widen the window' };
  return { ok: true };
}

/** Both pages at their narrowest, with the strip between them. */
export const SPLIT_MIN = 2 * MIN_PANE + DIVIDER;

/**
 * Where the column beside the page goes while split view is on: beside the pages when `room` (the width the pages and the
 * column share) holds both pages and a column of at least `column` px, else over them as a sheet. Not measured yet: beside.
 */
export const columnPlace = (room: number, column: number): 'beside' | 'sheet' => (room > 0 && room - SPLIT_MIN < column ? 'sheet' : 'beside');

/** The ratio kept inside what leaves both panes at least MIN_PANE wide (half and half where the area has no room for that). */
export function clampRatio(ratio: number, areaWidth: number): number {
  const room = areaWidth - DIVIDER;
  if (!(room >= 2 * MIN_PANE)) return 0.5;
  const min = MIN_PANE / room;
  const r = Number.isFinite(ratio) ? ratio : 0.5;
  return Math.min(1 - min, Math.max(min, r));
}

/** The two panes' widths for an area (they add up to the area less the divider, and differ by at most a pixel at 0.5). */
export function paneWidths(areaWidth: number, ratio: number): [number, number] {
  const room = Math.max(0, areaWidth - DIVIDER);
  const left = Math.round(room * clampRatio(ratio, areaWidth));
  return [left, room - left];
}

/** The ratio after the divider was dragged `dx` pixels from where it was at `start`. */
export const dragRatio = (start: number, dx: number, areaWidth: number): number => clampRatio(start + dx / Math.max(1, areaWidth - DIVIDER), areaWidth);

/** The ratio after ← or → on the focused divider. */
export const keyRatio = (ratio: number, dir: -1 | 1, areaWidth: number): number => clampRatio(ratio + dir * RATIO_STEP, areaWidth);

/** A split of your tab and another of your tabs (yours on the left, as in "the tab you are on at the left"). Null when it is the same tab. */
export function openSplit(active: string, other: string, ratio = 0.5): Split | null {
  return active && other && active !== other ? { left: active, right: { tab: other }, ratio, side: 'left' } : null;
}

/** A split of your tab and an agent's browser being watched. */
export const openAgentSplit = (active: string, agent: string, ratio = 0.5): Split | null => (active && agent ? { left: active, right: { agent }, ratio, side: 'left' } : null);

/** The tab ids a split shows (the agent's browser is not one of your tabs). */
export const splitTabs = (s: Split | null): string[] => (s ? [s.left, ...('tab' in s.right ? [s.right.tab] : [])] : []);

/** Which side a tab is on, null when it is in neither (or the right is an agent's). */
export function sideOf(s: Split | null, tab: string): SplitSide | null {
  if (!s) return null;
  if (s.left === tab) return 'left';
  return 'tab' in s.right && s.right.tab === tab ? 'right' : null;
}

/**
 * What a split is after the tabs changed: null (closed) when either of its tabs is gone, the same one otherwise. Closing either
 * tab closes split view and leaves the other at full width.
 */
export function splitAfterTabs(s: Split | null, open: ReadonlySet<string>): Split | null {
  if (!s) return null;
  return splitTabs(s).every((id) => open.has(id)) ? s : null;
}

/**
 * What a split is after the tab in front changed: when it is one of the two, that side is the one the address bar follows; when
 * it is another tab, split view is left (the person went elsewhere). The same split object when nothing changes.
 */
export function splitAfterActive(s: Split | null, active: string | undefined): Split | null {
  if (!s || !active) return s;
  const side = sideOf(s, active);
  if (!side) return null;
  return side === s.side ? s : { ...s, side };
}

interface SplitStore {
  split: Split | null;
  /** The page area's width now (the Browser page measures it): what the divider's ratio is a share of. */
  areaWidth: number;
  /** The width the page area and the column beside it share (the whole window but the rail and the tab column): split view's room. */
  room: number;
  /** The conversation of the agent beside is open as a sheet over the pages (only where there is no room for it beside them). */
  talk: boolean;
  /** A tab is being dragged from the tab column: the drop zones show. */
  dragging: boolean;
}

export const useSplit = create<SplitStore>(() => ({ split: null, areaWidth: 0, room: 0, talk: false, dragging: false }));

export const setSplit = (split: Split | null) => useSplit.setState({ split, talk: false });
export const closeSplit = () => useSplit.setState({ split: null, talk: false });
export const setRatio = (ratio: number) => useSplit.setState((s) => (s.split ? { split: { ...s.split, ratio: clampRatio(ratio, s.areaWidth) } } : s));
