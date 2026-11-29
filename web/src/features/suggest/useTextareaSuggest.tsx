// Word suggestions in a plain textarea: the grey rest of the word after the caret (and the next word, dimmer) drawn
// by a mirror of the textarea laid over it, and the keys that take it. A message box gives its ref, its value, its
// place (chat for a message to an agent, notes, docs, other) and what goes with the text; it draws `overlay` after
// the textarea inside the same positioned box, and offers each key press to `onKeyDown` first.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboard, type ReactNode, type RefObject } from 'react';
import { useUI } from '../../lib/store';
import { FixChip, MidChip, typedLetters } from './Chip';
import { makeSuggester, type Adapter } from './controller';
import { chipsOf, moveSpot, type Grey, type Place, type Spot, type View } from './logic';
import { useSuggest, warmSuggest } from './store';

type Context = ReturnType<Adapter['context']>;

/** Put text in a textarea at its caret the way typing does, so that Undo takes it out again. */
export function insertInto(el: HTMLTextAreaElement, text: string) {
  el.focus();
  el.setSelectionRange(el.selectionEnd, el.selectionEnd);
  if (document.execCommand?.('insertText', false, text)) return;
  // Where the browser has no insertText for a textarea: set the value, and tell React as typing would.
  const at = el.selectionEnd;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  set?.call(el, el.value.slice(0, at) + text + el.value.slice(at));
  el.setSelectionRange(at + text.length, at + text.length);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Put `word` in place of the stretch from `start` to `end` of a textarea's text the way typing does (one change for Undo), and
 * keep its caret where it was in relation to the text after it.
 */
export function replaceIn(el: HTMLTextAreaElement, start: number, end: number, word: string): boolean {
  if (start < 0 || end < start || end > el.value.length) return false;
  const tail = el.value.length - Math.max(el.selectionStart, end);
  el.focus();
  el.setSelectionRange(start, end);
  if (!document.execCommand?.('insertText', false, word)) {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    set?.call(el, el.value.slice(0, start) + word + el.value.slice(end));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const at = Math.max(0, el.value.length - tail);
  el.setSelectionRange(at, at);
  return true;
}

const COPIED = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontStretch',
  'fontKerning',
  'fontFeatureSettings',
  'fontVariantLigatures',
  'letterSpacing',
  'wordSpacing',
  'lineHeight',
  'textTransform',
  'textIndent',
  'textAlign',
  'textRendering',
  'tabSize',
  'direction',
  'writingMode',
  'whiteSpace',
  'wordBreak',
  'overflowWrap',
  'lineBreak',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
] as const;

/**
 * A layer laid exactly over a textarea's inside (same font, wrapping, padding, width and scroll, kept in step as it grows and
 * scrolls) that lets the pointer through and is hidden from screen readers and from translation. Returns the layer's ref; the
 * layer draws its own content.
 */
function useMirror(ta: HTMLTextAreaElement | null) {
  const box = useRef<HTMLDivElement>(null);
  const place = () => {
    const el = box.current;
    if (!el || !ta?.isConnected) return;
    const cs = getComputedStyle(ta);
    for (const k of COPIED) el.style[k as 'fontFamily'] = cs[k as 'fontFamily'];
    // Where the textarea's inside is, in the box the mirror is positioned in: measured from where the mirror lands at 0, 0.
    el.style.left = '0px';
    el.style.top = '0px';
    const o = el.getBoundingClientRect();
    const r = ta.getBoundingClientRect();
    el.style.left = `${r.left + ta.clientLeft - o.left}px`;
    el.style.top = `${r.top + ta.clientTop - o.top}px`;
    el.style.width = `${ta.clientWidth}px`;
    el.style.height = `${ta.clientHeight}px`;
    el.scrollTop = ta.scrollTop;
  };
  // Measured after every draw (the textarea grows with its text), and again as it resizes or scrolls.
  useLayoutEffect(place);
  useEffect(() => {
    if (!ta) return;
    const ro = new ResizeObserver(place);
    ro.observe(ta);
    ta.addEventListener('scroll', place, { passive: true });
    // Anything it sits in that scrolls (a panel, the page) moves the textarea: measured again.
    window.addEventListener('scroll', place, { passive: true, capture: true });
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      ta.removeEventListener('scroll', place);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [ta]); // eslint-disable-line react-hooks/exhaustive-deps
  return box;
}

/**
 * The textarea's text, wrapped as the textarea wraps it: its text up to the caret unseen, then the grey words. Laid
 * over the textarea, it lets the pointer through and is hidden from screen readers and from translation.
 */
export function GreyMirror({ ta, before, grey }: { ta: HTMLTextAreaElement | null; before: string; grey: Grey }) {
  const box = useMirror(ta);
  return (
    <div ref={box} aria-hidden="true" translate="no" className="pointer-events-none absolute box-border overflow-hidden break-words" style={{ borderWidth: 0 }}>
      <span className="invisible">{before}</span>
      {/* The tip about these words (features/tips) points at them: the box lets the pointer through, so its hit test looks at the text box under it. */}
      <span data-tip="suggest" data-tip-through>
        <span className="text-fg-3">{grey.word}</span>
        {grey.next && <span className="text-fg-3/50">{grey.next}</span>}
      </span>
    </div>
  );
}

/** How a word typed wrong is marked: a faint tint, and a dotted line under it. */
const MARKED = { background: 'color-mix(in srgb, var(--warn) 16%, transparent)', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'var(--warn)', textDecorationThickness: '2px', textUnderlineOffset: '2px', borderRadius: 3 } as const;

/**
 * Exactly the textarea's text, its letters unseen, with each word typed wrong marked (so that nothing shifts), and an empty
 * span at the caret where a chip points at. `markRef` is given the first mark's span of `fixAt` (a chip points at its first
 * line), `caretRef` the span at `caret` when there is one.
 */
function MarksMirror({ ta, text, marks, fixAt, caret, markRef, caretRef }: { ta: HTMLTextAreaElement | null; text: string; marks: Spot[]; fixAt: number | null; caret: number | null; markRef: RefObject<HTMLElement | null>; caretRef: RefObject<HTMLElement | null> }) {
  const box = useMirror(ta);
  // The text cut where a mark begins or ends and at the caret.
  const live = marks.filter((m) => m.start < m.end && m.end <= text.length).sort((a, b) => a.start - b.start);
  const cuts = new Set<number>([0, text.length]);
  for (const m of live) (cuts.add(m.start), cuts.add(m.end));
  if (caret !== null && caret <= text.length) cuts.add(caret);
  const at = [...cuts].sort((a, b) => a - b);
  const parts: ReactNode[] = [];
  at.forEach((a, i) => {
    if (a === caret) parts.push(<span key={`c${a}`} ref={caretRef} />);
    const b = at[i + 1];
    if (b === undefined) return;
    const m = live.find((x) => x.start <= a && b <= x.end);
    parts.push(
      m ? (
        <span key={a} ref={m.start === fixAt && a === m.start ? markRef : undefined} style={MARKED}>
          {text.slice(a, b)}
        </span>
      ) : (
        <Fragment key={a}>{text.slice(a, b)}</Fragment>
      ),
    );
  });
  return (
    <div ref={box} aria-hidden="true" translate="no" data-suggest-marks className="pointer-events-none absolute box-border overflow-hidden break-words text-transparent" style={{ borderWidth: 0 }}>
      {parts}
      {/* A textarea has an empty last line after a line break, which a block of text has only when something stands on it. */}
      {text.endsWith('\n') && '\u200b'}
    </div>
  );
}

export interface TextareaSuggest {
  /** Offer a key press first: Tab, → at the end, Esc; true when it was taken (the box's own handling is then skipped). */
  onKeyDown: (e: ReactKeyboard<HTMLTextAreaElement>) => boolean;
  /** Draw it after the textarea, in the box it is in. */
  overlay: ReactNode;
  /** A word is suggested now (for a hint). */
  shown: boolean;
}

/**
 * Word suggestions for the textarea in `ref`. `value` is its text (the hook asks again when it changes); `context`
 * gives what goes with it (read when a request goes out, so it may be a function of the latest state).
 */
export function useTextareaSuggest(ref: RefObject<HTMLTextAreaElement | null>, o: { place: Place; value: string; context?: () => Context; off?: boolean }): TextareaSuggest {
  const [view, setView] = useState<{ v: View; before: string } | null>(null);
  const markRef = useRef<HTMLElement | null>(null);
  const caretRef = useRef<HTMLElement | null>(null);
  const composing = useRef(false);
  const opts = useRef(o);
  opts.current = o;
  const sg = useRef<ReturnType<typeof makeSuggester> | null>(null);
  if (!sg.current) {
    const adapter: Adapter = {
      get place() {
        return opts.current.place;
      },
      read() {
        const el = ref.current;
        if (!el || opts.current.off || document.activeElement !== el) return null;
        const [a, z] = [el.selectionStart, el.selectionEnd];
        return { before: el.value.slice(0, a), after: el.value.slice(z), selected: a !== z, ...(a !== z ? { picked: el.value.slice(a, z) } : {}), composing: composing.current };
      },
      insert: (text) => ref.current && insertInto(ref.current, text),
      replace: (start, end, word) => !!ref.current && replaceIn(ref.current, start, end, word),
      context: () => opts.current.context?.() ?? {},
    };
    const s = makeSuggester(adapter, (v) => setView(v.grey || v.marks.length || v.fix ? { v, before: ref.current ? ref.current.value.slice(0, ref.current.selectionStart) : '' } : null));
    sg.current = s;
  }
  const ctl = sg.current;

  // The textarea's own events, on whichever element the ref holds now (a box may appear after the component did).
  const bound = useRef<HTMLTextAreaElement | null>(null);
  const unbind = useRef<(() => void) | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el === bound.current) return;
    unbind.current?.();
    bound.current = el;
    if (!el) return;
    // Never while the box's own event is still being handled: these listeners run before React's onChange, and a grey
    // word hidden or changed right there re-rendered the box with the text it had before the key, so a controlled
    // textarea put that text back. The key was lost: with a suggestion showing, Backspace and any letter but the
    // grey one did nothing. The check waits for the event to be over (a task later), once per burst of events.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      if (pending === undefined) pending = setTimeout(() => ((pending = undefined), ctl.sync()), 0);
    };
    const start = () => ((composing.current = true), sync());
    const end = () => ((composing.current = false), sync());
    const focus = () => (warmSuggest(), sync());
    const blur = () => {
      clearTimeout(pending);
      pending = undefined;
      composing.current = false;
      ctl.reset();
    };
    const sel = () => document.activeElement === el && sync();
    const on: [EventTarget, string, EventListener][] = [
      [el, 'input', sync],
      [el, 'compositionstart', start],
      [el, 'compositionend', end],
      [el, 'focus', focus],
      [el, 'blur', blur],
      [el, 'click', sync],
      [el, 'keyup', sync],
      [document, 'selectionchange', sel],
    ];
    for (const [t, n, f] of on) t.addEventListener(n, f);
    unbind.current = () => {
      clearTimeout(pending);
      on.forEach(([t, n, f]) => t.removeEventListener(n, f));
    };
    if (document.activeElement === el) focus();
  });
  useEffect(
    () => () => {
      unbind.current?.();
      bound.current = null;
      ctl.reset();
    },
    [ctl],
  );

  // Text set from outside (a draft coming back, a send emptying the box), and the switches turned on or off.
  useEffect(() => ctl.sync(), [o.value, o.off, o.place, ctl]);
  useEffect(() => {
    const a = useSuggest.subscribe(() => ctl.sync());
    const b = useUI.subscribe((s, p) => s.wordSuggestions !== p.wordSuggestions && ctl.sync());
    return () => (a(), b());
  }, [ctl]);

  // What is drawn: the grey word at the end of a text, the marks on words typed wrong, and the chips over the text.
  const el = ref.current;
  let overlay: ReactNode = null;
  if (view) {
    const { v, before } = view;
    const { fix, mid } = chipsOf(v);
    const text = el?.value ?? o.value;
    // A letter typed since the box was last read moves the words after it: drawn with them, not a letter off until it is read again.
    const marks = v.marks.flatMap((m) => moveSpot(m, ctl.text, text) ?? []);
    const rectOf = (n: HTMLElement | null) => (n?.isConnected ? (n.getClientRects()[0] ?? n.getBoundingClientRect()) : null);
    overlay = (
      <>
        {v.grey && !v.mid && <GreyMirror ta={el} before={before} grey={v.grey} />}
        {(marks.length > 0 || mid) && <MarksMirror ta={el} text={text} marks={marks} fixAt={fix ? (moveSpot(fix, ctl.text, text)?.start ?? null) : null} caret={mid ? before.length : null} markRef={markRef} caretRef={caretRef} />}
        {fix && <FixChip fix={fix} anchor={() => rectOf(markRef.current)} within={() => ref.current} onAccept={() => ctl.accept()} onKeep={() => ctl.keep()} />}
        {mid && <MidChip typed={typedLetters(before)} word={mid.word} anchor={() => rectOf(caretRef.current)} within={() => ref.current} onTake={() => ctl.tab()} />}
      </>
    );
  }

  return {
    onKeyDown: (e) => ctl.key({ key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, isComposing: e.nativeEvent.isComposing, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() }),
    overlay,
    shown: !!view?.v.grey,
  };
}
