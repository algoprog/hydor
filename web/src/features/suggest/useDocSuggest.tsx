// Word suggestions in Docs: the grey rest of the word after the caret in a paragraph (and the next word, dimmer), laid
// over the page at the caret the way the AI's "Suggest as I type" is (its text starts at the caret and wraps to the
// paragraph's left edge). The paragraph's words before the caret are what is typed; the document before the paragraph
// is the context. The keys come from the editor's own chain, before its Tab handling; what is taken goes in through
// the editor's own typing (so Undo takes it out). A word suggested inside a paragraph, and the right word for one typed
// wrong, show on a chip over the page (Chip.tsx); the words typed wrong are marked with a CSS highlight (`nd-typo`). With "Fix whole
// sentences (preview)" on, a sentence finished in a paragraph is corrected (sentence-fixer.ts): its changed words are marked the same way and
// its chip (SentenceChip.tsx) takes every change at once with Tab, the grey word and a word's own chip waiting meanwhile.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { allowed, chipsOf, keepBoxClass, tail, type Adapter, type Field, type Spot, type View } from 'grayling/web';
import type { Run } from '@shared/docs';
import { DocCompletion } from '../pages/docs/DocCompletion';
import type { DocEngine, SelState } from '../pages/docs/engine';
import * as ops from '../pages/docs/ops';
import { useUI } from '../../lib/store';
import { FixChip, MidChip, SENTENCES, boxSuggester, typedLetters } from './controller';
import { SentenceChip } from './SentenceChip';
import type { Showing } from './sentence';
import { SentenceFixer } from './sentence-fixer';
import { hiddenIn, modelAt, visible, visibleAt } from './docmap';
import { gateNow, useSuggest, warmSuggest } from './store';

type HighlightsApi = { set: (k: string, h: unknown) => void; delete: (k: string) => void };
const highlights = (): HighlightsApi | null => (globalThis as unknown as { CSS?: { highlights?: HighlightsApi } }).CSS?.highlights ?? null;
const HighlightCtor = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;

/** A stretch of a paragraph's visible words as a range of the page, if it is drawn. */
function rangeOf(e: DocEngine, b: string, runs: Run[], spot: Spot): Range | null {
  const a = e.domOf({ b, o: modelAt(runs, spot.start, 'start') });
  const z = e.domOf({ b, o: modelAt(runs, spot.end, 'end') });
  if (!a || !z) return null;
  const r = document.createRange();
  try {
    r.setStart(a.node, a.offset);
    r.setEnd(z.node, z.offset);
  } catch {
    return null;
  }
  return r;
}

/** The words of a box before offset `o` and after it, as the page shows them. */
export function splitRuns(runs: Run[], o: number): [string, string] {
  const [a, b] = ops.splitAt(runs, o);
  return [visible(a), visible(b)];
}

/** The text of the document before block `index`, newest last (only as much as goes to the server). */
export function docBefore(doc: { blocks: Parameters<typeof ops.isText>[0][] }, index: number): string {
  const parts: string[] = [];
  let n = 0;
  for (let i = index - 1; i >= 0 && n < 2200; i--) {
    const b = doc.blocks[i];
    if (!ops.isText(b)) continue;
    const t = visible(b.runs);
    if (!t.trim()) continue;
    parts.unshift(t);
    n += t.length + 2;
  }
  return tail(parts.join('\n\n')) ?? '';
}

export function useDocSuggest(o: { engine: DocEngine | null; st: SelState | null; readOnly: boolean; tick: string }): { onKey: (ev: KeyboardEvent) => boolean; overlay: ReactNode; shown: boolean } {
  const [view, setView] = useState<View | null>(null);
  const [sentence, setSentence] = useState<Showing | null>(null);
  // A corrected sentence takes the place of the grey word and a word's own chip while it shows.
  const grey = view?.grey && !view.mid && !sentence ? view.grey : null;
  const opts = useRef(o);
  opts.current = o;
  const composing = useRef(false);
  const sg = useRef<{ ctl: ReturnType<typeof boxSuggester>['ctl']; fixer: SentenceFixer } | null>(null);
  if (!sg.current) {
    let fixer: SentenceFixer | null = null;
    const adapter: Adapter = {
      place: 'docs',
      read(): Field | null {
        const { engine: e, readOnly } = opts.current;
        if (!e || readOnly || document.activeElement !== e.root || e.picked) return null;
        const [s, z] = e.range();
        const b = ops.blockOf(e.doc, s.b);
        // A paragraph's own words: not a table's cell, not code.
        if (!b || !ops.isText(b) || s.c || (b.type === 'p' && b.style === 'code')) return null;
        const [before, after] = splitRuns(b.runs, s.o);
        const sameBox = ops.samePos(s, z);
        return { before, after: sameBox ? after : after || ' ', selected: !sameBox, composing: composing.current, id: s.b };
      },
      insert: (text) => opts.current.engine?.typeText(text),
      replace(start, end, word) {
        const e = opts.current.engine;
        if (!e) return false;
        const [s] = e.range();
        const b = ops.blockOf(e.doc, s.b);
        if (!b || !ops.isText(b) || s.c) return false;
        // The words as the page shows them, in the model's places: nothing that does not show (a footnote's mark, a citation, words suggested to be taken out) is replaced with them.
        const m0 = modelAt(b.runs, start, 'start');
        const m1 = modelAt(b.runs, end, 'end');
        if (m1 <= m0 || hiddenIn(b.runs, m0, m1)) return false;
        // The caret stays where it was in relation to the text after the word.
        const keep = ops.lenOf(b.runs) - Math.max(s.o, m1);
        e.replace([{ b: s.b, s: m0, e: m1 }], () => word);
        const nb = ops.blockOf(e.doc, s.b);
        if (nb && ops.isText(nb)) {
          const at = { ...s, o: Math.max(0, ops.lenOf(nb.runs) - keep) };
          e.place({ a: at, f: at }, false);
        }
        return true;
      },
      context() {
        const e = opts.current.engine;
        if (!e) return {};
        const [s] = e.range();
        return { doc: docBefore(e.doc, ops.indexOf(e.doc, s.b)) };
      },
    };
    const { ctl, typos } = boxSuggester(adapter, (v) => {
      setView(v);
      // The words typed wrong changed: a sentence's set takes them in.
      fixer?.refresh();
    });
    fixer = new SentenceFixer({ place: 'docs', read: () => adapter.read(), replace: (a, z, t) => adapter.replace(a, z, t) }, typos, SENTENCES, setSentence);
    sg.current = { ctl, fixer };
  }
  const { ctl, fixer } = sg.current;

  // The editor's own words: what it did to the document or the caret (`st` changes with each), and an input method.
  useEffect(() => (ctl.sync(), fixer.sync()), [o.st, o.engine, o.readOnly, ctl, fixer]);
  useEffect(() => {
    const root = o.engine?.root;
    if (!root) return;
    // As in a textarea (useTextareaSuggest): what shows changes once the editor has handled its own event, never in
    // the middle of it (an input method's composition included).
    let pending: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      if (pending === undefined) pending = setTimeout(() => ((pending = undefined), ctl.sync(), fixer.sync()), 0);
    };
    const start = () => ((composing.current = true), later());
    const end = () => ((composing.current = false), later());
    const blur = () => {
      clearTimeout(pending);
      pending = undefined;
      ctl.reset();
      fixer.reset();
    };
    const focus = () => (warmSuggest(), later());
    root.addEventListener('compositionstart', start);
    root.addEventListener('compositionend', end);
    root.addEventListener('blur', blur);
    root.addEventListener('focus', focus);
    return () => {
      clearTimeout(pending);
      root.removeEventListener('compositionstart', start);
      root.removeEventListener('compositionend', end);
      root.removeEventListener('blur', blur);
      root.removeEventListener('focus', focus);
      ctl.reset();
      fixer.reset();
    };
  }, [o.engine, ctl, fixer]);
  // The editor carries the class `grayling-box` while suggestions are on in it, as a box of the grayling package does: programs that
  // read a page's accessibility tree then leave it alone, and suggestions show once, not twice (Grayling's desktop app).
  const classed = useRef<{ refresh: () => void } | null>(null);
  useEffect(() => {
    const root = o.engine?.root;
    if (!root) return;
    const k = keepBoxClass(root, () => !opts.current.readOnly && allowed(gateNow(), 'docs'));
    classed.current = k;
    return () => {
      k.stop();
      classed.current = null;
    };
  }, [o.engine, o.readOnly]);
  useEffect(() => {
    const on = () => (classed.current?.refresh(), ctl.sync(), fixer.sync());
    const a = useSuggest.subscribe(on);
    const b = useUI.subscribe((s, p) => s.wordSuggestions !== p.wordSuggestions && on());
    return () => (a(), b());
  }, [ctl, fixer]);

  // The words typed wrong, marked in the page (the CSS Custom Highlight API; where a browser has none, no mark is drawn, and the chip still
  // shows), and the words a corrected sentence changes (the words typed wrong elsewhere keep their marks).
  const marks = useMemo(() => {
    const own = sentence?.marks ?? [];
    const words = (view?.marks ?? []).filter((m) => !own.some((x) => m.start < x.end && x.start < m.end));
    return [...words, ...own].sort((a, b) => a.start - b.start);
  }, [view, sentence]);
  useEffect(() => {
    const api = highlights();
    const e = opts.current.engine;
    if (!api || !HighlightCtor || !e || !marks?.length) return void api?.delete('nd-typo');
    const frame = requestAnimationFrame(() => {
      const [s] = e.range();
      const b = ops.blockOf(e.doc, s.b);
      const ranges = b && ops.isText(b) ? marks.map((m) => rangeOf(e, s.b, b.runs, m)).filter((r): r is Range => !!r) : [];
      if (ranges.length) api.set('nd-typo', new HighlightCtor(...ranges));
      else api.delete('nd-typo');
    });
    return () => cancelAnimationFrame(frame);
  }, [marks, o.tick, o.st, o.engine]);
  useEffect(() => () => highlights()?.delete('nd-typo'), []);

  // What the chips point at: the first line of the marked word (of the first word a sentence changes), and the caret.
  const { fix, mid: midGrey } = view && !sentence ? chipsOf(view) : { fix: null, mid: null };
  const spotRect = (spot: Spot | null | undefined): DOMRect | null => {
    const e = opts.current.engine;
    if (!e || !spot) return null;
    const [s] = e.range();
    const b = ops.blockOf(e.doc, s.b);
    const r = b && ops.isText(b) ? rangeOf(e, s.b, b.runs, spot) : null;
    return r ? (r.getClientRects()[0] ?? r.getBoundingClientRect()) : null;
  };
  const markRect = () => spotRect(fix);
  const within = () => opts.current.engine?.root ?? null;
  // The letters of the word being typed, right before the caret (as the page shows them).
  const typedNow = (): string => {
    const e = opts.current.engine;
    if (!e) return '';
    const [s] = e.range();
    const b = ops.blockOf(e.doc, s.b);
    return b && ops.isText(b) ? typedLetters(visible(b.runs).slice(0, visibleAt(b.runs, s.o))) : '';
  };

  return {
    // (While a corrected sentence shows, the grey word is hidden: its keys, Tab, Esc and → at the end, are not the word suggester's.)
    onKey: (ev) => (o.readOnly ? false : fixer.key(ev) || (!fixer.showing && ctl.key(ev))),
    // While a word shows (at the end, inside the paragraph, or a fix), or a corrected sentence, the AI's suggestion as you type waits.
    shown: !!view?.grey || !!view?.fix || !!sentence,
    overlay: (
      <>
        {grey && o.engine && (
          <DocCompletion engine={o.engine}>
            <span>{grey.word}</span>
            {grey.next && <span style={{ opacity: 0.55 }}>{grey.next}</span>}
          </DocCompletion>
        )}
        {fix && <FixChip fix={fix} anchor={markRect} within={within} onAccept={() => ctl.accept()} onKeep={() => ctl.keep()} />}
        {midGrey && <MidChip typed={typedNow()} word={midGrey.word} anchor={() => opts.current.engine?.caretRect() ?? null} within={within} onTake={() => ctl.tab()} />}
        {sentence && <SentenceChip showing={sentence} anchor={() => spotRect(sentence.marks[0])} within={within} onAccept={() => void fixer.accept()} onDismiss={() => void fixer.dismiss()} />}
      </>
    ),
  };
}
