// The words the shopping check searches for: made of the product's name, brand, GTIN and part number, and the country.
// The page's own host and address never go into them: a shop's name after the product's is taken off, and every query is
// gone through once more for the host.
import type { CheckedProduct } from '../../../shared/shop-check.ts';
import { modelWords, siteOf } from './match.ts';

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The ways the page's own address could be written in a text: its host (with and without www.) and its domain. */
export function ownMarks(pageUrl: string): string[] {
  const host = hostOf(pageUrl);
  if (!host) return [];
  return [...new Set([pageUrl, host, host.replace(/^www\./, ''), siteOf(host)])].filter(Boolean).sort((a, b) => b.length - a.length);
}

/** A text without addresses, and without the page's own host in any of its forms. */
export function withoutOwn(text: string, pageUrl: string): string {
  let out = text.replace(/\bhttps?:\/\/\S+/gi, ' ').replace(/\bwww\.\S+/gi, ' ');
  for (const mark of ownMarks(pageUrl)) out = out.replace(new RegExp(escape(mark), 'gi'), ' ');
  return out.replace(/\s+/g, ' ').trim();
}

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** A product's name as it is searched for: without the shop's name, what stands in brackets, or more words than say it. */
export function shortName(p: Pick<CheckedProduct, 'name' | 'brand' | 'url'>): string {
  const own = letters(siteOf(hostOf(p.url)).split('.')[0] ?? '');
  const brand = letters(p.brand ?? '');
  // "Copper kettle | The Shop": the part that carries the shop's name goes, unless the shop is the maker.
  const parts = p.name.split(/\s+[|·•–—-]\s+/).filter((part, i) => i === 0 || !own || own.length < 3 || own === brand || !letters(part).includes(own));
  let name = withoutOwn(parts.join(' ').replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/["“”]/g, ' '), p.url);
  const words = name.split(/\s+/).filter(Boolean).slice(0, 10);
  name = words.join(' ').slice(0, 100).replace(/[,;:/|-]+$/, '').trim();
  if (p.brand && brand && !letters(name).includes(brand)) name = `${withoutOwn(p.brand, p.url)} ${name}`.trim();
  return name;
}

/** Brand and part number, or brand and the model words of the name; the name when it has neither. */
export function modelQuery(p: CheckedProduct): string {
  const brand = withoutOwn(p.brand ?? '', p.url);
  if (p.mpn) return withoutOwn(`${brand} ${p.mpn}`, p.url);
  const model = modelWords(p.name, p.brand);
  if (!brand || !model.length) return shortName(p);
  // The words as the name writes them, with the model numbers: "Sony WH-1000XM5", "Kettle K200".
  const short = shortName(p);
  const words = short.split(/\s+/);
  // Where each model word ends, written as one word or apart ("SM 7 B").
  const upTo = Math.max(-1, ...model.map((m) => words.findIndex((_, i) => letters(words.slice(0, i + 1).join('')).includes(m))));
  const lead = upTo >= 0 ? words.slice(0, upTo + 1).join(' ') : `${short} ${model.join(' ')}`;
  return letters(lead).includes(letters(brand)) ? lead : `${brand} ${lead}`;
}

export interface Queries {
  /** The shop search, and the second one when fewer than three shops came up. */
  shops: [string, string];
  discussions: string;
  reviews: string;
  faults: string;
}

export function queriesFor(p: CheckedProduct, country?: string): Queries {
  const name = shortName(p);
  const model = modelQuery(p);
  const where = country ? ` ${country}` : '';
  const q: Queries = {
    shops: p.gtin ? [`"${p.gtin}"`, `${model} price${where}`] : [model, `${name} buy price${where}`],
    discussions: `${name} owners experience problems`,
    reviews: `${name} review tested`,
    faults: `${name} recall defect problem`,
  };
  const clean = (s: string) => withoutOwn(s, p.url);
  return { shops: [clean(q.shops[0]), clean(q.shops[1])], discussions: clean(q.discussions), reviews: clean(q.reviews), faults: clean(q.faults) };
}
