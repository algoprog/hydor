// FSRS-6, the scheduler that decides when a card is due again (Ye et al., KDD 2022; the model behind Anki's newer
// scheduler), written here without a dependency. It does what ts-fsrs 5.x does with `fsrs({ request_retention: 0.9 })`:
// the default parameters, learning steps 1m and 10m, one relearning step of 10m, no fuzz, short-term memory on, and a longest
// interval of 100 years. server/study/study-test.ts holds it to a fixture made with ts-fsrs itself
// (fsrs-fixture.json, made by scripts/study-fsrs/make-fixture.mjs): the same states, the same due times to the second, and
// the same stability and difficulty. Times are milliseconds since 1970 (UTC).

/** Again, Hard, Good, Easy. */
export type Grade = 1 | 2 | 3 | 4;
export const GRADES: readonly Grade[] = [1, 2, 3, 4];
export const isGrade = (v: unknown): v is Grade => v === 1 || v === 2 || v === 3 || v === 4;

/** Where a card is in its life: never seen, being learned, in review, or being learned again after a lapse. */
export const NEW = 0;
export const LEARNING = 1;
export const REVIEW = 2;
export const RELEARNING = 3;
export type State = 0 | 1 | 2 | 3;

/** What the scheduler keeps of a card. */
export interface Schedule {
  /** When it is due next. */
  due: number;
  stability: number;
  difficulty: number;
  /** Whole days (UTC dates) between the last two reviews. */
  elapsedDays: number;
  /** The interval the last review chose, in whole days (0 while a step in minutes is on). */
  scheduledDays: number;
  reps: number;
  lapses: number;
  /** Which learning or relearning step it is at. */
  learningSteps: number;
  state: State;
  lastReview: number | null;
}

const W: readonly number[] = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 1e-3, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
export const REQUEST_RETENTION = 0.9;
const MAX_INTERVAL = 36500;
const S_MIN = 1e-3;
const S_MAX = 36500;
/** Learning steps and the relearning step, in minutes. */
const LEARNING_STEPS: readonly number[] = [1, 10];
const RELEARNING_STEPS: readonly number[] = [10];
const DAY = 86_400_000;
const MINUTE = 60_000;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const roundTo = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

const DECAY = -W[20];
const FACTOR = roundTo(Math.exp(Math.log(0.9) / DECAY) - 1, 8);
const INTERVAL_MODIFIER = roundTo((Math.pow(REQUEST_RETENTION, 1 / DECAY) - 1) / FACTOR, 8);

/** The chance of recalling a card `days` after its last review, as the model has it. */
export const forgettingCurve = (days: number, stability: number): number => roundTo(Math.pow(1 + (FACTOR * days) / stability, DECAY), 8);

/** A card that has never been seen, due now. */
export const newSchedule = (now: number): Schedule => ({ due: now, stability: 0, difficulty: 0, elapsedDays: 0, scheduledDays: 0, reps: 0, lapses: 0, learningSteps: 0, state: NEW, lastReview: null });

/** The chance of recalling a card now (0 for one never seen). */
export function retrievability(card: Schedule, now: number): number {
  if (card.state === NEW || card.lastReview === null) return 0;
  return forgettingCurve(Math.max(daysBetween(card.lastReview, now), 0), +card.stability.toFixed(8));
}

/** Whole days between the UTC dates of two times. */
function daysBetween(from: number, to: number): number {
  const a = new Date(from);
  const b = new Date(to);
  return Math.floor((Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())) / DAY);
}

const initStability = (g: Grade) => Math.max(W[g - 1], 0.1);
const initDifficulty = (g: Grade) => roundTo(W[4] - Math.exp((g - 1) * W[5]) + 1, 8);

function nextInterval(stability: number): number {
  return Math.min(Math.max(1, Math.round(stability * INTERVAL_MODIFIER)), MAX_INTERVAL);
}

const linearDamping = (delta: number, d: number) => roundTo((delta * (10 - d)) / 9, 8);
const meanReversion = (init: number, current: number) => roundTo(W[7] * init + (1 - W[7]) * current, 8);

function nextDifficulty(d: number, g: Grade): number {
  const delta = -W[6] * (g - 3);
  return clamp(meanReversion(initDifficulty(4), d + linearDamping(delta, d)), 1, 10);
}

function recallStability(d: number, s: number, r: number, g: Grade): number {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return roundTo(clamp(s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy), S_MIN, S_MAX), 8);
}

function forgetStability(d: number, s: number, r: number): number {
  return roundTo(clamp(W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]), S_MIN, S_MAX), 8);
}

function shortTermStability(s: number, g: Grade): number {
  const inc = Math.pow(s, -W[19]) * Math.exp(W[17] * (g - 3 + W[18]));
  return roundTo(clamp(s * (g >= 2 ? Math.max(inc, 1) : inc), S_MIN, S_MAX), 8);
}

/** The memory after a review: `days` is the whole days since the last one, `r` the chance of recall when it is known already. */
function nextMemory(d: number, s: number, days: number, g: Grade, r?: number): { difficulty: number; stability: number } {
  if (d === 0 && s === 0) return { difficulty: clamp(initDifficulty(g), 1, 10), stability: initStability(g) };
  const recall = r ?? forgettingCurve(days, s);
  let stability: number;
  if (days === 0) stability = shortTermStability(s, g);
  else if (g === 1) {
    const afterFail = forgetStability(d, s, recall);
    const least = s / Math.exp(W[17] * W[18]);
    stability = clamp(roundTo(least, 8), S_MIN, afterFail);
  } else stability = recallStability(d, s, recall, g);
  return { difficulty: nextDifficulty(d, g), stability };
}

/** What each grade does while a card is on its steps: minutes until it is shown again, and the step it is at then; a grade left out graduates. */
function stepsFor(state: State, step: number): Partial<Record<Grade, { minutes: number; next: number }>> {
  const steps = state === RELEARNING || state === REVIEW ? RELEARNING_STEPS : LEARNING_STEPS;
  if (!steps.length || step >= steps.length) return {};
  const first = steps[0];
  if (state === REVIEW) return { 1: { minutes: steps[Math.max(0, step)], next: 0 } };
  const out: Partial<Record<Grade, { minutes: number; next: number }>> = {
    1: { minutes: first, next: 0 },
    2: { minutes: steps.length === 1 ? Math.round(first * 1.5) : Math.round((first + steps[1]) / 2), next: step },
  };
  const following = steps[step + 1];
  if (following) out[3] = { minutes: Math.round(following), next: step + 1 };
  return out;
}

/** The card after a review at `now`, graded Again (1), Hard (2), Good (3) or Easy (4). */
export function review(card: Schedule, grade: Grade, now: number): Schedule {
  if (!isGrade(grade)) throw new RangeError(`Invalid grade "${grade}", expected 1-4`);
  const days = card.state !== NEW && card.lastReview !== null ? daysBetween(card.lastReview, now) : 0;
  const next: Schedule = { ...card, lastReview: now, elapsedDays: days, reps: card.reps + 1 };
  const onSteps = (c: Schedule, toState: State) => {
    const step = stepsFor(card.state, card.learningSteps || 0)[grade];
    const minutes = Math.max(0, step?.minutes ?? 0);
    const nextStep = Math.max(0, step?.next ?? 0);
    if (minutes > 0 && minutes < 1440) {
      c.learningSteps = nextStep;
      c.scheduledDays = 0;
      c.state = toState;
      c.due = now + Math.round(minutes) * MINUTE;
    } else {
      c.state = REVIEW;
      if (minutes >= 1440) {
        c.learningSteps = nextStep;
        c.due = now + Math.round(minutes) * MINUTE;
        c.scheduledDays = Math.floor(minutes / 1440);
      } else {
        c.learningSteps = 0;
        const interval = nextInterval(c.stability);
        c.scheduledDays = interval;
        c.due = now + interval * DAY;
      }
    }
  };
  if (card.state === NEW || card.state === LEARNING || card.state === RELEARNING) {
    const m = nextMemory(card.difficulty, card.stability, days, grade);
    Object.assign(next, m);
    onSteps(next, card.state === NEW ? LEARNING : card.state);
    return next;
  }
  // In review: the chance of recall now, and the four outcomes, whose intervals keep their order.
  const r = forgettingCurve(days, card.stability);
  const outcome = (g: Grade) => ({ ...next, ...nextMemory(card.difficulty, card.stability, days, g, r) });
  if (grade === 1) {
    const again = outcome(1);
    onSteps(again, RELEARNING);
    again.lapses += 1;
    return again;
  }
  const hard = outcome(2);
  const good = outcome(3);
  const easy = outcome(4);
  let hardDays = nextInterval(hard.stability);
  let goodDays = nextInterval(good.stability);
  hardDays = Math.min(hardDays, goodDays);
  goodDays = Math.max(goodDays, hardDays + 1);
  const easyDays = Math.max(nextInterval(easy.stability), goodDays + 1);
  const chosen = grade === 2 ? hard : grade === 3 ? good : easy;
  const interval = grade === 2 ? hardDays : grade === 3 ? goodDays : easyDays;
  chosen.scheduledDays = interval;
  chosen.due = now + interval * DAY;
  chosen.state = REVIEW;
  chosen.learningSteps = 0;
  return chosen;
}
