// Stop rules a run declares when it is queued (shared/experiments.ts StopRule): checked here with no model, wherever
// the queue sees the run's metrics, which is to say where watch() looks at a run (this computer, a cluster, and a
// run on another machine by that machine's own queue). `cleanStopWhen` checks what was given; `judge` says which rules
// a run's metrics meet now, in plain words, keeping what it needs between looks (the plateau's best so far, how many
// readings in a row were behind) in the run's live state; the queue acts on them (queue.ts).
import { BEHIND_TIMES, betterOf, STOP_RULE_KINDS, STOP_RULES_MAX, type MetricSeries, type StopRule } from '../../shared/experiments.ts';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { getRun } from './records.ts';
import { fmt } from './notices.ts';
import { valueAt, type Tracker } from './metrics.ts';

const OPS = ['>', '<', '>=', '<='];
const OP_WORDS: Record<string, string> = { '>': 'over', '<': 'under', '>=': 'at or over', '<=': 'at or under' };
const thousands = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 6 });

/** A number from a field in a range, or a refusal that says which rule and field. */
function number(rule: Record<string, unknown>, field: string, at: string, lo: number, hi: number, o: { integer?: boolean; need?: boolean } = {}): number | undefined {
  const v = rule[field];
  if (v === undefined || v === null || v === '') {
    if (o.need) throw new HttpError(400, `${at}: ${field} is needed`);
    return undefined;
  }
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < lo || n > hi || (o.integer && !Number.isInteger(n))) throw new HttpError(400, `${at}: ${field} is ${o.integer ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  return n;
}

/**
 * The rules given with a job, checked and tidied (each kept with the fields its kind uses). `hours`: the job's own time
 * limit (late needs it). `machine`: the job goes to another Hydor machine (id), whose own runs are the only ones it may
 * be compared with (behind). Refuses, with a message that says what to change.
 */
export function cleanStopWhen(db: DB, raw: unknown, o: { hours?: number; machine?: string } = {}): StopRule[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new HttpError(400, 'stopWhen: a list of rules, each like { kind: "value", metric: "val_loss", op: ">", value: 2.5 }');
  if (raw.length > STOP_RULES_MAX) throw new HttpError(400, `stopWhen: at most ${STOP_RULES_MAX} rules`);
  const out: StopRule[] = [];
  raw.forEach((x, i) => {
    const at = `stopWhen rule ${i + 1}`;
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new HttpError(400, `${at}: an object like { kind: "value", metric: "val_loss", op: ">", value: 2.5 }`);
    const r = x as Record<string, unknown>;
    const kind = r.kind as StopRule['kind'];
    if (!STOP_RULE_KINDS.includes(kind)) throw new HttpError(400, `${at}: kind is one of ${STOP_RULE_KINDS.join(', ')}`);
    const does = r.does === undefined || r.does === null || r.does === '' ? 'stop' : r.does;
    if (does !== 'stop' && does !== 'tell') throw new HttpError(400, `${at}: does is "stop" (the default) or "tell"`);
    const rule: StopRule = { kind };
    const metric = typeof r.metric === 'string' ? r.metric.trim().slice(0, 100) : '';
    if (['value', 'plateau', 'behind'].includes(kind) && !metric) throw new HttpError(400, `${at}: ${kind} needs the metric, named as the log prints it`);
    if (metric && kind !== 'stall' && kind !== 'late') rule.metric = metric;
    const afterStep = number(r, 'afterStep', at, 0, 1e12);
    if (afterStep && (kind === 'value' || kind === 'plateau' || kind === 'behind')) rule.afterStep = afterStep;
    if (kind === 'value') {
      if (!OPS.includes(r.op as string)) throw new HttpError(400, `${at}: op is one of ${OPS.join(' ')}`);
      rule.op = r.op as StopRule['op'];
      rule.value = number(r, 'value', at, -1e300, 1e300, { need: true });
    } else if (kind === 'plateau') {
      rule.steps = number(r, 'steps', at, 1, 1e12, { need: true });
    } else if (kind === 'behind') {
      const than = typeof r.than === 'string' ? r.than.trim() : '';
      if (!than) throw new HttpError(400, `${at}: behind needs than, the id of the run to compare with`);
      const ref = getRun(db, than);
      if (!ref) throw new HttpError(400, `${at}: than is ${than}, and there is no such run`);
      if (o.machine && ref.remote?.machine !== o.machine) throw new HttpError(400, `${at}: a run sent to another machine can only be compared with a run on that machine (${than} is not)`);
      rule.than = than;
      const margin = number(r, 'margin', at, 0, 10);
      if (margin) rule.margin = margin;
      const times = number(r, 'times', at, 1, 1000, { integer: true });
      if (times !== undefined && times !== BEHIND_TIMES) rule.times = times;
    } else if (kind === 'stall') {
      rule.minutes = number(r, 'minutes', at, 0.1, 7 * 24 * 60, { need: true });
    } else if (kind === 'late') {
      if (!o.hours) throw new HttpError(400, `${at}: late compares its pace with the run’s time limit, so give hours (the run’s own) too`);
    }
    if (does === 'tell') rule.does = 'tell';
    out.push(rule);
  });
  return out.length ? out : undefined;
}

/** What a rule remembers between looks. */
export interface RuleState {
  /** The last point of the metric's series that has been looked at. */
  seenX?: number;
  /** plateau: the best so far and where it was. */
  bestV?: number;
  bestX?: number;
  /** behind: readings in a row that were behind. */
  behind?: number;
}

export interface Judging {
  rules: StopRule[];
  tracker: Pick<Tracker, 'last' | 'best' | 'series' | 'nan' | 'progress' | 'step'>;
  now: number;
  /** When this start of the run began, and when it last printed something. */
  startedAt?: number;
  outputAt: number;
  /** Its time limit, in hours. */
  hours?: number;
  better?: Record<string, 'max' | 'min'>;
  /** The kept series of the run `than` names. */
  reference(id: string): MetricSeries | undefined;
  /** The rules that have acted in this start (by their place in the list), and what each remembers. */
  acted: Set<number>;
  state: Map<number, RuleState>;
}

export interface Hit {
  index: number;
  rule: StopRule;
  /** What was found, in plain words: "val_loss was 3.12 at step 2,000, over 2.5". */
  text: string;
}

const stepWords = (x: number) => `step ${thousands(x)}`;
/** A length of time in words: "12 minutes", "3.4 hours". */
export const spanWords = (ms: number) => {
  const m = ms / 60_000;
  return m < 90 ? `${Math.max(1, Math.round(m))} minute${Math.round(m) === 1 ? '' : 's'}` : `${Math.round((m / 60) * 10) / 10} hours`;
};

/** The rules met now, not counting those that have acted. */
export function judge(j: Judging): Hit[] {
  const hits: Hit[] = [];
  const t = j.tracker;
  j.rules.forEach((rule, index) => {
    if (j.acted.has(index)) return;
    let st = j.state.get(index);
    if (!st) j.state.set(index, (st = {}));
    const hit = (text: string) => hits.push({ index, rule, text });
    const m = rule.metric ?? '';
    const ser = m ? t.series[m] : undefined;
    // The step it is at, as the metric's own readings say (a metric without steps counts its readings).
    const at = ser?.length ? ser[ser.length - 1][0] : t.step;
    const ready = rule.afterStep === undefined || (at !== undefined && at >= rule.afterStep);
    switch (rule.kind) {
      case 'value': {
        const v = t.last[m];
        if (typeof v !== 'number' || !ready) return;
        const op = rule.op!;
        const x = rule.value!;
        if (op === '>' ? v > x : op === '<' ? v < x : op === '>=' ? v >= x : v <= x) hit(`${m} was ${fmt(v)}${at !== undefined ? ` at ${stepWords(at)}` : ''}, ${OP_WORDS[op]} ${fmt(x)}`);
        return;
      }
      case 'plateau': {
        if (!ser?.length) return;
        const min = betterOf(m, j.better) === 'min';
        const first = st.seenX === undefined;
        for (const [x, v] of ser) {
          if (st.seenX !== undefined && x <= st.seenX) continue;
          if (st.bestV === undefined || (min ? v < st.bestV : v > st.bestV)) {
            st.bestV = v;
            st.bestX = x;
          }
        }
        st.seenX = ser[ser.length - 1][0];
        // Thinning may have taken the point of the best: from the first look, a window that starts now.
        const b = t.best[m];
        if (first && b !== undefined && st.bestV !== undefined && (min ? b < st.bestV : b > st.bestV)) {
          st.bestV = b;
          st.bestX = st.seenX;
        }
        if (!ready || st.bestX === undefined) return;
        const since = Math.max(st.bestX, rule.afterStep ?? st.bestX);
        if (st.seenX - since >= rule.steps!) hit(`${m} has had no new best in ${thousands(rule.steps!)} steps (the best, ${fmt(st.bestV)}, was at ${stepWords(st.bestX)}; now at ${stepWords(st.seenX)})`);
        return;
      }
      case 'behind': {
        const ref = j.reference(rule.than!)?.[m];
        if (!ser?.length || !ref?.length) return;
        const min = betterOf(m, j.better) === 'min';
        const margin = rule.margin ?? 0;
        const need = rule.times ?? BEHIND_TIMES;
        let last: { x: number; v: number; ref: number } | undefined;
        for (const [x, v] of ser) {
          if (st.seenX !== undefined && x <= st.seenX) continue;
          if (rule.afterStep !== undefined && x < rule.afterStep) {
            st.seenX = x;
            continue;
          }
          // Where the run it is compared with has not got to yet, nothing is said.
          const there = valueAt(ref, x);
          if (there === undefined || !Number.isFinite(there)) break;
          st.seenX = x;
          const worse = min ? v > there + margin * Math.abs(there) : v < there - margin * Math.abs(there);
          st.behind = worse ? (st.behind ?? 0) + 1 : 0;
          last = { x, v, ref: there };
        }
        if ((st.behind ?? 0) >= need && last) hit(`${m} was ${fmt(last.v)} at ${stepWords(last.x)}, behind run ${rule.than}’s ${fmt(last.ref)} there${margin ? ` by more than ${thousands(Math.round(margin * 10_000) / 100)}%` : ''}, ${need} readings in a row`);
        return;
      }
      case 'stall': {
        const idle = j.now - j.outputAt;
        if (idle > rule.minutes! * 60_000) hit(`No new output for ${spanWords(idle)}`);
        return;
      }
      case 'late': {
        const p = t.progress;
        if (!p || !j.hours || !j.startedAt || p.total <= 0 || p.done <= 0 || p.done >= p.total) return;
        const elapsed = j.now - j.startedAt;
        const share = p.done / p.total;
        if (share < 0.05 && elapsed < 10 * 60_000) return;
        const needs = elapsed / share;
        if (needs > j.hours * 3_600_000) hit(`At its pace (${Math.round(share * 100)}% in ${spanWords(elapsed)}) it needs about ${spanWords(needs)}, over its time limit of ${spanWords(j.hours * 3_600_000)}`);
        return;
      }
      case 'nan': {
        const names = m ? (t.nan.includes(m) || (m in t.last && !Number.isFinite(t.last[m])) ? [m] : []) : t.nan;
        if (!names.length) return;
        const k = names[0];
        hit(`${k} became ${Number.isNaN(t.last[k]) ? 'NaN' : 'infinite'}${t.step !== undefined ? ` at step ${thousands(t.step)}` : ''}`);
        return;
      }
    }
  });
  return hits;
}
