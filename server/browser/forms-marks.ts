// The marks Fill this form draws on your tab's page (docs/plans/browser-features/3-memory-forms.md): a dot on a field
// answered from your things, a pen (amber) on one drafted from them, a plain dot on one you typed in the column, and an
// outline on what is left to you. They are drawn in a closed shadow root of their own, from the isolated world, so the
// page cannot read them; they follow the page as it scrolls and are taken away when the column closes. Pressing a mark
// is only noted, for the column to scroll to its question; the column's list is the same record, by keyboard.
import type { FormMark, FormState } from '../../shared/page-forms.ts';

export interface PageMark {
  q: string;
  /** The control's place in the page's list (forms-page.ts). */
  control: number;
  state: Exclude<FormState, 'waiting' | 'kept'>;
  mark?: FormMark;
  /** What the mark says when it is read out. */
  title: string;
}

// String.raw: this is page code, not ours.
const PAGE = String.raw`(function (o) {
  var kept = globalThis.__hydorForm;
  var layer = globalThis.__hydorFormMarks;
  function clear() { if (layer) { layer.off(); layer = globalThis.__hydorFormMarks = null; } }
  if (o.op === 'remove') { clear(); globalThis.__hydorFormClicked = null; return { ok: true }; }
  if (o.op === 'poll') {
    var c = globalThis.__hydorFormClicked || null;
    globalThis.__hydorFormClicked = null;
    return { clicked: c, gone: !kept || kept.token !== o.token };
  }
  if (!kept || kept.token !== o.token) return { gone: true };
  function box(i) {
    var els = kept.controls[i];
    if (!els) return null;
    var rects = [];
    els.forEach(function (e) {
      if (!e.isConnected) return;
      var r = e.getBoundingClientRect();
      // A box or radio button drawn by its label alone is marked at the label.
      if ((r.width < 2 || r.height < 2) && e.labels && e.labels[0]) r = e.labels[0].getBoundingClientRect();
      if (r.width >= 2 && r.height >= 2) rects.push(r);
    });
    if (!rects.length) return null;
    var l = Math.min.apply(null, rects.map(function (r) { return r.left; })), t = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    var rt = Math.max.apply(null, rects.map(function (r) { return r.right; })), b = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    return { l: l, t: t, w: rt - l, h: b - t };
  }
  if (o.op === 'flash') {
    var els = kept.controls[o.i];
    if (!els || !els[0].isConnected) return { gone: true };
    var e = els[0];
    var target = e.getBoundingClientRect().height < 2 && e.labels && e.labels[0] ? e.labels[0] : e;
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
    var host = document.createElement('hydor-form-flash');
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    var root = host.attachShadow({ mode: 'closed' });
    var ring = document.createElement('div');
    root.appendChild(ring);
    document.documentElement.appendChild(host);
    var at = box(o.i);
    if (at) ring.style.cssText = 'position:fixed;box-sizing:border-box;border:3px solid #3b82f6;border-radius:8px;box-shadow:0 0 0 4px rgba(59,130,246,0.25);left:' + (at.l - 5) + 'px;top:' + (at.t - 5) + 'px;width:' + (at.w + 10) + 'px;height:' + (at.h + 10) + 'px';
    setTimeout(function () { host.remove(); }, 1600);
    return { ok: true };
  }
  clear();
  var host = document.createElement('hydor-form-marks');
  host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646';
  var root = host.attachShadow({ mode: 'closed' });
  var COLOURS = { found: '#2563eb', drafted: '#d97706', yours: '#64748b', unverified: '#7c3aed', needs: '#d97706' };
  var items = o.marks.map(function (m) {
    var outline = null;
    if (m.state !== 'filled') {
      outline = document.createElement('div');
      outline.style.cssText = 'position:fixed;box-sizing:border-box;pointer-events:none;border-radius:6px;border:2px ' + (m.state === 'needs' ? 'dashed ' + COLOURS.needs : 'dotted ' + COLOURS.unverified);
      root.appendChild(outline);
    }
    var dot = document.createElement('button');
    dot.type = 'button';
    dot.title = m.title;
    dot.setAttribute('aria-label', m.title);
    var colour = m.state === 'filled' ? COLOURS[m.mark || 'found'] : COLOURS[m.state];
    var glyph = m.state === 'needs' ? '!' : m.state === 'unverified' ? '?' : m.mark === 'drafted' ? '✎' : '';
    dot.textContent = glyph;
    var size = glyph ? 17 : 12;
    dot.style.cssText = 'all:initial;position:fixed;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;width:' + size + 'px;height:' + size + 'px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,0.4);color:#fff;font:700 10px/1 system-ui,sans-serif;background:' + colour;
    ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click', 'dblclick'].forEach(function (type) {
      dot.addEventListener(type, function (ev) { ev.stopPropagation(); ev.preventDefault(); if (type === 'click') globalThis.__hydorFormClicked = m.q; });
    });
    root.appendChild(dot);
    return { m: m, dot: dot, outline: outline, size: size };
  });
  document.documentElement.appendChild(host);
  var queued = false;
  function place() {
    queued = false;
    items.forEach(function (it) {
      var at = box(it.m.control);
      it.dot.style.display = at ? 'flex' : 'none';
      if (it.outline) it.outline.style.display = at ? 'block' : 'none';
      if (!at) return;
      it.dot.style.left = Math.min(innerWidth - it.size - 1, at.l + at.w - it.size / 2) + 'px';
      it.dot.style.top = (at.t - it.size / 2) + 'px';
      if (it.outline) { var s = it.outline.style; s.left = (at.l - 3) + 'px'; s.top = (at.t - 3) + 'px'; s.width = (at.w + 6) + 'px'; s.height = (at.h + 6) + 'px'; }
    });
  }
  function later() { if (!queued) { queued = true; requestAnimationFrame(place); } }
  addEventListener('scroll', later, { capture: true, passive: true });
  addEventListener('resize', later, { passive: true });
  var timer = setInterval(place, 700);
  globalThis.__hydorFormMarks = { off: function () { removeEventListener('scroll', later, { capture: true }); removeEventListener('resize', later); clearInterval(timer); host.remove(); } };
  place();
  return { ok: true };
})`;

type Op = { op: 'show'; token: string; marks: PageMark[] } | { op: 'flash'; token: string; i: number } | { op: 'poll'; token: string } | { op: 'remove' };

export const marksScript = (o: Op): string => `${PAGE}(${JSON.stringify(o)})`;
