// Whole sentences (a preview), run against one box: reads the box after each change and tells the state (sentence.ts) about it, sends the
// requests it asks for to the server (a moment after the sentence was finished, so that the word suggestion asked for at the same time goes
// first: a correction never makes it wait) and drops them when the text changes, joins the words typed wrong that stand in the sentence, and
// takes Tab and Esc while a corrected sentence shows. Nothing here touches the DOM or a store: the box, the typo marks and the server are given,
// so a test can run it.
import { allowed, findMark, surfaceOf, textOf, type Field, type Gate, type Mark, type Place } from 'grayling/web';
import type { SentenceAnswer, SentenceRequest } from '@shared/suggest';
import { Corrector, DISMISSED, type Act, type BoxState, type SentenceList, type Showing, type TypoFix } from './sentence';

/** How long after the sentence was finished its correction is asked for (ms): the word suggestion of that moment goes first. */
export const SENTENCE_PAUSE_MS = 250;

/** What the fixer needs of the box. */
export interface SentenceBox {
  place: Place;
  /** The box as it is now (with its `id` where one editor holds many boxes), or null when it has no caret or holds a secret. */
  read(): Field | null;
  /** Put `text` in place of `start..end` of the box's text as one change that Undo takes back; false when it could not be done. */
  replace(start: number, end: number, text: string): boolean | void;
}

/** The words typed wrong of the same box: the word suggester's marks. */
export interface TypoSource {
  /** The marks that stand in the box as `f` has it. */
  list(f: Field): TypoFix[];
  /** These marks (by `at`) were dismissed with a sentence: they go, and the words are not marked again in this box (nothing is told to the engine). */
  drop(ats: number[]): void;
  /** These marks went with the text Tab put in: they go. */
  remove(ats: number[]): void;
}

/** What the fixer needs from outside. */
export interface SentenceOutside {
  /** POST /api/suggest/correct: the corrected sentence, or null when there is nothing (or the request was given up). */
  send: (req: SentenceRequest, signal: AbortSignal) => Promise<SentenceAnswer | null>;
  /** The switches now: whole sentences on in this place, and words typed wrong looked for in it (a sentence with two or more of them is one set). */
  gate: (place: Place) => { sentences: boolean; typos: boolean };
  /** This page's id (corrections have a tab of their own on the engine). */
  client: string;
  /** The pause before a correction is asked for (SENTENCE_PAUSE_MS). */
  pause?: number;
}

/** The switches as Hydor's stores have them: whole sentences need suggestions on in the place, and the setting. */
export function sentenceGate(g: Gate, fixSentences: boolean, place: Place): { sentences: boolean; typos: boolean } {
  const ok = allowed(g, place);
  return { sentences: ok && fixSentences, typos: ok && g.fixTypos };
}

/** The word suggester's marks that stand in `f` (none while text is selected or an input method composes), as `TypoFix`es. */
export function typoFixesOf(marks: readonly Mark[], f: Field): TypoFix[] {
  if (f.selected || f.composing) return [];
  const text = textOf(f);
  const out: TypoFix[] = [];
  for (const m of marks) {
    if (m.id !== f.id) continue;
    const spot = findMark(text, m);
    if (spot) out.push({ at: m.at, start: spot.start, end: spot.end, typed: text.slice(spot.start, spot.end), word: m.word, open: m.open });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The box as the state reads it. */
const boxOf = (f: Field): BoxState => ({ id: f.id ?? '', before: f.before, after: f.after, picked: !!f.selected, composing: !!f.composing });

/** A key as the fixer reads it. */
export interface KeyIn {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

export class SentenceFixer {
  private c: Corrector;
  /** The requests asked for: their pause, then their answer. */
  private flights = new Map<number, { timer?: ReturnType<typeof setTimeout>; ctl: AbortController }>();
  private told: Showing | null = null;
  /** The box is being changed by the fixer itself (Tab): its events are not read as typing. */
  private inserting = false;

  constructor(
    private box: SentenceBox,
    private typos: TypoSource,
    private out: SentenceOutside,
    private on: (s: Showing | null) => void,
    dismissed: SentenceList = DISMISSED,
  ) {
    this.c = new Corrector(dismissed);
  }

  /** What shows now. */
  get showing(): Showing | null {
    return this.c.view;
  }

  /** A request is out (or waits for its pause). */
  get asking(): boolean {
    return this.flights.size > 0;
  }

  /** The box may have changed: what shows or is out for the box as it was goes, and a sentence just finished is asked about. */
  sync() {
    if (this.inserting) return;
    const f = this.box.read();
    const g = this.out.gate(this.box.place);
    this.c.setTypoSets(g.typos);
    if (!f) return this.run(this.c.reset()), this.publish();
    this.run(this.c.observe(boxOf(f), g.sentences, true));
    this.c.syncTypos(g.typos ? this.typos.list(f) : []);
    this.publish();
  }

  /** The words typed wrong changed (the word suggester found one, or one went): what shows is worked out again. */
  refresh() {
    if (this.inserting) return;
    const f = this.box.read();
    if (!f) return;
    const g = this.out.gate(this.box.place);
    this.c.syncTypos(g.typos ? this.typos.list(f) : []);
    this.publish();
  }

  /** The focus left, or the box is gone: what shows goes and what is out is cancelled. */
  reset() {
    this.run(this.c.reset());
    this.publish();
  }

  private publish() {
    const v = this.c.view;
    if (v === this.told) return;
    this.told = v;
    this.on(v);
  }

  private run(acts: Act[]) {
    for (const a of acts) {
      if (a.kind === 'cancel') {
        const fl = this.flights.get(a.id);
        this.flights.delete(a.id);
        if (fl) clearTimeout(fl.timer), fl.ctl.abort();
        continue;
      }
      const ctl = new AbortController();
      const fl: { timer?: ReturnType<typeof setTimeout>; ctl: AbortController } = { ctl };
      this.flights.set(a.id, fl);
      fl.timer = setTimeout(() => {
        fl.timer = undefined;
        if (this.flights.get(a.id) !== fl) return;
        const req: SentenceRequest = { surface: surfaceOf(this.box.place), text: a.text, ...(a.before ? { before: a.before } : {}), client: this.out.client };
        new Promise<SentenceAnswer | null>((res) => res(this.out.send(req, ctl.signal)))
          .catch(() => null)
          .then((r) => this.answered(a.id, fl, r));
      }, this.out.pause ?? SENTENCE_PAUSE_MS);
    }
  }

  private answered(id: number, fl: { ctl: AbortController }, r: SentenceAnswer | null) {
    if (this.flights.get(id) !== fl) return;
    this.flights.delete(id);
    if (fl.ctl.signal.aborted) return;
    const f = this.box.read();
    // (A change not read yet is read first: the answer is for the box as it was asked about, or dropped.)
    if (f) this.run(this.c.observe(boxOf(f), this.out.gate(this.box.place).sentences, true));
    this.c.answered(id, r, f ? boxOf(f) : null);
    this.refresh();
  }

  /** Tab: every change of the sentence goes in at once, as one change of the box. false when nothing shows or the box could not take it. */
  accept(): boolean {
    this.sync();
    const f = this.box.read();
    if (!f || !this.c.view) return false;
    const a = this.c.take();
    const text = textOf(f);
    if (!a || text.slice(a.start, a.end) !== a.replaces) return this.publish(), false;
    this.inserting = true;
    let done: boolean | void;
    try {
      done = this.box.replace(a.start, a.end, a.with);
    } finally {
      this.inserting = false;
    }
    if (done !== false) this.typos.remove(a.typos);
    this.publish();
    // The box as the change made it is what comes next to the state (nothing in it was typed).
    this.sync();
    return done !== false;
  }

  /** Esc: the sentence stays as typed, with every word of the set, and is not offered again. false when nothing shows. */
  dismiss(): boolean {
    const ats = this.c.dismiss();
    if (!ats) return false;
    if (ats.length) this.typos.drop(ats);
    this.publish();
    return true;
  }

  /** A key press, before the box's own handling: Tab and Esc while a corrected sentence shows. true when it was taken. */
  key(e: KeyIn): boolean {
    if (e.isComposing || !this.c.view) return false;
    const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!plain || (e.key !== 'Tab' && e.key !== 'Escape')) return false;
    if (e.key === 'Escape') {
      // (The box as it is now: a sentence typed into since is gone, and Esc is the box's.)
      this.sync();
      if (!this.dismiss()) return false;
      e.preventDefault();
      e.stopPropagation();
      return true;
    }
    if (!this.accept()) return false;
    e.preventDefault();
    return true;
  }
}
