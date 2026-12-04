// Values made calm before they are compared, so that what moves on every load is no change: spaces, "5 minutes ago",
// counters ("1,204 watching"), clocks and countdowns, "updated on …" stamps, tokens, and, for a whole page watched for any
// change, every date and time. Two loads a minute apart, taken when a watch is made, teach what else differs there
// (`learnMasks`), and that place is masked from then on. The value you see and the rules judge is never masked.

/** A place that differs from load to load: the words just before and after it, and how many words it may be. */
export interface Mask {
  pre: string[];
  post: string[];
  max: number;
}

const MASKS_MAX = 20;
const HUNK_MAX = 8;

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?![a-z])\\.?';
const WEEKDAY = '(?:(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\\.?,?\\s+)?';
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
const DATE = `${WEEKDAY}(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}|${DAY}\\.?\\s+${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+(?:${DAY}(?!\\d)(?:,?\\s+\\d{4})?|\\d{4})|today|yesterday)`;
const ZONE = '(?:\\s*(?:utc|gmt|cet|cest|eet|eest|bst|pst|pdt|est|edt|ist|jst)(?![a-z])(?:[+-]\\d{1,2}(?::?\\d{2})?)?)?';
const TIME = `(?:\\d{1,2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:\\s*[ap]\\.?m\\.?(?![a-z]))?(?:z(?![a-z])|[+-]\\d{2}:?\\d{2})?${ZONE}|\\d{1,2}\\s*[ap]\\.?m\\.?(?![a-z])${ZONE})`;
const WHEN = `(?:${DATE}(?:(?:\\s+at\\s+|\\s*[,@|·–-]\\s*|t|\\s+)${TIME})?|${TIME}(?:(?:\\s+on\\s+|\\s*[,|·–-]\\s*|\\s+)${DATE})?)`;

const UNIT = '(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)';

/** Each pattern and what stands in its place. */
const ALWAYS: [RegExp, string][] = [
  // "updated 4 June, 12:03", "as of 12:03", "Server time: 2026-01-02 03:04:05"
  [new RegExp(`((?:last\\s+)?(?:updated|refreshed|checked|modified|synced|as of|posted|published|server time|page generated|generated|retrieved)(?:\\s+(?:on|at))?\\s*[:\\-–]?\\s*)${WHEN}`, 'giu'), '$1·'],
  // "5 minutes ago", "an hour ago", "3h ago", "just now", and the same in the app's other languages.
  [new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:\\d+|an?|one|a few)\\s*${UNIT}|\\d+\\s*[smhdwy]|moments?)\\s+ago(?![\\p{L}])`, 'giu'), '· ago'],
  [/(?<![\p{L}])(?:just now|gerade eben|ahora mismo|à l’instant|à l'instant|agora mesmo|μόλις τώρα|たった今|刚刚)(?![\p{L}])/giu, '· ago'],
  [/(?<![\p{L}])(?:vor|hace|il y a|há)\s+(?:\d+|einer?|einem|wenigen|unos|unas|una?|quelques|une|alguns|algumas|uma?)\s+(?:sekunden?|minuten?|stunden?|tag(?:en)?|wochen?|monat(?:en)?|jahr(?:en)?|segundos?|minutos?|horas?|días?|dias?|semanas?|mes(?:es)?|mês|meses|años?|anos?|secondes?|minutes?|heures?|jours?|semaines?|mois|ans?)(?![\p{L}])/giu, '· ago'],
  [/πριν\s+(?:από\s+)?(?:\d+|ένα|μία|λίγα|λίγες)\s+(?:δευτερόλεπτ|λεπτ|ώρ|ημέρ|μέρ|εβδομάδ|μήν|χρόν)\p{L}*/giu, '· ago'],
  [/\d+\s*(?:秒|分|分钟|時間|小时|日|天|週間|周|か月|个月|年)\s*(?:前|ago)/gu, '· ago'],
  // Countdowns: "2d 4h 13m 5s", "02 Days 13 Hrs 45 Mins", "3 hours 12 minutes left"
  [/(?<![\p{L}\p{N}])(?:\d+\s*(?:d|days?)\s*[:,]?\s*)?\d+\s*(?:h|hrs?|hours?)\s*[:,]?\s*\d+\s*(?:m|mins?|minutes?)(?:\s*[:,]?\s*\d+\s*(?:s|secs?|seconds?))?(?![\p{L}\p{N}])/giu, '·'],
  [/(?<![\p{L}\p{N}])\d+\s*(?:m|mins?|minutes?)\s*[:,]?\s*\d+\s*(?:s|secs?|seconds?)(?![\p{L}\p{N}])/giu, '·'],
  [new RegExp(`(?<![\\p{L}\\p{N}])(?:\\d+\\s*${UNIT}[\\s,]+(?:and\\s+)?)*\\d+\\s*${UNIT}\\s+(?=(?:left|remaining|to go)(?![\\p{L}]))`, 'giu'), '· '],
  // A clock that shows seconds.
  [/(?<![\d:])\d{1,2}:\d{2}:\d{2}(?:[.,]\d+)?(?![\d:])/g, '·'],
  // Counters: "1,204 watching", "12 people are viewing this", "3.4k views", "7 in carts"
  [/\d(?:[\d.,]*\d)?\s?[km]?\+?(?=\s*(?:(?:other\s+)?(?:people|users|shoppers|visitors|persons)\s+)?(?:(?:are|is)\s+)?(?:(?:currently|now)\s+)?(?:watching|viewing|looking|browsing|online|here now|views?|viewers?|reads?|visitors?|in (?:their\s+)?(?:carts?|baskets?)|have (?:this|it) in (?:their\s+)?(?:carts?|baskets?)|(?:sold|bought) in the (?:last|past)\s)(?![\p{L}]))/giu, '#'],
  [/((?<![\p{L}])(?:views|viewed|reads|visitors|watchers)\s*:\s*)\d(?:[\d.,]*\d)?\s?[km]?/giu, '$1#'],
  // Tokens, nonces, ids that are made anew.
  [/(?<![\w-])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![\w-])/gi, '·'],
  [/(?<![0-9a-z])(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{16,}(?![0-9a-z])/gi, '·'],
  [/(?<![\w+/=-])(?=[\w+-]*\d)(?=[\w+-]*[a-z])(?=[\w+-]*[A-Z])[A-Za-z0-9_+-]{24,}={0,2}(?![\w+-])/g, '·'],
];

const DATES: [RegExp, string][] = [[new RegExp(`(?<![\\p{L}\\p{N}])${WHEN}(?![\\p{N}])`, 'giu'), '·']];

export interface CalmOptions {
  /** Mask every date and time: a whole page watched for any change. (A part or a condition is often about a date.) */
  dates?: boolean;
  masks?: Mask[];
}

interface Word {
  w: string;
  /** Starts a line. */
  nl: boolean;
}

const wordsOf = (text: string): Word[] =>
  text.split('\n').flatMap((line) =>
    line
      .split(/\s+/)
      .filter(Boolean)
      .map((w, i) => ({ w, nl: i === 0 })),
  );

const joinWords = (words: Word[]) => words.map((x, i) => (i ? (x.nl ? '\n' : ' ') : '') + x.w).join('');

function tidy(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[​-‏⁠﻿­]/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function patterns(value: string, dates: boolean): string {
  let out = tidy(value);
  for (const [re, to] of ALWAYS) out = out.replace(re, to);
  if (dates) for (const [re, to] of DATES) out = out.replace(re, to);
  return out;
}

/** A word as the places round a mask are compared: its numbers all alike. */
const alike = (w: string) => w.toLowerCase().replace(/\d+/g, '0');

const sameAt = (words: Word[], at: number, run: string[]) => at >= 0 && at + run.length <= words.length && run.every((r, k) => alike(words[at + k].w) === r);

function applyMask(words: Word[], m: Mask): Word[] {
  const out: Word[] = [];
  let i = 0;
  while (i <= words.length) {
    // The place begins after the words before it (or at the start, when nothing was before it).
    const here = m.pre.length ? sameAt(words, i - m.pre.length, m.pre) : i === 0;
    if (here) {
      let end = -1;
      for (let j = i; j <= Math.min(words.length, i + m.max); j++) {
        if (m.post.length ? sameAt(words, j, m.post) : j === words.length) {
          end = j;
          break;
        }
      }
      if (end >= 0) {
        out.push({ w: '·', nl: words[i]?.nl ?? false });
        if (end === words.length) return out;
        // Go on from the words after it, which stay.
        for (let k = end; k < end + Math.max(1, m.post.length) && k < words.length; k++) out.push(words[k]);
        i = end + Math.max(1, m.post.length);
        continue;
      }
    }
    if (i < words.length) out.push(words[i]);
    i++;
  }
  return out;
}

/** A value as it is compared. */
export function calm(value: string, o: CalmOptions = {}): string {
  const text = patterns(value, !!o.dates);
  if (!o.masks?.length) return text;
  let words = wordsOf(text);
  for (const m of o.masks) words = applyMask(words, m);
  return joinWords(words);
}

export interface Hunk {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

const DIFF_MAX = 1500;

/** Where two lists of words differ (Myers' algorithm); null when they differ in more than `DIFF_MAX` places. */
export function wordDiff(a: string[], b: string[]): Hunk[] | null {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  if (!x.length && !y.length) return [];
  if (!x.length || !y.length) return [{ a0: head, a1: head + x.length, b0: head, b1: head + y.length }];
  const max = Math.min(DIFF_MAX, x.length + y.length);
  const v = new Int32Array(2 * max + 3);
  const off = max + 1;
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let j = i - k;
      while (i < x.length && j < y.length && x[i] === y[j]) (i++, j++);
      v[off + k] = i;
      if (i >= x.length && j >= y.length) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) return null;
  // Back along the path: every step that is no match is one word taken out or put in.
  const edits: Hunk[] = [];
  let i = x.length;
  let j = y.length;
  for (let d = found; d > 0; d--) {
    const prev = trace[d];
    const at = (k: number) => prev[k + d + 1];
    const k = i - j;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const pk = down ? k + 1 : k - 1;
    const pi = at(pk);
    const pj = pi - pk;
    edits.push(down ? { a0: pi, a1: pi, b0: pj, b1: pj + 1 } : { a0: pi, a1: pi + 1, b0: pj, b1: pj });
    i = pi;
    j = pj;
  }
  edits.reverse();
  const out: Hunk[] = [];
  for (const e of edits) {
    const last = out[out.length - 1];
    // Edits with one word between them are one place.
    if (last && e.a0 - last.a1 <= 1 && e.b0 - last.b1 <= 1) (last.a1 = e.a1), (last.b1 = e.b1);
    else out.push({ ...e });
  }
  return out.map((h) => ({ a0: h.a0 + head, a1: h.a1 + head, b0: h.b0 + head, b1: h.b1 + head }));
}

/**
 * What differs between two loads of the same page taken a minute apart, as places to mask from then on. Nothing when
 * the two have little in common (that is no ticking clock: the whole of it moves).
 */
export function learnMasks(first: string, second: string, o: CalmOptions = {}): Mask[] {
  const a = wordsOf(calm(first, o)).map((x) => alike(x.w));
  const b = wordsOf(calm(second, o)).map((x) => alike(x.w));
  // Numbers are compared as they are here: a number that moved is what a mask is for.
  const ra = wordsOf(calm(first, o)).map((x) => x.w.toLowerCase());
  const rb = wordsOf(calm(second, o)).map((x) => x.w.toLowerCase());
  const hunks = wordDiff(ra, rb);
  if (!hunks?.length) return [];
  const differing = hunks.reduce((n, h) => n + Math.max(h.a1 - h.a0, h.b1 - h.b0), 0);
  if (differing > Math.max(a.length, b.length) * 0.5) return [];
  const out: Mask[] = [];
  for (const h of hunks) {
    const size = Math.max(h.a1 - h.a0, h.b1 - h.b0);
    if (size > HUNK_MAX) continue;
    const pre = a.slice(Math.max(0, h.a0 - 2), h.a0);
    const post = a.slice(h.a1, h.a1 + 2);
    // With nothing either side it is the whole value.
    if (!pre.length && !post.length) continue;
    const mask: Mask = { pre, post, max: size + 1 };
    if (out.length < MASKS_MAX && !out.some((m) => m.pre.join(' ') === pre.join(' ') && m.post.join(' ') === post.join(' '))) out.push(mask);
  }
  return out;
}

/** How much of two values is the same words, 0 to 1: next to nothing, check after check, is a part that changes every time. */
export function steadyShare(a: string, b: string): number {
  const x = a.split(/\s+/).filter(Boolean);
  const y = b.split(/\s+/).filter(Boolean);
  const longer = Math.max(x.length, y.length);
  if (!longer) return 1;
  const have = new Map<string, number>();
  for (const w of x) have.set(w, (have.get(w) ?? 0) + 1);
  let same = 0;
  for (const w of y) {
    const n = have.get(w) ?? 0;
    if (n > 0) (same++, have.set(w, n - 1));
  }
  return same / longer;
}
