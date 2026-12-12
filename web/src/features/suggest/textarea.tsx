// Word suggestions in a plain textarea, and whole sentences beside them: the grey rest of the word after the caret (and the next word, dimmer)
// drawn by a mirror of the textarea laid over it, the marks on words typed wrong with their chip, a word suggested inside a text on a chip, and,
// when "Fix whole sentences (preview)" is on, the corrected sentence on a chip of its own with every changed word marked. This is the `grayling`
// package's `useTextareaSuggest` with the sentence's part added (the package's hook keeps its suggester to itself, and a sentence's set takes
// in the suggester's typo marks): its pieces (the mirrors, the chips, the announcer) are the package's.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboard, type ReactNode, type RefObject } from 'react';
import { Announcer, GreyMirror, MarksMirror, insertInto, replaceIn, spokenOf, type TextareaSuggest, type TextareaSuggestOptions } from 'grayling/react';
import { chipsOf, isOn, keepBoxClass, moveSpot, type Adapter, type Field, type Place, type Suggester, type TextBox, type View } from 'grayling/web';
import { FixChip, LOOK, MidChip, SENTENCES, boxSuggester, subscribe, typedLetters } from './controller';
import { SentenceChip } from './SentenceChip';
import type { Showing } from './sentence';
import { SentenceFixer, type KeyIn, type SentenceBox } from './sentence-fixer';
import { gateNow, warmSuggest } from './store';

export type { TextareaSuggest, TextareaSuggestOptions };

type BoxState = Pick<TextareaSuggestOptions, 'place' | 'context' | 'off'>;

/** Whether the box has the focus (in a shadow tree too). */
const focused = (el: Element) => ((el.getRootNode() as Document | ShadowRoot).activeElement ?? el.ownerDocument.activeElement) === el;

/** Whether a box holds a secret (a password, a key): nothing is ever read from it. */
export const secret = (el: TextBox) => (el as HTMLInputElement).type === 'password' || 'secret' in (el as HTMLElement).dataset;

/** One textarea as the suggester sees it (the package's BoxAdapter): reading it, and putting words in it so that Undo takes them out. */
class TextareaAdapter implements Adapter {
  /** An input method (Japanese, Chinese, an accent key…) is composing. */
  composing = false;
  constructor(
    private box: () => TextBox | null,
    private state: () => BoxState,
  ) {}
  get place(): Place {
    return this.state().place;
  }
  read(): Field | null {
    const el = this.box();
    if (!el || this.state().off || !focused(el) || secret(el)) return null;
    const a = el.selectionStart ?? 0;
    const z = el.selectionEnd ?? a;
    return { before: el.value.slice(0, a), after: el.value.slice(z), selected: a !== z, ...(a !== z ? { picked: el.value.slice(a, z) } : {}), composing: this.composing };
  }
  insert(text: string) {
    const el = this.box();
    if (el) insertInto(el, text);
  }
  replace(start: number, end: number, word: string) {
    const el = this.box();
    return !!el && replaceIn(el, start, end, word);
  }
  context() {
    return this.state().context?.() ?? {};
  }
}

/**
 * The box's own events (typing, a composition, the focus, a click, a key up, a caret move), after each of which the suggester and the
 * sentences look again: never while the box's own event is still being handled (a controlled textarea re-rendered in the middle of it put
 * its old text back), but a task later, once per burst. Returns what takes them off.
 */
function bindBox(el: TextBox, look: () => void, reset: () => void, ad: { composing: boolean }): () => void {
  let pending: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    if (pending === undefined) pending = setTimeout(() => ((pending = undefined), look()), 0);
  };
  const start = () => ((ad.composing = true), sync());
  const end = () => ((ad.composing = false), sync());
  const focus = () => (warmSuggest(), sync());
  const blur = () => {
    clearTimeout(pending);
    pending = undefined;
    ad.composing = false;
    reset();
  };
  const doc = el.ownerDocument;
  const sel = () => focused(el) && sync();
  const on: [EventTarget, string, EventListener][] = [
    [el, 'input', sync],
    [el, 'compositionstart', start],
    [el, 'compositionend', end],
    [el, 'focus', focus],
    [el, 'blur', blur],
    [el, 'click', sync],
    [el, 'keyup', sync],
    [doc, 'selectionchange', sel],
  ];
  for (const [t, n, f] of on) t.addEventListener(n, f);
  if (focused(el)) focus();
  return () => {
    clearTimeout(pending);
    pending = undefined;
    on.forEach(([t, n, f]) => t.removeEventListener(n, f));
  };
}

const rectOf = (n: HTMLElement | null) => (n?.isConnected ? (n.getClientRects()[0] ?? n.getBoundingClientRect()) : null);

const keyOf = (e: ReactKeyboard<HTMLTextAreaElement>): KeyIn => ({
  key: e.key,
  shiftKey: e.shiftKey,
  ctrlKey: e.ctrlKey,
  metaKey: e.metaKey,
  altKey: e.altKey,
  isComposing: e.nativeEvent.isComposing,
  preventDefault: () => e.preventDefault(),
  stopPropagation: () => e.stopPropagation(),
});

interface Made {
  ad: TextareaAdapter;
  ctl: Suggester;
  fixer: SentenceFixer;
}

/**
 * Word suggestions, and whole sentences, for the textarea in `ref`. `value` is its text (the hook asks again when it changes); `context` gives
 * what goes with it (read when a request goes out). Draw `overlay` after the textarea in the box it is in (positioned), and offer each key to
 * `onKeyDown` first: while a corrected sentence shows, Tab and Esc are its, and the grey word and a word's own chip wait.
 */
export function useTextareaSuggest(ref: RefObject<HTMLTextAreaElement | null>, opt: TextareaSuggestOptions): TextareaSuggest {
  const [view, setView] = useState<{ v: View; before: string } | null>(null);
  const [sentence, setSentence] = useState<{ s: Showing; text: string } | null>(null);
  const markRef = useRef<HTMLElement | null>(null);
  const caretRef = useRef<HTMLElement | null>(null);
  const opts = useRef(opt);
  opts.current = opt;
  const made = useRef<Made | null>(null);
  if (!made.current) {
    const ad = new TextareaAdapter(() => ref.current, () => opts.current);
    let fixer: SentenceFixer | null = null;
    const { ctl, typos } = boxSuggester(ad, (v) => {
      setView(v.grey || v.marks.length || v.fix ? { v, before: ref.current ? ref.current.value.slice(0, ref.current.selectionStart) : '' } : null);
      // The words typed wrong changed: a sentence's set takes them in.
      fixer?.refresh();
    });
    const box: SentenceBox = {
      get place() {
        return opts.current.place;
      },
      read: () => ad.read(),
      replace: (s, e, t) => ad.replace(s, e, t),
    };
    fixer = new SentenceFixer(box, typos, SENTENCES, (s) => setSentence(s ? { s, text: ref.current?.value ?? '' } : null));
    made.current = { ad, ctl, fixer };
  }
  const { ad, ctl, fixer } = made.current;
  const look = () => (ctl.sync(), fixer.sync());
  const reset = () => (ctl.reset(), fixer.reset());

  // What a screen reader is told (a polite live region, one for the page): the corrected sentence while it shows, else what the words show.
  const ann = useRef<Announcer | null>(null);
  useEffect(() => {
    const a = new Announcer(document, { labels: LOOK.labels });
    ann.current = a;
    return () => {
      a.destroy();
      ann.current = null;
    };
  }, []);
  useEffect(() => {
    ann.current?.show(sentence ? { kind: 'word', word: sentence.s.chip.text } : view && spokenOf(view.v, view.before));
  }, [view, sentence]);

  // The class the box carries while suggestions are on in it, put back after every render and by the observer in between.
  const cls = useRef<{ el: Element; k: ReturnType<typeof keepBoxClass> } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (cls.current && cls.current.el !== el) (cls.current.k.stop(), (cls.current = null));
    if (!cls.current && el) cls.current = { el, k: keepBoxClass(el, () => isOn(gateNow, opts.current)) };
    else cls.current?.k.refresh();
  });
  useEffect(
    () => () => {
      cls.current?.k.stop();
      cls.current = null;
    },
    [],
  );

  // The textarea's own events, on whichever element the ref holds now (a box may appear after the component did).
  const bound = useRef<HTMLTextAreaElement | null>(null);
  const unbind = useRef<(() => void) | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el === bound.current) return;
    unbind.current?.();
    bound.current = el;
    if (!el) return;
    const stop = bindBox(el, look, reset, ad);
    const unlisten = ann.current?.listen(el);
    unbind.current = () => (stop(), unlisten?.());
  });
  useEffect(
    () => () => {
      unbind.current?.();
      bound.current = null;
      reset();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Text set from outside (a draft coming back, a send emptying the box), and the switches turned on or off.
  useEffect(look, [opt.value, opt.off, opt.place]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () =>
      subscribe(() => {
        cls.current?.k.refresh();
        look();
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const el = ref.current;
  const text = el?.value ?? opt.value;
  let overlay: ReactNode = null;
  if (sentence) {
    // A corrected sentence takes the place of everything else: its marks (and the words typed wrong in other sentences keep theirs), its chip.
    const own = sentence.s.marks.flatMap((m) => moveSpot(m, sentence.text, text) ?? []);
    const others = (view?.v.marks ?? []).flatMap((m) => moveSpot(m, ctl.text, text) ?? []).filter((m) => !own.some((x) => m.start < x.end && x.start < m.end));
    overlay = (
      <>
        <MarksMirror ta={el} text={text} marks={[...others, ...own].sort((a, b) => a.start - b.start)} fixAt={own[0]?.start ?? null} caret={null} markRef={markRef} caretRef={caretRef} {...LOOK} />
        <SentenceChip showing={sentence.s} anchor={() => rectOf(markRef.current)} within={() => ref.current} onAccept={() => void fixer.accept()} onDismiss={() => void fixer.dismiss()} />
      </>
    );
  } else if (view) {
    const { v, before } = view;
    const { fix, mid } = chipsOf(v);
    const marks = v.marks.flatMap((m) => moveSpot(m, ctl.text, text) ?? []);
    overlay = (
      <>
        {v.grey && !v.mid && <GreyMirror ta={el} before={before} grey={v.grey} {...LOOK} />}
        {(marks.length > 0 || mid) && <MarksMirror ta={el} text={text} marks={marks} fixAt={fix ? (moveSpot(fix, ctl.text, text)?.start ?? null) : null} caret={mid ? before.length : null} markRef={markRef} caretRef={caretRef} {...LOOK} />}
        {fix && <FixChip fix={fix} anchor={() => rectOf(markRef.current)} within={() => ref.current} onAccept={() => ctl.accept()} onKeep={() => ctl.keep()} />}
        {mid && <MidChip typed={typedLetters(before)} word={mid.word} anchor={() => rectOf(caretRef.current)} within={() => ref.current} onTake={() => ctl.tab()} />}
      </>
    );
  }

  return {
    onKeyDown: (e) => {
      const k = keyOf(e);
      // (While a corrected sentence shows, the grey word is hidden: its keys, Tab, Esc and → at the end, are not the word suggester's.)
      return fixer.key(k) || (!fixer.showing && ctl.key(k));
    },
    overlay,
    shown: !!view?.v.grey || !!sentence,
  };
}
