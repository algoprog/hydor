// What the page sends word suggestions' routes, checked: the counts of what suggestions did, the guesses judged, and a word
// kept as typed. (The engine checks them again; these give the page the messages of a 400 it always had.)
import { SUGGEST_BINS, SUGGEST_COUNT_KEYS, SUGGEST_PLANS, SUGGEST_USAGE_CAP, type SuggestCounts, type SuggestJudged, type SuggestPlan } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';

/** A body's counts, checked: whole numbers from 0 to the cap, nothing else in it but `judged`. A missing count is left out. */
export function cleanUsage(body: unknown): Partial<SuggestCounts> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Send the counts as an object');
  const b = body as Record<string, unknown>;
  for (const k of Object.keys(b)) if (k !== 'judged' && !(SUGGEST_COUNT_KEYS as readonly string[]).includes(k)) throw new HttpError(400, `${k}: not a count (${SUGGEST_COUNT_KEYS.join(', ')})`);
  const out: Partial<SuggestCounts> = {};
  for (const k of SUGGEST_COUNT_KEYS) {
    const v = b[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > SUGGEST_USAGE_CAP) throw new HttpError(400, `${k}: a whole number from 0 to ${SUGGEST_USAGE_CAP}`);
    out[k] = v;
  }
  return out;
}

/** The judged counts of a body, checked: the three plans only, each with `right` and `total` of 40 whole numbers, none right more often than counted. */
export function cleanJudged(body: unknown): SuggestJudged {
  const v = (body as Record<string, unknown> | null)?.judged;
  if (v === undefined) return {};
  const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!isObj(v)) throw new HttpError(400, `judged: an object by plan (${SUGGEST_PLANS.join(', ')})`);
  const out: SuggestJudged = {};
  for (const [plan, bins] of Object.entries(v)) {
    if (!(SUGGEST_PLANS as readonly string[]).includes(plan)) throw new HttpError(400, `judged.${plan}: not a plan (${SUGGEST_PLANS.join(', ')})`);
    if (!isObj(bins) || Object.keys(bins).sort().join() !== 'right,total') throw new HttpError(400, `judged.${plan}: { right, total }`);
    const list = (k: 'right' | 'total') => {
      const a = bins[k];
      if (!Array.isArray(a) || a.length !== SUGGEST_BINS || !a.every((n) => Number.isInteger(n) && n >= 0 && n <= SUGGEST_USAGE_CAP))
        throw new HttpError(400, `judged.${plan}.${k}: ${SUGGEST_BINS} whole numbers from 0 to ${SUGGEST_USAGE_CAP}`);
      return a as number[];
    };
    const right = list('right');
    const total = list('total');
    if (right.some((n, i) => n > total[i])) throw new HttpError(400, `judged.${plan}: more right than judged`);
    out[plan as SuggestPlan] = { right: [...right], total: [...total] };
  }
  return out;
}

/** The word as it is compared and kept: NFC, lower case. */
export const keptForm = (w: string) => w.normalize('NFC').toLowerCase();

/** A word to keep, checked: letters, marks and apostrophes only, 1 to 64 characters (after trimming); NFC and lower case. */
export function cleanWord(v: unknown): string {
  const w = typeof v === 'string' ? v.trim().normalize('NFC') : '';
  if (!w || [...w].length > 64 || !/^[\p{L}\p{M}'’ʼ]+$/u.test(w)) throw new HttpError(400, 'word: one word');
  return keptForm(w);
}
