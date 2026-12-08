// Mark up: the shapes of the marks on the page, as numbers (the layer draws them as SVG, the picture draws them on a canvas): an arrow's
// head, a free line made lighter, a rectangle from two corners, and where a mark's note sits. Marks are in the page's own pixels.
import { boundsOf, markAnchor, type Mark, type MarkPoint, type MarkRect } from '@shared/markup';

/** The colour of the marks: strong on a dark page and on a light one, with a white edge under it. */
export const MARK_COLOR = '#ff4d6d';
export const MARK_EDGE = '#ffffff';
/** The badge with a mark's number. */
export const BADGE_R = 11;

/** The rectangle between two corners, whichever way they were dragged. */
export function rectBetween(a: MarkPoint, b: MarkPoint): MarkRect {
  return { x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), w: Math.round(Math.abs(a.x - b.x)), h: Math.round(Math.abs(a.y - b.y)) };
}

/** The three corners of an arrow's head, at its end: `size` long, along the line from `from` to `to`. */
export function arrowHead(from: MarkPoint, to: MarkPoint, size = 16): [MarkPoint, MarkPoint, MarkPoint] {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const spread = Math.PI / 7;
  return [to, { x: to.x - size * Math.cos(a - spread), y: to.y - size * Math.sin(a - spread) }, { x: to.x - size * Math.cos(a + spread), y: to.y - size * Math.sin(a + spread) }];
}

const dist = (a: MarkPoint, b: MarkPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** How far a point is from the line through `a` and `b` (a segment). */
function offLine(p: MarkPoint, a: MarkPoint, b: MarkPoint): number {
  const l = dist(a, b);
  if (!l) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l)));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

/** A line with fewer points that stays within `eps` pixels of it (Ramer–Douglas–Peucker). */
export function simplify(points: MarkPoint[], eps = 1.5): MarkPoint[] {
  if (points.length < 3) return points.slice();
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    let far = -1;
    let at = 0;
    for (let k = i + 1; k < j; k++) {
      const d = offLine(points[k], points[i], points[j]);
      if (d > far) (far = d), (at = k);
    }
    if (far > eps) {
      keep[at] = true;
      stack.push([i, at], [at, j]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Where a pointer is on the page: its place on the layer, in the page's pixels (the layer may show the page smaller or larger). */
export function toPage(client: MarkPoint, box: { left: number; top: number; width: number; height: number }, page: { w: number; h: number }): MarkPoint {
  const kx = box.width ? page.w / box.width : 1;
  const ky = box.height ? page.h / box.height : 1;
  return { x: Math.max(0, Math.min(page.w, Math.round((client.x - box.left) * kx))), y: Math.max(0, Math.min(page.h, Math.round((client.y - box.top) * ky))) };
}

/** A box or a line is worth keeping once it is a few pixels long. */
export const MIN_SIDE = 6;

/** Where the note chip of a mark goes: above its number when there is room, else below; kept inside the page. */
export function notePlace(m: Mark, page: { w: number; h: number }, width: number, height = 26): MarkPoint {
  const a = markAnchor(m);
  const x = Math.max(4, Math.min(page.w - width - 4, a.x + BADGE_R + 4));
  const above = a.y - height - 6;
  return { x, y: Math.max(4, Math.min(page.h - height - 4, above >= 4 ? above : a.y + BADGE_R + 6)) };
}

/** The width of a note's chip from its words (a rough measure, for placing it). */
export const noteWidth = (note: string) => Math.max(120, Math.min(260, 28 + note.length * 7));

/** The words of a note cut to fit a line of the picture. */
export function noteLines(note: string, perLine = 34, max = 3): string[] {
  const words = note.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if (line && (line + ' ' + w).length > perLine) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = `${out[max - 1].slice(0, Math.max(1, perLine - 1))}…`;
  }
  return out;
}

export { boundsOf };
