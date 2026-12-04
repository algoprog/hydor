// What a page publishes about its products, gathered from its HTML with parse5: the JSON-LD blocks, and its microdata
// and RDFa items as plain data, for the shared reader (shared/product.ts). In a tab of your browser a page script hands
// over the same blocks and the marked-up parts' HTML (TAB_SCRIPT), so that both are gathered here, one way.
import { readProduct, type DataItem, type Product, type ProductData } from '../../shared/product.ts';
import { readDoc, type El } from '../browser/watch/dom.ts';

const BLOCKS_MAX = 40;
const BLOCK_MAX = 400_000;
const ITEMS_MAX = 200;

/** All of an element's text, shown or not (markup for search engines is often hidden). */
function textOf(el: El): string {
  let out = '';
  const stack: (El | string)[] = [el];
  while (stack.length && out.length < BLOCK_MAX) {
    const n = stack.pop()!;
    if (typeof n === 'string') out += n;
    else if (n === el || (n.tag !== 'script' && n.tag !== 'style')) for (let i = n.kids.length - 1; i >= 0; i--) stack.push(n.kids[i]);
  }
  return out;
}

function valueOf(el: El): string {
  const a = el.attrs;
  const v =
    el.tag === 'meta'
      ? a.content
      : ['img', 'audio', 'video', 'source', 'iframe', 'embed', 'track'].includes(el.tag)
        ? (a.src ?? a.content)
        : ['a', 'area', 'link'].includes(el.tag)
          ? (a.content ?? a.href ?? a.resource)
          : el.tag === 'object'
            ? a.data
            : el.tag === 'data' || el.tag === 'meter'
              ? (a.value ?? a.content)
              : el.tag === 'time'
                ? (a.datetime ?? a.content)
                : (a.content ?? a.resource);
  return (v ?? textOf(el)).replace(/\s+/g, ' ').trim().slice(0, 2000);
}

/** The two ways an item is marked: microdata's itemscope and itemprop, RDFa's typeof and property. */
const KINDS = [
  { scope: 'itemscope', type: 'itemtype', prop: 'itemprop' },
  { scope: 'typeof', type: 'typeof', prop: 'property' },
] as const;

function itemOf(el: El, k: (typeof KINDS)[number], depth: number): DataItem {
  const item: DataItem = { type: (el.attrs[k.type] ?? '').split(/\s+/).filter(Boolean), props: {} };
  const stack: El[] = [];
  const push = (e: El) => {
    for (let i = e.kids.length - 1; i >= 0; i--) if (typeof e.kids[i] !== 'string') stack.push(e.kids[i] as El);
  };
  push(el);
  while (stack.length) {
    const c = stack.pop()!;
    const names = (c.attrs[k.prop] ?? '').split(/\s+/).filter(Boolean);
    const own = k.scope in c.attrs;
    if (names.length) {
      const value = own && depth < 6 ? itemOf(c, k, depth + 1) : valueOf(c);
      for (const name of names) (item.props[name.replace(/^schema:/, '')] ??= []).push(value);
    }
    // Another item's properties are its own.
    if (!own) push(c);
  }
  return item;
}

export function gatherData(html: string): ProductData {
  const doc = readDoc(html);
  const data: ProductData = { jsonld: [], items: [] };
  for (const el of doc.els) {
    if (el.tag === 'script' && /ld\+json/i.test(el.attrs.type ?? '') && data.jsonld.length < BLOCKS_MAX) data.jsonld.push(textOf(el).slice(0, BLOCK_MAX));
  }
  for (const k of KINDS) {
    for (const el of doc.els) {
      if (data.items.length >= ITEMS_MAX) break;
      // A top-level item: not a property of another.
      if (!(k.scope in el.attrs) || el.attrs[k.prop] !== undefined) continue;
      if (!/product|offer/i.test(el.attrs[k.type] ?? '')) continue;
      data.items.push(itemOf(el, k, 0));
    }
  }
  // A product inside another item (a page's markup round it) counts when none stands alone.
  if (!data.items.some((i) => i.type.some((t) => /Product/i.test(t)))) {
    for (const k of KINDS) for (const el of doc.els) if (k.scope in el.attrs && /schema(?:\.org\/|:)(?:Individual)?Product(?:Group)?\b|^Product$/i.test(el.attrs[k.type] ?? '') && data.items.length < ITEMS_MAX) data.items.push(itemOf(el, k, 0));
  }
  return data;
}

/** The product a page's HTML publishes, if any. */
export const productOfHtml = (html: string, url: string, o: { reviews?: number } = {}): Product | null => readProduct(gatherData(html), url, o);

/**
 * Run in a tab of your browser, in a world of its own: the page's JSON-LD blocks, and the HTML of the parts marked up
 * as products, as plain strings. It reads the page and changes nothing.
 */
export const TAB_SCRIPT = `(() => {
  const blocks = [];
  for (const s of document.querySelectorAll('script[type*="ld+json" i]')) {
    if (blocks.length >= ${BLOCKS_MAX}) break;
    blocks.push((s.textContent || '').slice(0, ${BLOCK_MAX}));
  }
  let html = '';
  const marked = document.querySelectorAll('[itemscope][itemtype*="Product" i], [itemscope][itemtype*="Offer" i], [typeof*="Product" i]');
  const taken = [];
  for (const el of marked) {
    if (taken.some((t) => t.contains(el))) continue;
    if (html.length + el.outerHTML.length > 800000) continue;
    taken.push(el);
    html += el.outerHTML;
  }
  return { jsonld: blocks, html };
})()`;

/** The product from what TAB_SCRIPT answered. */
export function productOfTab(answer: unknown, url: string, o: { reviews?: number } = {}): Product | null {
  const a = (answer ?? {}) as { jsonld?: unknown; html?: unknown };
  const jsonld = (Array.isArray(a.jsonld) ? a.jsonld : []).filter((s): s is string => typeof s === 'string').slice(0, BLOCKS_MAX);
  const items = typeof a.html === 'string' && a.html ? gatherData(a.html).items : [];
  return readProduct({ jsonld, items }, url, o);
}
