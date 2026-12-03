// The scores, quadrants and verdicts behind the "priorities" UI (work-priorities.tsx): impact against effort, ICE or RICE,
// worked out from the numbers (so the order is right whatever score the agent wrote), and the list sorted by it.

export type Method = 'impact-effort' | 'ice' | 'rice';

/** The method an agent names ("RICE", "ICE", "impact/effort", "value vs effort"); impact against effort otherwise. */
export function methodOf(v: unknown): Method {
  const t = (typeof v === 'string' ? v : '').toLowerCase();
  if (/\brice\b/.test(t)) return 'rice';
  if (/\bice\b/.test(t)) return 'ice';
  return 'impact-effort';
}

/** The numbers an item is scored by. Missing ones are null. */
export interface Inputs {
  impact: number | null;
  effort: number | null;
  reach: number | null;
  confidence: number | null;
  ease: number | null;
}

export type Field = keyof Inputs;

/** The fields each method scores by, in the order they are shown. */
export const FIELDS: Record<Method, Field[]> = {
  'impact-effort': ['impact', 'effort'],
  ice: ['impact', 'confidence', 'ease'],
  rice: ['reach', 'impact', 'confidence', 'effort'],
};

/** A confidence as a fraction: 80 and 0.8 are the same (a number over 1 is a percentage). */
export const fraction = (c: number): number => (c > 1 ? c / 100 : c);

/**
 * The score. Impact against effort: impact divided by effort. ICE: impact × confidence × ease, with the confidence a fraction
 * and the others on the scale, over the scale squared, so it too runs to the scale's top. RICE: reach × impact × confidence ÷ effort.
 * Null when a number the method needs is missing (or an effort is zero).
 */
export function scoreOf(method: Method, x: Inputs, scale = 10): number | null {
  const { impact, effort, reach, confidence, ease } = x;
  if (method === 'ice') return impact === null || confidence === null || ease === null ? null : (impact * fraction(confidence) * ease) / scale;
  if (method === 'rice') return reach === null || impact === null || confidence === null || effort === null || effort <= 0 ? null : (reach * impact * fraction(confidence)) / effort;
  return impact === null || effort === null || effort <= 0 ? null : impact / effort;
}

/** The top of the scale impact and effort are given on: 5, 10 or 100, from the largest number given (10 unless the data says). */
export function scaleOf(given: unknown, values: (number | null)[]): number {
  const g = typeof given === 'number' ? given : typeof given === 'string' ? Number(given) : NaN;
  if (Number.isFinite(g) && g > 0) return g;
  const top = Math.max(0, ...values.filter((v): v is number => v !== null));
  return top <= 5 ? 5 : top <= 10 ? 10 : 100;
}

export type Quad = 'quick-win' | 'big-bet' | 'fill-in' | 'time-sink';
export type Verdict = 'now' | 'next' | 'later' | 'drop';

/** Which of the four it is: high impact and low effort is a quick win, high and high a big bet, low and low a fill-in, low and high a time sink. "High" is above the middle of the scale. */
export function quadOf(impact: number | null, effort: number | null, scale: number): Quad | null {
  if (impact === null || effort === null) return null;
  const mid = (scale + (scale <= 10 ? 1 : 0)) / 2;
  const hi = impact >= mid;
  const lo = effort < mid;
  return hi ? (lo ? 'quick-win' : 'big-bet') : lo ? 'fill-in' : 'time-sink';
}

/** The verdict a quadrant suggests: quick wins now, big bets next, fill-ins later, time sinks dropped. */
export const verdictOfQuad = (q: Quad | null): Verdict | null => (q === 'quick-win' ? 'now' : q === 'big-bet' ? 'next' : q === 'fill-in' ? 'later' : q === 'time-sink' ? 'drop' : null);

/** A verdict from the words an agent uses ("do now", "Do first", "next", "backlog", "won't do"); null when it says none. */
export function parseVerdict(v: unknown): Verdict | null {
  const t = (typeof v === 'string' ? v : '').toLowerCase().replace(/[’‘]/g, "'").trim();
  if (!t) return null;
  if (/\b(drop|cut|skip|no|won'?t|never|reject|kill|remove|decline|stop|discard|park)\b/.test(t)) return 'drop';
  if (/\b(now|first|today|immediately|do|yes|ship|go|keep|top|quick win|p0|p1)\b/.test(t) && !/\b(not now|later)\b/.test(t)) return 'now';
  if (/\b(next|soon|plan|planned|scheduled|queue|big bet|p2)\b/.test(t)) return 'next';
  if (/\b(later|not now|someday|backlog|maybe|defer|deferred|low|fill|p3|icebox)\b/.test(t)) return 'later';
  return null;
}

/** Items sorted by score, best first (no score last), the agent's order among equals. */
export function byScore(scores: (number | null)[]): number[] {
  return scores.map((_, i) => i).sort((a, b) => (scores[b] ?? -Infinity) - (scores[a] ?? -Infinity) || a - b);
}

/** A number kept between 0 and 10×scale in steps: what a stepper does. Reach and RICE efforts take any size; the rest stay on the scale. */
export function stepped(field: Field, value: number, delta: number, scale: number): number {
  const step = field === 'reach' ? Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.max(value, 1))) - 1)) : field === 'confidence' && value > 1 ? 10 : field === 'confidence' ? 0.1 : scale > 10 ? 5 : 1;
  const next = Math.round((value + delta * step) * 1e6) / 1e6;
  const top = field === 'reach' ? Infinity : field === 'confidence' ? (value > 1 ? 100 : 1) : field === 'effort' ? Infinity : scale;
  return Math.max(field === 'effort' ? step : 0, Math.min(top, next));
}
