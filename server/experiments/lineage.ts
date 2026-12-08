// How experiments are built on one another: each may name the experiment it builds on (its parent), the one thing it
// changes from it, and what its runs showed. This file works out the gain of a finished run over its parent, with
// code and never a model: the parent's reference run is its best finished run (one not put aside) on the metric, and
// each of the run's key metrics is set against the same metric of that run. Which way is better is as the rest of
// Experiments decides it (the run's own `better`, else the metric's name).
import { betterOf, type MetricGain, type RunGain, type RunRecord } from '../../shared/experiments.ts';
import type { DB } from '../db.ts';
import { getInfo, isFinalRun, listInfo, listRuns, putAway } from './records.ts';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The title an experiment is shown by: its title, else its name. */
export const titleOf = (db: DB, group: string) => getInfo(db, group)?.title || group;

/** A run against a reference value: the difference, and whether it is better. */
export function compare(metric: string, value: number, parent: number, direction: 'max' | 'min'): MetricGain {
  const diff = value - parent;
  return { metric, value, parent, diff, direction, better: direction === 'max' ? diff > 0 : diff < 0 };
}

/** Per experiment, its runs that finished and are not put aside (read once per call: `cache`). */
export type Finished = Map<string, RunRecord[]>;

function finishedIn(db: DB, group: string, cache?: Finished): RunRecord[] {
  const kept = cache?.get(group);
  if (kept) return kept;
  const all = listRuns(db, { group, status: ['done'], limit: 5000, plain: true }).filter((r) => !isFinalRun(r) && !r.remote);
  const away = putAway(db, all);
  const out = all.filter((r) => !away.has(r.id));
  cache?.set(group, out);
  return out;
}

/** The best finished run of an experiment on a metric (by the last value of each; the newest of equals), or null when none has it. */
export function referenceRun(db: DB, group: string, metric: string, better?: RunRecord['better'], cache?: Finished): RunRecord | null {
  const dir = betterOf(metric, better);
  let best: RunRecord | null = null;
  for (const r of finishedIn(db, group, cache)) {
    const v = r.metrics?.last[metric];
    if (!num(v)) continue;
    const b = best?.metrics?.last[metric] as number | undefined;
    if (b === undefined || (dir === 'max' ? v > b : v < b)) best = r;
  }
  return best;
}

/**
 * A finished run against the parent of its experiment, on its key metrics (`names`, the ones that matter most first).
 * The reference run is the parent's best on the first of them that both have; the others are set against that same
 * run (left out when it has none). Null for a run that did not finish, in no experiment or one with no parent, or when
 * the parent has no finished run with one of its metrics.
 */
export function gainOf(db: DB, run: RunRecord, names: string[], cache?: Finished): RunGain | null {
  if (run.status !== 'done' || !run.group) return null;
  const parent = getInfo(db, run.group)?.parent;
  if (!parent) return null;
  for (const first of names) {
    if (!num(run.metrics?.last[first])) continue;
    const ref = referenceRun(db, parent, first, run.better, cache);
    if (!ref) continue;
    const metrics: MetricGain[] = [];
    for (const k of names) {
      const v = run.metrics?.last[k];
      const p = ref.metrics?.last[k];
      if (num(v) && num(p)) metrics.push(compare(k, v, p, betterOf(k, run.better)));
    }
    const title = getInfo(db, parent)?.title;
    return { parent, ...(title ? { parentTitle: title } : {}), reference: ref.id, ...(ref.name ? { referenceName: ref.name } : {}), metrics };
  }
  return null;
}

/** The experiments built directly on this one, by name. */
export function childrenOf(db: DB, group: string): string[] {
  return [...listInfo(db)].filter(([, i]) => i.parent === group).map(([name]) => name);
}

/** What the answers to agents say of an experiment's lineage: its parent, changes and learned, and the experiments built on it. */
export function lineageOf(db: DB, group: string) {
  const i = getInfo(db, group);
  const children = childrenOf(db, group);
  if (!i?.parent && !i?.changes && !i?.learned && !children.length) return undefined;
  return {
    ...(i?.parent ? { parent: i.parent, parentTitle: titleOf(db, i.parent) } : {}),
    ...(i?.changes ? { changes: i.changes } : {}),
    ...(i?.learned ? { learned: i.learned } : {}),
    ...(children.length ? { builtOnThis: children } : {}),
  };
}

/** `lineageOf` for each of these experiments that has any, by name. */
export function lineagesOf(db: DB, groups: string[]): Record<string, NonNullable<ReturnType<typeof lineageOf>>> {
  const out: Record<string, NonNullable<ReturnType<typeof lineageOf>>> = {};
  for (const g of new Set(groups)) {
    const l = lineageOf(db, g);
    if (l) out[g] = l;
  }
  return out;
}
