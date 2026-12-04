// What a check's reading means for a watch. Plain rules are read here: a price beside an amount, in or out of stock, a
// word that appears or goes. A rule fires when it starts to hold, never on the first check (the baseline), and a price
// threshold re-arms once it stops holding by 1 %. "Any change" and conditions in words are compared as calm values
// (calm.ts); the words are then for a model to read, which the runner asks.
import { findPrices } from '../../../shared/money.ts';
import type { WatchRule } from '../../../shared/watch.ts';
import type { Told } from '../../../shared/watch-words.ts';
import { lineDiff, tidyLines } from '../../web/pagetext.ts';
import { calm, type CalmOptions } from './calm.ts';

/** What a check read. */
export interface Reading {
  /** The part's text (or the page's; a product's price and stock in words). */
  value: string;
  /** The same without what is crossed out, when that differs: where the price now is. */
  unstruck?: string;
  /** From the shop's own product data (shared/product.ts). */
  product?: { price?: number; currency?: string; availability?: string };
}

/** What a rule remembers between checks. */
export interface RuleState {
  /** The next time it holds is worth a note. */
  armed: boolean;
  price?: number;
  currency?: string;
  stock?: 'in' | 'out';
}

const OUT = /(?<![\p{L}])(?:out[ -]of[ -]stock|sold[ -]?out|unavailable|not (?:currently |yet )?(?:available|in stock)|no longer (?:available|in stock)|back[ -]?order(?:ed)?|notify me when|email me when|ausverkauft|nicht (?:mehr )?(?:verfügbar|auf lager|lieferbar|vorrätig)|vergriffen|agotado|sin (?:stock|existencias)|no disponible|épuisée?|en rupture|rupture de stock|indisponible|esgotado|sem estoque|indisponível|εξαντλήθηκε|εξαντλημένο|μη διαθέσιμ\p{L}*)(?![\p{L}])|在庫切れ|売り切れ|品切れ|缺货|售罄|无货/iu;
const IN = /(?<![\p{L}])(?:in[ -]stock|available|add to (?:cart|basket|bag)|buy (?:it )?now|auf lager|verfügbar|lieferbar|vorrätig|in den (?:warenkorb|einkaufswagen)|en stock|disponible|añadir (?:al carrito|a la cesta)|ajouter au panier|disponível|em estoque|adicionar ao carrinho|διαθέσιμ\p{L}*|προσθήκη στο καλάθι)(?![\p{L}])|在庫あり|有货|现货|加入购物车|カートに入れる/iu;

/** Whether a text says the thing is to be had; nothing when it says neither. */
export function stockOfText(text: string): 'in' | 'out' | undefined {
  if (OUT.test(text)) return 'out';
  return IN.test(text) ? 'in' : undefined;
}

/** schema.org's availability (shared/product.ts gives its last word), as in or out. */
export function stockOfAvailability(a: string | undefined): 'in' | 'out' | undefined {
  if (!a) return undefined;
  if (/^(?:InStock|LimitedAvailability|OnlineOnly|InStoreOnly)$/.test(a)) return 'in';
  return /^(?:OutOfStock|SoldOut|Discontinued|PreOrder|PreSale|BackOrder|Reserved)$/.test(a) ? 'out' : undefined;
}

export const stockOf = (r: Reading) => (r.product ? stockOfAvailability(r.product.availability) : stockOfText(r.value));

/** The price a reading shows, in the currency asked about (nothing is converted). */
export function priceOf(r: Reading, currency?: string): { value: number; currency?: string } | undefined {
  if (r.product) {
    const p = r.product;
    if (p.price === undefined || (currency && p.currency && p.currency !== currency)) return undefined;
    return { value: p.price, currency: p.currency ?? currency };
  }
  const text = r.unstruck ?? r.value;
  const found = findPrices(text);
  if (found.length) {
    const fit = found.filter((f) => !currency || f.currency === currency);
    const p = fit.find((f) => !f.old) ?? (fit.length === 1 ? fit[0] : undefined);
    return p ? { value: p.value, currency: p.currency } : undefined;
  }
  // A part that is one number, its currency sign somewhere else on the page.
  const numbers = text.match(/\d(?:[\d.,]*\d)?/g);
  if (numbers?.length !== 1 || text.length > 40) return undefined;
  const bare = findPrices(`${currency ?? 'EUR'} ${numbers[0]}`)[0];
  return bare ? { value: bare.value, currency } : undefined;
}

const contains = (value: string, text: string) => tidyLines(value).replace(/\s+/g, ' ').toLowerCase().includes(text.replace(/\s+/g, ' ').trim().toLowerCase());

/** Whether a rule holds on a reading; nothing when the reading cannot say (no price, no word about stock). */
export function holds(rule: WatchRule, r: Reading): boolean | undefined {
  switch (rule.kind) {
    case 'price': {
      const p = priceOf(r, rule.currency);
      if (!p) return undefined;
      return rule.op === '<' ? p.value < rule.amount : rule.op === '<=' ? p.value <= rule.amount : rule.op === '>' ? p.value > rule.amount : p.value >= rule.amount;
    }
    case 'stock': {
      const s = stockOf(r);
      return s ? s === rule.want : undefined;
    }
    case 'contains':
      return contains(r.value, rule.text) === rule.want;
    default:
      return undefined;
  }
}

/** A threshold that stopped holding by 1 %. */
function wellPast(rule: Extract<WatchRule, { kind: 'price' }>, price: number): boolean {
  const down = rule.op === '<' || rule.op === '<=';
  const edge = rule.amount * (down ? 1.01 : 0.99);
  // To a hundredth of a cent, so that 1 % above 300 is 303.
  return down ? price >= edge - 1e-6 && price > rule.amount : price <= edge + 1e-6 && price < rule.amount;
}

/** The state after the first check: armed only when the rule does not hold already (you saw that yourself). */
export function baseline(rule: WatchRule, r: Reading): RuleState {
  const h = holds(rule, r);
  const p = rule.kind === 'price' ? priceOf(r, rule.currency) : rule.kind === 'stock' && r.product?.price !== undefined ? priceOf(r) : undefined;
  const s = rule.kind === 'stock' ? stockOf(r) : undefined;
  return { armed: h !== true, ...(p ? { price: p.value, currency: p.currency } : {}), ...(s ? { stock: s } : {}) };
}

export interface Judged {
  state: RuleState;
  /** The note's makings, when the rule started to hold. */
  told?: Told;
  /** Why the reading said nothing to the rule. */
  unread?: 'price' | 'stock';
}

/** A plain rule judged on a new reading. */
export function judge(rule: Extract<WatchRule, { kind: 'price' | 'stock' | 'contains' }>, was: RuleState, r: Reading): Judged {
  const h = holds(rule, r);
  if (h === undefined) return { state: was, unread: rule.kind === 'price' ? 'price' : 'stock' };
  const state: RuleState = { ...was };
  const told: Told = { rule };
  if (rule.kind === 'price') {
    const p = priceOf(r, rule.currency)!;
    told.price = { from: was.price, to: p.value, currency: p.currency ?? rule.currency };
    state.price = p.value;
    state.currency = p.currency;
  } else if (rule.kind === 'stock') {
    state.stock = stockOf(r);
    const p = r.product ? priceOf(r) : undefined;
    if (p?.currency) told.stockPrice = { value: p.value, currency: p.currency };
  }
  if (h) {
    state.armed = false;
    return was.armed ? { state, told } : { state };
  }
  if (rule.kind !== 'price' || wellPast(rule, state.price!)) state.armed = true;
  return { state };
}

/** The first lines that came and went between two values, leaving out those that differ only in what is masked. */
export function changedLines(before: string, after: string, o: CalmOptions): { added: string[]; removed: string[] } {
  const raw = lineDiff(tidyLines(before), tidyLines(after));
  const key = (l: string) => calm(l, o);
  const gone = new Set(raw.removed.map(key));
  const came = new Set(raw.added.map(key));
  const added = raw.added.filter((l) => !gone.has(key(l)));
  const removed = raw.removed.filter((l) => !came.has(key(l)));
  if (added.length || removed.length) return { added, removed };
  return lineDiff(calm(before, o), calm(after, o));
}

export const MODEL_TEXT_MAX = 2000;

/** The old and new text a model is shown, 2,000 characters each: both whole, else the lines that went and came, each with the line before it. */
export function excerpts(before: string, after: string): { before: string; after: string } {
  if (before.length <= MODEL_TEXT_MAX && after.length <= MODEL_TEXT_MAX) return { before, after };
  const d = lineDiff(before, after);
  const around = (value: string, lines: string[]) => {
    const all = value.split('\n');
    const want = new Set(lines);
    const keep = new Set<number>();
    all.forEach((l, i) => {
      if (want.has(l)) (keep.add(Math.max(0, i - 1)), keep.add(i));
    });
    return [...keep]
      .sort((a, b) => a - b)
      .map((i) => all[i])
      .join('\n')
      .slice(0, MODEL_TEXT_MAX);
  };
  return { before: around(before, d.removed) || before.slice(0, MODEL_TEXT_MAX), after: around(after, d.added) || after.slice(0, MODEL_TEXT_MAX) };
}
