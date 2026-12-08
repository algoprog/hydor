// What the Evolve pages say and draw, worked out from the records: an evolution's state in words (its header, its row on
// the evaluation's page, its line in the column), how a try stands to the start, what its score cell reads, and the
// points of the chart. No React here: evolveWords-test.ts checks it. Sentences are plain template strings, which the
// page's translator takes whole.
import type { Candidate, CandidateReview, Evolution, ReviewVerdict } from '@shared/evolve';
import { HELD_WHY } from '@shared/experiments';
import type { Evaluation } from '@shared/evaluations';
import { LOCALE } from '../../i18n/locale';
import { num, took } from './api';
import { meanStd, small, type Standing } from './evalWords';
import { nightStatus, nightStatusPlain, saidByStatus } from './nightWords';

export const EVOLVE_ABOUT = 'Hydor tries many small changes to the files you name, scores each with the evaluation, and keeps the best. Your own files are not touched.';
export const TAKE_ABOUT = 'This makes a branch in your repository with this version. The files you have checked out are not touched.';
export const FINAL_UNSEEN = 'The final test has not seen this version: take it, check its branch out, then run the final test from the evaluation’s page.';

/** Working now: its tries are being made. */
export const isGoing = (e: Pick<Evolution, 'status'>) => e.status === 'starting' || e.status === 'running';
export const isEnded = (e: Pick<Evolution, 'status'>) => e.status === 'done' || e.status === 'stopped' || e.status === 'failed';

const count = (n: number) => n.toLocaleString(LOCALE);

/** What it is for, else the files it changes. */
export const evolveTitle = (e: Pick<Evolution, 'aim' | 'files'>) => e.aim?.trim() || e.files.join(', ');

export const triedWords = (e: Pick<Evolution, 'tried' | 'candidates'>) => `${count(e.tried)} of ${count(e.candidates)} tried`;
export const failedWords = (n: number) => `${count(n)} failed`;
export const askedWords = (n: number) => (n === 1 ? 'A model was asked 1 time' : `A model was asked ${count(n)} times`);

/** The first paragraph of why something failed, and the rest of it (the end of a log). */
export function splitWhy(why: string | undefined): { first: string; rest: string } {
  const text = (why ?? '').trim();
  const at = text.indexOf('\n\n');
  return at < 0 ? { first: text, rest: '' } : { first: text.slice(0, at), rest: text.slice(at + 2) };
}

/** Why one that is done ended, in a sentence of its own. */
export function doneWords(why: string | undefined): string {
  let m = /^No new best in the last (\d+)$/.exec(why ?? '');
  if (m) return `Done: no new best in the last ${m[1]}`;
  m = /^(\d+) tried$/.exec(why ?? '');
  if (m) return `Done: all ${m[1]} tried`;
  if (/^Its .+ hours? (is|are) up$/.test(why ?? '')) return 'Done: its time is up';
  return 'Done';
}

/** The time it has been working, with what passed since it was read while it still works (not while it waits for the night). */
export const workedMs = (e: Pick<Evolution, 'activeMs' | 'status' | 'waits'>, readAt: number, now = Date.now()) => e.activeMs + (e.status === 'running' && !e.waits ? Math.max(0, now - readAt) : 0);

export interface StateLine {
  tone: 'going' | 'waiting' | 'paused' | 'done' | 'stopped' | 'failed';
  /** The parts of the line, joined with " · ". */
  parts: string[];
  /** Why it was paused by the app or failed, as the server says it. */
  why?: string;
}

/** The line under its title. `ms`: the time it has worked. */
export function stateLine(e: Evolution, ms: number): StateLine {
  // A night evolution by day, in the words a night run waits with (the whole reason when there is no night to name).
  if (e.waits && (e.status === 'starting' || e.status === 'running'))
    return { tone: 'waiting', parts: [saidByStatus(e.waits) ? nightStatus(e.waits) : e.waits, ...(e.status === 'running' ? [triedWords(e), ...(e.failed ? [failedWords(e.failed)] : [])] : [])] };
  if (e.status === 'starting') return { tone: 'going', parts: ['Starting', 'scoring the start first'] };
  if (e.status === 'running') return { tone: 'going', parts: ['Running', triedWords(e), ...(e.failed ? [failedWords(e.failed)] : []), took(ms)] };
  if (e.status === 'paused') return { tone: 'paused', parts: ['Paused'], ...(e.why ? { why: e.why } : {}) };
  if (e.status === 'done') return { tone: 'done', parts: [doneWords(e.why)] };
  if (e.status === 'stopped') return { tone: 'stopped', parts: [e.why || 'Stopped'] };
  return { tone: 'failed', parts: ['Failed:'], why: e.why };
}

/** How something stands to the start, from its gain (positive is better), in the words an evaluation's scores use. */
export function gainStanding(gain: number | undefined, start?: number): Standing | null {
  if (gain === undefined || !Number.isFinite(gain)) return null;
  // Rounding is no difference.
  if (Math.abs(gain) <= 1e-12 * Math.max(1, Math.abs(start ?? 0))) return { tone: 'same', long: 'The same as the start', short: 'same as the start' };
  const by = small(Math.abs(gain), 3);
  return gain > 0 ? { tone: 'better', long: `${by} better than the start`, short: `${by} better` } : { tone: 'worse', long: `${by} worse than the start`, short: `${by} worse` };
}

/** Every score it waits for is held at the limit on agents' GPU hours: it waits for you. */
export const heldSearch = (e: Pick<Evolution, 'status' | 'waits'>) => isGoing(e) && !!e.waits?.startsWith(HELD_WHY);

/** A search holding still (held at that limit, or a night evolution by day): the words a run waits with, else null. */
export const waitsWords = (e: Pick<Evolution, 'status' | 'waits'>): string | null => (heldSearch(e) ? 'Waits for you' : e.waits && isGoing(e) ? nightStatusPlain(e.waits) : null);

/** Its row on the evaluation's page: its state, and for one that is done, what came of it. */
export function rowWords(e: Evolution & { bestGain?: number }): { text: string; standing: Standing | null } {
  const plain = (text: string) => ({ text, standing: null });
  const waits = waitsWords(e);
  // Joined, not one template: the translator takes the two parts one by one.
  if (waits) return plain(e.status === 'running' ? [waits, triedWords(e)].join(' · ') : waits);
  if (e.status === 'starting') return plain('Starting');
  // Written out whole: "Running · {0}" lost to the scores' "Running · {0} of {1}", which left "tried" untranslated.
  if (e.status === 'running') return plain(`Running · ${count(e.tried)} of ${count(e.candidates)} tried`);
  if (e.status === 'paused') return plain(`Paused · ${triedWords(e)}`);
  if (e.status === 'stopped') return plain('Stopped');
  if (e.status === 'failed') return plain('Failed');
  const standing = gainStanding(e.bestGain, e.start?.mean);
  return standing ? { text: 'Done', standing } : plain(e.best ? 'Done' : 'Done · nothing beat the start');
}

/** The second line of its evaluation in the column while it works. */
export const columnWords = (e: Pick<Evolution, 'tried' | 'candidates' | 'status' | 'waits'>) => waitsWords(e) ?? `Evolving · ${count(e.tried)} of ${count(e.candidates)}`;

/** The one working on each evaluation, by the evaluation's id (the newest, when there are two). */
export function evolvingBy<T extends Evolution>(list: T[]): Map<string, T> {
  const by = new Map<string, T>();
  for (const e of list) if (isGoing(e) && !by.has(e.evaluation)) by.set(e.evaluation, e);
  return by;
}

export interface TryScore {
  /** The number, with its spread once every seed was run. */
  value: string;
  /** What is being done with it now, or what the number is worth. */
  note: string;
  failed: boolean;
  /** Failed because the reviewer did not count it: its score is kept and shown. */
  notCounted?: true;
}

/** A try the reviewer did not count: it failed, with its scores kept, and is neither a best nor built on. */
export const notCounted = (c: Pick<Candidate, 'status' | 'review'>) => c.status === 'failed' && c.review?.verdict === 'gaming';

/** The reviewer's reason of a try that was not counted, without the "Not counted: " the server begins it with. */
export const notCountedWhy = (why: string | undefined) => (why ?? '').replace(/^Not counted:\s*/, '');

/** A try's score cell. `seeds`: how many the start was scored with (one: the first score is the whole score). */
export function tryScore(c: Pick<Candidate, 'status' | 'quick' | 'full' | 'review'>, seeds: number): TryScore {
  const quick = c.quick ? num(c.quick.value) : '';
  if (notCounted(c)) return { value: c.full ? meanStd(c.full) : quick, note: '', failed: true, notCounted: true };
  if (c.status === 'failed') return { value: '', note: '', failed: true };
  if (c.status === 'proposing') return { value: '', note: 'Writing a change…', failed: false };
  if (c.status === 'scoring') return { value: '', note: 'Scoring…', failed: false };
  if (c.status === 'checking') return { value: quick, note: 'Checking with all seeds…', failed: false };
  // It has its full score already, and counts once the reviewer has said it is fine.
  if (c.status === 'reviewing') return { value: c.full ? meanStd(c.full) : quick, note: 'Being reviewed…', failed: false };
  if (c.full) return { value: meanStd(c.full), note: '', failed: false };
  return { value: quick, note: quick && seeds > 1 ? 'first seed only' : '', failed: false };
}

// ---- the reviewer's word on a try ----------------------------------------------------------------------------------------

export interface ReviewPill {
  text: string;
  /** Its colour: not counted is an error, a doubt a warning, the rest is quiet. */
  tone: 'err' | 'warn' | 'muted';
}

const VERDICT_WORDS: Record<ReviewVerdict, string> = { gaming: 'Not counted', doubtful: 'Doubtful', unreviewed: 'Not reviewed', fine: 'Reviewed' };

/** What the person did with it, else what the reviewer said, in a word. */
export const reviewWord = (r: CandidateReview) => (r.counted ? 'Counted by you' : VERDICT_WORDS[r.verdict]);

/** The pill beside a try in the list: none for one the reviewer found fine. */
export function reviewPill(r: CandidateReview | undefined): ReviewPill | null {
  if (!r) return null;
  if (r.counted) return { text: 'Counted by you', tone: 'muted' };
  if (r.verdict === 'gaming') return { text: VERDICT_WORDS.gaming, tone: 'err' };
  if (r.verdict === 'doubtful') return { text: VERDICT_WORDS.doubtful, tone: 'warn' };
  if (r.verdict === 'unreviewed') return { text: VERDICT_WORDS.unreviewed, tone: 'muted' };
  return null;
}

const gb = (n: number) => n.toLocaleString(LOCALE, { maximumFractionDigits: 1 });

/** What the app measured of its runs that the reviewer was told, as short sentences: only what stands out. `metric`: the evaluation's number. */
export function reviewFacts(r: CandidateReview | undefined, metric: string | undefined): string[] {
  const f = r?.facts;
  const name = metric ?? '';
  const out: string[] = [];
  if (f?.namesMetric && f.namesMetric.count > 0) out.push(f.namesMetric.count === 1 ? `Its change adds 1 line that names ${name}` : `Its change adds ${count(f.namesMetric.count)} lines that name ${name}`);
  if (f?.ms && f.ms.start > 0) {
    const ratio = f.ms.its / f.ms.start;
    if (ratio < 0.5 || ratio > 2) out.push(`Its runs took ${took(f.ms.its)}, the start's ${took(f.ms.start)}`);
  }
  if (f?.gpuGb && f.gpuGb.its < f.gpuGb.start / 2) out.push(`Its runs used at most ${gb(f.gpuGb.its)} GB of GPU memory, the start's ${gb(f.gpuGb.start)} GB`);
  if (f?.printedMore) out.push(`It printed ${name} more than once in a run, where the start printed it once`);
  return out;
}

/** The lines of its change that name the metric, for a block of their own. */
export const reviewLines = (r: CandidateReview | undefined): string[] => r?.facts?.namesMetric?.lines ?? [];

export const modelWords = (m: Candidate['model']) => (m === 'strong' ? 'Strong' : 'Quick');
export const builtOnWords = (n: number | undefined) => (n === undefined ? 'The start' : `#${n}`);

/** What evolve_get answered, as its step in a conversation says it: the state and the best so far, in one line. */
export function readWords(out: { status?: Evolution['status']; why?: string; tried?: number; candidates?: number; best?: { gain?: number } | null } | null): string {
  if (!out?.status) return '';
  const counts = out.tried !== undefined && out.candidates !== undefined;
  const state =
    out.status === 'running' || out.status === 'paused'
      ? `${out.status === 'running' ? 'Running' : 'Paused'}${counts ? ` · ${triedWords(out as Evolution)}` : ''}`
      : out.status === 'starting'
        ? 'Starting'
        : out.status === 'done'
          ? 'Done'
          : out.status === 'stopped'
            ? 'Stopped'
            : 'Failed';
  const best = gainStanding(out.best?.gain);
  if (best) return `${state} · best is ${best.long}`;
  if (out.status === 'running' || out.status === 'paused') return `${state} · nothing better yet`;
  return out.status === 'done' ? `${state} · nothing beat the start` : state;
}

// ---- the chart ------------------------------------------------------------------------------------------------------

export interface ChartPoint {
  n: number;
  id: string;
  value: number;
  /** Checked with all seeds; else only its first, quick score. */
  full: boolean;
  /** Counted: scored, and past its review (one still being reviewed is drawn, but raises nothing). */
  scored: boolean;
}

export interface ChartData {
  points: ChartPoint[];
  /** Failed tries, those the reviewer did not count marked as such. */
  failed: { n: number; id: string; notCounted?: true }[];
  /** The best so far, as steps: from try 0 (the start) on, the number of each try that raised it. */
  steps: { n: number; value: number }[];
  start?: number;
  /** The last try's number. */
  last: number;
  /** The values the axis spans; a point outside is drawn at its edge. */
  lo: number;
  hi: number;
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** What the chart draws, from the tries in any order. */
export function chartData(candidates: Candidate[], start: number | undefined, better: Evaluation['better']): ChartData {
  const points: ChartPoint[] = [];
  const failed: ChartData['failed'] = [];
  let last = 0;
  for (const c of [...candidates].sort((a, b) => a.n - b.n)) {
    last = c.n;
    if (c.status === 'failed') failed.push({ n: c.n, id: c.id, ...(notCounted(c) ? { notCounted: true as const } : {}) });
    else if (c.full) points.push({ n: c.n, id: c.id, value: c.full.mean, full: true, scored: c.status === 'scored' });
    else if (c.quick) points.push({ n: c.n, id: c.id, value: c.quick.value, full: false, scored: c.status === 'scored' });
  }
  const steps: ChartData['steps'] = [];
  if (start !== undefined) {
    const dir = better === 'higher' ? 1 : -1;
    let best = start;
    steps.push({ n: 0, value: start });
    for (const p of points)
      if (p.full && p.scored && dir * (p.value - best) > 0) {
        best = p.value;
        steps.push({ n: p.n, value: best });
      }
  }
  // The values that matter always show: the start and the best. Of many tries, a few far off are not let to flatten the rest.
  const values = points.map((p) => p.value).sort((a, b) => a - b);
  const must = steps.map((s) => s.value);
  let lo = Math.min(...values, ...must);
  let hi = Math.max(...values, ...must);
  if (values.length >= 20) {
    const a = Math.min(quantile(values, 0.05), ...must);
    const b = Math.max(quantile(values, 0.95), ...must);
    const room = (b - a) * 0.6;
    lo = Math.max(lo, a - room);
    hi = Math.min(hi, b + room);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    lo = 0;
    hi = 1;
  }
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
  return { points, failed, steps, start, last, lo: lo - pad, hi: hi + pad };
}

/** Changes whenever something a try shows changes: a row is drawn again only then. */
export const trySign = (c: Candidate) =>
  `${c.status}|${c.summary}|${c.why ?? ''}|${c.quick?.value ?? ''}|${c.full?.mean ?? ''}|${c.full?.std ?? ''}|${c.gain ?? ''}|${c.bestWhenScored ? 1 : 0}|${c.model}|${c.parent ?? ''}|${c.review?.verdict ?? ''}|${c.review?.counted?.at ?? ''}`;

/** The newly read tries, with those that did not change kept as the very objects they were. */
export function keepSame(before: Candidate[], read: Candidate[]): Candidate[] {
  const had = new Map(before.map((c) => [c.id, c]));
  let same = before.length === read.length;
  const out = read.map((c, i) => {
    const old = had.get(c.id);
    const kept = old && trySign(old) === trySign(c) ? old : c;
    if (kept !== before[i]) same = false;
    return kept;
  });
  return same ? before : out;
}
