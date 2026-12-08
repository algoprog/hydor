// The check behind a model step's `grounded: true`: every number the model wrote must be in what it was given.
// A model writing a report from a log can invent or misremember a number (0.83 for 0.38, a 12% nobody measured);
// this finds the numbers of an answer that its inputs do not support, so the step can ask again and the run can say so.
// Pure functions, no I/O: tested in grounded-test.ts.

import type { AnswerField } from '../../shared/apps.ts';

/** One number as it was written. */
interface Num {
  /** As written ("+0.012", "43.1%", "2x"). */
  text: string;
  /** Its size, without its sign. */
  value: number;
  /** The size of its last written place (0.001 for 0.431, 1 for 1200). */
  unit: number;
  percent: boolean;
  /** Written with a + or − (or ±) straight before it: a difference, or a change. */
  signed: boolean;
  /** Written as a multiple ("2x", "1.5×"). */
  times: boolean;
  /** Followed by "points", "pp" or "pts": a difference of two percentages. */
  points: boolean;
  /** Where the words before it say it is a change ("up 12%", "improved by 3.4%"). */
  change: boolean;
  /** An integer with no sign, no percent and no multiple: a count or a year, when small. */
  plain: boolean;
  integer: boolean;
}

/** What a number of an answer is called in a report: where it stands and as written. */
export interface Ungrounded {
  /** The answer field it is in ("results", "results[2]", "rows[1].mrr"). */
  field: string;
  /** As written. */
  text: string;
}

/** At most this many distinct numbers of the inputs go into differences and ratios: the work is its square. */
export const MOST_PAIRED = 300;
/** Numbers beyond these are not looked at: a prompt of 100,000 characters has at most a few thousand. */
const MOST_INPUT_NUMBERS = 20_000;
const MOST_ANSWER_NUMBERS = 2_000;

const MONTHS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
// Dates and times say nothing a model can invent harmfully: they are taken out before numbers are looked for.
const DATES = [
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g,
  /\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/g,
  /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?/gi,
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s*[–-]\\s*\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTHS}(?:\\s+\\d{4})?`, 'gi'),
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTHS}(?:,?\\s+\\d{4})?`, 'gi'),
  new RegExp(`\\b${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*[–-]\\s*\\d{1,2}(?:st|nd|rd|th)?)?(?:,?\\s+\\d{4})?\\b`, 'gi'),
];
const CHANGE_WORDS = /\b(?:up|down|higher|lower|more|less|faster|slower|better|worse|improv\w*|increas\w*|decreas\w*|drop\w*|gain\w*|reduc\w*|grew|grow\w*|fell|fall\w*|rise|rose|risen|cut|boost\w*|gap)\s+(?:by\s+|of\s+|about\s+|roughly\s+|nearly\s+|almost\s+)?(?:from\s+)?$/i;
// A unit written straight after a number leaves it a measurement; any other word does not ("7B", "10k", "3rd", "H100").
const UNIT_AFTER = /^(?:ms|s|sec|secs|min|mins|h|hr|hrs|d|kb|mb|gb|tb|px|pt|pts|pp|usd|eur|gbp|bps|hz|khz|mhz|ghz)\b/i;

/** A number written as text, to a value and the size of its last place. */
function parseNumber(raw: string): { value: number; unit: number; integer: boolean } | null {
  let s = raw.replace(/\s/g, '');
  // 1,250 and 1,250,000.5 are thousands; 0,43 and 3,5 are a decimal comma.
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d+(?:[eE][+-]?\d+)?$/.test(s)) s = s.replace(',', '.');
  const m = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m) return null;
  const decimals = m[2]?.length ?? 0;
  const exp = m[3] ? Number(m[3]) : 0;
  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  return { value, unit: 10 ** (exp - decimals), integer: decimals === 0 && exp >= 0 };
}

const MAGNITUDE: Record<string, number> = { k: 1e3, thousand: 1e3, million: 1e6, mn: 1e6, billion: 1e9, bn: 1e9, trillion: 1e12 };
const NUMBER = /(?<sign>[+\-−±]?)(?<num>[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?(?:[eE][+-]?\d+)?|\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?)(?<mag>\s?(?:k|K|M|mn|bn|thousand|million|billion|trillion)(?![A-Za-z0-9_]))?(?<pct>\s?%)?/g;

/**
 * The numbers of a text. For an answer (`answer`), a number that is part of a name or an identifier (E7, v2, GPT-4,
 * nDCG@10, run_0042, a version 1.2.3, a date, a time) is left out, as are the years 1900–2100 and the counts up to 12,
 * which a model may well count out itself. For the inputs, every number counts: more of them only help.
 */
function numbersOf(text: string, answer: boolean, most: number): Num[] {
  let t = text;
  if (answer) {
    const blank = (m: string) => ' '.repeat(m.length);
    t = t.replace(/https?:\/\/\S+/g, blank);
    for (const d of DATES) t = t.replace(d, blank);
    // A list's own numbering ("1. Done", "2) Next").
    t = t.replace(/^([ \t]*)(\d{1,3})(?=[.)]\s)/gm, (_m, a: string, n: string) => a + ' '.repeat(n.length));
  }
  const out: Num[] = [];
  NUMBER.lastIndex = 0;
  for (let m = NUMBER.exec(t); m && out.length < most; m = NUMBER.exec(t)) {
    const start = m.index;
    let sign = m.groups!.sign;
    const raw = m.groups!.num;
    const pct = !!m.groups!.pct;
    const end = start + m[0].length;
    const tail = t.slice(end);
    if (answer) {
      const b = start > 0 ? t[start - 1] : '';
      // A sign counts after a space, a bracket or the start only: "5-6" is a range, "GPT-4" a name.
      if (sign && b && !/[\s([{:;,>"“'‘=→]/.test(b)) {
        if ((sign === '-' || sign === '−') && !/[\p{L}_]/u.test(b)) sign = '';
        else continue;
      }
      const prev = start + sign.length > 0 ? t[start + sign.length - 1] : undefined;
      // Part of a name or an identifier: E7, v2, nDCG@10, run_0042, #12, a path.
      if (!sign && prev && /[\p{L}\p{N}_@#/\\]/u.test(prev)) continue;
      // Part of a version or an address ("1.2.3"), or run into letters ("3rd", "7B", "10k", "H100") unless a unit or a multiple.
      if (/^\.\d/.test(tail) || (prev === '.' && /\d/.test(t[start + sign.length - 2] ?? ''))) continue;
      if (/^[\p{L}_]/u.test(tail) && !/^[x×](?![\p{L}\p{N}_])/iu.test(tail) && !UNIT_AFTER.test(tail)) continue;
      // "3-day", "24-hour": a count inside a compound word.
      if (!pct && /^[-–]\p{L}/u.test(tail)) continue;
    }
    const parsed = parseNumber(raw);
    if (!parsed) continue;
    // "40k", "1.2 million": the same number as 40,000 and 1,200,000.
    const word = m.groups!.mag?.trim();
    const mag = word ? MAGNITUDE[word === 'M' ? 'million' : word.toLowerCase()] : undefined;
    if (mag) (parsed.value *= mag, (parsed.unit *= mag), (parsed.integer = false));
    const times = !pct && /^\s?[x×](?![\p{L}\p{N}_])/iu.test(tail);
    const points = /^\s*(?:pp\b|pts\b|points?\b|percentage points?\b|percent points?\b)/i.test(tail);
    const signed = !!sign;
    const numStart = start + (m.groups!.sign.length ? m.groups!.sign.length : 0);
    const num: Num = {
      text: t.slice(sign ? start : numStart, end + (times ? /^\s?[x×]/i.exec(tail)![0].length : 0)).trim(),
      value: parsed.value,
      unit: parsed.unit,
      percent: pct,
      signed,
      times,
      points,
      change: !signed && pct && CHANGE_WORDS.test(t.slice(Math.max(0, start - 40), start)),
      integer: parsed.integer,
      plain: !signed && !pct && !times && parsed.integer,
    };
    if (answer && num.plain && !points && (num.value <= 12 || (!/,/.test(raw) && num.value >= 1900 && num.value <= 2100))) continue;
    out.push(num);
  }
  return out;
}

/** The numbers of a text as a program can compare them: a big one is not its value alone. */
const close = (a: number, b: number, unit: number) => Math.abs(a - b) <= unit / 2 + Math.max(Math.abs(a), Math.abs(b), 1) * 1e-12;

/** What the inputs hold, ready to be compared against. */
export interface Inputs {
  all: Num[];
  /** Distinct values, the ones that are not small counts first, at most MOST_PAIRED: what differences and ratios are made of. */
  paired: number[];
}

/** Takes the numbers out of the text a step was given. */
export function inputsOf(given: string): Inputs {
  const all = numbersOf(given, false, MOST_INPUT_NUMBERS);
  const seen = new Set<number>();
  const distinct: number[] = [];
  for (const n of all) if (!seen.has(n.value)) (seen.add(n.value), distinct.push(n.value));
  const big = distinct.filter((v) => !Number.isInteger(v) || v > 12);
  const small = distinct.filter((v) => Number.isInteger(v) && v <= 12);
  return { all, paired: [...big, ...small].slice(0, MOST_PAIRED) };
}

/** Whether one number of an answer is supported by the inputs: the same, a difference or a ratio of two of them. */
function supported(n: Num, inputs: Inputs): boolean {
  const x = n.value;
  const u = n.unit;
  // The same value at the answer's precision; a percentage is a fraction written ×100 (0.83 supports 83%, 43.1% supports 0.431).
  for (const i of inputs.all) {
    if (close(i.value, x, u)) return true;
    if (n.percent && !i.percent && close(i.value * 100, x, u)) return true;
    if (!n.percent && i.percent && close(i.value / 100, x, u)) return true;
  }
  const p = inputs.paired;
  // A difference (+0.012, -3 points, +2.5%): two numbers of the inputs a gap apart; a percentage may be a gap of two fractions.
  if (n.signed || n.points) {
    for (let a = 0; a < p.length; a++)
      for (let b = a + 1; b < p.length; b++) {
        const d = Math.abs(p[a] - p[b]);
        if (close(d, x, u) || ((n.percent || n.points) && close(d * 100, x, u)) || (!n.percent && close(d / 100, x, u))) return true;
      }
  }
  // A multiple ("2x"): one input over another.
  if (n.times) {
    for (let a = 0; a < p.length; a++)
      for (let b = 0; b < p.length; b++) if (a !== b && p[b] !== 0 && close(p[a] / p[b], x, u)) return true;
  }
  // A change in percent ("+6.5%", "up 12%"): one input against another.
  if (n.percent && (n.signed || n.change || n.points)) {
    for (let a = 0; a < p.length; a++)
      for (let b = 0; b < p.length; b++) {
        if (a === b || p[b] === 0) continue;
        const r = p[a] / p[b];
        if (close(Math.abs(r - 1) * 100, x, u) || close(r * 100, x, u)) return true;
      }
  }
  return false;
}

/** The text of an answer's value with where each part is: strings as they are, numbers as written. */
function textsOf(v: unknown, at: string, out: { at: string; text: string }[], depth = 0) {
  if (v === null || v === undefined || depth > 8) return;
  if (typeof v === 'string') out.push({ at, text: v });
  else if (typeof v === 'number') out.push({ at, text: Number.isFinite(v) ? String(v) : '' });
  else if (Array.isArray(v)) v.forEach((x, i) => textsOf(x, `${at}[${i}]`, out, depth + 1));
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) textsOf(x, depth === 0 ? k : `${at}.${k}`, out, depth + 1);
}

/**
 * The numbers of a model's answer that the text it was given does not support, each with the field it is in.
 * `given` is everything the model read: its instructions with the data filled in (the numbers of the instructions
 * themselves are in it, so they count as given). `answer` is its outputs by field id (or `{ text }`); fields typed
 * date or yes/no are not looked at. A number is supported when the inputs hold the same value at the answer's own
 * precision, or: for a percentage, the same fraction (0.83 and 83%); for a signed number (+0.012) or one in points,
 * a difference of two of them; for a multiple (2x), a ratio of two; for a percentage change (+6.5%, "up 12%"), the
 * change from one to another. Ignored: years 1900–2100, counts up to 12, dates and times, and numbers that are part of
 * a name (E7, v2, GPT-4, nDCG@10, run ids, versions).
 */
export function ungroundedNumbers(given: string, answer: Record<string, unknown>, fields?: AnswerField[]): Ungrounded[] {
  const skip = new Set((fields ?? []).filter((f) => f.type === 'date' || f.type === 'yesno' || f.type === 'url' || f.type === 'media').map((f) => f.id));
  const texts: { at: string; text: string }[] = [];
  for (const [k, v] of Object.entries(answer)) if (!skip.has(k)) textsOf(v, k, texts);
  let inputs: Inputs | null = null;
  const missing: Ungrounded[] = [];
  let looked = 0;
  for (const t of texts) {
    if (looked >= MOST_ANSWER_NUMBERS) break;
    for (const n of numbersOf(t.text, true, MOST_ANSWER_NUMBERS - looked)) {
      looked++;
      inputs ??= inputsOf(given);
      if (!supported(n, inputs)) missing.push({ field: t.at, text: n.text });
    }
  }
  return missing;
}

/** The numbers as a person reads them in a line: "0.83, 12%" (each once, at most a dozen). */
export function listNumbers(missing: Ungrounded[]): string {
  const seen = [...new Set(missing.map((m) => m.text))];
  return seen.slice(0, 12).join(', ') + (seen.length > 12 ? `, and ${seen.length - 12} more` : '');
}
