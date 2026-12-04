// Types answers into the form of your own tab (docs/plans/browser-features/3-memory-forms.md). Nothing is ever
// submitted, by construction: this code can only
//   - focus a text box and type into it (CDP Input.insertText, which presses no key),
//   - set a date box's value, or pick a <select>'s option, and tell the page with input and change,
//   - tick a native radio button or checkbox that is not inside a link or a button.
// There is no path that presses a button, a submit or image input, or a link, and no key is ever pressed. While it
// types, the page cannot submit a form by itself either (a list that sends its form when changed, say). Every field is
// read back; one that did not take is yours.
import type { FormFieldKind } from '../../shared/page-forms.ts';
import type { FormTab } from './forms.ts';
import type { Value } from './forms-verify.ts';

export interface FillItem {
  q: string;
  /** The control's place in the page's list (forms-page.ts). */
  control: number;
  kind: FormFieldKind;
  /** The question's choices, as read: the picks are places in them. */
  options?: string[];
  value: Value;
}

export type Filled = { ok: true } | { ok: false; why: string };

const GONE = 'The page has drawn this field again: read the form once more.';
const NOT_TAKEN = 'The page did not take what was typed.';

// String.raw: this is page code, not ours. One function that does one named thing to one kept control.
const PAGE = String.raw`(function (o) {
  var kept = globalThis.__hydorForm;
  if (!kept || kept.token !== o.token) return { why: 'gone' };
  var els = kept.controls[o.i];
  if (!els || !els.every(function (e) { return e.isConnected; })) return { why: 'gone' };
  var e = els[0];
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function kind(x) { return x.tagName === 'INPUT' ? (x.getAttribute('type') || 'text').toLowerCase() : x.tagName.toLowerCase(); }
  var TYPED = { text: 1, textarea: 1, number: 1, email: 1, tel: 1, url: 1 };
  var box = function (x) { var k = kind(x); return x.tagName === 'INPUT' && (k === 'radio' || k === 'checkbox'); };
  function usable(x) { return !x.matches(':disabled') && !(x.readOnly && x.tagName !== 'SELECT'); }
  function holds() {
    if (box(e)) return els.some(function (x) { return x.checked; });
    if (e.tagName === 'SELECT') { var s = e.selectedOptions[0]; return !!s && s.value !== '' && (e.selectedIndex > 0 || Array.prototype.some.call(e.options, function (x) { return x.defaultSelected; })); }
    return !!String(e.value || '').trim();
  }
  function tell(x) { x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }
  function setValue(x, v) {
    var set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x), 'value').set;
    set.call(x, v);
  }
  if (o.op === 'read') {
    if (box(e)) return { picks: els.map(function (x, k) { return x.checked ? k : -1; }).filter(function (k) { return k >= 0; }) };
    if (e.tagName === 'SELECT') return { text: e.selectedOptions[0] ? clean(e.selectedOptions[0].label || e.selectedOptions[0].text) : '' };
    return { text: String(e.value), valid: !e.validity || !(e.validity.patternMismatch || e.validity.typeMismatch || e.validity.badInput) };
  }
  if (!els.every(usable)) return { why: 'The field cannot be changed.' };
  if (!o.replace && holds()) return { why: 'kept' };
  if (o.op === 'focus') {
    if (!TYPED[kind(e)]) return { why: 'This kind of field is not typed into.' };
    e.scrollIntoView({ block: 'center', inline: 'nearest' });
    e.focus();
    var a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    if (a !== e) return { why: 'The field would not take the focus.' };
    try { e.select(); } catch (x) {}
    return { ok: true };
  }
  if (o.op === 'clear') { if (!TYPED[kind(e)]) return { why: 'This kind of field is not typed into.' }; setValue(e, ''); tell(e); return { ok: true }; }
  if (o.op === 'blur') { if (document.activeElement === e) e.blur(); return { ok: true }; }
  if (o.op === 'date') {
    if (kind(e) !== 'date') return { why: 'This is not a date field.' };
    e.focus(); setValue(e, o.value); tell(e); e.blur();
    return { ok: true };
  }
  if (o.op === 'select') {
    if (e.tagName !== 'SELECT' || e.multiple) return { why: 'This is not a list to pick from.' };
    var opt = Array.prototype.filter.call(e.options, function (x) { return !x.disabled && clean(x.label || x.text).slice(0, 120) === o.label; })[0];
    if (!opt) return { why: 'The choice is no longer in the list.' };
    e.focus(); opt.selected = true; tell(e); e.blur();
    return { ok: true };
  }
  if (o.op === 'tick') {
    // Only native boxes and radio buttons, and never one inside a link or a button.
    if (!els.every(box) || els.some(function (x) { return x.closest('a[href], button, [role=button], [role=link]'); })) return { why: 'This choice is yours to tick.' };
    var want = o.picks;
    if (want.some(function (k) { return !els[k]; })) return { why: 'The choice is no longer there.' };
    els.forEach(function (x, k) {
      var on = want.indexOf(k) >= 0;
      if (kind(x) === 'radio') { if (on && !x.checked) x.click(); }
      else if (on !== x.checked && (on || o.replace)) x.click();
    });
    return { ok: true };
  }
  return { why: 'Unknown step.' };
})`;

/**
 * While fields are filled the page cannot send a form: a submit event is cancelled, and form.submit() and
 * requestSubmit() do nothing. In the page's own world, put back as soon as the filling ends.
 */
const HOLD = `(() => {
  const key = Symbol.for('hydor-form-hold');
  if (window[key]) return true;
  const proto = HTMLFormElement.prototype;
  const submit = proto.submit, requestSubmit = proto.requestSubmit;
  const stop = (e) => e.preventDefault();
  proto.submit = function () {};
  proto.requestSubmit = function () {};
  addEventListener('submit', stop, true);
  window[key] = () => { proto.submit = submit; proto.requestSubmit = requestSubmit; removeEventListener('submit', stop, true); delete window[key]; };
  return true;
})()`;
const RELEASE = `(() => { const done = window[Symbol.for('hydor-form-hold')]; if (done) done(); return true; })()`;

type Step = { ok?: boolean; why?: string; text?: string; valid?: boolean; picks?: number[] };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lines = (s: string) => s.replace(/\r\n?/g, '\n').trim();
const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Whether a field read back holds the answer: as typed, or reformatted by the page (a phone number's spaces). */
function took(item: FillItem, read: Step): boolean {
  if (item.value.picks && (item.kind === 'radio' || item.kind === 'checkboxes')) return item.value.picks.every((p) => read.picks?.includes(p));
  if (item.kind === 'checkbox') return (read.picks?.length ?? 0) > 0 === (item.value.text === 'yes');
  if (item.kind === 'select') return read.text === item.value.text;
  const now = read.text ?? '';
  if (lines(now) === lines(item.value.text)) return true;
  if (item.kind === 'number') return now !== '' && Number(now) === Number(item.value.text);
  return item.kind !== 'date' && !!bare(now) && bare(now) === bare(item.value.text);
}

/**
 * Types the answers into the fields kept under `token`, one by one, and reads each back. A field that already holds
 * something is left as it is unless `replace`. Nothing else on the page is touched.
 */
export async function fillFields(tab: FormTab, token: string, items: FillItem[], o: { replace?: boolean; settle?: number } = {}): Promise<Map<string, Filled>> {
  const out = new Map<string, Filled>();
  if (!items.length) return out;
  const run = <T = Step>(op: string, item: FillItem, more: Record<string, unknown> = {}) => tab.evaluate<T>(`${PAGE}(${JSON.stringify({ op, token, i: item.control, replace: !!o.replace, ...more })})`);
  const said = (why: string): Filled => ({ ok: false, why: why === 'gone' ? GONE : why === 'kept' ? 'It already holds something.' : why });
  const typed: FillItem[] = [];
  await tab.evaluateMain(HOLD).catch(() => {});
  try {
    for (const item of items) {
      try {
        let r: Step;
        if (item.kind === 'select') r = await run('select', item, { label: item.value.text });
        else if (item.kind === 'radio' || item.kind === 'checkboxes') r = await run('tick', item, { picks: item.value.picks ?? [] });
        else if (item.kind === 'checkbox') {
          // "No" is a box left as it is, unless what is there is to be replaced.
          r = item.value.text === 'yes' ? await run('tick', item, { picks: [0] }) : o.replace ? await run('tick', item, { picks: [] }) : { ok: true };
        } else if (item.kind === 'date') r = await run('date', item, { value: item.value.text });
        else if (['text', 'textarea', 'number', 'email', 'tel', 'url'].includes(item.kind)) {
          r = await run('focus', item);
          if (r.ok) {
            const text = item.kind === 'textarea' ? item.value.text : item.value.text.replace(/[\r\n]+/g, ' ');
            if (text) await tab.insertText(text);
            else await run('clear', item);
            await run('blur', item);
          }
        } else r = { why: 'This kind of field is not filled.' };
        if (!r.ok) out.set(item.q, said(r.why ?? NOT_TAKEN));
        else typed.push(item);
      } catch (e) {
        out.set(item.q, { ok: false, why: /context|navigat/i.test((e as Error).message) ? GONE : NOT_TAKEN });
      }
    }
    // A page that clears or rewrites a field does it a moment later.
    await wait(o.settle ?? 200);
    for (const item of typed) {
      const read = await run('read', item).catch((): Step => ({ why: 'gone' }));
      if (read.why) out.set(item.q, said(read.why));
      else if (!took(item, read)) out.set(item.q, { ok: false, why: NOT_TAKEN });
      else if (read.valid === false) out.set(item.q, { ok: false, why: 'The page says what was typed does not fit the field: look at it.' });
      else out.set(item.q, { ok: true });
    }
  } finally {
    await tab.evaluateMain(RELEASE).catch(() => {});
  }
  return out;
}
