// Shows one command step of a turn where it is: its stretch of work opens, its part of the outline opens, the step opens, and
// the page scrolls to it and marks it (what the checks chip under a reply does). Each fold listens for the request, and one
// that is not on the page yet (it opens in answer to the request) finds it waiting when it appears.
import { useEffect, useRef } from 'react';

const EVENT = 'hydor:reveal-step';
let pending: { id: string; until: number } | null = null;

/** The attribute the step's row carries, for the page to find it. */
export const TOOL_ATTR = 'data-tool-id';

/** Opens every fold around the step `id` and scrolls to it. */
export function revealStep(id: string) {
  pending = { id, until: Date.now() + 4000 };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
  let tries = 0;
  const look = () => {
    const el = document.querySelector<HTMLElement>(`[${TOOL_ATTR}="${CSS.escape(id)}"]`);
    if (!el) {
      if (++tries < 40) setTimeout(look, 50);
      return;
    }
    const go = () => el.scrollIntoView({ block: 'center', behavior: 'auto' });
    go();
    // The folds above it are still unfolding: look again once they have.
    setTimeout(go, 380);
    el.classList.remove('find-flash');
    void el.offsetWidth;
    el.classList.add('find-flash');
  };
  look();
}

/**
 * A fold that holds step ids: `has` says whether it holds one, `reveal` opens it for that one. Called when the request comes,
 * and when the fold appears while the request is still waiting.
 */
export function useReveal(has: (id: string) => boolean, reveal: (id: string) => void) {
  const f = useRef({ has, reveal });
  f.current = { has, reveal };
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (f.current.has(id)) f.current.reveal(id);
    };
    window.addEventListener(EVENT, on);
    if (pending && pending.until > Date.now() && f.current.has(pending.id)) f.current.reveal(pending.id);
    return () => window.removeEventListener(EVENT, on);
  }, []);
}
