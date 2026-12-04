// For the tests: a page read with parse5 and a small matcher for the adapters' selector subset (shared/ai-selector.ts), so the
// app's page scripts run on the fixtures without a browser. adapters-test.ts also runs them in a real Chromium when one is
// installed, and both must say the same.
import vm from 'node:vm';
import { parse, type DefaultTreeAdapterMap } from 'parse5';
import { parseSelector, type Complex, type Compound } from '../../../shared/ai-selector.ts';

type P5 = DefaultTreeAdapterMap['node'];

export class FakeNode {
  childNodes: FakeNode[] = [];
  parentElement: FakeElement | null = null;
  constructor(public nodeType: number, public nodeName: string, public nodeValue: string | null = null) {}
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): FakeNode | null {
    const s = this.parentElement?.childNodes;
    return s ? (s[s.indexOf(this) + 1] ?? null) : null;
  }
  get textContent(): string {
    return this.nodeType === 3 ? (this.nodeValue ?? '') : this.childNodes.map((c) => c.textContent).join('');
  }
}

export class FakeElement extends FakeNode {
  attrs = new Map<string, string>();
  /** What a text field holds, and where its caret was put. */
  value = '';
  focused = false;
  caret = -1;
  constructor(tag: string, private doc: FakeDocument) {
    super(1, tag.toUpperCase());
  }
  getAttribute(n: string) {
    return this.attrs.get(n.toLowerCase()) ?? null;
  }
  get innerText() {
    return this.textContent;
  }
  matches(sel: string) {
    return selectors(sel).some((s) => matchesComplex(this, s));
  }
  querySelectorAll(sel: string) {
    const list = selectors(sel);
    const out: FakeElement[] = [];
    const walk = (n: FakeNode) => {
      for (const c of n.childNodes) {
        if (!(c instanceof FakeElement)) continue;
        if (list.some((s) => matchesComplex(c, s))) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel: string) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  contains(n: FakeNode | null) {
    for (let x = n; x; x = x.parentElement) if (x === this) return true;
    return false;
  }
  getBoundingClientRect() {
    return { width: 100, height: 20 };
  }
  focus() {
    this.doc.activeElement = this;
  }
  setSelectionRange(a: number) {
    this.caret = a;
  }
}

class FakeDocument {
  activeElement: FakeElement | null = null;
  title = '';
  root!: FakeElement;
  querySelectorAll(sel: string) {
    const list = selectors(sel);
    const head = list.some((s) => matchesComplex(this.root, s)) ? [this.root] : [];
    return [...head, ...this.root.querySelectorAll(sel)];
  }
  querySelector(sel: string) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
}

/** A comma list of the subset (the scripts join an adapter's selectors with commas). */
function selectors(sel: string): Complex[] {
  return sel.split(',').map((s) => {
    const p = parseSelector(s);
    if (!p) throw new Error(`The tests cannot read the selector ${s}`);
    return p;
  });
}

function matchesCompound(el: FakeElement, c: Compound): boolean {
  if (c.tag && el.nodeName.toLowerCase() !== c.tag) return false;
  if (c.id && el.getAttribute('id') !== c.id) return false;
  const classes = (el.getAttribute('class') ?? '').split(/\s+/);
  if (!c.classes.every((x) => classes.includes(x))) return false;
  for (const a of c.attrs) {
    const v = el.getAttribute(a.name);
    if (v === null) return false;
    if (a.op === '=' && v !== a.value) return false;
    if (a.op === '^=' && !v.startsWith(a.value!)) return false;
    if (a.op === '$=' && !v.endsWith(a.value!)) return false;
    if (a.op === '*=' && !v.includes(a.value!)) return false;
  }
  return !c.not.some((n) => matchesCompound(el, n));
}

function matchesComplex(el: FakeElement, s: Complex, i = s.parts.length - 1): boolean {
  if (!matchesCompound(el, s.parts[i])) return false;
  if (!i) return true;
  if (s.joins[i - 1] === '>') return !!el.parentElement && matchesComplex(el.parentElement, s, i - 1);
  for (let p = el.parentElement; p; p = p.parentElement) if (matchesComplex(p, s, i - 1)) return true;
  return false;
}

export function fakeDocument(html: string): FakeDocument {
  const doc = new FakeDocument();
  const build = (n: P5): FakeNode | null => {
    if (n.nodeName === '#text') return new FakeNode(3, '#text', (n as DefaultTreeAdapterMap['textNode']).value);
    if (n.nodeName.startsWith('#')) return null;
    const e = n as DefaultTreeAdapterMap['element'];
    const el = new FakeElement(e.tagName, doc);
    for (const a of e.attrs) el.attrs.set(a.name.toLowerCase(), a.value);
    for (const c of e.childNodes) {
      const k = build(c as P5);
      if (!k) continue;
      k.parentElement = el;
      el.childNodes.push(k);
    }
    if (e.tagName === 'title') doc.title = el.textContent;
    return el;
  };
  const top = (parse(html) as DefaultTreeAdapterMap['document']).childNodes.find((c) => c.nodeName === 'html')!;
  doc.root = build(top as P5) as FakeElement;
  return doc;
}

/**
 * A page of the fixtures as the app drives a tab: `evaluate` runs the app's script in it (counted), `insertText` types at the
 * caret of what has the keyboard. Its address can change, and so can its document.
 */
export class FakePage {
  evaluated = 0;
  typed: string[] = [];
  incognito = false;
  asleep = false;
  doc: FakeDocument;
  constructor(public url: string, html: string, public targetId = 'tab-1') {
    this.doc = fakeDocument(html);
  }
  load(html: string, url = this.url) {
    this.url = url;
    this.doc = fakeDocument(html);
  }
  async evaluate<T>(expression: string): Promise<T> {
    this.evaluated++;
    const doc = this.doc;
    const context = vm.createContext({
      document: doc,
      location: { href: this.url },
      window: { getSelection: () => ({ removeAllRanges() {}, addRange() {} }) },
    });
    (context.document as unknown as { createRange: () => object }).createRange = () => ({ selectNodeContents() {}, collapse() {} });
    // Through JSON, as the browser's answer comes: no object of the page's reaches the app.
    return JSON.parse(JSON.stringify(vm.runInContext(expression, context))) as T;
  }
  async insertText(text: string): Promise<'ok' | 'dialog'> {
    this.typed.push(text);
    const el = this.doc.activeElement;
    if (!el) return 'ok';
    if (/^(TEXTAREA|INPUT)$/.test(el.nodeName)) el.value = text + el.value;
    else {
      const t = new FakeNode(3, '#text', text);
      t.parentElement = el;
      el.childNodes.unshift(t);
    }
    return 'ok';
  }
}
