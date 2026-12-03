// What the icon-array UI (data-icon-array.tsx) works out itself: how many icons each share fills out of 100 or 1,000, a
// risk in "x in N" words, and the absolute and relative difference between two risks with the number needed to treat or
// harm. No React here, so it is tested as it is (risk-math-test.ts).

/** Values are percentages of people (3 is 3 in 100, 0.4 is 4 in 1,000). */

/**
 * Icons filled for each share out of `total`: the values' shares of the total rounded so that they add up to what the
 * shares add up to (largest remainders), a share above 0 never fewer than one icon, and never more icons than there are.
 */
export function iconCounts(values: number[], total: number): number[] {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const exact = clean.map((v) => (v / 100) * total);
  const base = exact.map((e) => Math.floor(e + 1e-9));
  let left = Math.min(total, Math.round(exact.reduce((a, b) => a + b, 0))) - base.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, r: e - base[i] })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    if (exact[i] > 0) {
      base[i]++;
      left--;
    }
  }
  // Something is never nothing: a share above 0 gets an icon, taken from the largest if the rows are full.
  for (let i = 0; i < base.length; i++) {
    if (clean[i] > 0 && base[i] === 0) {
      base[i] = 1;
      if (base.reduce((a, b) => a + b, 0) > total) {
        const big = base.indexOf(Math.max(...base));
        base[big]--;
      }
    }
  }
  // Never more icons than there are: the largest gives way.
  while (base.reduce((a, b) => a + b, 0) > total) base[base.indexOf(Math.max(...base))]--;
  return base;
}

/** How a risk reads: "3 in 100", "4 in 1,000", "2.4 in 100"; the plainest of 100, 1,000 and 10,000 that holds it as a whole number. */
export function perText(value: number): { n: number; of: number } {
  const v = Math.max(0, value);
  for (const of of [100, 1000, 10000]) {
    const n = (v / 100) * of;
    if (Math.abs(n - Math.round(n)) < 1e-6 || of === 10000) return { n: of === 10000 ? Math.round(n * 10) / 10 : Math.round(n), of };
  }
  return { n: v, of: 100 };
}

/** The total a risk is best shown out of: 100, unless one needs tenths of a person (then 1,000). */
export function defaultTotal(values: number[]): 100 | 1000 {
  return values.every((v) => Math.abs(v - Math.round(v)) < 1e-6) ? 100 : 1000;
}

/** Whether both 100 and 1,000 show every value without rounding (so that a switch between them is worth offering). */
export function bothFit(values: number[]): boolean {
  return values.every((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-6);
}

export interface Difference {
  /** The second risk less the first, in percentage points; positive when it is higher. */
  points: number;
  /** The change as a share of the first risk, in %; null when the first is 0. */
  relative: number | null;
  /** People who must be treated (or exposed) for one to be helped (risk down) or harmed (risk up), rounded up; null when the risks are alike. */
  needed: number | null;
  /** The second risk is higher. */
  higher: boolean;
}

/** The difference between a first risk (without, before, a first choice) and a second (with), as percentages of people. */
export function difference(first: number, second: number): Difference {
  const points = second - first;
  return {
    points,
    relative: first > 0 ? (points / first) * 100 : null,
    needed: Math.abs(points) < 1e-9 ? null : Math.ceil(100 / Math.abs(points) - 1e-9),
    higher: points > 0,
  };
}
