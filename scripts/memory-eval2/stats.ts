// A paired bootstrap for ratio metrics over units (messages, calls, sessions): each unit holds numerators and
// denominators per variant; a resample draws units with replacement and computes every variant's ratio on it.
import { rng } from './common.ts';

export interface Unit {
  /** Resampling cluster: units with the same cluster are drawn together (a session); default each alone. */
  cluster?: string;
  /** Per variant: [numerator, denominator] for each named metric. */
  v: Record<string, Record<string, [number, number]>>;
}

const q = (xs: number[], p: number) => {
  const a = xs.filter((x) => !Number.isNaN(x)).sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))] : NaN;
};

const ratio = (units: Unit[], pick: number[], variant: string, metric: string) => {
  let a = 0;
  let b = 0;
  for (const i of pick) {
    const x = units[i].v[variant]?.[metric];
    if (!x) continue;
    a += x[0];
    b += x[1];
  }
  return b ? a / b : NaN;
};

/** Each variant's value on all units, and its difference from the first variant with a 95% interval. */
export function paired(units: Unit[], variants: string[], metrics: string[], boot = 10_000, seed = 20261202) {
  const clusters = new Map<string, number[]>();
  units.forEach((u, i) => (clusters.get(u.cluster ?? `u${i}`) ?? clusters.set(u.cluster ?? `u${i}`, []).get(u.cluster ?? `u${i}`)!).push(i));
  const groups = [...clusters.values()];
  const rand = rng(seed);
  const draws: number[][] = [];
  for (let b = 0; b < boot; b++) {
    const pick: number[] = [];
    for (let j = 0; j < groups.length; j++) pick.push(...groups[Math.floor(rand() * groups.length)]);
    draws.push(pick);
  }
  const all = units.map((_, i) => i);
  const out: Record<string, Record<string, { value: number; diff?: number; lo?: number; hi?: number }>> = {};
  for (const m of metrics) {
    out[m] = {};
    const base = draws.map((p) => ratio(units, p, variants[0], m));
    out[m][variants[0]] = { value: ratio(units, all, variants[0], m) };
    for (const v of variants.slice(1)) {
      const x = ratio(units, all, v, m);
      const diffs = draws.map((p, i) => ratio(units, p, v, m) - base[i]);
      out[m][v] = { value: x, diff: x - out[m][variants[0]].value, lo: q(diffs, 0.025), hi: q(diffs, 0.975) };
    }
  }
  return out;
}

export const fmt = (x: number | undefined, d = 2) => (x == null || Number.isNaN(x) ? '–' : x.toFixed(d));
export const fmtDiff = (c: { diff?: number; lo?: number; hi?: number }, d = 2) => (c.diff == null ? '' : `${c.diff >= 0 ? '+' : ''}${c.diff.toFixed(d)} [${(c.lo ?? NaN).toFixed(d)}, ${(c.hi ?? NaN).toFixed(d)}]`);

/** A markdown table of paired() results. */
export function table(res: ReturnType<typeof paired>, variants: string[], digits: Record<string, number> = {}): string {
  const head = ['metric', variants[0], ...variants.slice(1).flatMap((v) => [v, `Δ vs ${variants[0]} [95%]`])];
  const rows = Object.entries(res).map(([m, r]) => {
    const d = digits[m] ?? 2;
    return [m, fmt(r[variants[0]].value, d), ...variants.slice(1).flatMap((v) => [fmt(r[v].value, d), fmtDiff(r[v], d)])];
  });
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}
