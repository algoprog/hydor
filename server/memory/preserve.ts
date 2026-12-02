// What a helper's rewrite of a note must keep. A model that merges or corrects notes can drop a path, a version or a
// "never" without a trace, and the note then says something else. So every rewrite is checked against what it rewrote,
// with no model: its protected spans (what stands in backticks or quotation marks, paths, numbers and versions, dates)
// must still be there, and each sentence that forbids or binds (never, always, not, must, only, no longer) must keep that
// word, in a sentence that also keeps most of what it was about (trustTuning.keepShare). A rewrite that fails is not
// applied; the tidy-up's report counts it with what was missing.
import { plain, trustTuning } from './provenance.ts';

export type SpanKind = 'code' | 'quoted' | 'date' | 'path' | 'number';
export interface Span {
  kind: SpanKind;
  /** As written. */
  text: string;
  /** What is compared: a date or a number in one form. */
  key: string;
}

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const monthNo = (m: string) => MONTHS.findIndex((x) => x.startsWith(m.toLowerCase().slice(0, 3))) + 1;
const two = (n: number | string) => String(n).padStart(2, '0');

const DATES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => `${m[1]}-${m[2]}-${m[3]}`],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})\\b\\.?(?:,? (\\d{4}))?`, 'g'), (m) => `${m[3] ?? ''}-${two(monthNo(m[2]))}-${two(m[1])}`],
  [new RegExp(`\\b(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`, 'g'), (m) => `${m[3] ?? ''}-${two(monthNo(m[1]))}-${two(m[2])}`],
  [new RegExp(`\\b(${MONTH}) (\\d{4})\\b`, 'g'), (m) => `${m[2]}-${two(monthNo(m[1]))}`],
];

const EXT = '(?:ts|tsx|js|jsx|mjs|cjs|json|jsonl|md|py|sh|yml|yaml|toml|sql|css|html|txt|env|lock|go|rs|java|kt|swift|c|h|cpp|rb|php|conf|ini|csv|pdf|png|jpg|svg|webp|db|service|ipynb|tex)';
const PATHS = [
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>)\]]+/gi,
  // Starts as a path, has two slashes, ends in one, or has a part with a dot, a dash or an underscore: not "and/or".
  /(?<![\w/])(?:~|\.{1,2})?\/[\w@.-]+(?:\/[\w@.*-]*)*|(?<![\w/@.-])[\w@.-]+(?:\/[\w@.*-]*){2,}|(?<![\w/@.-])(?:[\w@-]*[._-][\w@.-]*\/[\w@.*-]*|[\w@.-]+\/(?:[\w@*-]*[._-][\w@.*-]*)?(?![\w@*-]))/g,
  new RegExp(`(?<![\\w/.-])[\\w-]+(?:\\.[\\w-]+)*\\.${EXT}(?![\\w-])`, 'g'),
  // A setting or key by its dotted name (memory.tidy.enabled).
  /(?<![\w/.-])[a-z][\w-]*(?:\.[a-z][\w-]*){2,}(?![\w/-])/g,
];

const NUMBER = /(?<![\p{L}\p{N}_.])v?(\d+(?:[.:]\d+)*)/giu;
const oneForm = (t: string) => t.replace(/(?<=\d),(?=\d{3}\b)/g, '');

/** The spans of a text a rewrite must keep, each once. */
export function protectedSpans(text: string): Span[] {
  const out: Span[] = [];
  let rest = text;
  const add = (kind: SpanKind, written: string, key: string) => {
    if (key && !out.some((s) => s.kind === kind && s.key === key)) out.push({ kind, text: written, key });
  };
  // What is taken is blanked, so a number in a path or a date is not asked for on its own.
  const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
    rest = rest.replace(re, (...a) => {
      fn(a.slice(0, -2) as unknown as RegExpExecArray);
      return ' ';
    });
  };
  take(/`([^`\n]+)`/g, (m) => add('code', m[0], m[1].replace(/\s+/g, ' ').trim()));
  take(/"([^"\n]{2,120})"|“([^”\n]{2,120})”|«\s*([^»\n]{2,120}?)\s*»/g, (m) => add('quoted', m[0], plain(m[1] ?? m[2] ?? m[3])));
  for (const [re, key] of DATES) take(re, (m) => add('date', m[0], key(m)));
  for (const re of PATHS)
    take(re, (m) => {
      const p = m[0].replace(/[.,:;!?]+$/, '');
      if (p.replace(/[/.~]/g, '').length >= 2) add('path', p, p.replace(/\/+$/, ''));
    });
  rest = oneForm(rest);
  take(NUMBER, (m) => add('number', m[0], m[1]));
  return out;
}

/** Whether a span is in a text. */
function holds(text: string, s: Span): boolean {
  if (s.kind === 'code') return text.replace(/\s+/g, ' ').includes(s.key);
  if (s.kind === 'quoted') return ` ${plain(text)} `.includes(` ${s.key} `);
  if (s.kind === 'path') return text.includes(s.key);
  if (s.kind === 'date') return protectedSpans(text.replace(/[`"“”«»]/g, ' ')).some((x) => x.kind === 'date' && x.key === s.key);
  return [...oneForm(text).matchAll(NUMBER)].some((m) => m[1] === s.key);
}

// ---- sentences that forbid or bind --------------------------------------------------------------------------------------

const MARKERS: [string, RegExp][] = [
  ['no longer', /\bno longer\b/],
  ['never', /\bnever\b/],
  ['always', /\balways\b/],
  ['not', /\bnot\b/],
  ['must', /\bmust\b/],
  ['only', /\bonly\b/],
];

/** "Don't" and "do not", "cannot" and "can't" read the same. */
const spelled = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\bcan't\b|\bcannot\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/\bdont\b/g, 'do not');

const sentences = (text: string) =>
  text
    .replace(/\b(e\.g|i\.e|vs|etc)\.\s/gi, '$1 ')
    .split(/(?<=[.!?。！？])\s+|[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const markersIn = (s: string) => MARKERS.filter(([, re]) => re.test(spelled(s))).map(([m]) => m);

const STOP = new Set(
  'the and but for with from into onto its this that these those are was were been being has have had does did can could will would should may might them they their there here then than when where which what who how all any each some one two you your our his her not never always must only longer also just very more most less such per via out off over under about after before because'.split(
    ' ',
  ),
);
const stem = (w: string) => {
  let s = w.replace(/(?<=.{3})(ing|ed|es|s)$/, '');
  if (s !== w && /([^aeiouls])\1$/.test(s)) s = s.slice(0, -1);
  return s.replace(/(?<=.{3})e$/, '');
};
const content = (s: string) => [...new Set(plain(s).split(' ').filter((w) => (w.length >= 3 || /\d/.test(w) || UNSPACED.test(w)) && !STOP.has(w)).map(stem))];
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Whether one of these sentences keeps a binding sentence: its words that forbid or bind, and enough of the rest. */
function keeps(list: string[], source: string, marks: string[]): boolean {
  const about = content(source);
  return list.some((s) => {
    const there = markersIn(s);
    if (!marks.every((m) => there.includes(m))) return false;
    const words = new Set(content(s));
    return !about.length || about.filter((w) => words.has(w)).length / about.length >= trustTuning.keepShare;
  });
}

export interface Preserved {
  ok: boolean;
  /** What the rewrite lost: spans as written, and binding sentences with their word. */
  missing: string[];
}

/**
 * Whether a rewrite keeps what its sources say that must be kept. `replaced`: a correction, where a span may give way to
 * a new one of its kind (a changed port, a moved file). `elsewhere`: text that says it already (AGENTS.md), whose spans
 * and sentences the rewrite may leave out.
 */
export function preserves(sources: string[], after: string, o: { replaced?: boolean; elsewhere?: string } = {}): Preserved {
  const missing: string[] = [];
  const spans = sources.flatMap(protectedSpans).filter((s, i, all) => all.findIndex((x) => x.kind === s.kind && x.key === s.key) === i);
  // The spans the rewrite brings that no source had: what a correction may have put in an old one's place.
  const fresh = new Map<SpanKind, number>();
  if (o.replaced) for (const s of protectedSpans(after)) if (!sources.some((t) => holds(t, s))) fresh.set(s.kind, (fresh.get(s.kind) ?? 0) + 1);
  for (const s of spans) {
    if (holds(after, s) || (o.elsewhere && holds(o.elsewhere, s))) continue;
    const n = fresh.get(s.kind) ?? 0;
    if (n > 0) fresh.set(s.kind, n - 1);
    else missing.push(s.text);
  }
  const now = sentences(after);
  const other = o.elsewhere ? sentences(o.elsewhere) : [];
  for (const source of sources.flatMap(sentences)) {
    const marks = markersIn(source);
    if (!marks.length || keeps(now, source, marks) || keeps(other, source, marks)) continue;
    const line = `“${marks.join(', ')}” in: ${source.length > 120 ? `${source.slice(0, 119)}…` : source}`;
    if (!missing.includes(line)) missing.push(line);
  }
  return { ok: !missing.length, missing: missing.slice(0, 8) };
}
