// The conversion and price maths behind the price-per-unit UI: sizes in any unit turned into a price per kilogram, litre,
// metre or item, multipacks, deals ("3 for 2", "2 for 5", "20% off"), the cheapest, and what a quantity costs each way.

export type Dim = 'mass' | 'volume' | 'length' | 'count';

/** Units we can convert: how many of the dimension's base (g, ml, m) one of them is. */
const UNITS: Record<string, { dim: Dim; base: number }> = {
  mg: { dim: 'mass', base: 0.001 },
  g: { dim: 'mass', base: 1 },
  gram: { dim: 'mass', base: 1 },
  grams: { dim: 'mass', base: 1 },
  kg: { dim: 'mass', base: 1000 },
  kilo: { dim: 'mass', base: 1000 },
  kilos: { dim: 'mass', base: 1000 },
  oz: { dim: 'mass', base: 28.349523125 },
  ounce: { dim: 'mass', base: 28.349523125 },
  ounces: { dim: 'mass', base: 28.349523125 },
  lb: { dim: 'mass', base: 453.59237 },
  lbs: { dim: 'mass', base: 453.59237 },
  pound: { dim: 'mass', base: 453.59237 },
  pounds: { dim: 'mass', base: 453.59237 },
  ml: { dim: 'volume', base: 1 },
  cl: { dim: 'volume', base: 10 },
  dl: { dim: 'volume', base: 100 },
  l: { dim: 'volume', base: 1000 },
  lt: { dim: 'volume', base: 1000 },
  litre: { dim: 'volume', base: 1000 },
  litres: { dim: 'volume', base: 1000 },
  liter: { dim: 'volume', base: 1000 },
  liters: { dim: 'volume', base: 1000 },
  floz: { dim: 'volume', base: 29.5735295625 },
  'fl oz': { dim: 'volume', base: 29.5735295625 },
  'fl.oz': { dim: 'volume', base: 29.5735295625 },
  pt: { dim: 'volume', base: 473.176473 },
  pint: { dim: 'volume', base: 473.176473 },
  pints: { dim: 'volume', base: 473.176473 },
  qt: { dim: 'volume', base: 946.352946 },
  quart: { dim: 'volume', base: 946.352946 },
  quarts: { dim: 'volume', base: 946.352946 },
  gal: { dim: 'volume', base: 3785.411784 },
  gallon: { dim: 'volume', base: 3785.411784 },
  gallons: { dim: 'volume', base: 3785.411784 },
  mm: { dim: 'length', base: 0.001 },
  cm: { dim: 'length', base: 0.01 },
  m: { dim: 'length', base: 1 },
  ft: { dim: 'length', base: 0.3048 },
  yd: { dim: 'length', base: 0.9144 },
};
const IMPERIAL = new Set(['oz', 'ounce', 'ounces', 'lb', 'lbs', 'pound', 'pounds', 'floz', 'fl oz', 'fl.oz', 'pt', 'pint', 'pints', 'qt', 'quart', 'quarts', 'gal', 'gallon', 'gallons', 'ft', 'yd']);
/** Words for "one of them": the count dimension without a name of its own. */
const EACH = new Set(['', 'ct', 'count', 'pc', 'pcs', 'piece', 'pieces', 'each', 'item', 'items', 'unit', 'units', 'pack', 'packs', 'pk', 'x']);

export interface Size {
  /** An amount in the dimension's base unit (g, ml, m) or in items. */
  base: number;
  dim: Dim;
  /** For a count that is not simply "items": the thing counted ("sheets", "loads"), so sheets and loads are not compared. */
  thing: string;
  /** Whether the unit was imperial (lb, fl oz, gal), for the display unit's default. */
  imperial: boolean;
}

const norm = (u: string) => u.trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');

/** One amount with its unit: 500 g, 1.5 l, 12 fl oz, 24 count, 60 sheets, 2 loads. Null when the amount is not a number. */
export function sizeOf(amount: number, unit: string): Size | null {
  if (!(amount > 0) || !Number.isFinite(amount)) return null;
  const u = norm(unit).replace(/^fl ?oz$/, 'fl oz');
  const k = u === 'fl oz' ? 'fl oz' : u.replace(/ /g, '');
  const known = UNITS[u] ?? UNITS[k];
  if (known) return { base: amount * known.base, dim: known.dim, thing: '', imperial: IMPERIAL.has(u) || IMPERIAL.has(k) };
  if (EACH.has(u)) return { base: amount, dim: 'count', thing: '', imperial: false };
  const thing = u.replace(/s$/, '');
  return { base: amount, dim: 'count', thing, imperial: false };
}

/**
 * A size as agents write it: { size: 500, unit: "g" }, "500 g", "1.5 l", "12 fl oz", and a multipack as "6 × 330 ml", "6x330ml";
 * `packs` gives the number of packs in it as a field instead.
 */
export function parseSize(size: unknown, unit: unknown, packs: unknown = null): { size: Size; packs: number } | null {
  let amount: number | null = null;
  let u = typeof unit === 'string' ? unit : '';
  let n = typeof packs === 'number' && packs >= 1 ? packs : typeof packs === 'string' && /^\d+$/.test(packs) ? Number(packs) : 1;
  if (typeof size === 'number') amount = size;
  else if (typeof size === 'string') {
    const t = size.trim().replace(/,(\d)(?!\d{3}\b)/g, '.$1');
    const m = /^(?:(\d+)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*([a-zA-Zµ][a-zA-Z .]*)?$/.exec(t);
    if (!m) return null;
    if (m[1]) n = Number(m[1]);
    amount = Number(m[2]);
    if (m[3]) u = m[3];
  }
  if (amount === null) return null;
  const s = sizeOf(amount, u);
  return s ? { size: s, packs: n } : null;
}

export interface Deal {
  /** How many packs the deal is for, and what they cost in packs' prices (3 for 2: 3, 2) or, for a set price, the total. */
  buy: number;
  /** In packs' prices: pay for this many. */
  pay: number | null;
  /** A set price for `buy` packs. */
  total: number | null;
  /** A share off, 0 to 1. */
  off: number | null;
}

/** A deal in words: "3 for 2", "buy 2 get 1 free", "2 for 5", "2 for $5", "20% off", "half price", "1+1 free". Null when it is none. */
export function parseDeal(v: unknown): Deal | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase().replace(/,/g, '.');
  if (!t) return null;
  let m = /^(\d+)\s*for\s*([$€£¥₹]?\s*\d+(?:\.\d+)?)\s*([$€£¥₹]|[a-z]{3})?$/.exec(t);
  if (m) {
    const buy = Number(m[1]);
    const y = Number(m[2].replace(/[^\d.]/g, ''));
    const money = /[$€£¥₹]/.test(m[2]) || !!m[3] || /\./.test(m[2]);
    if (buy >= 2 && y > 0) return !money && y < buy ? { buy, pay: y, total: null, off: null } : { buy, pay: null, total: y, off: null };
  }
  m = /^(?:buy\s*)?(\d+)\s*(?:get|\+)\s*(\d+)\s*(?:free)?$/.exec(t);
  if (m && Number(m[1]) >= 1 && Number(m[2]) >= 1) return { buy: Number(m[1]) + Number(m[2]), pay: Number(m[1]), total: null, off: null };
  m = /^(\d+(?:\.\d+)?)\s*%\s*off$/.exec(t);
  if (m && Number(m[1]) > 0 && Number(m[1]) < 100) return { buy: 1, pay: null, total: null, off: Number(m[1]) / 100 };
  if (/^(half[- ]price|50% off)$/.test(t)) return { buy: 1, pay: null, total: null, off: 0.5 };
  return null;
}

/** What buying `packs` packs costs at a price per pack with a deal: a 3 for 2 deal makes every third pack free, a set price applies to each group. */
export function costOf(price: number, deal: Deal | null, packs: number): number {
  if (!deal) return price * packs;
  if (deal.off !== null) return price * (1 - deal.off) * packs;
  const groups = Math.floor(packs / deal.buy);
  const rest = packs - groups * deal.buy;
  const group = deal.total !== null ? deal.total : price * (deal.pay ?? deal.buy);
  return groups * group + rest * price;
}

/** The price of one pack when the deal is taken in full. */
export const packPrice = (price: number, deal: Deal | null): number => (deal ? costOf(price, deal, deal.buy) / deal.buy : price);

/** What one display unit is, so a price can be "per kg" or "per 100 ml": its label, how many base units and its dimension. */
export interface PerUnit {
  key: string;
  label: string;
  dim: Dim;
  /** Base units in one (g, ml, m, items). */
  base: number;
}

export const PER_UNITS: PerUnit[] = [
  { key: 'kg', label: 'kg', dim: 'mass', base: 1000 },
  { key: '100g', label: '100 g', dim: 'mass', base: 100 },
  { key: 'lb', label: 'lb', dim: 'mass', base: 453.59237 },
  { key: 'oz', label: 'oz', dim: 'mass', base: 28.349523125 },
  { key: 'l', label: 'l', dim: 'volume', base: 1000 },
  { key: '100ml', label: '100 ml', dim: 'volume', base: 100 },
  { key: 'floz', label: 'fl oz', dim: 'volume', base: 29.5735295625 },
  { key: 'gal', label: 'gal', dim: 'volume', base: 3785.411784 },
  { key: 'm', label: 'm', dim: 'length', base: 1 },
  { key: '10m', label: '10 m', dim: 'length', base: 10 },
  { key: 'item', label: '', dim: 'count', base: 1 },
  { key: '100', label: '100', dim: 'count', base: 100 },
];

/** The units a price can be shown per, for a dimension. */
export const perUnitsFor = (dim: Dim): PerUnit[] => PER_UNITS.filter((p) => p.dim === dim);

/** The unit prices start in: kg or lb, l or fl oz (when the sizes are imperial), metres, items (or 100 when each costs so little that a unit rounds to nothing). */
export function defaultPer(dim: Dim, imperial: boolean, cheapestPerBase: number): PerUnit {
  const pick = (key: string) => PER_UNITS.find((p) => p.key === key)!;
  if (dim === 'mass') return pick(imperial ? 'lb' : 'kg');
  if (dim === 'volume') return pick(imperial ? 'floz' : 'l');
  if (dim === 'length') return pick(cheapestPerBase < 0.05 ? '10m' : 'm');
  return pick(cheapestPerBase < 0.1 ? '100' : 'item');
}

export interface Offer {
  /** Price of one pack as listed. */
  price: number;
  size: Size;
  /** How many of the size are in a pack (a 6 × 330 ml multipack: 6). */
  packs: number;
  deal: Deal | null;
}

/** Price per base unit (g, ml, m, item) of one pack taken with its deal in full. */
export function perBase(o: Offer): number {
  return packPrice(o.price, o.deal) / (o.size.base * o.packs);
}

/** The base units in one pack (g, ml, m, items). */
export const packBase = (o: Offer): number => o.size.base * o.packs;

export interface Ranked {
  index: number;
  perBase: number;
  /** How much more than the cheapest it costs per unit, as a share: 0 for the cheapest. */
  moreThanBest: number;
}

/** The offers of one dimension ranked by price per unit, cheapest first; equal prices keep their order, and tie for cheapest. */
export function rank(offers: Offer[]): Ranked[] {
  const list = offers.map((o, index) => ({ index, perBase: perBase(o), moreThanBest: 0 })).sort((a, b) => a.perBase - b.perBase || a.index - b.index);
  const best = list[0]?.perBase ?? 0;
  for (const r of list) r.moreThanBest = best > 0 ? r.perBase / best - 1 : 0;
  return list;
}

/** What buying at least `need` base units costs one offer: whole packs, with the deal where it applies; and what is left over. */
export function costFor(o: Offer, need: number): { packs: number; cost: number; leftover: number } {
  const have = packBase(o);
  const packs = Math.max(1, Math.ceil(need / have - 1e-9));
  return { packs, cost: costOf(o.price, o.deal, packs), leftover: packs * have - need };
}
