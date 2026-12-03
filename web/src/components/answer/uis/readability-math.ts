// What the readability UI works out in the browser: the words and sentences of a text, syllables, the Flesch reading ease,
// Flesch–Kincaid grade, Gunning fog and SMOG formulas, reading and speaking time, long sentences, hard words, likely
// passive voice, and a grade for each paragraph. The formulas and the syllable rules are for English. Pure, so a test can
// hold it to known values (readability-math-test.ts).

export interface Word {
  /** Where it is in the text (UTF-16 offsets). */
  start: number;
  end: number;
  text: string;
  syllables: number;
  /** A hard word by Gunning's rule: three syllables or more, not a name, a compound or a suffix making a third. */
  hard: boolean;
}

export interface Sentence {
  start: number;
  end: number;
  words: Word[];
  /** Ranges of likely passive voice, as offsets in the text. */
  passive: [number, number][];
  paragraph: number;
}

export interface Paragraph {
  start: number;
  end: number;
  words: number;
  sentences: number;
  syllables: number;
  /** Flesch–Kincaid grade; null with no words. */
  grade: number | null;
}

export interface Analysis {
  sentences: Sentence[];
  paragraphs: Paragraph[];
  words: number;
  syllables: number;
  letters: number;
  /** Words with three syllables or more, as SMOG counts them. */
  polysyllables: number;
  /** Hard words, as Gunning fog counts them. */
  hard: number;
  /** Sentences over the long limit (indexes). */
  long: number[];
  passive: number;
  flesch: number | null;
  grade: number | null;
  fog: number | null;
  smog: number | null;
  /** Minutes to read silently and to speak it. */
  readMinutes: number;
  speakMinutes: number;
}

export const LONG_SENTENCE = 25;
export const READ_WPM = 238;
export const SPEAK_WPM = 150;

// ---- syllables ---------------------------------------------------------------------------------------------------------

/** Words whose syllables a rule gets wrong. */
const SYLLABLES: Record<string, number> = {
  the: 1, queue: 1, business: 2, every: 2, different: 3, evening: 2, beautiful: 3, area: 3, idea: 3, ideas: 3, create: 2, creates: 2, created: 3, creating: 3, creation: 3, creative: 3,
  poem: 2, poet: 2, being: 2, going: 2, doing: 2, science: 2, quiet: 2, video: 3, radio: 3, people: 2, really: 3, real: 1, society: 4, variety: 4, anxiety: 4, tired: 1, fired: 1, hired: 1,
  once: 1, one: 1, someone: 2, everyone: 3, anyone: 3, anything: 3, everything: 3, something: 2, fire: 1, hour: 1, our: 1, power: 2, flower: 2, tower: 2, shower: 2, lower: 2, iron: 2,
  chocolate: 3, comfortable: 3, interesting: 3, vegetable: 4, family: 3, camera: 3, memory: 3, favorite: 3, favourite: 3, average: 3, general: 3, usually: 4, actually: 4, probably: 3, literature: 4,
  naturally: 4, separate: 3, temperature: 4, secretary: 4, restaurant: 3, laboratory: 4, library: 3, privacy: 3, diet: 2, giant: 2, lion: 2, trial: 2, dual: 2, duo: 2, fuel: 2, cruel: 2, react: 2, reality: 4,
  theatre: 3, theater: 3, ion: 2, ions: 2, heroes: 2,
};

/** Vowel pairs that are two syllables, not one ("media", "period", "duo"): `tion`, `sion`, `cian`, `tial` and `ious` after a consonant are one. */
const SPLIT = /(?:[^tscgqx]|^)(?:ia|io|eo|uo|iu)(?!n\b|ns\b|us\b|nal\b)|[^qg]ua(?!r)|ii|[^tscgx]iou/g;

/** The syllables of an English word, by rule (about nine in ten right; the words above by the book). */
export function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[’']s$/, '').replace(/[^a-z]/g, '');
  if (!w) return /\d/.test(word) ? 1 : 0;
  const known = SYLLABLES[w];
  if (known !== undefined) return known;
  if (w.length <= 3) return 1;
  w = w.replace(/y(?=[aeiou])/g, 'j');
  // Endings that are not a syllable of their own.
  if (/(?:ss|sh|ch|[sxzcg])es$/.test(w)) {
    /* boxes, wishes, places: the es is one */
  } else if (/[^aeiouy]les$/.test(w)) {
    /* tables: kept */
  } else if (/es$/.test(w)) w = w.slice(0, -2);
  else if (/[^td]ed$/.test(w)) w = w.slice(0, -2);
  else if (/[^aeiouyl]e$/.test(w)) w = w.slice(0, -1);
  else if (/[aeiouy]e$/.test(w) && !/[aeiouy]{2}e$/.test(w)) w = w.slice(0, -1);
  let n = (w.match(/[aeiouy]+/g) ?? []).length;
  n += (w.match(SPLIT) ?? []).length;
  return Math.max(1, n);
}

// ---- reading a text ------------------------------------------------------------------------------------------------------

const WORD = /[\p{L}\p{N}]+(?:['’\-‑][\p{L}\p{N}]+)*/gu;
/** Before these a full stop is not the end of a sentence. */
const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'fig', 'no', 'inc', 'ltd', 'co', 'cf', 'al', 'approx', 'e.g', 'i.e', 'eg', 'ie', 'mt', 'gen', 'col', 'lt', 'sgt', 'rev', 'hon', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'u.s', 'u.k']);
/** A line that starts a block of its own: a heading, a list item, a table row. */
const BLOCK_START = /^\s{0,3}(?:#{1,6}\s|[-*+•]\s|\d{1,3}[.)]\s|>\s?|\|)/;

/** The text cut into blocks (a paragraph, a heading, a list item) with the paragraph each belongs to; offsets in the text. */
function blocks(text: string): { start: number; end: number; paragraph: number }[] {
  const out: { start: number; end: number; paragraph: number }[] = [];
  let paragraph = -1;
  let blank = true;
  let open: { start: number; end: number } | null = null;
  const flush = () => {
    if (open) out.push({ ...open, paragraph });
    open = null;
  };
  const lines = /[^\n]*\n?/g;
  let m: RegExpExecArray | null;
  while ((m = lines.exec(text)) && m[0] !== '') {
    const line = m[0];
    const start = m.index;
    if (!line.trim()) {
      flush();
      blank = true;
      continue;
    }
    if (blank) {
      paragraph++;
      blank = false;
    }
    if (BLOCK_START.test(line)) flush();
    open = open ? { start: open.start, end: start + line.length } : { start, end: start + line.length };
    // A heading or table row ends on its own line.
    if (/^\s{0,3}(?:#{1,6}\s|\|)/.test(line)) flush();
  }
  flush();
  return out;
}

const isAbbreviation = (before: string) => {
  const m = /([\p{L}.]+)$/u.exec(before);
  if (!m) return false;
  const w = m[1].toLowerCase().replace(/\.$/, '');
  return ABBREVIATIONS.has(w) || (w.length === 1 && /\p{Lu}/u.test(m[1])) || /^(?:\p{L}\.){1,}\p{L}$/u.test(m[1]);
};

/** The sentences of a block as ranges. */
function sentenceRanges(text: string, start: number, end: number): [number, number][] {
  const out: [number, number][] = [];
  const block = text.slice(start, end);
  const re = /[.!?…]+["'”’)\]]*(?=\s|$)/g;
  let from = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) {
    const at = m.index + m[0].length;
    const next = block.slice(at).match(/^\s*(\S)/)?.[1];
    const dots = m[0][0] === '.' && m[0].length === 1;
    if (dots && (isAbbreviation(block.slice(0, m.index)) || (next && /\d/.test(next) && /\b(?:no|fig|p|pp|vol|ch)$/i.test(block.slice(0, m.index))))) continue;
    out.push([start + from, start + at]);
    from = at;
  }
  if (block.slice(from).trim()) out.push([start + from, end]);
  return out;
}

const BE = /^(?:am|is|are|was|were|be|been|being)$/;
const ADVERB = /^(?:not|never|also|often|still|just|already|ever|always|then|now|only|even|usually|recently|finally|n't|\w+ly)$/;
const IRREGULAR = new Set(['made', 'done', 'seen', 'taken', 'given', 'shown', 'known', 'written', 'found', 'held', 'kept', 'left', 'sent', 'built', 'brought', 'bought', 'thought', 'told', 'said', 'paid', 'sold', 'read', 'run', 'won', 'lost', 'put', 'set', 'cut', 'hit', 'led', 'met', 'begun', 'chosen', 'driven', 'eaten', 'fallen', 'forgotten', 'frozen', 'gotten', 'hidden', 'broken', 'spoken', 'stolen', 'worn', 'torn', 'drawn', 'grown', 'thrown', 'flown', 'sung', 'swum', 'caught', 'taught', 'fought', 'sought', 'dealt', 'spent', 'lent', 'meant', 'felt', 'heard', 'understood', 'withdrawn', 'overcome', 'become', 'proven']);
const NOT_PASSIVE = new Set(['tired', 'excited', 'interested', 'married', 'worried', 'scared', 'bored', 'pleased', 'surprised', 'concerned', 'supposed', 'used', 'ashamed', 'relaxed', 'confused', 'disappointed', 'shocked', 'hundred', 'indeed', 'proceed', 'succeed', 'exceed', 'kindred', 'hatred', 'naked', 'sacred', 'wicked', 'wretched', 'pissed', 'amazed', 'annoyed', 'determined', 'devoted', 'dedicated', 'experienced', 'limited', 'qualified', 'related', 'advanced', 'prepared', 'ready', 'red', 'need']);

const isParticiple = (w: string) => IRREGULAR.has(w) || (w.length >= 5 && /[a-z]ed$/.test(w) && !NOT_PASSIVE.has(w));

/** Likely passive voice: a form of "to be", maybe an adverb, then a past participle. Ranges as offsets. */
export function passiveRanges(words: { text: string; start: number; end: number }[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const w = words[i].text.toLowerCase();
    if (!BE.test(w)) continue;
    let j = i + 1;
    if (j < words.length - 1 && ADVERB.test(words[j].text.toLowerCase()) && !isParticiple(words[j].text.toLowerCase())) j++;
    const p = words[j]?.text.toLowerCase();
    if (p && isParticiple(p) && !NOT_PASSIVE.has(p)) {
      out.push([words[i].start, words[j].end]);
      i = j;
    }
  }
  return out;
}

const CAPITAL = /^\p{Lu}/u;

function readWords(text: string, start: number, end: number): Word[] {
  const out: Word[] = [];
  const slice = text.slice(start, end);
  let m: RegExpExecArray | null;
  const re = new RegExp(WORD.source, 'gu');
  while ((m = re.exec(slice))) {
    const t = m[0];
    // A number or a code alone is no word of English; a number inside words counts as one.
    if (!/\p{L}/u.test(t) && !/^\d/.test(t)) continue;
    const parts = t.split(/[-‑]/);
    const syl = parts.reduce((s, p) => s + syllables(p), 0);
    const first = out.length === 0;
    const suffix = /(?:es|ed|ing)$/i.test(t) && syl > 2 && !t.includes('-') ? 1 : 0;
    const name = CAPITAL.test(t) && !first;
    out.push({ start: start + m.index, end: start + m.index + t.length, text: t, syllables: syl, hard: syl - suffix >= 3 && !t.includes('-') && !name && !/\d/.test(t) });
  }
  return out;
}

// ---- the formulas --------------------------------------------------------------------------------------------------------

/** Flesch reading ease: higher is easier (60 to 70 is plain English). */
export const fleschEase = (words: number, sentences: number, syllablesN: number) => (words > 0 && sentences > 0 ? 206.835 - 1.015 * (words / sentences) - 84.6 * (syllablesN / words) : null);
/** Flesch–Kincaid grade: the school grade (US) that can read it. */
export const fleschKincaid = (words: number, sentences: number, syllablesN: number) => (words > 0 && sentences > 0 ? 0.39 * (words / sentences) + 11.8 * (syllablesN / words) - 15.59 : null);
/** Gunning fog index: the years of schooling needed. */
export const gunningFog = (words: number, sentences: number, hard: number) => (words > 0 && sentences > 0 ? 0.4 * (words / sentences + (100 * hard) / words) : null);
/** SMOG grade, scaled to the text's length (it is meant for 30 sentences). */
export const smog = (polysyllables: number, sentences: number) => (sentences > 0 ? 1.043 * Math.sqrt(polysyllables * (30 / sentences)) + 3.1291 : null);

/** A plain-words band for a Flesch reading ease score. */
export function easeBand(score: number | null): 'very-easy' | 'easy' | 'fairly-easy' | 'plain' | 'fairly-difficult' | 'difficult' | 'very-difficult' | null {
  if (score === null) return null;
  if (score >= 90) return 'very-easy';
  if (score >= 80) return 'easy';
  if (score >= 70) return 'fairly-easy';
  if (score >= 60) return 'plain';
  if (score >= 50) return 'fairly-difficult';
  if (score >= 30) return 'difficult';
  return 'very-difficult';
}

export function analyze(text: string): Analysis {
  const sentences: Sentence[] = [];
  const bl = blocks(text);
  for (const b of bl)
    for (const [s, e] of sentenceRanges(text, b.start, b.end)) {
      const words = readWords(text, s, e);
      if (!words.length) continue;
      sentences.push({ start: s, end: e, words, passive: passiveRanges(words), paragraph: b.paragraph });
    }
  const all = sentences.flatMap((s) => s.words);
  const syl = all.reduce((n, w) => n + w.syllables, 0);
  const hard = all.filter((w) => w.hard).length;
  const poly = all.filter((w) => w.syllables >= 3).length;
  const paragraphs: Paragraph[] = [];
  const count = bl.length ? Math.max(...bl.map((b) => b.paragraph)) + 1 : 0;
  for (let p = 0; p < count; p++) {
    const ss = sentences.filter((s) => s.paragraph === p);
    if (!ss.length) continue;
    const ws = ss.reduce((n, s) => n + s.words.length, 0);
    const sy = ss.reduce((n, s) => n + s.words.reduce((a, w) => a + w.syllables, 0), 0);
    const pb = bl.filter((b) => b.paragraph === p);
    paragraphs.push({ start: pb[0].start, end: pb[pb.length - 1].end, words: ws, sentences: ss.length, syllables: sy, grade: fleschKincaid(ws, ss.length, sy) });
  }
  return {
    sentences,
    paragraphs,
    words: all.length,
    syllables: syl,
    letters: all.reduce((n, w) => n + (w.text.match(/\p{L}|\p{N}/gu)?.length ?? 0), 0),
    polysyllables: poly,
    hard,
    long: sentences.flatMap((s, i) => (s.words.length > LONG_SENTENCE ? [i] : [])),
    passive: sentences.reduce((n, s) => n + s.passive.length, 0),
    flesch: fleschEase(all.length, sentences.length, syl),
    grade: fleschKincaid(all.length, sentences.length, syl),
    fog: gunningFog(all.length, sentences.length, hard),
    smog: smog(poly, sentences.length),
    readMinutes: all.length / READ_WPM,
    speakMinutes: all.length / SPEAK_WPM,
  };
}

/** Whether a text looks like English: mostly Latin letters, and common English words in it. */
export function looksEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 20) return true;
  const latin = letters.filter((c) => /[A-Za-z]/.test(c)).length;
  if (latin / letters.length < 0.9) return false;
  const ws = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const common = ws.filter((w) => /^(?:the|and|of|to|a|in|is|that|it|for|was|on|with|as|are|this|be|by|at|have|not|you|we|they)$/.test(w)).length;
  return common / Math.max(1, ws.length) > 0.12;
}
