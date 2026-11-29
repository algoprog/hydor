// The chip word suggestions show over a text: the right word for one typed wrong (with Tab to put it in, × to keep the
// word as typed), and the word suggested inside a text (the letters typed, the rest in grey). A small layer fixed in the
// page's body, so no box it is over clips it: just above the place it points at (below when there is no room above), kept
// inside the screen, following the page as it scrolls and resizes, and hidden when its place is scrolled out of the box
// it is in. It never takes the focus, so typing goes on in the box. Its words are the person's own (translate="no").
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Kbd, cx } from '../../components/ui';
import { diffLetters, type FixView } from './logic';

const GAP = 6;
const EDGE = 8;

const NO_HOVER = '(hover:none)';
/** Whether the screen has no hover (a phone or a tablet): there is no Tab key to show, and the chip is the button. */
function useTouch(): boolean {
  const [touch, setTouch] = useState(() => typeof matchMedia === 'function' && matchMedia(NO_HOVER).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia(NO_HOVER);
    const on = () => setTouch(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return touch;
}

/** What of an element can be seen: its box cut by every box around it that clips what scrolls out of it. */
export function visibleRect(el: Element): { top: number; bottom: number; left: number; right: number } {
  const r = el.getBoundingClientRect();
  const out = { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) {
      const b = p.getBoundingClientRect();
      out.top = Math.max(out.top, b.top);
      out.bottom = Math.min(out.bottom, b.bottom);
      out.left = Math.max(out.left, b.left);
      out.right = Math.min(out.right, b.right);
    }
    // What is fixed to the screen is clipped by nothing around it.
    if (cs.position === 'fixed') break;
  }
  return out;
}

/** Just under popovers and dialogs, or just over the one its box is in. */
const Z = 40;
function layerOf(el: Element | null): number {
  let top = 0;
  for (let p = el; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.position !== 'static') top = Math.max(top, Number(cs.zIndex) || 0);
  }
  return top >= Z ? top + 1 : Z;
}

interface LayerProps {
  /** Where it points at, on the screen now (null: nowhere, so nothing shows). */
  anchor: () => DOMRect | null;
  /** The box the place is in: the chip is hidden while the place is scrolled out of it. */
  within: () => Element | null;
  children: ReactNode;
}

/** The fixed layer: placed above its anchor, or below it, and inside the screen. */
function Layer({ anchor, within, children }: LayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const fns = useRef({ anchor, within });
  fns.current = { anchor, within };
  const frame = useRef(0);
  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const a = fns.current.anchor();
    const w = fns.current.within();
    const clip = w ? visibleRect(w) : null;
    // A place scrolled out of its box (or a box scrolled out of sight) shows no chip.
    if (!a || (clip && (a.bottom <= clip.top || a.top >= clip.bottom || a.right < clip.left || a.left > clip.right))) {
      el.style.visibility = 'hidden';
      return;
    }
    const vv = window.visualViewport;
    const vx = vv?.offsetLeft ?? 0;
    const vy = vv?.offsetTop ?? 0;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const r = el.getBoundingClientRect();
    let top = a.top - r.height - GAP;
    if (top < vy + EDGE) top = a.bottom + GAP;
    top = Math.max(vy + EDGE, Math.min(top, vy + vh - r.height - EDGE));
    const left = Math.max(vx + EDGE, Math.min(a.left, vx + vw - r.width - EDGE));
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.zIndex = String(layerOf(w));
    el.style.visibility = 'visible';
  }, []);
  const soon = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(() => ((frame.current = 0), place()));
  }, [place]);
  // Measured after every draw (the words change), and again as the page scrolls or resizes.
  useLayoutEffect(place);
  useEffect(() => {
    window.addEventListener('scroll', soon, { passive: true, capture: true });
    window.addEventListener('resize', soon);
    window.visualViewport?.addEventListener('resize', soon);
    window.visualViewport?.addEventListener('scroll', soon);
    // The chip itself (its words change), and the box it points into (it grows as the person types, and its lines move).
    const ro = new ResizeObserver(soon);
    if (ref.current) ro.observe(ref.current);
    const w = fns.current.within();
    if (w) ro.observe(w);
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      window.removeEventListener('scroll', soon, true);
      window.removeEventListener('resize', soon);
      window.visualViewport?.removeEventListener('scroll', soon);
      window.visualViewport?.removeEventListener('resize', soon);
      ro.disconnect();
    };
  }, [soon]);
  return createPortal(
    // Never takes the focus: a press on it must leave the caret where it is in the box.
    <div ref={ref} data-suggest-chip data-keeps-editing className="fixed" style={{ left: 0, top: 0, zIndex: Z, visibility: 'hidden' }} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      <div className="suggest-chip">{children}</div>
    </div>,
    document.body,
  );
}

const BOX = 'flex items-stretch overflow-hidden rounded-lg border border-line bg-elevated text-[13px] leading-none shadow-[0_1px_4px_rgb(0_0_0/0.2)]';
const PART = 'flex min-h-7 items-center gap-2 px-2.5 [@media(hover:none)]:min-h-10 [@media(hover:none)]:px-3';

/** The right word for one typed wrong: its changed letters strong, then Tab (dim when the grey word's Tab is the box's), then × to keep the word as typed. */
export function FixChip({ fix, anchor, within, onAccept, onKeep }: { fix: FixView; anchor: () => DOMRect | null; within: () => Element | null; onAccept: () => void; onKeep: () => void }) {
  const touch = useTouch();
  const d = diffLetters(fix.typed, fix.word);
  return (
    <Layer anchor={anchor} within={within}>
      <div className={BOX}>
        <span aria-hidden="true" className="w-[3px] shrink-0 bg-warn" />
        <button type="button" tabIndex={-1} aria-label={`Replace with ${fix.word}`} className={cx(PART, 'text-fg-2 hover:bg-bg-2')} onClick={onAccept}>
          <span translate="no">
            {d.pre}
            <span className="font-semibold text-fg">{d.mid}</span>
            {d.post}
          </span>
          {!touch && (
            <span className={fix.tab ? '' : 'opacity-40'}>
              <Kbd>Tab</Kbd>
            </span>
          )}
        </button>
        <button type="button" tabIndex={-1} aria-label="Keep as typed" className="flex min-w-6 items-center justify-center pr-1.5 pl-1 text-fg-3 hover:text-fg [@media(hover:none)]:min-w-10" onClick={onKeep}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </Layer>
  );
}

/** A word suggested inside a text: the letters already typed in the text colour, the rest in grey, and Tab; a tap takes it. */
export function MidChip({ typed, word, anchor, within, onTake }: { typed: string; word: string; anchor: () => DOMRect | null; within: () => Element | null; onTake: () => void }) {
  const touch = useTouch();
  const whole = typed + word;
  return (
    <Layer anchor={anchor} within={within}>
      <div className={BOX}>
        <button type="button" tabIndex={-1} aria-label={`Complete with ${whole}`} className={cx(PART, 'hover:bg-bg-2')} onClick={onTake}>
          <span translate="no">
            <span className="text-fg">{typed}</span>
            <span className="text-fg-3">{word}</span>
          </span>
          {!touch && <Kbd>Tab</Kbd>}
        </button>
      </div>
    </Layer>
  );
}

/** The letters of the word being typed right before the caret (the part of a suggested word that is typed already). */
export const typedLetters = (before: string): string => /[\p{L}\p{N}\p{M}'’]*$/u.exec(before)![0];
