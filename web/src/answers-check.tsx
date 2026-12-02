// A development page (/answers-check.html, never built), which scripts/answer-ui-phone/check.mjs drives: answer UIs drawn
// as a reply shows them, at a phone's width, with a check of each for what makes a card hard to use there (text squeezed
// into a sliver or beside something else, parts past the card's edge or cut off, text over text, text too small to read,
// controls too small to tap). It draws the catalog's examples (set=examples), the same with every free-text field made
// longer (set=long), or cards the driver gives it (set=file: window.__auiCards, { key, name, code }[]).
import { createRoot } from 'react-dom/client';
import './styles.css';
import { ANSWER_UIS } from '@shared/answer-ui';
import { shapeOf, type UiType } from '@shared/answer-ui/shape';
import { AnswerDemo } from './components/answer/AnswerUi';

interface Item {
  key: string;
  name: string;
  code: string;
}

const q = new URLSearchParams(location.search);
const W = Number(q.get('w') ?? 364);
const set = q.get('set') ?? 'examples';
const from = Number(q.get('from') ?? 0);
const to = Number(q.get('to') ?? 1e9);
const only = q.get('only')?.split(',').filter(Boolean);
if (q.get('theme') === 'light') document.documentElement.classList.remove('dark');

// ---- longer text: every free-text field (string or md in the UI's shape) made longer, the same way each time -------

const DENY = /^(id|ids|key|keys|color|colour|icon|emoji|lang|language|code|currency|unit|units|prefix|suffix|symbol|ticker|tz|timezone|format|kind|type|mode|from|to|ref|refs|depends_on|after|before|parent|start|end|time|at|when|duration|date|fen|pgn|latex|tex|math|formula|expr|expression|regex|pattern|flags|sql|query|smiles|hex|rgb|cron|path|file|lines|range|highlight|answer|answers|correct|solution|value|values|sign|level|tone|status|priority|severity|shape|marker|letter|grid|board|word|words|across|down|clue_id|cell|cells|chord|chords|key_sig|note_name|layout|variant|style|size|align|direction|axis|scale|operator|op|method|verb|http|status_code|license|version|semver|tag|tags|hash|sha|commit|branch|lang_code|country|region|iata|icao|airport|city_code|flag)$/i;
const PHRASES = [
  'with a much longer name than in the example',
  'Qwen3.5-0.8B-Base, zero-shot, Q8_0',
  'and the longer description people often add',
  'grayling-0.8b-correction-adapter-r16_C',
  'from the Northern Hemisphere archive, 2026 edition',
  'including everything a real answer tends to say',
];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function longer(s: string) {
  if (s.length < 4 || !/[A-Za-z]/.test(s) || /^(https?:|\/|#|data:|~)/.test(s)) return s;
  if (s.length > 60) return `${s} It also says a little more here, as real answers often do, so the card has to wrap it well.`;
  return `${s} ${PHRASES[hash(s) % PHRASES.length]}`;
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function grow(v: unknown, t: UiType | undefined, named: Record<string, UiType>, field = ''): unknown {
  if (!t || v === null || v === undefined) return v;
  switch (t.k) {
    case 'name':
      if (named[t.name]) return grow(v, named[t.name], named, field);
      if (typeof v === 'string' && (t.name === 'string' || t.name === 'md') && !DENY.test(field)) return longer(v);
      return v;
    case 'obj':
      return isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, grow(x, t.fields[k]?.type, named, k)])) : v;
    case 'list':
      return Array.isArray(v) ? v.map((x) => grow(x, t.of, named, field)) : v;
    case 'record':
      return isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, grow(x, t.of, named, field)])) : v;
    case 'tuple':
      return Array.isArray(v) ? v.map((x, i) => grow(x, t.of[i], named, field)) : v;
    case 'union': {
      const of = t.of.map((m) => (m.k === 'name' && named[m.name] ? named[m.name] : m));
      if (typeof v === 'string') {
        if (of.some((m) => m.k === 'word' && m.word === v)) return v;
        const m = of.find((m) => m.k === 'name' && (m.name === 'string' || m.name === 'md'));
        return m ? grow(v, m, named, field) : v;
      }
      if (Array.isArray(v)) {
        const m = of.find((m) => m.k === 'list' || m.k === 'tuple');
        return m ? grow(v, m, named, field) : v;
      }
      if (isObj(v)) {
        const objs = of.filter((m) => m.k === 'obj') as Extract<UiType, { k: 'obj' }>[];
        const best = objs.sort((a, b) => Object.keys(v).filter((k) => k in b.fields).length - Object.keys(v).filter((k) => k in a.fields).length)[0];
        return best ? grow(v, best, named, field) : v;
      }
      return v;
    }
    default:
      return v;
  }
}
function longExample(id: string): Record<string, unknown> {
  const spec = ANSWER_UIS.find((s) => s.id === id)!;
  const sh = shapeOf(spec);
  const ex = spec.example;
  const form = [...sh.forms].sort((a, b) => Object.keys(ex).filter((k) => k in b.fields).length - Object.keys(ex).filter((k) => k in a.fields).length)[0];
  return grow(ex, form, sh.named) as Record<string, unknown>;
}

// ---- the check ------------------------------------------------------------------------------------------------------

interface Issue {
  kind: string;
  sev: number;
  what: string;
  detail?: string;
  text?: string;
}

const short = (s: string | null | undefined, n = 60) => (s ?? '').trim().replace(/\s+/g, ' ').slice(0, n);
function describe(el: Element) {
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className.split(/\s+/).filter(Boolean).slice(0, 4).join('.') : '';
  return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
}
const visible = (el: Element) => (el as any).checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true;
const ownText = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === 3 && /[^\s\u200b\u00a0]/.test(n.textContent!)) as Text[];
/** Hidden but read out (sr-only), or KaTeX's MathML copy: not drawn for the eye. */
const unseen = (el: Element) => !!el.closest('.sr-only, .katex-mathml') || (getComputedStyle(el).clip !== 'auto' && getComputedStyle(el).position === 'absolute');
/** The part of a box that shows: cut by every ancestor (up to the card) that hides what overflows it. */
function shown(r: DOMRect, el: Element, stop: Element): DOMRect | null {
  let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
  for (let p: Element | null = el; p && p !== stop; p = p.parentElement) {
    const s = getComputedStyle(p);
    const cx = s.overflowX !== 'visible', cy = s.overflowY !== 'visible';
    if (!cx && !cy) continue;
    const b = p.getBoundingClientRect();
    if (cx) (x1 = Math.max(x1, b.left)), (x2 = Math.min(x2, b.right));
    if (cy) (y1 = Math.max(y1, b.top)), (y2 = Math.min(y2, b.bottom));
  }
  return x2 - x1 > 1 && y2 - y1 > 1 ? new DOMRect(x1, y1, x2 - x1, y2 - y1) : null;
}
const INTERACTIVE = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=checkbox], [role=radio], [role=switch], [role=slider]';

function audit(wrap: HTMLElement): Issue[] {
  const issues: Issue[] = [];
  const box = wrap.getBoundingClientRect();
  const all = [...wrap.querySelectorAll('*')].filter(visible);
  const scrollerOf = (el: Element) => {
    for (let p = el.parentElement; p && p !== wrap; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'auto' || s.overflowX === 'scroll') return p;
    }
    return null;
  };
  const clipperOf = (el: Element) => {
    for (let p = el.parentElement; p && p !== wrap; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'hidden' || s.overflowX === 'clip') return p;
    }
    return null;
  };
  // 1. Parts past the card's sides: cut off (inside something that hides its overflow) or spilling out.
  const past = new Set<Element>();
  for (const el of all) {
    if (el.parentElement && [...past].some((p) => p.contains(el))) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (getComputedStyle(el).position === 'fixed') continue;
    const by = Math.max(r.right - box.right, box.left - r.left);
    if (by <= 1.5) continue;
    if (scrollerOf(el)) continue;
    const hasContent = !!short(el.textContent) || /^(img|svg|canvas|video|input|button|select|textarea|iframe)$/i.test(el.tagName);
    if (!hasContent) continue;
    past.add(el);
    issues.push({ kind: clipperOf(el) ? 'cut-off' : 'spills', sev: 3, what: describe(el), detail: `${Math.round(by)}px past the card`, text: short(el.textContent) });
  }
  // 2. Text squeezed into a sliver: few letters a line.
  for (const el of all) {
    if (el instanceof SVGElement) continue;
    const texts = ownText(el);
    const len = texts.reduce((n, t) => n + t.textContent!.trim().length, 0);
    if (len < 8 || unseen(el) || /^pre/.test(getComputedStyle(el).whiteSpace)) continue;
    if (el.getBoundingClientRect().width >= 90) continue;
    const tops = new Set<number>();
    for (const t of texts) {
      const rg = document.createRange();
      rg.selectNodeContents(t);
      for (const r of rg.getClientRects()) if (r.width > 0) tops.add(Math.round(r.top));
    }
    const lines = tops.size;
    if (lines >= 3 && len / lines < 8) issues.push({ kind: 'squeezed', sev: 3, what: describe(el), detail: `${lines} lines of ${Math.round(len / lines)} letters, ${Math.round(el.getBoundingClientRect().width)}px wide`, text: short(el.textContent) });
  }
  // 2b. Text squeezed beside something else in a row: many lines in less than half the row, while another part of the
  // row sits beside it (what a flex-1 item in a wrapping row gets when the others take its room).
  for (const el of all) {
    const p = el.parentElement;
    if (!p || el instanceof SVGElement || unseen(el)) continue;
    const ps = getComputedStyle(p);
    if (!ps.display.includes('flex') || ps.flexDirection.startsWith('column')) continue;
    const r = el.getBoundingClientRect();
    const pr = p.getBoundingClientRect();
    if (r.width > pr.width * 0.5 || r.width > 210) continue;
    let most = 0;
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!/[^\s\u200b]/.test(t.textContent!) || (t.textContent!.trim().length < 30)) continue;
      const rg = document.createRange();
      rg.selectNodeContents(t);
      const tops = new Set<number>();
      for (const x of rg.getClientRects()) if (x.width > 0) tops.add(Math.round(x.top));
      most = Math.max(most, tops.size);
    }
    const tops = { size: most };
    if (most < 4) continue;
    const beside = [...p.children].some((c) => c !== el && visible(c) && (() => { const b = c.getBoundingClientRect(); return b.width > 0 && b.top < r.bottom - 4 && b.bottom > r.top + 4; })());
    if (beside) issues.push({ kind: 'squeezed-beside', sev: 2, what: describe(el), detail: `${tops.size} lines in ${Math.round(r.width)}px of a ${Math.round(pr.width)}px row`, text: short(el.textContent) });
  }
  // 3. Text cut short: an ellipsis (shown share) or hidden overflow without one.
  for (const el of all) {
    if (el instanceof SVGElement || !(el as HTMLElement).clientWidth || unseen(el)) continue;
    const h = el as HTMLElement;
    const s = getComputedStyle(h);
    if (!/(hidden|clip)/.test(s.overflowX) || !ownText(h).length && !s.textOverflow.includes('ellipsis')) continue;
    if (h.scrollWidth <= h.clientWidth + 2) continue;
    const share = h.clientWidth / h.scrollWidth;
    if (s.textOverflow === 'ellipsis') issues.push({ kind: 'truncated', sev: share < 0.6 ? 2 : 1, what: describe(h), detail: `${Math.round(share * 100)}% shown`, text: short(h.textContent) });
    else if (ownText(h).length) issues.push({ kind: 'cut-text', sev: 2, what: describe(h), detail: `${Math.round(share * 100)}% shown`, text: short(h.textContent) });
  }
  // 4. Text over text.
  const boxes: { r: DOMRect; n: number; t: string }[] = [];
  let n = 0;
  for (const el of all) {
    if (unseen(el)) continue;
    if (el instanceof SVGTextElement) {
      const r = shown(el.getBoundingClientRect(), el, wrap);
      if (r && short(el.textContent)) boxes.push({ r, n: n++, t: short(el.textContent, 30) });
      continue;
    }
    if (el instanceof SVGElement) continue;
    for (const t of ownText(el)) {
      const rg = document.createRange();
      rg.selectNodeContents(t);
      const id = n++;
      for (const r0 of rg.getClientRects()) {
        const r = r0.width > 2 && r0.height > 2 ? shown(r0, t.parentElement ?? el, wrap) : null;
        if (r) boxes.push({ r, n: id, t: short(t.textContent, 30) });
      }
    }
  }
  const overlaps = new Set<string>();
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.n === b.n) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const hh = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 1 || hh <= 1) continue;
      const area = w * hh;
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if (area / small < 0.3) continue;
      const k = `${a.t}|${b.t}`;
      if (overlaps.has(k)) continue;
      overlaps.add(k);
      issues.push({ kind: 'overlap', sev: 3, what: 'text over text', detail: `“${a.t}” × “${b.t}”` });
    }
  // 5. Text too small to read on a phone.
  const tiny = new Map<string, number>();
  for (const el of all) {
    if (el instanceof SVGTextElement && !unseen(el)) {
      const ctm = (el as SVGGraphicsElement).getScreenCTM();
      const fs = parseFloat(getComputedStyle(el).fontSize) * (ctm ? Math.hypot(ctm.a, ctm.b) : 1);
      if (fs < 9.5 && short(el.textContent)) tiny.set(`svg ${fs.toFixed(1)}px`, (tiny.get(`svg ${fs.toFixed(1)}px`) ?? 0) + 1);
      continue;
    }
    if (el instanceof SVGElement || !ownText(el).length || unseen(el) || el.closest('.katex')) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 10) tiny.set(`${fs}px`, (tiny.get(`${fs}px`) ?? 0) + 1);
  }
  for (const [k, c] of tiny) issues.push({ kind: 'tiny-text', sev: 2, what: k, detail: `${c} text${c > 1 ? 's' : ''}` });
  // 6. Controls too small to tap (24 px, WCAG 2.5.8), links inside a sentence aside.
  let small = 0;
  const smallEx: string[] = [];
  for (const el of wrap.querySelectorAll(INTERACTIVE)) {
    if (!visible(el) || unseen(el)) continue;
    // A box or a slider inside a label: the label is what a finger taps.
    const lab = el.closest('label');
    if (lab && lab !== el) {
      const lr = lab.getBoundingClientRect();
      if (lr.width >= 23.5 && lr.height >= 23.5) continue;
    }
    if (el.tagName === 'A' && el.parentElement && /^(P|LI|SPAN|TD|DD)$/.test(el.parentElement.tagName) && short(el.parentElement.textContent).length > short(el.textContent).length + 3) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.width < 23.5 || r.height < 23.5) {
      small++;
      if (smallEx.length < 3) smallEx.push(`${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)} “${short(el.textContent || el.getAttribute('aria-label'), 20)}”`);
    }
  }
  if (small) issues.push({ kind: 'small-target', sev: 1, what: `${small} control${small > 1 ? 's' : ''}`, detail: smallEx.join('; ') });
  // 7. Sideways scrolling, as a note: how much wider than the card it is.
  for (const el of all) {
    const s = getComputedStyle(el);
    if (!(s.overflowX === 'auto' || s.overflowX === 'scroll')) continue;
    const h = el as HTMLElement;
    if (h.scrollWidth > h.clientWidth + 4) issues.push({ kind: 'scrolls-sideways', sev: 0, what: describe(h), detail: `${(h.scrollWidth / h.clientWidth).toFixed(1)}× its width` });
  }
  return issues;
}

function App({ items }: { items: Item[] }) {
  return (
    <div className="flex flex-col items-center gap-10 py-6">
      {items.map((it) => (
        <div key={it.key} data-key={it.key} data-name={it.name} style={{ width: W }}>
          <div className="mb-1.5 font-mono text-[11px] text-fg-3">{it.key}</div>
          <div data-card>
            <AnswerDemo name={it.name} code={it.code} />
          </div>
        </div>
      ))}
    </div>
  );
}

function load(): Item[] {
  let items: Item[] = set === 'file' ? ((window as any).__auiCards ?? []) : ANSWER_UIS.map((s) => ({ key: `${set}:${s.id}`, name: s.id, code: JSON.stringify(set === 'long' ? longExample(s.id) : s.example) }));
  if (only) items = items.filter((i) => only.includes(i.name) || only.includes(i.key));
  (window as any).__auiTotal = items.length;
  return items.slice(from, to);
}

{
  const items = load();
  createRoot(document.getElementById('root')!).render(<App items={items} />);
  (window as any).__auiAudit = () =>
    [...document.querySelectorAll<HTMLElement>('[data-key]')].map((w) => {
      const card = w.querySelector<HTMLElement>('[data-card]')!;
      const r = w.getBoundingClientRect();
      return { key: w.dataset.key, name: w.dataset.name, box: { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }, issues: audit(card) };
    });
}
