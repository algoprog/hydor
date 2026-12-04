// Whether another page's product is yours. "Same item" takes an identifier: the same GTIN, or the same part number and
// brand. "Probably the same" takes the brand and the model words, and is refused for a look-alike: another model number,
// another size, a Pro or a Max of it, or something made for it (a case, spare pads). Two different GTINs are two items.
import { gtinOf } from '../../../shared/product.ts';

export interface Identity {
  name: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  /** The page's own address: a set or model number in it is the product's, though its name leaves it out. */
  url?: string;
}

export type Match = 'same' | 'probably';

const lower = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A brand or a part number as they are compared: letters and digits only. */
export const idKey = (s: string | undefined): string => lower(s ?? '').replace(/[^\p{L}\p{N}]+/gu, '');

const padded = (g: string | undefined) => (g && gtinOf(g) ? g.replace(/\D/g, '').padStart(14, '0') : undefined);

/** Sizes and capacities: the same unit with another number is another variant. */
const SIZE = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?)[\s-]?(gb|tb|mah|wh|kg|mg|ml|cl|litres?|liters?|lt|l|mm|cm|inch(?:es)?|"|”|kw|w|v|hz|khz|mp|oz|lbs?|qt)(?![\p{L}\p{N}])/gu;
const UNIT: Record<string, string> = { litre: 'l', litres: 'l', liter: 'l', liters: 'l', lt: 'l', inches: 'inch', '"': 'inch', '”': 'inch', lbs: 'lb' };

function sizesOf(s: string): { sizes: Map<string, Set<string>>; rest: string } {
  const sizes = new Map<string, Set<string>>();
  const rest = lower(s).replace(SIZE, (_all, n: string, u: string) => {
    const unit = UNIT[u] ?? u;
    (sizes.get(unit) ?? sizes.set(unit, new Set()).get(unit)!).add(String(Number(n.replace(',', '.'))));
    return ' ';
  });
  return { sizes, rest };
}

/** Words, with a model number kept as one: "WH-1000XM5" and "WH1000XM5" are the same word. */
function wordsOf(s: string): string[] {
  const out: string[] = [];
  for (const chunk of s.replace(/\+/g, ' plus ').split(/[^\p{L}\p{N}./_-]+/u)) {
    const c = chunk.replace(/^[./_-]+|[./_-]+$/g, '');
    if (!c) continue;
    // "WH1000XM5/B": what follows the bar after a model number is its colour.
    const model = c.replace(/^(?=[^/]*\d)(?=[^/]*\p{L})([^/]{5,})\/\p{L}{1,3}$/u, '$1');
    if (/\d/.test(c)) out.push(model.replace(/[./_-]+/g, ''));
    else out.push(...c.split(/[./_-]+/));
  }
  return out.filter(Boolean);
}

/** Words that make another model of the same name. */
const QUALIFIERS = new Set(['pro', 'plus', 'max', 'mini', 'lite', 'ultra', 'se', 'fe', 'air', 'neo', 'slim', 'ii', 'iii', 'iv']);

const STOP = new Set(
  'the and for with from new set pack of in on to a an or buy price online shop store sale offer best official original genuine edition model colors colours colour black white blue red green grey gray silver gold pink beige yellow purple orange brown color colour der die das und mit fur neu le la les et avec pour el los con para και με για'.split(' '),
);

/** A model written apart, closed up: "SM 7 dB" is sm7db and "SM 7 B" sm7b, not the 7 that both have. */
function closeUp(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    const series = out.at(-1);
    if (/^\d{1,3}$/.test(w) && series && /^[a-z]{1,3}$/.test(series) && !STOP.has(series) && !QUALIFIERS.has(series)) {
      w = out.pop()! + w;
      const after = words[i + 1];
      if (after && /^[a-z]{1,2}$/.test(after) && !STOP.has(after) && !QUALIFIERS.has(after)) {
        w += after;
        i++;
      }
    }
    out.push(w);
  }
  return out;
}

/** The words of a name that tell its model: those with a digit in them (not a year, not a size). */
export function modelWords(name: string, brand?: string): string[] {
  const b = new Set(wordsOf(lower(brand ?? '')));
  const all = closeUp(wordsOf(sizesOf(name).rest));
  return [...new Set(all.filter((w) => /\d/.test(w) && !b.has(w) && !/^(19\d\d|20[0-4]\d)$/.test(w)))];
}

/** The other telling words of a name that has no model number. */
export function nameWords(name: string, brand?: string): string[] {
  const b = new Set(wordsOf(lower(brand ?? '')));
  return [...new Set(wordsOf(sizesOf(name).rest).filter((w) => w.length >= 3 && !b.has(w) && !STOP.has(w) && !/\d/.test(w)))].slice(0, 6);
}

/** Whether a model word stands in a text: a number alone as a whole word, a model number perhaps with a colour's letters after it. */
function standsIn(word: string, words: string[]): boolean {
  if (/^\d+$/.test(word) || !/\p{L}/u.test(word)) return words.includes(word);
  return words.some((w) => {
    if (w === word) return true;
    if (!w.startsWith(word)) return false;
    const after = w.slice(word.length);
    return /^\p{L}{1,3}$/u.test(after) && !QUALIFIERS.has(after);
  });
}

/** Something made for a product, not the product. */
const FOR_IT =
  /\b(case|cover|sleeve|pouch|replacement|compatible|ear ?pads?|ear ?tips?|cushions?|cables?|chargers?|adapt[eo]rs?|screen protector|protector|holder|mount|strap|skin|spare|refills?|accessor(?:y|ies)|hulle|ersatz\w*|schutz\w*|funda|carcasa|repuesto|coque|etui|housse|custodia|ricambio|capinha|hoesje)\b|θηκη|ανταλλακτικ|ケース|交換用|保护套|配件/u;
/** What a shop says comes with the product, which makes it nothing made for it. */
const COMES_WITH = /\b(?:with|incl(?:uding|\.)?|inkl\.?|mit|avec|con|\+)\s+(?:\w+[ -]){0,3}?(?:case|cable|charger|adapt[eo]r|pouch|strap|cover)s?\b|\b(?:charging|carry(?:ing)?|travel) case\b/g;

const madeFor = (text: string) => FOR_IT.exec(lower(text).replace(COMES_WITH, ' '))?.[0];

/** A title without the shop's name after a bar. */
const bareTitle = (t: string) => t.split(/\s[|·•]\s/)[0];

export function matchOf(ours: Identity, theirs: Identity & { title?: string }): Match | null {
  const g1 = padded(ours.gtin);
  const g2 = padded(theirs.gtin);
  if (g1 && g1 === g2) return 'same';
  const brand = idKey(ours.brand);
  const mpn = idKey(ours.mpn);
  const sameBrand = !!brand && idKey(theirs.brand) === brand;
  if (sameBrand && mpn.length >= 3 && idKey(theirs.mpn) === mpn) return 'same';
  if (g1 && g2) return null;
  const name = theirs.name || bareTitle(theirs.title ?? '');
  if (!name) return null;
  const text = `${name} ${theirs.mpn ?? ''}`;
  const { sizes, rest } = sizesOf(text);
  const words = closeUp(wordsOf(rest));
  if (brand) {
    const all = idKey(`${theirs.brand ?? ''} ${name}`);
    if (!sameBrand && !all.includes(brand)) return null;
  }
  const extra = madeFor(name);
  if (extra && !lower(ours.name).includes(extra)) return null;
  for (const [unit, values] of sizesOf(ours.name).sizes) {
    const there = sizes.get(unit);
    if (there && ![...values].some((v) => there.has(v))) return null;
  }
  const mine = closeUp(wordsOf(sizesOf(ours.name).rest));
  const qualifiers = (w: string[]) => [...new Set(w.filter((x) => QUALIFIERS.has(x)))].sort().join(' ');
  if (qualifiers(mine) !== qualifiers(words)) return null;
  const hasMpn = mpn.length >= 4 && /\d/.test(mpn) && (idKey(theirs.mpn) === mpn || words.some((w) => idKey(w) === mpn));
  const model = modelWords(ours.name, ours.brand);
  // Without a brand, only a model number that cannot be a plain count says anything.
  if (!brand) return hasMpn || (model.some((w) => w.length >= 4 && /\p{L}/u.test(w)) && model.every((w) => standsIn(w, words))) ? 'probably' : null;
  if (hasMpn) return 'probably';
  if (model.length) return model.every((w) => standsIn(w, words)) ? 'probably' : null;
  const rare = nameWords(ours.name, ours.brand);
  if (rare.length < 2 || !rare.every((w) => words.includes(w))) return null;
  // With words alone to go by, another set or part number makes it another item (an Eiffel Tower 21019 beside 10307's page).
  const known = idKey(`${ours.name} ${ours.url ?? ''}`);
  return words.some((w) => /^\d{4,6}$/.test(w) && !/^(19|20)\d\d$/.test(w) && !known.includes(w)) ? null : 'probably';
}

/** A host as a shop: its registrable domain ("www.shop.co.uk" and "m.shop.co.uk" are shop.co.uk). */
export function siteOf(address: string): string {
  let host = address;
  try {
    host = new URL(address.includes('://') ? address : `https://${address}`).hostname;
  } catch {}
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length <= 2 || /^\d+$/.test(labels.at(-1)!)) return labels.join('.');
  const [second, last] = labels.slice(-2);
  const n = last.length === 2 && /^(co|com|net|org|gov|ac|edu|or|ne|gr\.com)$/.test(second) ? 3 : 2;
  return labels.slice(-n).join('.');
}

/**
 * Whether words speak of this product at all (a page or an excerpt to quote from): its barcode or part number; a model
 * number of letters and digits; or its maker with a word of its name (without a maker, every such word). A name another
 * maker's thing shares (a "Stagg" kettle and a Stagg whiskey) is not enough.
 */
export function speaksOf(ours: Identity, text: string): boolean {
  const key = idKey(text);
  const words = new Set(closeUp(wordsOf(lower(text))));
  const gtin = ours.gtin?.replace(/^0+/, '') ?? '';
  if (gtin.length >= 8 && key.includes(gtin)) return true;
  const mpn = idKey(ours.mpn);
  if (mpn.length >= 5 && /\d/.test(mpn) && key.includes(mpn)) return true;
  const model = modelWords(ours.name, ours.brand);
  if (model.some((w) => w.length >= 4 && /\p{L}/u.test(w) && key.includes(idKey(w)))) return true;
  const telling = [...model, ...nameWords(ours.name, ours.brand)];
  const brand = idKey(ours.brand);
  if (brand) return key.includes(brand) && (!telling.length || telling.some((w) => words.has(w)));
  return telling.length >= 2 && telling.every((w) => words.has(w));
}

/** One letter added, left out, changed or swapped with its neighbour. */
function oneLetterOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (a.length < b.length) return b.slice(i + 1) === a.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/**
 * Whether a site's name is the maker's or the page's own shop's with one letter off ("aeeropress" beside "aeropress").
 * Such a site is not listed or read; nothing is said of it.
 */
export function nearName(address: string, names: (string | undefined)[]): boolean {
  const label = idKey(siteOf(address).split('.')[0]);
  return names.some((n) => {
    const name = idKey(n);
    return name.length >= 6 && label.length >= 5 && oneLetterOff(label, name);
  });
}

/**
 * Whether an address is the page's own shop's: its site, the same name under another country's ending (thomann.it beside
 * thomann.de), or a help desk under its name (shop.zendesk.com). None of these is another shop or an independent voice.
 */
export function sameShop(address: string, pageUrl: string): boolean {
  const own = siteOf(pageUrl);
  const site = siteOf(address);
  if (site === own) return true;
  const name = own.split('.')[0];
  if (name.length < 4) return false;
  let host = address;
  try {
    host = new URL(address.includes('://') ? address : `https://${address}`).hostname;
  } catch {}
  return host.toLowerCase().split('.').slice(0, -1).includes(name);
}
