// The model's answers to a form, checked on this computer before anything is typed (docs/plans/browser-features/
// 3-memory-forms.md). An answer must name a fact it was given and quote words that are in it; a choice must be one of
// the field's; a number, date or text must fit what the field asks; an address or number must be written that way in the
// source. What fails is shown as Unverified (Use it types it anyway) or left to you, never typed on the model's word.
import vm from 'node:vm';
import type { FormMark, FormSource } from '../../shared/page-forms.ts';
import { plain } from '../memory/provenance.ts';
import { MAX_CHOICES, type Asked, type Fact } from './forms-ask.ts';

/** An answer as it fits its field: the text typed (or the choice's label), or the places of the choices to tick. */
export interface Value {
  text: string;
  /** For radio, checkboxes: which of the question's choices, by place. */
  picks?: number[];
}

export type Verdict =
  | { state: 'ok' | 'unverified'; value: Value; mark: FormMark; source?: FormSource; why?: string }
  | { state: 'needs'; why: string };

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Whether a text holds a quote's words as written (case, spacing and punctuation aside); "…" splits it into parts found in order. */
export function quoteIn(quote: unknown, text: string): boolean {
  if (typeof quote !== 'string') return false;
  const parts = quote.split(/…|\.{3,}|\[\.\.\.\]/).map(plain).filter(Boolean);
  if (parts.join('').length < 2) return false;
  const said = ` ${plain(text)} `;
  let at = 0;
  return parts.every((p) => {
    const needle = UNSPACED.test(p) ? p : ` ${p} `;
    const found = said.indexOf(needle, at);
    if (found < 0) return false;
    at = found + needle.length - (needle.endsWith(' ') ? 1 : 0);
    return true;
  });
}

const holds = (text: string, words: string) => !!plain(words) && quoteIn(words, text);

/** Whether a value matches a field's own pattern. The page writes the pattern, so it gets a moment and no more. */
export function fitsPattern(pattern: string, value: string): boolean {
  if (!pattern) return true;
  try {
    return vm.runInNewContext(
      'let re; try { re = new RegExp("^(?:" + p + ")$", "v") } catch { try { re = new RegExp("^(?:" + p + ")$", "u") } catch { re = null } } re ? re.test(v) : true',
      { p: pattern, v: value },
      { timeout: 100 },
    ) as boolean;
  } catch {
    return false;
  }
}

/** A long draft cut to a length, at the end of a sentence (else of a word). */
export function cutAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const ends = [...head.matchAll(/[.!?。！？](?=\s|$)/g)].map((m) => m.index + 1).filter((i) => i <= max);
  if (ends.length) return text.slice(0, ends.at(-1)).trim();
  const space = head.lastIndexOf(' ');
  return text.slice(0, space > 0 ? space : max).trim();
}

/** The place of the choice a text names: itself, or in a long list the one choice that starts with or holds it. */
export function choiceOf(options: string[], said: string): number {
  const want = plain(said);
  if (!want) return -1;
  const exact = options.findIndex((o) => plain(o) === want);
  if (exact >= 0 || options.length <= MAX_CHOICES) return exact;
  for (const test of [(o: string) => o.startsWith(`${want} `), (o: string) => ` ${o} `.includes(` ${want} `), (o: string) => want.startsWith(`${o} `)]) {
    const near = options.map((o, i) => ({ i, o: plain(o) })).filter((x) => test(x.o));
    if (near.length === 1) return near[0].i;
  }
  return -1;
}

const YES = /^(yes|true|on|checked|ja|si|sí|oui|sim|ναι|はい|是)$/i;
const NO = /^(no|false|off|unchecked|nein|non|nao|não|όχι|οχι|いいえ|否)$/i;

const date = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

/**
 * A value made to fit its field, or why it cannot. `draft`: a long answer may be cut to the field's length; a short one
 * that is too long is not cut.
 */
export function fitValue(a: Asked, raw: unknown): { value: Value } | { why: string } {
  const { q, c } = a;
  const options = q.options ?? [];
  if (q.kind === 'checkboxes') {
    const list = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\s*[|;,]\s*/) : []).map(String).filter((s) => s.trim());
    const picks = list.map((s) => choiceOf(options, s));
    if (!list.length || picks.some((p) => p < 0)) return { why: 'The answer is not among the choices.' };
    const unique = [...new Set(picks)].sort((x, y) => x - y);
    return { value: { text: unique.map((p) => options[p]).join(', '), picks: unique } };
  }
  if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') return { why: 'There was no answer.' };
  let s = String(raw).trim();
  if (!s) return { why: 'There was no answer.' };
  if (q.kind === 'select' || q.kind === 'radio') {
    const p = choiceOf(options, s);
    return p < 0 ? { why: 'The answer is not among the choices.' } : { value: { text: options[p], picks: [p] } };
  }
  if (q.kind === 'checkbox') {
    if (!YES.test(s) && !NO.test(s)) return { why: 'The answer is neither yes nor no.' };
    return { value: { text: YES.test(s) ? 'yes' : 'no' } };
  }
  if (q.kind !== 'textarea') s = s.replace(/\s*[\r\n]+\s*/g, ' ');
  if (q.kind === 'number') {
    s = s.replace(/(\d)[ ,](?=\d{3}\b)/g, '$1');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return { why: 'The answer is not a number.' };
    if ((c.min && Number(s) < Number(c.min)) || (c.max && Number(s) > Number(c.max))) return { why: 'The number is outside what the field allows.' };
  }
  if (q.kind === 'date') {
    if (!date(s)) return { why: 'The answer is not a whole date.' };
    if ((c.min && date(c.min) && s < c.min) || (c.max && date(c.max) && s > c.max)) return { why: 'The date is outside what the field allows.' };
  }
  if (q.kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return { why: 'The answer is not an email address.' };
  if (q.kind === 'tel' && !(/^[+\d][\d\s()./-]*(\s*(x|ext\.?)\s*\d+)?$/i.test(s) && s.replace(/\D/g, '').length >= 5)) return { why: 'The answer is not a phone number.' };
  if (q.kind === 'url') {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(s)) return { why: 'The answer is not a web address.' };
  }
  if (c.maxlength && s.length > c.maxlength) {
    if (q.kind !== 'textarea') return { why: 'The answer is longer than the field allows.' };
    s = cutAtSentence(s, c.maxlength);
  }
  if (['text', 'tel', 'email', 'url'].includes(q.kind) && !fitsPattern(c.pattern, s)) return { why: 'The answer does not have the format the field asks for.' };
  return { value: { text: s } };
}

const digits = (s: string) => s.replace(/\D/g, '');
const address = (s: string) => s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
const MONTHS = ['january|januar|enero|janvier|janeiro|ιανουαρ', 'february|februar|febrero|fevrier|fevereiro|φεβρουαρ', 'march|marz|marzo|mars|marco|μαρτ', 'april|abril|avril|απριλ', 'may|mai|mayo|maio|μαι', 'june|juni|junio|juin|junho|ιουν', 'july|juli|julio|juillet|julho|ιουλ', 'august|agosto|aout|αυγουστ', 'september|septiembre|septembre|setembro|σεπτεμβρ', 'october|oktober|octubre|octobre|outubro|οκτωβρ', 'november|noviembre|novembre|novembro|νοεμβρ', 'december|dezember|diciembre|decembre|dezembro|δεκεμβρ'];

function dateWritten(iso: string, text: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const t = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (t.includes(iso) || new RegExp(`\\b0?${d}[./-]0?${m}[./-]${y}\\b|\\b0?${m}/0?${d}/${y}\\b|\\b${y}[./]0?${m}[./]0?${d}\\b|${y}年0?${m}月0?${d}日`).test(t)) return true;
  const month = `(?:${MONTHS[m - 1]}|${MONTHS[m - 1].split('|')[0].slice(0, 3)})\\p{L}*\\.?`;
  return new RegExp(`\\b0?${d}(?:st|nd|rd|th|\\.)?(?: de)? ${month}(?: de)?,? ${y}\\b|${month} 0?${d}(?:st|nd|rd|th)?,? ${y}\\b`, 'u').test(t);
}

/** Whether the fact itself backs a value, and how: written there (found), worked out from it (drafted), or neither (why). */
export function backing(a: Asked, value: Value, fact: Fact, quote: string): { mark: FormMark } | { why: string } {
  const { q } = a;
  const text = `${fact.part ?? ''}\n${fact.text}`;
  const s = value.text;
  if (q.kind === 'select' || q.kind === 'radio' || q.kind === 'checkboxes') return { mark: (value.picks ?? []).every((p) => holds(text, q.options![p])) ? 'found' : 'drafted' };
  if (q.kind === 'checkbox') return { mark: 'drafted' };
  const notThere = { why: 'The answer is not written that way in the source.' };
  if (q.kind === 'email') return text.toLowerCase().includes(s.toLowerCase()) ? { mark: 'found' } : notThere;
  if (q.kind === 'url') return text.toLowerCase().includes(address(s)) ? { mark: 'found' } : notThere;
  if (q.kind === 'tel') {
    const want = digits(s).replace(/^00/, '');
    return want.length >= 5 && digits(text).includes(want) ? { mark: 'found' } : notThere;
  }
  // A number or a date is only ever one the source writes: one worked out from another (a day later, years counted from
  // a date) is shown as Unverified, not typed.
  if (q.kind === 'number') return new RegExp(`(?<![\\d.])${s.replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(text.replace(/(\d),(?=\d{3}\b)/g, '$1')) ? { mark: 'found' } : { why: 'The number is not written in the source.' };
  if (q.kind === 'date') return dateWritten(s, text) ? { mark: 'found' } : { why: 'The date is not written in the source.' };
  if (holds(text, s)) return { mark: 'found' };
  // A number of three digits or more that the source does not have was made up.
  const numbers = s.match(/\d{3,}/g) ?? [];
  if (numbers.some((n) => !digits(text).includes(n))) return { why: 'The answer has a number the source does not.' };
  if (q.kind === 'textarea') return { mark: 'drafted' };
  const all = plain(s).split(' ').filter(Boolean);
  const long = all.filter((w) => w.length > 1 || UNSPACED.test(w));
  // An answer of single letters ("O+", a middle initial) is looked for in the quote alone.
  const words = long.length ? long : all;
  const said = ` ${plain(long.length ? `${text}\n${quote}` : quote)} `;
  return words.some((w) => said.includes(UNSPACED.test(w) ? w : ` ${w}`)) ? { mark: 'drafted' } : { why: 'The answer shares nothing with its source.' };
}

interface Reply {
  answers?: unknown;
  skip?: unknown;
}

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);

/** The question an entry of the reply is about, however the model wrote its id (q1, "[q1]", under "id"). */
const idOf = (x: Record<string, unknown>) => String(x.q ?? x.id ?? '').replace(/[[\]\s]/g, '').toLowerCase();

/**
 * Whether a reply answers the form at all: it has a list of answers or of skipped questions, and its answers, when it
 * gives any, are about questions that were asked. One that does not is a failed call, never "your things do not say".
 */
export function answersForm(reply: unknown, asked: Asked[]): boolean {
  const r = (reply && typeof reply === 'object' ? reply : {}) as Reply;
  if (!Array.isArray(r.answers) && !Array.isArray(r.skip)) return false;
  const answers = list(r.answers);
  return !answers.length || answers.some((x) => asked.some((a) => a.q.id === idOf(x)));
}

/**
 * Each question asked, judged by the model's reply: an answer to type (ok), one to show as Unverified, or the
 * question left to you. An answer to a question that was not asked is dropped.
 */
export function verifyAnswers(reply: unknown, asked: Asked[], facts: Fact[]): Map<string, Verdict> {
  const r = (reply && typeof reply === 'object' ? reply : {}) as Reply;
  const byId = new Map(facts.map((f) => [f.id.toLowerCase(), f]));
  const answers = list(r.answers);
  const out = new Map<string, Verdict>();
  for (const a of asked) {
    const given = answers.find((x) => idOf(x) === a.q.id);
    if (!given || given.value === null || given.value === undefined || given.value === '') {
      out.set(a.q.id, { state: 'needs', why: 'Your things do not say.' });
      continue;
    }
    const fit = fitValue(a, given.value);
    if ('why' in fit) {
      out.set(a.q.id, { state: 'needs', why: fit.why });
      continue;
    }
    const fact = byId.get(String(given.ref ?? '').replace(/[[\]\s]/g, '').toLowerCase());
    const quote = typeof given.quote === 'string' ? given.quote.trim().slice(0, 300) : '';
    if (!fact) {
      out.set(a.q.id, { state: 'unverified', value: fit.value, mark: 'drafted', why: 'It names no source it was given.' });
      continue;
    }
    const source: FormSource = { from: fact.from, ref: fact.ref, title: fact.title, text: fact.text, quote, ...(fact.part ? { part: fact.part } : {}) };
    if (!quoteIn(quote, `${fact.part ?? ''}\n${fact.text}`)) {
      out.set(a.q.id, { state: 'unverified', value: fit.value, mark: 'drafted', source, why: 'Its quote is not in the source.' });
      continue;
    }
    const back = backing(a, fit.value, fact, quote);
    if ('why' in back) {
      out.set(a.q.id, { state: 'unverified', value: fit.value, mark: 'drafted', source, why: back.why });
      continue;
    }
    // A long answer written for the box is a draft, whatever its quote.
    out.set(a.q.id, { state: 'ok', value: fit.value, mark: a.q.long ? 'drafted' : back.mark, source });
  }
  return out;
}
