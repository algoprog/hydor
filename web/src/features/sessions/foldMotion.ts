import { useCallback, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { motionFull } from '../../lib/motion';
import './foldMotion.css';

const EASE = 'cubic-bezier(.2,.8,.2,1)';
const BODY_MS = 210;
const CHEVRON_MS = 160;

/**
 * Copy what is in sight for the exit. The actual rows can leave the list immediately, including their drag
 * targets and tab stops. In long lists, skip to the visible children without copying all the off-screen rows.
 */
function copyVisible(source: HTMLElement, top: number, bottom: number, rect = source.getBoundingClientRect()): HTMLElement {
  const whole = rect.height <= 96 || (rect.top >= top && rect.bottom <= bottom);
  const copy = source.cloneNode(whole) as HTMLElement;
  if (whole) return copy;

  const children = source.children;
  let start = 0;
  let end = children.length;
  while (start < end) {
    const mid = (start + end) >>> 1;
    if (children[mid].getBoundingClientRect().bottom <= top) start = mid + 1;
    else end = mid;
  }
  for (let i = start; i < children.length; i++) {
    const child = children[i];
    const bounds = child.getBoundingClientRect();
    if (bounds.top >= bottom) break;
    if (!(child instanceof HTMLElement)) continue;
    const visible = copyVisible(child, top, bottom, bounds);
    Object.assign(visible.style, {
      position: 'absolute',
      inset: 'auto',
      top: `${bounds.top - rect.top - source.clientTop}px`,
      left: `${bounds.left - rect.left - source.clientLeft}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      margin: '0',
      transform: 'none',
    });
    copy.append(visible);
  }
  return copy;
}

/** Explicit fold actions set the store immediately and animate only their own disclosure. */
export function useFoldMotion() {
  const running = useRef<{ body: HTMLElement; ghost?: HTMLElement; stop: () => void } | null>(null);
  const stop = useCallback(() => running.current?.stop(), []);
  useLayoutEffect(() => stop, [stop]);

  const toggle = (trigger: HTMLButtonElement, closing: boolean, animate: boolean, update: () => void) => {
    const heading = trigger.closest<HTMLElement>('[data-fold-heading]');
    const body = heading?.nextElementSibling;
    if (closing && body?.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    if (!animate || !motionFull() || document.hidden || !(body instanceof HTMLElement) || !heading || !body.animate) {
      stop();
      update();
      return;
    }
    if (running.current?.body !== body) stop();
    const place = heading.parentElement?.hasAttribute('data-place') ? heading.parentElement : null;
    const scroller = heading.closest<HTMLElement>('[data-tour="sessions"]');
    const scrollTop = scroller?.scrollTop ?? 0;
    const head = heading.getBoundingClientRect();
    const sticky = !!place && place.getBoundingClientRect().top < head.top - 1;
    const before = body.getBoundingClientRect();
    const oldBody = getComputedStyle(body);
    const padding = oldBody.paddingBottom;
    const opacity = getComputedStyle(running.current?.ghost ?? body).opacity;
    const margin = place ? getComputedStyle(place).marginBottom : '';
    const arrow = heading.querySelector<SVGElement>('[data-fold-chevron]');
    const rotation = arrow ? chevronAngle(arrow) : '';
    const view = scroller?.getBoundingClientRect();
    const top = Math.max(view?.top ?? 0, head.bottom);
    const bottom = Math.min(view?.bottom ?? window.innerHeight, before.bottom);
    const ghost = closing && bottom > top ? copyVisible(body, top, bottom, before) : undefined;

    stop();
    const scrollAnchor = scroller?.style.overflowAnchor ?? '';
    if (scroller) scroller.style.overflowAnchor = 'none';
    flushSync(update);
    if (!body.isConnected) {
      if (scroller) scroller.style.overflowAnchor = scrollAnchor;
      return;
    }
    const after = body.getBoundingClientRect();
    const nextPadding = getComputedStyle(body).paddingBottom;
    const nextMargin = place ? getComputedStyle(place).marginBottom : '';
    const animations: Animation[] = [];
    const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const finish = () => {
      if (running.current?.stop !== finish) return;
      running.current = null;
      cancelAnimationFrame(frame);
      systemMotion.removeEventListener('change', finish);
      body.removeEventListener('focusin', finish);
      for (const animation of animations) animation.cancel();
      ghost?.remove();
      delete body.dataset.foldMoving;
      if (scroller) scroller.style.overflowAnchor = scrollAnchor;
    };
    running.current = { body, ghost, stop: finish };
    systemMotion.addEventListener('change', finish);
    // A quick Tab into an opening group should show its focus ring immediately.
    body.addEventListener('focusin', finish);
    body.dataset.foldMoving = '';
    if (ghost) {
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      ghost.classList.add('session-fold-copy');
      ghost.style.height = `${before.height}px`;
      ghost.style.paddingBottom = padding;
      for (const el of ghost.querySelectorAll('[id], [data-flip], [data-select-key]')) {
        el.removeAttribute('id');
        el.removeAttribute('data-flip');
        el.removeAttribute('data-select-key');
      }
      body.append(ghost);
      animations.push(ghost.animate([{ opacity }, { opacity: 0 }], { duration: BODY_MS, easing: EASE, fill: 'both' }));
    }
    if (place && margin !== nextMargin) {
      animations.push(place.animate([{ marginBottom: margin }, { marginBottom: nextMargin }], { duration: BODY_MS, easing: EASE, fill: 'both' }));
    }
    if (arrow?.isConnected) {
      animations.push(arrow.animate([{ rotate: rotation }, { rotate: chevronAngle(arrow) }], { duration: CHEVRON_MS, easing: EASE }));
    }
    const fromOpacity = closing ? 1 : before.height > 0 ? opacity : 0;
    const resize = body.animate(
      [
        { height: `${before.height}px`, paddingBottom: padding, opacity: fromOpacity },
        { height: `${after.height}px`, paddingBottom: nextPadding, opacity: 1 },
      ],
      { duration: BODY_MS, easing: EASE, fill: 'both' },
    );
    animations.push(resize);
    const anchor = () => {
      if (!scroller || !heading.isConnected) return;
      const moved = heading.getBoundingClientRect().top - head.top;
      if (moved < -0.5) scroller.scrollTop += moved;
    };
    if (scroller) scroller.scrollTop = scrollTop;
    if (sticky) {
      // A sticky heading may start far from its normal position. Follow its upward movement as the
      // shrinking group reaches it, so it stays under the pointer even in a scrolled, expanded list.
      const follow = () => {
        anchor();
        frame = requestAnimationFrame(follow);
      };
      frame = requestAnimationFrame(follow);
    }
    resize.onfinish = () => {
      if (running.current?.stop !== finish) return;
      if (sticky) anchor();
      finish();
    };
  };

  return { toggle, stop, isMoving: () => running.current !== null };
}

function chevronAngle(arrow: SVGElement) {
  const angle = getComputedStyle(arrow).rotate;
  return angle === 'none' ? '0deg' : angle;
}
