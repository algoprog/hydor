// The reading aids that run in reader view, in the tab's isolated world (no model, no network): the band ruler, a band a
// line tall that dims the rest of the column and follows the pointer, ↑ ↓ and the end of the selection (so a keyboard
// caret moves it too), and the box that explains a hard word (a click, or Enter on it, opens it under the word; Esc
// closes). Their looks are in reader view's style sheet (reader-view.ts readerCss).

// String.raw: this is page code, not ours. It has no backticks and no dollar-brace.
const RULER = String.raw`(function (on) {
  var old = globalThis.__hydorRuler;
  var r = globalThis.__hydorReader;
  if (old && (!on || !r || old.root !== r.root)) { old.off(); old = null; }
  if (!on) return false;
  if (!r || !r.host || !r.host.isConnected) return false;
  if (old) return true;
  var root = r.root, scroll = root.querySelector('.scroll'), page = root.querySelector('.page');
  if (!scroll || !page) return false;
  function make(cls) { var e = document.createElement('div'); e.className = cls; return e; }
  var box = make('ruler'), above = make('dim above'), below = make('dim below');
  box.setAttribute('aria-hidden', 'true');
  box.appendChild(above);
  box.appendChild(below);
  root.appendChild(box);
  var y = Math.round(innerHeight / 3);
  function line() {
    var p = root.querySelector('.body p') || page;
    var cs = getComputedStyle(p), h = parseFloat(cs.lineHeight);
    if (!(h > 0)) h = parseFloat(cs.fontSize) * 1.6 || 30;
    return h;
  }
  function draw() {
    if (!r.host.isConnected) return off();
    var h = line(), c = page.getBoundingClientRect();
    var top = Math.max(0, Math.min(innerHeight - h, y - h / 2));
    var left = Math.max(0, c.left - 12), width = Math.min(innerWidth - left, c.width + 24);
    above.style.cssText = 'left:' + left + 'px;width:' + width + 'px;top:0;height:' + top + 'px';
    below.style.cssText = 'left:' + left + 'px;width:' + width + 'px;top:' + (top + h) + 'px;height:' + Math.max(0, innerHeight - top - h) + 'px';
    box.dataset.y = String(Math.round(top + h / 2));
    box.dataset.line = String(Math.round(h));
  }
  function move(e) { y = e.clientY; draw(); }
  function key(e) {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var h = line(), by = e.key === 'ArrowDown' ? h : -h, want = y + by;
    e.preventDefault();
    // At the edge of the screen the text moves under the band instead.
    if (want < h || want > innerHeight - 1.5 * h) scroll.scrollBy(0, by);
    else y = want;
    draw();
  }
  function selection() {
    if (!r.host.isConnected) return off();
    var s = root.getSelection ? root.getSelection() : document.getSelection();
    if (!s || !s.focusNode || !root.contains(s.focusNode)) return;
    var range = document.createRange();
    range.setStart(s.focusNode, s.focusOffset);
    range.collapse(true);
    var rect = range.getClientRects()[0];
    if (!rect && s.focusNode.nodeType === 1) rect = s.focusNode.getBoundingClientRect();
    if (!rect || !rect.height) return;
    y = rect.top + rect.height / 2;
    draw();
  }
  root.addEventListener('pointermove', move);
  root.addEventListener('keydown', key);
  document.addEventListener('selectionchange', selection);
  addEventListener('resize', draw);
  function off() {
    root.removeEventListener('pointermove', move);
    root.removeEventListener('keydown', key);
    document.removeEventListener('selectionchange', selection);
    removeEventListener('resize', draw);
    box.remove();
    delete globalThis.__hydorRuler;
  }
  globalThis.__hydorRuler = { root: root, off: off };
  draw();
  return true;
})`;

/** Puts the band ruler in reader view, or takes it away: whether it is there now. */
export const rulerScript = (on: boolean): string => `${RULER}(${on === true})`;

// String.raw: this is page code, not ours. It has no backticks and no dollar-brace.
const TERMS = String.raw`(function (words) {
  var old = globalThis.__hydorTerms;
  if (old) old.off();
  var r = globalThis.__hydorReader;
  if (!words || !r || !r.host || !r.host.isConnected) return false;
  var root = r.root, page = root.querySelector('.page');
  if (!page) return false;
  var open = null;
  function termOf(t) { return t && t.closest ? t.closest('mark[data-hydor-mark="term"]') : null; }
  function close(back) {
    if (!open) return;
    var o = open;
    open = null;
    o.box.remove();
    o.mark.setAttribute('aria-expanded', 'false');
    o.mark.removeAttribute('aria-describedby');
    if (back && o.mark.isConnected) o.mark.focus({ preventScroll: true });
  }
  function show(m) {
    var was = open && open.mark;
    close(false);
    if (was === m) return;
    var text = words[m.getAttribute('data-hydor-id')];
    if (!text) return;
    var box = document.createElement('div');
    box.className = 'explain';
    box.id = 'hydor-explain';
    box.setAttribute('role', 'note');
    box.setAttribute('translate', 'no');
    box.setAttribute('dir', 'auto');
    box.textContent = text;
    page.appendChild(box);
    var at = m.getBoundingClientRect(), p = page.getBoundingClientRect();
    var rects = m.getClientRects(), last = rects[rects.length - 1] || at;
    box.style.top = (last.bottom - p.top + 6) + 'px';
    box.style.left = Math.max(0, Math.min(p.width - box.offsetWidth, last.left - p.left)) + 'px';
    m.setAttribute('aria-expanded', 'true');
    m.setAttribute('aria-describedby', box.id);
    open = { mark: m, box: box };
  }
  function click(e) {
    var m = termOf(e.target);
    if (m) {
      // A term inside a link opens its explanation; the link is followed by the words round it.
      e.preventDefault();
      show(m);
    } else if (open && !open.box.contains(e.target)) close(false);
  }
  function key(e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); return; }
    var m = termOf(e.target);
    if (m && e.target === m && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(m); }
  }
  root.addEventListener('click', click);
  root.addEventListener('keydown', key);
  globalThis.__hydorTerms = {
    off: function () {
      close(false);
      root.removeEventListener('click', click);
      root.removeEventListener('keydown', key);
      delete globalThis.__hydorTerms;
    },
  };
  return true;
})`;

/** Lets the marked hard words of reader view explain themselves (`words`: each mark's id and its sentence); null takes it away. */
export const termsScript = (words: Record<string, string> | null): string => `${TERMS}(${JSON.stringify(words)})`;
