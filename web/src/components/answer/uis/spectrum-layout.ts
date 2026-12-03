// Where the labels of a spectrum go (compare-spectrum.tsx): each thing's name under its dot on the line, in rows (lanes) so
// that no two names touch. Pure arithmetic on pixels: the caller measures or estimates the text and passes the widths.

export interface Placed {
  /** The label's left edge, in pixels from the line's start. */
  left: number;
  /** The row it is in, from 0 (nearest the line). */
  lane: number;
}

/**
 * Labels for dots at `pos` (pixels along a line `width` wide) with boxes `w` wide. Each label stays under its dot (the dot is
 * within its box, `hold` pixels from its edge at least), inside the line, and in the first row where it clears the labels
 * already there by `gap`. Placed left to right, so the nearest to the start get the nearest row.
 */
export function placeLabels(pos: number[], w: number[], width: number, gap = 6, hold = 6): Placed[] {
  const out: Placed[] = pos.map(() => ({ left: 0, lane: 0 }));
  const ends: number[] = [];
  const order = pos.map((_, i) => i).sort((a, b) => pos[a] - pos[b] || a - b);
  for (const i of order) {
    const bw = Math.min(w[i], Math.max(width, 1));
    const maxLeft = Math.max(0, Math.min(width - bw, pos[i] - hold));
    const minLeft = Math.min(maxLeft, Math.max(0, pos[i] - bw + hold));
    const want = Math.min(maxLeft, Math.max(minLeft, pos[i] - bw / 2));
    let lane = 0;
    for (;; lane++) {
      const left = Math.max(want, (ends[lane] ?? -Infinity) + gap);
      if (left <= maxLeft + 1e-9 || ends[lane] === undefined) {
        const at = Math.min(left, Math.max(maxLeft, want));
        out[i] = { left: at, lane };
        ends[lane] = at + bw;
        break;
      }
    }
  }
  return out;
}

/** A value's place along a line from 0 to 1, between the ends `min` and `max` (kept on the line). */
export const along = (v: number, min: number, max: number): number => (max === min ? 0.5 : Math.min(1, Math.max(0, (v - min) / (max - min))));
