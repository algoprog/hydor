import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { DocEngine } from './engine';

/** Place the first suggested glyph at the caret and wrap subsequent lines inside the paragraph. */
export function alignCompletion(layer: HTMLElement, block: HTMLElement, run: Element, caret: DOMRect, zoom: number) {
  const host = layer.parentElement!;
  const font = getComputedStyle(run);
  const box = getComputedStyle(block);
  const bounds = block.getBoundingClientRect();
  const scale = block.currentCSSZoom || zoom;
  const inset = parseFloat(box.borderLeftWidth) + parseFloat(box.paddingLeft);
  const width = bounds.width / scale - inset - parseFloat(box.paddingRight) - parseFloat(box.borderRightWidth);
  const indent = (caret.left - bounds.left) / scale - inset;
  Object.assign(layer.style, {
    zoom: String(zoom),
    left: `${(bounds.left - host.getBoundingClientRect().left) / scale + inset}px`,
    top: '0px',
    width: `${width}px`,
    textIndent: `${indent}px`,
    fontFamily: font.fontFamily,
    fontSize: font.fontSize,
    fontStyle: font.fontStyle,
    fontWeight: font.fontWeight,
    lineHeight: font.lineHeight,
    letterSpacing: font.letterSpacing,
    fontKerning: font.fontKerning,
    fontVariantLigatures: font.fontVariantLigatures,
    // Measure the first glyph on the first line even if the suggestion will wrap.
    whiteSpace: 'pre',
  });
  const first = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT).nextNode();
  if (!first) return;
  const range = document.createRange();
  range.setStart(first, 0);
  range.collapse(true);
  // A Range measures the font's text box. Align the two text boxes, including
  // the browser's own rounding of the space above the glyphs at this zoom.
  layer.style.top = `${(caret.top - range.getBoundingClientRect().top) / scale}px`;
  layer.style.whiteSpace = 'pre-wrap';
  layer.style.visibility = 'visible';
}

/** Draw a continuation outside the editable DOM, on the same baseline as the run at the caret. */
export function DocCompletion({ engine, children }: { engine: DocEngine; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = ref.current!;
    const selection = window.getSelection();
    layer.style.visibility = 'hidden';
    if (!selection?.isCollapsed || !engine.root.contains(selection.focusNode)) return;

    const [at] = engine.range();
    const block = engine.elementOf(at.b);
    const point = engine.domOf(at);
    if (!block || !point) return;
    const range = document.createRange();
    range.setStart(point.node, point.offset);
    range.collapse(true);
    const caret = range.getClientRects()[0] ?? engine.caretRect();
    if (!caret) return;

    const run = point.node instanceof Element ? point.node : point.node.parentElement!;
    const zoom = Number(getComputedStyle(engine.root).zoom) || 1;
    alignCompletion(layer, block, run, caret, zoom);
  });
  return (
    <div ref={ref} aria-hidden="true" translate="no" className="pointer-events-none absolute z-10 select-none break-words text-[#9aa0a6]">
      {children}
    </div>
  );
}
