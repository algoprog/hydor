// Docs shows less than its model holds: words suggested to be taken out, footnote marks, citations, references and equations
// have characters in a paragraph's runs (an id, LaTeX) that no one sees. Word suggestions read and write the words as the page
// shows them (the box's visible text), so these map a place in the visible text to a place in the model and back. No DOM here.
import type { Run } from '@shared/docs';

/** Whether a run's characters show on the page as words (not words suggested to be taken out, nor the marks of a footnote, a citation, a reference or an equation). */
export const shows = (r: Run) => !r.del && !r.fn && !r.cite && !r.xref && !r.math;

/** The words of a box as the page shows them. */
export const visible = (runs: Run[]) => runs.map((r) => (shows(r) ? r.t : '')).join('');

/**
 * The model offset of the visible offset `v`: `start` is where a stretch begins (past what does not show that stands there),
 * `end` where it ends (right after its last visible character).
 */
export function modelAt(runs: Run[], v: number, side: 'start' | 'end'): number {
  let m = 0;
  let c = 0;
  for (const r of runs) {
    const n = r.t.length;
    if (shows(r)) {
      if (side === 'start' ? v < c + n : v <= c + n) return m + (v - c);
      c += n;
    }
    m += n;
  }
  return m;
}

/** The visible offset of the model offset `m`: how many characters of the words show before it. */
export function visibleAt(runs: Run[], m: number): number {
  let at = 0;
  let c = 0;
  for (const r of runs) {
    const n = r.t.length;
    if (shows(r)) c += Math.max(0, Math.min(n, m - at));
    at += n;
    if (at >= m) break;
  }
  return c;
}

/** Whether something that does not show stands in the model stretch from `from` to `to` (replacing the stretch would take it away). */
export function hiddenIn(runs: Run[], from: number, to: number): boolean {
  let at = 0;
  for (const r of runs) {
    const n = r.t.length;
    if (!shows(r) && at < to && at + n > from) return true;
    at += n;
  }
  return false;
}
