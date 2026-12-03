// What the frontier UI (data-frontier.tsx) works out itself: which options no other beats on both measures (the Pareto
// frontier), who beats each of the others, the frontier in the order a step line draws it, and where labels go so that
// they do not cover one another. No React here, so it is tested as it is (frontier-math-test.ts).

export type Way = 'higher' | 'lower';

export interface Option {
  x: number;
  y: number;
}

/** A value as "how good": larger is better, whichever way the measure runs. */
export const goodness = (v: number, better: Way) => (better === 'higher' ? v : -v);

export interface Frontier {
  /** For each option, whether no other option beats it. */
  on: boolean[];
  /** For each option, the options that beat it (at least as good on both measures, better on one), best first. */
  beatenBy: number[][];
  /** The frontier's options, from the worst on x to the best on x (so the best on y to the worst on y). */
  order: number[];
}

/**
 * The Pareto frontier of options on two measures, each with the way that is better. An option beats another when it is at
 * least as good on both and better on one; options alike on both beat neither, so both stay.
 */
export function frontierOf(opts: Option[], xBetter: Way, yBetter: Way): Frontier {
  const gx = opts.map((o) => goodness(o.x, xBetter));
  const gy = opts.map((o) => goodness(o.y, yBetter));
  const beatenBy = opts.map((_, i) => {
    const by: number[] = [];
    for (let j = 0; j < opts.length; j++) if (j !== i && gx[j] >= gx[i] && gy[j] >= gy[i] && (gx[j] > gx[i] || gy[j] > gy[i])) by.push(j);
    // The nearest rivals first: the ones that lead by least are the ones to name.
    return by.sort((a, b) => gx[a] - gx[i] + (gy[a] - gy[i]) - (gx[b] - gx[i] + (gy[b] - gy[i])));
  });
  const on = beatenBy.map((b) => b.length === 0);
  const order = opts.map((_, i) => i).filter((i) => on[i]).sort((a, b) => gx[a] - gx[b] || gy[b] - gy[a]);
  return { on, beatenBy, order };
}

/**
 * The frontier as a step line: from each option straight along its own x to the next one's y, then along that y to the
 * next one (the best any cheaper option reaches is its own level). Points in the options' own units, for the view to scale.
 */
export function stepPoints(opts: Option[], order: number[]): Option[] {
  const out: Option[] = [];
  order.forEach((i, k) => {
    if (k > 0) out.push({ x: opts[order[k - 1]].x, y: opts[i].y });
    out.push({ x: opts[i].x, y: opts[i].y });
  });
  return out;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const hit = (a: Box, b: Box, gap = 2) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/**
 * Where each label goes: beside its point (right, left, above, below, then the corners), the first place inside the box
 * where it covers no label placed before it and no point. Labels are placed in the order given (the important first);
 * one that fits nowhere is null (the view then leaves it to a tap). `avoid` are places no label may cover (the step line).
 */
export function placeLabels2D(items: { x: number; y: number; w: number; h: number }[], box: { w: number; h: number }, r = 6, avoid: Box[] = []): (Box | null)[] {
  const dots: Box[] = items.map((p) => ({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }));
  const placed: Box[] = [];
  return items.map((p) => {
    const g = 3;
    const spots: [number, number][] = [
      [p.x + r + g, p.y - p.h / 2],
      [p.x - r - g - p.w, p.y - p.h / 2],
      [p.x - p.w / 2, p.y - r - g - p.h],
      [p.x - p.w / 2, p.y + r + g],
      [p.x + r, p.y - r - p.h],
      [p.x + r, p.y + r],
      [p.x - r - p.w, p.y - r - p.h],
      [p.x - r - p.w, p.y + r],
    ];
    for (const [x, y] of spots) {
      const b: Box = { x, y, w: p.w, h: p.h };
      if (b.x < 0 || b.y < 0 || b.x + b.w > box.w || b.y + b.h > box.h) continue;
      if (placed.some((q) => hit(b, q)) || dots.some((d) => hit(b, d, 0)) || avoid.some((q) => hit(b, q, 0))) continue;
      placed.push(b);
      return b;
    }
    return null;
  });
}

/** A step line's segments as thin boxes, for labels to keep clear of. */
export function lineBoxes(pts: { x: number; y: number }[], width = 3): Box[] {
  const out: Box[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    out.push({ x: Math.min(a.x, b.x) - width / 2, y: Math.min(a.y, b.y) - width / 2, w: Math.abs(a.x - b.x) + width, h: Math.abs(a.y - b.y) + width });
  }
  return out;
}
