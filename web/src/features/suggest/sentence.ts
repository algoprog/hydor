// Whole sentences (a preview): when the person finishes a sentence, the Grayling engine corrects it, and the changed words are marked with one
// chip that Tab takes whole. This is the state of it, as Grayling's desktop app has it (crates/grayling-app/src/sentence.rs there): no timers,
// no network, no DOM. The box is told to it as it was read (`observe`), an answer (`answered`), the words typed wrong that stand in the box
// (`syncTypos`) and a key (`take`, `dismiss`); it answers with what to send or cancel (`Act`) and what shows (`view`). `SentenceFixer`
// (sentence-fixer.ts) runs it against a box and the server.
//
// What a sentence is: from the end of the sentence before (a sentence mark, its closing quotes and brackets, and a space) or a line break, or
// the beginning of the box, up to its own mark. A request is made only when the person has just typed the mark and the space (or line break)
// after it, with the caret right after them and nothing else changed in the box; the answer is shown only while the box is still as it was
// when asked (a few spaces or line breaks more are no change). Typing on, moving the caret, a change of the text by anything else, hides it.
//
// One set per sentence: the words typed wrong that stand in the finished sentence (the word suggester's marks) join the engine's changes, so
// one Tab puts every one of them in and one Esc leaves them all as typed. Where the engine changed a word that has a mark, its change wins. With
// no change from the engine (it had none, or the setting is off) the sentence shows as a set only when two or more words typed wrong join; with
// one, that word's own chip shows, as always.
//
// Offsets are UTF-16 code units of the box's text (before + after the caret), as a textarea counts them; the engine counts characters
// (`[...text]`), and `checked` turns its edits into the former.
import { SENTENCE_BEFORE_MAX, SENTENCE_MAX, type SentenceAnswer } from '@shared/suggest';

/** The most characters a read may have added for it to be taken as typing (a paste is not). */
export const GROWTH_MAX = 24;
/** The most changes of one correction that are shown. */
export const EDITS_MAX = 24;
/** The most spaces and line breaks typed after a sentence for what shows (or is asked) to still be for it. */
export const STILL_MAX = 8;
/** The sentences remembered as asked about, or dismissed, so that one is not asked about twice. */
const DONE_MAX = 64;

/** Marks that end a sentence, in the languages of the settings and the others the models know. */
const MARKS = new Set([...'.!?…。！？｡।॥۔؟።៕။;‼⁇⁈⁉']);
/** Marks of languages written without spaces: a sentence ends with them whether or not a space follows. */
const WIDE = new Set([...'。！？｡']);
/** Quotes and brackets that may close a sentence after its mark. */
const CLOSERS = new Set([...'"\'”’»›)]}」』）】']);
/** Words whose full stop does not end a sentence (the last word before it, in lower case, with its inner dots). */
const ABBREVIATIONS = new Set(['dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'vs', 'e.g', 'i.e', 'eg', 'ie', 'cf', 'fig', 'no', 'inc', 'ltd', 'approx', 'al', 'bzw', 'ca', 'z.b', 'd.h']);

const isMark = (c: string) => MARKS.has(c);
const isWide = (c: string) => WIDE.has(c);
const isCloser = (c: string) => CLOSERS.has(c);
const isSpace = (c: string) => /\s/u.test(c);
const chars = (s: string) => [...s].length;

/** Whether `before`, which a full stop follows, ends with an abbreviation. */
function abbreviation(before: string): boolean {
  const m = /[\p{L}.]*$/u.exec(before);
  return !!m && ABBREVIATIONS.has(m[0].toLowerCase());
}

/** A sentence in the text before the caret: from its first letter to its last character (its mark and what closes it). */
export interface Sentence {
  start: number;
  end: number;
  /** It ends with a mark (and a space or a line break after it, the caret being right after that). */
  ended: boolean;
}

/**
 * The sentence that `before` ends with; with `needMark` only one that is finished: its mark, and a space or a line break after it (nothing is
 * needed after a mark of a language written without spaces).
 */
export function locate(before: string, needMark = true): Sentence | null {
  const trimmed = before.trimEnd();
  if (!trimmed) return null;
  const ws = before.slice(trimmed.length);
  // The mark, under any quotes and brackets that close the sentence.
  let core = trimmed.length;
  while (core > 0 && isCloser(trimmed[core - 1])) core--;
  const last = core > 0 ? [...trimmed.slice(0, core)].pop()! : '';
  const mark = last && isMark(last) ? last : null;
  const ended = mark !== null && (ws.length > 0 || isWide(mark));
  if (needMark) {
    if (mark === null || !ended) return null;
    // A full stop after an abbreviation ("Dr.", "e.g.") ends nothing.
    if (mark === '.' && abbreviation(trimmed.slice(0, core - 1))) return null;
  }
  // The start: after the last boundary before the mark: a mark (and closers) followed by a space, a wide mark, or a line break.
  let start = 0;
  let i = 0;
  for (const c of trimmed) {
    const next = i + c.length;
    if (c === '\n' || c === '\r') start = next;
    else if (isMark(c)) {
      // Further marks and closers belong to it.
      let at = next;
      for (const d of trimmed.slice(next)) {
        if (!isMark(d) && !isCloser(d)) break;
        at += d.length;
      }
      const follow = trimmed.slice(at, at + 2);
      const boundary = ((follow !== '' && isSpace([...follow][0])) || (isWide(c) && at < trimmed.length)) && !(c === '.' && abbreviation(trimmed.slice(0, i)));
      if (boundary) start = at;
    }
    i = next;
  }
  while (start < trimmed.length && isSpace(trimmed[start])) start++;
  if (start >= trimmed.length) return null;
  return { start, end: trimmed.length, ended };
}

/** Whether a sentence is worth asking about: at least three letters, and two words or six letters. */
export function worth(text: string): boolean {
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  const words = text.split(/\s+/u).filter((w) => /\p{L}/u.test(w)).length;
  return letters >= 3 && (words >= 2 || letters >= 6);
}

/** The last `n` characters of `s`. */
const tailChars = (s: string, n: number) => {
  const a = [...s];
  return a.length <= n ? s : a.slice(-n).join('');
};

/** The box as it was read: its text before the caret and after it, whether text is selected or an input method composes, and which box it is. */
export interface BoxState {
  /** Which box, where one editor holds many (a paragraph): another box is never "typing more". */
  id: string;
  before: string;
  after: string;
  /** Some text is selected. */
  picked?: boolean;
  /** An input method (Japanese, Chinese, an accent key…) is composing. */
  composing?: boolean;
}

/** What the runner is to do: send this (its answer comes back to `answered` with the id), or the request is no longer wanted. */
export type Act = { kind: 'ask'; id: number; text: string; before?: string } | { kind: 'cancel'; id: number };

/** A stretch of text: UTF-16 offsets. */
export interface Span {
  start: number;
  end: number;
}

/** A word typed wrong that stands in the box (a mark of the word suggester): where it stands in the box's text, as typed, and the right word. */
export interface TypoFix {
  /** The mark's name (its counter in the word suggester). */
  at: number;
  start: number;
  end: number;
  typed: string;
  word: string;
  /** The word was still being typed when it was found: never joined. */
  open: boolean;
}

/** The chip of a sentence: the corrected sentence, the stretches of it that changed, and what Tab does. */
export interface SentenceChipView {
  text: string;
  changed: Span[];
  /** What Tab replaces in the box's text (from the first change to the last), what it puts there, and what stood there when it showed. */
  span: Span;
  with: string;
  replaces: string;
}

/** What shows: the chip and the marks, for the box as it was. */
export interface Showing {
  boxId: string;
  /** The box when it showed (a space or a line break more since is no change). */
  before: string;
  after: string;
  /** The sentence as it was typed. */
  sentence: string;
  chip: SentenceChipView;
  /** The words that change, in the box's text, in order and without overlap. */
  marks: Span[];
  /** The words typed wrong (by the name of their marks) that Tab puts right with the rest, and Esc dismisses with it. */
  typos: number[];
  /** The marks of words the engine changed too: not joined, but dropped with the set on Esc, so that no chip of such a word comes back. */
  covered: number[];
}

/** What Tab does: the stretch of the box's text to replace, what goes in its place, and what must stand there now. */
export interface Apply {
  start: number;
  end: number;
  with: string;
  replaces: string;
  /** The marks the set covered (joined or under the engine's changes): they go with the text. */
  typos: number[];
}

/** One change of a sentence: UTF-16 offsets in the sentence, and what takes their place. */
type Edit = { start: number; end: number; replacement: string };

/** What the engine answered (counted in characters of the sentence). */
export type CorrectionIn = Pick<SentenceAnswer, 'text' | 'edits'>;

/** Sentences remembered (asked about, dismissed): a short list of their texts, the oldest forgotten first. */
export class SentenceList {
  private list: string[] = [];
  has(s: string) {
    return this.list.includes(s);
  }
  add(s: string) {
    if (this.list.includes(s)) return;
    if (this.list.length >= DONE_MAX) this.list.shift();
    this.list.push(s);
  }
  clear() {
    this.list = [];
  }
}

/** The sentences dismissed with Esc in this page: never asked about or shown again, in any box. */
export const DISMISSED = new SentenceList();

/** Whether the box is still as `s` saw it (box `s.boxId`, `s.before`, `s.after`): nothing but a few spaces and line breaks typed since. Then `s.before` is brought up to date. */
function still(s: { boxId: string; before: string; after: string }, b: BoxState): boolean {
  if (s.boxId !== b.id || s.after !== b.after || b.picked || b.composing || !b.before.startsWith(s.before)) return false;
  const grown = b.before.slice(s.before.length);
  if (chars(grown) > STILL_MAX || !/^\s*$/u.test(grown)) return false;
  s.before = b.before;
  return true;
}

/**
 * The engine's correction of a sentence as edits in UTF-16 offsets, checked: in order, in bounds, none without effect, at most 24, no control
 * character, a replacement of at most 200 characters, and the sentence with them made is the answer's `text`. null when anything is wrong (it
 * never shows then).
 */
export function checked(text: string, c: CorrectionIn | null | undefined): Edit[] | null {
  if (!c || typeof c.text !== 'string' || !Array.isArray(c.edits) || !c.edits.length || c.edits.length > EDITS_MAX) return null;
  // Where each character of the sentence begins, as a UTF-16 offset (and its end).
  const offsets: number[] = [];
  let at = 0;
  for (const ch of text) {
    offsets.push(at);
    at += ch.length;
  }
  offsets.push(text.length);
  const edits: Edit[] = [];
  let lastEnd = 0;
  for (const e of c.edits) {
    if (!e || !Number.isInteger(e.start) || !Number.isInteger(e.end) || typeof e.replacement !== 'string') return null;
    if (e.start < 0 || e.start > e.end || e.end >= offsets.length || offsets[e.start] < lastEnd || chars(e.replacement) > 200) return null;
    if (/\p{Cc}/u.test(e.replacement)) return null;
    const [s, z] = [offsets[e.start], offsets[e.end]];
    if (text.slice(s, z) === e.replacement) return null;
    lastEnd = z;
    edits.push({ start: s, end: z, replacement: e.replacement });
  }
  const [corrected] = applyEdits(text, edits);
  return corrected === c.text && corrected !== text ? edits : null;
}

/** The sentence with the edits made (in order, not overlapping), and the stretches of the result that changed. */
function applyEdits(text: string, edits: readonly Edit[]): [string, Span[]] {
  let out = '';
  let at = 0;
  const changed: Span[] = [];
  for (const e of edits) {
    out += text.slice(at, e.start);
    if (e.replacement) changed.push({ start: out.length, end: out.length + e.replacement.length });
    out += e.replacement;
    at = e.end;
  }
  return [out + text.slice(at), changed];
}

const isWordChar = (c: string) => /[\p{L}\p{N}'’]/u.test(c);

/** The word (a run of letters and digits) that ends at `at`, else the one that begins there: offsets of `text`. */
function wordBeside(text: string, at: number): Span | null {
  let from = at;
  while (from > 0 && isWordChar(text[from - 1])) from--;
  if (from < at) return { start: from, end: at };
  let to = at;
  while (to < text.length && isWordChar(text[to])) to++;
  return to > at ? { start: at, end: to } : null;
}

/** The chip and the marks of a sentence (`text`, beginning at `base` in the box's text) with these changes, in order and not overlapping. */
function build(base: number, text: string, edits: readonly Edit[]): { chip: SentenceChipView; marks: Span[] } | null {
  if (!edits.length) return null;
  const [corrected, changed] = applyEdits(text, edits);
  if (corrected === text) return null;
  // The words of the box that change: what each edit takes out, or for an insertion the word beside it.
  const marks: Span[] = [];
  for (const e of edits) {
    const w = e.start === e.end ? wordBeside(text, e.start) : { start: e.start, end: e.end };
    if (!w) continue;
    const m = { start: base + w.start, end: base + w.end };
    const last = marks[marks.length - 1];
    if (last && m.start <= last.end) last.end = Math.max(last.end, m.end);
    else marks.push(m);
  }
  // Tab replaces from the first change to the last: what follows the sentence (the space, more text) stays as it is.
  const first = edits[0];
  const last = edits[edits.length - 1];
  const delta = edits.reduce((n, e) => n + e.replacement.length - (e.end - e.start), 0);
  return {
    chip: { text: corrected, changed, span: { start: base + first.start, end: base + last.end }, with: corrected.slice(first.start, last.end + delta), replaces: text.slice(first.start, last.end) },
    marks,
  };
}

/** A request under way. */
interface Out {
  id: number;
  boxId: string;
  /** The box as it was asked about (a space or a line break typed since is no change). */
  before: string;
  after: string;
  sentence: Sentence;
}

/** A finished sentence, waiting for what the engine says and for the words typed wrong in it: what shows is worked out from both (`syncTypos`). */
interface Armed {
  boxId: string;
  before: string;
  after: string;
  sentence: Sentence;
  /** The engine's changes (checked): none when it had nothing, or was not asked. */
  edits: Edit[];
}

const sameSpans = (a: readonly Span[], b: readonly Span[]) => a.length === b.length && a.every((x, i) => x.start === b[i].start && x.end === b[i].end);
const sameShowing = (a: Showing, b: Showing) =>
  a.chip.text === b.chip.text && a.chip.with === b.chip.with && a.chip.span.start === b.chip.span.start && a.chip.span.end === b.chip.span.end && sameSpans(a.marks, b.marks) && a.typos.join() === b.typos.join() && a.covered.join() === b.covered.join();

/** The sentences of one box (or one editor), and what is done about them. */
export class Corrector {
  private counter = 0;
  private seen: { boxId: string; before: string; after: string } | null = null;
  private out: Out | null = null;
  private showing: Showing | null = null;
  private armed: Armed | null = null;
  /** A finished sentence with two or more words typed wrong is offered as one set, also with whole sentences off (words typed wrong are looked for). */
  private typoSets = false;
  /** The box `done` is about: another box starts it again. */
  private home: string | null = null;
  /** Sentences of that box asked about: never asked twice there. */
  private done = new SentenceList();

  /** `dismissed`: the sentences dismissed with Esc, never asked about or shown again (the page's own list unless one is given). */
  constructor(private dismissed: SentenceList = DISMISSED) {}

  /** What shows now, if anything. */
  get view(): Showing | null {
    return this.showing;
  }

  /** The id of the request under way, if any. */
  get asking(): number | null {
    return this.out?.id ?? null;
  }

  /** Forgets what shows, waits or is out (the focus left, the setting went off): what is out is cancelled. */
  reset(): Act[] {
    this.seen = null;
    this.showing = null;
    this.armed = null;
    const o = this.out;
    this.out = null;
    return o ? [{ kind: 'cancel', id: o.id }] : [];
  }

  /** Whether finished sentences with two or more words typed wrong are offered as one set (words typed wrong are looked for here). */
  setTypoSets(on: boolean) {
    this.typoSets = on;
    if (!on && this.armed && !this.armed.edits.length) this.armed = null;
  }

  /**
   * The box as it was read now. `on`: whole sentences are on here; `can`: a sentence may be replaced in this box. Returns what to send or
   * cancel. A finished sentence is asked about (on), or waits for the words typed wrong in it (typo sets).
   */
  observe(b: BoxState, on: boolean, can = true): Act[] {
    const prev = this.seen;
    this.seen = null;
    if (!can || !(on || this.typoSets)) return this.reset();
    this.seen = { boxId: b.id, before: b.before, after: b.after };
    if (this.home !== b.id) {
      this.home = b.id;
      this.done.clear();
    }
    const acts: Act[] = [];
    // What shows, waits, or is asked for, is for the box as it was: any change ends it (but a space or a line break more).
    if (this.showing && !still(this.showing, b)) this.showing = null;
    if (this.armed && !still(this.armed, b)) this.armed = null;
    if (this.out && !still(this.out, b)) {
      acts.push({ kind: 'cancel', id: this.out.id });
      this.out = null;
    }
    if (!on && this.out) {
      acts.push({ kind: 'cancel', id: this.out.id });
      this.out = null;
    }
    // A sentence was just finished: typing (a few characters at the caret) that ends with a mark and a space, where the text did not.
    const typed = !!prev && prev.boxId === b.id && prev.after === b.after && b.before.length > prev.before.length && b.before.startsWith(prev.before) && chars(b.before.slice(prev.before.length)) <= GROWTH_MAX;
    if (typed && !b.picked && !b.composing) {
      const s = locate(b.before, true);
      if (s && !locate(prev.before, true)) {
        if (on) acts.push(...this.ask(b, s));
        else {
          this.armed = null;
          this.arm(b.id, b.before, b.after, s, []);
        }
      }
    }
    return acts;
  }

  /** A finished sentence waits, for the words typed wrong in it to be joined with its changes (none, or the engine's). Not one that was dismissed. */
  private arm(boxId: string, before: string, after: string, sentence: Sentence, edits: Edit[]) {
    if (this.dismissed.has(before.slice(sentence.start, sentence.end))) return;
    this.armed = { boxId, before, after, sentence, edits };
  }

  private ask(b: BoxState, s: Sentence): Act[] {
    const text = b.before.slice(s.start, s.end);
    const acts: Act[] = [];
    if (this.out) acts.push({ kind: 'cancel', id: this.out.id });
    this.out = null;
    this.armed = null;
    if (chars(text) > SENTENCE_MAX || !worth(text) || this.done.has(text) || this.dismissed.has(text)) return acts;
    this.done.add(text);
    const before = tailChars(b.before.slice(0, s.start).trimEnd(), SENTENCE_BEFORE_MAX);
    const id = ++this.counter;
    this.out = { id, boxId: b.id, before: b.before, after: b.after, sentence: s };
    acts.push({ kind: 'ask', id, text, ...(before ? { before } : {}) });
    return acts;
  }

  /**
   * The engine answered request `id` (null: it had nothing); `b` is the box as it is now (null: there is none). The sentence then waits for the
   * words typed wrong in it (`syncTypos` works out what shows). Returns whether it waits: false for an answer that is stale (another request
   * came, or the box changed since) or has nothing to show.
   */
  answered(id: number, reply: CorrectionIn | null, b: BoxState | null): boolean {
    const o = this.out;
    if (!o || o.id !== id) return false;
    this.out = null;
    if (!b || !still(o, b)) return false;
    const text = o.before.slice(o.sentence.start, o.sentence.end);
    const edits = (reply && checked(text, reply)) || [];
    if (edits.length || this.typoSets) this.arm(o.boxId, o.before, o.after, o.sentence, edits);
    return !!this.armed;
  }

  /**
   * The words typed wrong that stand in the box now: they join the changes of the sentence that waits, and what shows is worked out again. The
   * engine's change wins where it touches a word with a mark; the rest are added in order of position. With none from the engine they are a set
   * when there are two or more. Returns whether what shows changed.
   */
  syncTypos(typos: readonly TypoFix[]): boolean {
    const a = this.armed;
    if (!a) {
      if (!this.showing) return false;
      this.showing = null;
      return true;
    }
    const base = a.sentence.start;
    const text = a.before.slice(a.sentence.start, a.sentence.end);
    const edits = a.edits.slice();
    const own = edits.length;
    const joined: number[] = [];
    const covered: number[] = [];
    for (const t of [...typos].sort((x, y) => x.start - y.start)) {
      if (t.open || !t.word || t.word === t.typed || t.start < base || t.end > base + text.length || t.start >= t.end) continue;
      const [s, z] = [t.start - base, t.end - base];
      if (text.slice(s, z) !== t.typed || /\p{Cc}/u.test(t.word) || chars(t.word) > 200) continue;
      // A change that touches the word, or an insertion inside it, is the engine's (or another word's).
      if (edits.some((e) => (s < e.end && e.start < z) || (e.start === e.end && s < e.start && e.start < z))) {
        covered.push(t.at);
        continue;
      }
      edits.push({ start: s, end: z, replacement: t.word });
      joined.push(t.at);
    }
    edits.sort((x, y) => x.start - y.start || x.end - y.end);
    const built = own > 0 || joined.length >= 2 ? build(base, text, edits) : null;
    const next: Showing | null = built ? { boxId: a.boxId, before: a.before, after: a.after, sentence: text, chip: built.chip, marks: built.marks, typos: joined, covered } : null;
    if (!next && !this.showing) return false;
    if (next && this.showing && sameShowing(next, this.showing)) {
      this.showing.before = next.before;
      return false;
    }
    this.showing = next;
    return true;
  }

  /** Tab: what to put in the box, when something shows. What shows goes (the box changes under it). */
  take(): Apply | null {
    const s = this.showing;
    if (!s) return null;
    this.showing = null;
    this.armed = null;
    return { start: s.chip.span.start, end: s.chip.span.end, with: s.chip.with, replaces: s.chip.replaces, typos: [...s.typos, ...s.covered] };
  }

  /** Esc: what shows goes, and the sentence is not offered again. The marks of the set (joined and covered) are to be dropped; null when nothing showed. */
  dismiss(): number[] | null {
    const s = this.showing;
    if (!s) return null;
    this.showing = null;
    this.armed = null;
    this.dismissed.add(s.sentence);
    return [...s.typos, ...s.covered];
  }

  /** Hides what shows without anything being dismissed (the box was changed by the page itself). */
  hide() {
    this.showing = null;
    this.armed = null;
  }
}

/** The corrected sentence cut where a change begins and ends, each stretch with whether it changed. */
export function pieces(text: string, changed: readonly Span[]): { text: string; changed: boolean }[] {
  const out: { text: string; changed: boolean }[] = [];
  let at = 0;
  for (const c of [...changed].sort((a, b) => a.start - b.start)) {
    if (c.start < at || c.end > text.length) continue;
    if (c.start > at) out.push({ text: text.slice(at, c.start), changed: false });
    if (c.end > c.start) out.push({ text: text.slice(c.start, c.end), changed: true });
    at = c.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), changed: false });
  return out;
}
