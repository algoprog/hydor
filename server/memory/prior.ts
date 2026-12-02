// A use-based prior for ranking: how much a note's history of use says it will be needed again, as ACT-R's base-level
// activation (Anderson & Lebiere 1998) with its standard decay d = 0.5, nothing fitted:
//   B = ln Σ t_i^(−d), t_i the time since the i-th use.
// Hydor keeps no list of use times, only how often a note was used (`uses`) and looked up (`hits`), when it was made
// and when it was last used or looked up, so the sum is Petrov's hybrid approximation (2006): the uses known exactly
// (the latest and the first) are added as they are, the others are taken as spread evenly over the note's life, and
// their sum is the integral of t^(−d) over it. With one or two uses the sum is exact.
// search.ts `boost` uses it when memoryTuning.prior is 'actr': 1 + 0.5·σ(B − B0), B0 the activation of a single use 30
// days ago (fixed, not fitted), so a note used as often as that scores 1.25 and the weight moves between 1 and 1.5 as
// today's boost does.
import type { MemoryEntry } from '../../shared/memory.ts';

/**
 * - decay: ACT-R's standard d.
 * - floorDays: the shortest time since a use (a note used a moment ago counts as a minute ago), so t^(−d) stays finite.
 * - refDays: the age of the single use whose activation is B0, the prior's midpoint.
 * - weight: how much the prior adds at most to the multiplier (the same 0.5 as today's boost reaches).
 */
export const priorTuning = { decay: 0.5, floorDays: 1 / 1440, refDays: 30, weight: 0.5 };

const DAY = 86400_000;

/** What activation reads from an entry: the times and counts it keeps. */
export interface Use {
  /** When the note was made. */
  createdAt: number;
  /** When it was last used or looked up (null: never). */
  lastAt?: number | null;
  /** How often it was used and how often looked up. */
  uses: number;
  hits: number;
}

/** The uses counted: used and looked up, and its making. */
export const useCount = (u: Pick<Use, 'uses' | 'hits'>) => Math.max(0, u.uses) + Math.max(0, u.hits) + 1;

/**
 * Activation of a note from its history, by Petrov's hybrid approximation over n = uses + hits + 1 (the making counts
 * as a use), with the times in days: the latest use (max of used_at and hit_at) and the making are added exactly, the
 * n − 2 between them spread evenly over the note's life.
 */
export function actrActivation(e: Use, now: number, d = priorTuning.decay): number {
  const floor = priorTuning.floorDays;
  const life = Math.max(floor, (now - e.createdAt) / DAY);
  const n = useCount(e);
  const last = e.lastAt != null && e.lastAt >= e.createdAt ? Math.min(life, Math.max(floor, (now - e.lastAt) / DAY)) : life;
  // Only the making, or the making and one use: exact.
  let sum = life ** -d;
  if (n >= 2) sum += last ** -d;
  const rest = n - 2;
  if (rest > 0) {
    // The others, spread evenly between the latest use and the making: n·∫ t^(−d) dt / (t_n − t_k) over that stretch.
    const gap = life - last;
    sum += gap < 1e-9 ? rest * last ** -d : (rest / (1 - d)) * ((life ** (1 - d) - last ** (1 - d)) / gap);
  }
  return Math.log(sum);
}

/** The exact sum for known use times (days since each): ln Σ t^(−d). What the approximation stands for. */
export function exactActivation(agesDays: number[], d = priorTuning.decay): number {
  return Math.log(agesDays.reduce((s, t) => s + Math.max(priorTuning.floorDays, t) ** -d, 0));
}

/** B0: the activation of a single use refDays ago. */
export const referenceActivation = (d = priorTuning.decay) => Math.log(priorTuning.refDays ** -d);

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** The note as activation reads it. */
export const useOf = (e: Pick<MemoryEntry, 'createdAt' | 'usedAt' | 'hitAt' | 'uses' | 'hits'>): Use => ({
  createdAt: e.createdAt,
  lastAt: e.usedAt != null || e.hitAt != null ? Math.max(e.usedAt ?? 0, e.hitAt ?? 0) : null,
  uses: e.uses,
  hits: e.hits,
});

/** The ranking multiplier of prior 'actr': 1 + weight·σ(B − B0), between 1 and 1 + weight. */
export function actrBoost(e: Pick<MemoryEntry, 'createdAt' | 'usedAt' | 'hitAt' | 'uses' | 'hits'>, now: number): number {
  return 1 + priorTuning.weight * sigmoid(actrActivation(useOf(e), now) - referenceActivation());
}
