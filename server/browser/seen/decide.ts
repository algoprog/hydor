// The decision behind the chip: of the matches found for a page, which count, and which one chip shows. Pure: it takes matches
// (their cosine and stand-out already worked out) and thresholds, so the same rule runs in the app, in the tests with made-up
// vectors and in the labelling script that chooses the thresholds.
//
// A match counts when its cosine is at least its source's T and its stand-out, over the bulk of that source, is at least its Z.
// A source of fewer than FEW items has no bulk worth measuring against: its floor alone decides, as memory's notes do. The
// chip shows the source that stands out most (at most one chip a page), and the column lists every source that passed.
import type { Match } from '../local-match.ts';
import { SEEN_SOURCES, type SeenLevel, type SeenSource, type TabSeen } from '../../../shared/seen.ts';
import { thresholdFor, type Threshold } from './thresholds.ts';

/** A source with fewer items than this is judged by its floor alone. */
export const FEW = 12;
/** The most matches the column lists for a source. */
export const PER_SOURCE = 5;

export interface Verdict {
  /** The matches that passed, strongest first, at most PER_SOURCE a source. */
  shown: Match[];
  /** The chip, when any source passed. */
  chip: TabSeen | null;
}

export type Bars = (source: SeenSource) => Threshold;

/** The bars of the setting's level, and the steps each source's dismissals earned (`tuned`). */
export const barsFor = (level: SeenLevel = 'default', tuned: Partial<Record<SeenSource, number>> = {}): Bars => (source) => thresholdFor(source, level, tuned[source] ?? 0);

/** Whether a match passes its source's bar. A match found by words alone has no cosine and never passes. */
export function passes(m: Match, t: Threshold): boolean {
  if (t.off || m.cosine === undefined || m.cosine < t.T) return false;
  if (m.n !== undefined && m.n < FEW) return true;
  return m.stand !== null && m.stand >= t.Z;
}

/** How much a match stands out, to choose the source the chip names: its stand-out; a small source (no bulk) by its cosine over the bar. */
export const strength = (m: Match, t: Threshold): number => m.stand ?? (m.cosine! - t.T) * 40;

const isSavedPage = (m: Match) => m.source === 'docs' && !!m.url;

export function decide(matches: readonly Match[], bars: Bars = barsFor()): Verdict {
  const bySource = new Map<SeenSource, Match[]>();
  for (const m of matches) {
    const s = m.source as SeenSource;
    if (!SEEN_SOURCES.includes(s) || !passes(m, bars(s))) continue;
    bySource.set(s, [...(bySource.get(s) ?? []), m]);
  }
  let best: { source: SeenSource; power: number } | null = null;
  const shown: Match[] = [];
  for (const source of SEEN_SOURCES) {
    const list = bySource.get(source);
    if (!list?.length) continue;
    const t = bars(source);
    list.sort((a, b) => strength(b, t) - strength(a, t));
    bySource.set(source, list.slice(0, PER_SOURCE));
    shown.push(...bySource.get(source)!);
    const power = strength(list[0], t);
    if (!best || power > best.power) best = { source, power };
  }
  if (!best) return { shown: [], chip: null };
  const mine = bySource.get(best.source)!;
  const also = [...bySource.keys()].filter((s) => s !== best!.source);
  return {
    shown,
    chip: { count: mine.length, source: best.source, // A place is named only when every match is from it: "2 notes · Project X" must not hide a note from elsewhere.
    place: mine.every((m) => m.place === mine[0].place) ? mine[0].place : '', ...(mine.every(isSavedPage) ? { saved: true as const } : {}), ...(also.length ? { also } : {}) },
  };
}
