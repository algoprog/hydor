// Swiping sideways between pictures on a touch screen: the picture follows the finger, and goes to the next or the
// previous one when let go far enough. Up and down stay the page's own scroll (give the element `touch-pan-y`).
import { useRef, type MouseEvent, type TouchEvent } from 'react';

/** How far a finger goes sideways before it counts as a swipe, and before it changes the picture (px). */
const START = 8;
const FAR = 44;

/** `step(1)` for the next one, `step(-1)` for the one before; `can` says whether there is one that way. `move()` is the element that follows the finger. */
export function useSwipe(step: (d: 1 | -1) => void, can: (d: 1 | -1) => boolean, move: () => HTMLElement | null) {
  const from = useRef<{ x: number; y: number; side?: boolean } | null>(null);
  const swiped = useRef(0);
  const settle = (dx: number, smooth: boolean) => {
    const el = move();
    if (!el) return;
    el.style.transition = smooth ? 'transform .18s ease-out' : '';
    el.style.transform = dx ? `translateX(${dx}px)` : '';
  };
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    },
    onTouchMove: (e: TouchEvent) => {
      const f = from.current;
      if (!f) return;
      if (e.touches.length > 1) {
        from.current = null;
        return settle(0, true);
      }
      const dx = e.touches[0].clientX - f.x;
      const dy = e.touches[0].clientY - f.y;
      if (f.side === undefined && Math.max(Math.abs(dx), Math.abs(dy)) > START) f.side = Math.abs(dx) > Math.abs(dy);
      if (!f.side) return;
      // Not a scroll of the conversation under it.
      e.stopPropagation();
      // With none that way, it gives a little and comes back.
      settle(can(dx < 0 ? 1 : -1) ? dx : dx / 4, false);
    },
    onTouchEnd: (e: TouchEvent) => {
      const f = from.current;
      from.current = null;
      if (!f?.side) return;
      swiped.current = Date.now();
      const dx = e.changedTouches[0].clientX - f.x;
      const d = dx < 0 ? 1 : -1;
      if (Math.abs(dx) > FAR && can(d)) {
        settle(0, false);
        step(d);
      } else settle(0, true);
    },
    onTouchCancel: () => {
      from.current = null;
      settle(0, true);
    },
    /** A swipe is not a tap on what it started on. */
    onClickCapture: (e: MouseEvent) => {
      if (Date.now() - swiped.current > 400) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
