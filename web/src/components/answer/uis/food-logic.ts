// The numbers behind the answer UIs macros, training-plan and breathing (food-extra.tsx): plain functions of their inputs, so the
// totals, loads and the circle's size are right whatever an agent wrote beside them.

// ---- macros -------------------------------------------------------------------------------------------------------------------

export interface Nutri {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export const NO_NUTRI: Nutri = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

/** What one food adds: its calories as given, or worked out from its macros (4 per gram of protein and carbohydrate, 9 of fat). */
export function itemNutri(x: { calories?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null; fiber?: number | null }): Nutri {
  const protein = Math.max(0, x.protein ?? 0);
  const carbs = Math.max(0, x.carbs ?? 0);
  const fat = Math.max(0, x.fat ?? 0);
  const fiber = Math.max(0, x.fiber ?? 0);
  const calories = x.calories !== null && x.calories !== undefined ? Math.max(0, x.calories) : protein * 4 + carbs * 4 + fat * 9;
  return { calories, protein, carbs, fat, fiber };
}

export const sumNutri = (list: Nutri[]): Nutri => list.reduce((a, b) => ({ calories: a.calories + b.calories, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat, fiber: a.fiber + b.fiber }), NO_NUTRI);

/** Where the calories came from: the shares of protein, carbohydrate and fat in the energy of the macros (0 to 1, adding to 1; none without macros). */
export function energySplit(n: Nutri): { protein: number; carbs: number; fat: number } | null {
  const p = n.protein * 4;
  const c = n.carbs * 4;
  const f = n.fat * 9;
  const all = p + c + f;
  return all > 0 ? { protein: p / all, carbs: c / all, fat: f / all } : null;
}

// ---- a training plan -----------------------------------------------------------------------------------------------------------

export type SessionTone = 'good' | 'warn' | 'bad' | 'info' | 'accent' | 'neutral';

/** A session's colour: by its intensity when it says one (easy, moderate, hard, or 1 to 10), else by what kind of session it is. */
export function sessionTone(intensity: unknown, kind: unknown, title: unknown): SessionTone {
  const i = typeof intensity === 'number' ? intensity : typeof intensity === 'string' && /^\s*(?:rpe\s*)?\d+(?:\.\d+)?\s*(?:\/\s*10)?\s*$/i.test(intensity) ? Number(/\d+(?:\.\d+)?/.exec(intensity)![0]) : null;
  const k = `${typeof kind === 'string' ? kind : ''} ${typeof title === 'string' ? title : ''}`.toLowerCase();
  if (/\b(rest|off day|day off)\b/.test(k) && !/\b(rest between|rest interval)/.test(k)) return 'neutral';
  const w = typeof intensity === 'string' ? intensity.trim().toLowerCase() : '';
  if (/^(easy|low|light|recovery|gentle|zone [12])/.test(w)) return 'good';
  if (/^(moderate|medium|steady|mid|zone [34])/.test(w)) return 'warn';
  if (/^(hard|high|max|maximal|intense|heavy|race|zone [56])/.test(w)) return 'bad';
  if (i !== null) return i >= 8 ? 'bad' : i >= 5 ? 'warn' : 'good';
  if (/\b(strength|gym|lift|weights?|core|resistance|squat|deadlift)\b/.test(k)) return 'accent';
  if (/\b(cross|bike|cycling|swim|yoga|mobility|stretch|walk|pilates|row)\b/.test(k)) return /\bwalk\b/.test(k) ? 'good' : 'info';
  if (/\b(easy|recovery|base|jog|aerobic)\b/.test(k)) return 'good';
  if (/\b(tempo|threshold|steady|long|cruise|progression)\b/.test(k)) return 'warn';
  if (/\b(interval|speed|hill|sprint|vo2|race|repeat|fartlek|time trial)/.test(k)) return 'bad';
  return 'neutral';
}

/** A change in load from one week to the next, as a share (0.1 for 10% more); null when there was nothing before. */
export const loadChange = (before: number, now: number): number | null => (before > 0 ? now / before - 1 : null);

/** The week of a plan a day falls in, counting from 0 (-1 before it begins); `weeks` is how many it has. */
export const weekOfPlan = (start: number, today: number, weeks: number): number => {
  const k = Math.floor((today - start) / 7);
  return k < 0 || k >= weeks ? -1 : k;
};

// ---- breathing --------------------------------------------------------------------------------------------------------------------

export type BreathKind = 'in' | 'hold' | 'out';

export interface Phase {
  label: string;
  /** How long it lasts, in seconds. */
  seconds: number;
  kind: BreathKind;
  /** How full the lungs, and so the circle, are when it starts and ends: 0 empty, 1 full. */
  from: number;
  to: number;
}

/** What a phase is, from the words agents use for one: breathe in, inhale, hold, pause, exhale, breathe out. */
export function breathKind(v: unknown, label: unknown): BreathKind {
  const k = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (/^(in|inhale|inhaling|up|grow|expand)/.test(k)) return 'in';
  if (/^(out|exhale|exhaling|down|shrink|release)/.test(k)) return 'out';
  if (/^(hold|pause|rest|still|retain|empty|full)/.test(k)) return 'hold';
  const l = typeof label === 'string' ? label.toLowerCase() : '';
  if (/\b(in|inhale|inhaling|breathe in|sniff|sigh in)\b/.test(l) && !/\bout\b/.test(l)) return 'in';
  if (/\b(out|exhale|exhaling|breathe out|release|sigh)\b/.test(l)) return 'out';
  return 'hold';
}

/** The phases with how full the circle is at each one's start and end: breathing in fills it, out empties it, a hold keeps what it had. */
export function withLevels(list: { label: string; seconds: number; kind: BreathKind }[]): Phase[] {
  const out: Phase[] = list.map((p) => ({ ...p, from: 0, to: 0 }));
  let cur = 0;
  // Two passes round the cycle: the first finds where it stands at the end of one, the second starts from there.
  for (let pass = 0; pass < 2; pass++)
    for (const p of out) {
      p.from = cur;
      p.to = p.kind === 'in' ? 1 : p.kind === 'out' ? 0 : cur;
      cur = p.to;
    }
  return out;
}

export interface BreathState {
  /** Which phase it is in, and the round (from 0). */
  phase: number;
  round: number;
  /** Whole seconds left in the phase, counting up to the next one. */
  left: number;
  /** How far through the phase, 0 to 1. */
  progress: number;
  /** How full the circle is now, 0 to 1. */
  level: number;
  finished: boolean;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Where a pacer is `elapsed` ms after it began: the phase, the round, the seconds left and the circle's size. */
export function breathAt(phases: Phase[], rounds: number, elapsed: number): BreathState {
  const cycle = phases.reduce((m, p) => m + p.seconds * 1000, 0);
  if (!phases.length || cycle <= 0) return { phase: 0, round: 0, left: 0, progress: 0, level: 0, finished: false };
  const total = cycle * rounds;
  if (elapsed >= total) return { phase: phases.length - 1, round: rounds - 1, left: 0, progress: 1, level: phases[phases.length - 1].to, finished: true };
  const e = Math.max(0, elapsed);
  const round = Math.floor(e / cycle);
  let t = e - round * cycle;
  for (let i = 0; i < phases.length; i++) {
    const len = phases[i].seconds * 1000;
    if (t < len || i === phases.length - 1) {
      const progress = len > 0 ? Math.min(1, t / len) : 1;
      const p = phases[i];
      return { phase: i, round, left: Math.max(1, Math.ceil((len - t) / 1000 - 1e-9)), progress, level: p.from + (p.to - p.from) * ease(progress), finished: false };
    }
    t -= len;
  }
  return { phase: 0, round, left: 0, progress: 0, level: 0, finished: false };
}
