// The data shops publish for search engines (JSON-LD, microdata and RDFa, schema.org's Product and Offer), read into one
// shape: a name, its identifiers, the offers with their prices and availability, and the key the product is known by.
// One normaliser for the pages the server fetches (parse5 gathers) and the tabs of your browser (a page script gathers).
// Everything here is the page's word: it may be stale or wrong, and is only ever data.
import { highlightKey } from './highlights.ts';
import { amountOf, currencyOf } from './money.ts';

/** A microdata or RDFa item, as gathered from a page. */
export interface DataItem {
  type: string[];
  props: Record<string, (string | DataItem)[]>;
}

/** What a page publishes, before it is read. */
export interface ProductData {
  /** The texts of its <script type="application/ld+json"> blocks. */
  jsonld: string[];
  /** Its microdata and RDFa items of the top level. */
  items: DataItem[];
}

export interface ProductOffer {
  price?: number;
  /** The lowest of several ("from €289"). */
  from?: boolean;
  /** The price was written in a way that had to be guessed by the currency's habits. */
  uncertain?: boolean;
  currency?: string;
  /** schema.org's last word: InStock, OutOfStock, SoldOut, PreOrder, BackOrder, LimitedAvailability… */
  availability?: string;
  /** New, Used, Refurbished or Damaged. */
  condition?: string;
  seller?: string;
  url?: string;
  validUntil?: string;
  /** The variant it is for, when the page offers several. */
  variant?: string;
  sku?: string;
}

export interface ProductReview {
  author?: string;
  rating?: number;
  text?: string;
  date?: string;
}

export interface Product {
  name: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  sku?: string;
  url?: string;
  image?: string;
  /** Out of 5. */
  rating?: { value: number; count?: number };
  reviews: ProductReview[];
  offers: ProductOffer[];
}

const REVIEWS_MAX = 20;
const OFFERS_MAX = 100;

type Node = Record<string, unknown>;

const isNode = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', reg: '®', trade: '™', copy: '©', euro: '€', pound: '£' };
const entities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });

/** A value as a line of text: a string or a number, or the name or value of what it points to. */
function text(v: unknown, max = 300): string | undefined {
  const x = list(v)[0];
  if (typeof x === 'number' && Number.isFinite(x)) return String(x);
  if (typeof x === 'string') {
    const s = entities(entities(x)).replace(/<[^>]{0,200}>/g, ' ').replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, max) : undefined;
  }
  if (isNode(x)) return text(x['@value'] ?? x.name ?? x.value, max);
  return undefined;
}

/** schema.org's words with their address or prefix taken off. */
const bare = (v: unknown): string => String(v ?? '').trim().replace(/^(?:https?:\/\/(?:www\.)?schema\.org\/|schema:)/i, '').replace(/\/+$/, '');

const typesOf = (n: Node): string[] => list(n['@type']).map(bare);
const PRODUCTS = new Set(['Product', 'IndividualProduct', 'ProductModel', 'ProductGroup', 'Vehicle', 'Car', 'Motorcycle', 'ProductCollection']);
const isProduct = (n: Node) => typesOf(n).some((t) => PRODUCTS.has(t)) || (typesOf(n).includes('Book') && n.offers !== undefined);

function absolute(v: unknown, base: string): string | undefined {
  const x = list(v)[0];
  const s = typeof x === 'string' ? x : isNode(x) ? String(x.url ?? x.contentUrl ?? x['@id'] ?? '') : '';
  if (!s.trim() || s.startsWith('_:') || s.startsWith('#')) return undefined;
  try {
    const u = new URL(entities(s.trim()), base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** A GTIN with a right check digit (8, 12, 13 or 14 digits), else nothing. */
export function gtinOf(v: unknown): string | undefined {
  const s = String(text(v) ?? '').replace(/[\s-]/g, '');
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(s) || /^0+$/.test(s)) return undefined;
  let sum = 0;
  for (let i = s.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(s[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(s[s.length - 1]) ? s : undefined;
}

function currency(v: unknown): string | undefined {
  const s = text(v, 20);
  if (!s) return undefined;
  return /^[a-z]{3}$/i.test(s) ? s.toUpperCase() : currencyOf(s);
}

/** A price: a number, or a string of plain digits with a dot; other forms by the currency's habits, marked uncertain. */
export function priceValue(v: unknown): { price: number; uncertain?: boolean } | undefined {
  const x = list(v)[0];
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? { price: x } : undefined;
  if (isNode(x)) return priceValue(x['@value'] ?? x.value);
  if (typeof x !== 'string') return undefined;
  const s = x.trim();
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s) > 0 ? { price: Number(s) } : undefined;
  const digits = /\d(?:[\d.,  '’]*\d)?/.exec(s)?.[0];
  if (!digits || (s.match(/\d(?:[\d.,  '’]*\d)?/g)?.length ?? 0) > 1) return undefined;
  const n = amountOf(digits);
  return n !== null && n > 0 ? { price: n, uncertain: true } : undefined;
}

const AVAILABILITY = ['InStock', 'OutOfStock', 'SoldOut', 'PreOrder', 'PreSale', 'BackOrder', 'LimitedAvailability', 'OnlineOnly', 'InStoreOnly', 'Discontinued', 'Reserved', 'MadeToOrder'];

export function availabilityOf(v: unknown): string | undefined {
  const x = list(v)[0];
  const s = bare(isNode(x) ? (x['@id'] ?? x.name) : x).replace(/[\s_-]/g, '').toLowerCase();
  return AVAILABILITY.find((a) => a.toLowerCase() === s);
}

function conditionOf(v: unknown): string | undefined {
  const x = list(v)[0];
  const m = /^(New|Used|Refurbished|Damaged)(?:Condition)?$/i.exec(bare(isNode(x) ? (x['@id'] ?? x.name) : x));
  return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : undefined;
}

/** Price types that are not what it sells for: a list or earlier price, a maximum, a recommendation. */
const NOT_SELLING = /ListPrice|StrikethroughPrice|MaximumPrice|MinimumAdvertised|SRP|MSRP|RegularPrice|InvoicePrice|MaxRetailPrice|SuggestedRetail/i;

/** The selling price among an offer's price specifications: the one without a type, else one typed as the sale's. */
function fromSpecification(v: unknown): Node | undefined {
  const specs = list(v).filter(isNode).filter((s) => s.price !== undefined || s.minPrice !== undefined);
  // For members only, or for a unit of measure beside the price of the thing.
  const open = specs.filter((s) => s.validForMemberTier === undefined);
  const plain = open.filter((s) => !s.priceType);
  const whole = plain.filter((s) => s.referenceQuantity === undefined);
  return whole[0] ?? plain[0] ?? open.find((s) => /SalePrice|ActivePrice/i.test(bare(s.priceType))) ?? open.find((s) => !NOT_SELLING.test(bare(s.priceType)));
}

function offerOf(o: Node, base: string, outer: Partial<ProductOffer> = {}): ProductOffer {
  const aggregate = typesOf(o).includes('AggregateOffer') || (o.price === undefined && o.lowPrice !== undefined);
  const spec = fromSpecification(o.priceSpecification);
  const cur = currency(o.priceCurrency) ?? currency(spec?.priceCurrency) ?? outer.currency;
  let price = priceValue(o.price);
  let from = false;
  if (!price && aggregate) {
    price = priceValue(o.lowPrice);
    const high = priceValue(o.highPrice);
    from = !!price && (!high || high.price !== price.price) && Number(text(o.offerCount) ?? 2) !== 1;
  }
  if (!price && spec) price = priceValue(spec.price ?? spec.minPrice);
  // A price written with its currency, no currency named beside it.
  const written = !cur && typeof o.price === 'string' ? /(€|£|\$|¥|₹|EUR|USD|GBP|CHF)/i.exec(o.price)?.[1] : undefined;
  const seller = text(o.seller ?? o.offeredBy, 120);
  const out: ProductOffer = {
    ...outer,
    ...(price ?? {}),
    ...(from ? { from: true } : {}),
    ...(cur ?? written ? { currency: cur ?? currencyOf(written!) } : {}),
  };
  const availability = availabilityOf(o.availability);
  const condition = conditionOf(o.itemCondition);
  const url = absolute(o.url, base);
  const validUntil = text(o.priceValidUntil ?? spec?.validThrough, 30);
  const sku = text(o.sku, 80);
  if (availability) out.availability = availability;
  if (condition) out.condition = condition;
  if (seller) out.seller = seller;
  if (url) out.url = url;
  if (validUntil) out.validUntil = validUntil;
  if (sku) out.sku = sku;
  return out;
}

function offersOf(v: unknown, base: string, outer: Partial<ProductOffer> = {}, depth = 0): ProductOffer[] {
  const out: ProductOffer[] = [];
  for (const o of list(v)) {
    if (!isNode(o) || out.length >= OFFERS_MAX || depth > 3) continue;
    const read = offerOf(o, base, outer);
    // An aggregate with no price of its own, or offers gathered under one that has none.
    if (read.price === undefined && o.offers !== undefined) {
      out.push(...offersOf(o.offers, base, { ...outer, ...(read.currency ? { currency: read.currency } : {}) }, depth + 1));
      continue;
    }
    // An aggregate's availability is often only on the offers under it.
    if (!read.availability && o.offers !== undefined) {
      const under = list(o.offers).filter(isNode).map((x) => availabilityOf(x.availability));
      const some = under.find((a) => a === 'InStock') ?? (under.every((a) => a && a === under[0]) ? under[0] : undefined);
      if (some) read.availability = some;
    }
    if (read.price !== undefined || read.availability) out.push(read);
  }
  return out.slice(0, OFFERS_MAX);
}

function ratingOf(v: unknown): Product['rating'] {
  const r = list(v).find(isNode) as Node | undefined;
  const value = outOfFive(r);
  if (!r || value === undefined) return undefined;
  const count = Number(String(text(r.ratingCount) ?? text(r.reviewCount) ?? '').replace(/[^\d]/g, ''));
  return { value, ...(count > 0 ? { count } : {}) };
}

/** Stars out of 5, from a rating on the scale it names (5 unless it says another). */
export function outOfFive(v: unknown): number | undefined {
  const r = list(v).find(isNode) as Node | undefined;
  if (!r) return undefined;
  let value = Number(String(text(r.ratingValue) ?? '').replace(',', '.'));
  const best = Number(String(text(r.bestRating) ?? '5').replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(best) || best <= 0) return undefined;
  if (best !== 5) value = (value * 5) / best;
  return value > 5 ? undefined : Math.round(value * 100) / 100;
}

function reviewsOf(v: unknown, max: number): ProductReview[] {
  return list(v)
    .filter(isNode)
    .slice(0, max)
    .map((r) => {
      const author = text(r.author, 120);
      const rating = outOfFive(r.reviewRating) ?? 0;
      const body = text(r.reviewBody ?? r.description, 1000);
      const date = text(r.datePublished, 30);
      return { ...(author ? { author } : {}), ...(rating > 0 ? { rating } : {}), ...(body ? { text: body } : {}), ...(date ? { date } : {}) };
    })
    .filter((r) => r.text || r.rating);
}

// ---- reading the blocks -------------------------------------------------------------------------------------------

/** One JSON-LD block, forgiving what shops often get wrong: raw line breaks in strings, a comment or CDATA round it, a comma too many. */
export function parseBlock(source: string): unknown {
  const s = source.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\]\]>\*\/|\]\]>)\s*$/, '').trim().replace(/;$/, '');
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {}
  const loose = s.replace(/[\u0000-\u001f]+/g, ' ');
  try {
    return JSON.parse(loose);
  } catch {}
  try {
    return JSON.parse(loose.replace(/,\s*([}\]])/g, '$1'));
  } catch {
    return null;
  }
}

const fromItem = (i: DataItem, depth = 0): Node => {
  const n: Node = { '@type': i.type };
  for (const [k, v] of Object.entries(i.props)) {
    const values = v.map((x) => (typeof x === 'string' || depth > 5 ? x : fromItem(x, depth + 1)));
    n[bare(k)] = values.length === 1 ? values[0] : values;
  }
  return n;
};

/** Where products stand on a page that are not the page's own: a listing's entries, things related or alike. */
const ASIDE = new Set(['itemListElement', 'isRelatedTo', 'isSimilarTo', 'isAccessoryOrSparePartFor', 'isConsumableFor', 'review', 'reviews', 'isVariantOf', 'hasVariant', 'about', 'offers']);

/** The products of a page's own: top level, in a graph, or what the page is about. References by @id are followed. */
function productsIn(roots: unknown[]): Node[] {
  const ids = new Map<string, Node>();
  const all: unknown[] = [...roots];
  for (let i = 0; i < all.length && i < 20_000; i++) {
    const v = all[i];
    if (Array.isArray(v)) all.push(...v);
    else if (isNode(v)) {
      const id = v['@id'];
      if (typeof id === 'string' && Object.keys(v).length > 1) ids.set(id, { ...ids.get(id), ...v });
      all.push(...Object.values(v).filter((x) => x && typeof x === 'object'));
    }
  }
  const whole = (v: unknown, depth = 0): unknown => {
    if (Array.isArray(v)) return v.map((x) => whole(x, depth));
    if (!isNode(v)) return v;
    const id = typeof v['@id'] === 'string' ? ids.get(v['@id']) : undefined;
    const n = id ? { ...id, ...v } : v;
    if (depth > 5) return n;
    return Object.fromEntries(Object.entries(n).map(([k, x]) => [k, k === '@type' || k === '@id' ? x : whole(x, depth + 1)]));
  };
  const found: Node[] = [];
  const seen = new Set<string>();
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || found.length >= 60) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth));
    if (!isNode(v)) return;
    if (isProduct(v)) {
      const n = whole(v) as Node;
      const id = typeof v['@id'] === 'string' ? v['@id'] : '';
      // A variant that points to its group is the group's, when the group is on the page.
      if (!id || !seen.has(id)) found.push(n);
      if (id) seen.add(id);
      return;
    }
    for (const [k, x] of Object.entries(v)) if (!ASIDE.has(k) && typeof x === 'object') walk(x, depth + 1);
  };
  walk(roots, 0);
  return found;
}

/** The address as products are told apart by it. */
const sameAddress = (a: string | undefined, page: string) => !!a && highlightKey(a) !== null && highlightKey(a) === highlightKey(page);

const addressOf = (n: Node, page: string): (string | undefined)[] => [
  absolute(n.url, page),
  typeof n['@id'] === 'string' && /^(https?:|\/)/.test(n['@id']) ? absolute(n['@id'], page) : undefined,
  ...list(n.offers).filter(isNode).map((o) => absolute(o.url, page)),
];

const matchesPage = (n: Node, page: string) => addressOf(n, page).some((a) => sameAddress(a, page));

function build(n: Node, page: string, reviewsMax = REVIEWS_MAX): Product | null {
  const variants = list(n.hasVariant).filter(isNode);
  // The variant the address is for; else the group, with every variant's offers.
  const here = variants.find((v) => matchesPage(v, page));
  const base = here ?? n;
  const pick = (key: string) => base[key] ?? (here ? n[key] : undefined);
  const name = text(pick('name')) ?? text(n.name);
  if (!name) return null;
  let offers = offersOf(base.offers, page);
  if (!here && variants.length && !offers.some((o) => o.price !== undefined)) {
    offers = variants.flatMap((v) => {
      const label = text(v.name, 160);
      const sku = text(v.sku, 80);
      return offersOf(v.offers, page, { ...(label ? { variant: label } : {}), ...(sku ? { sku } : {}) });
    });
  }
  if (here && !offers.length) offers = offersOf(n.offers, page);
  const gtinFrom = (x: Node) => gtinOf(x.gtin13) ?? gtinOf(x.gtin) ?? gtinOf(x.gtin14) ?? gtinOf(x.gtin12) ?? gtinOf(x.gtin8) ?? gtinOf(x.isbn);
  // An offer's GTIN is the product's when all its offers agree.
  const offered = [...new Set(list(base.offers).filter(isNode).map(gtinFrom).filter(Boolean))];
  const gtin = gtinFrom(base) ?? (offered.length === 1 ? offered[0] : undefined);
  const product: Product = { name, reviews: reviewsOf(base.review ?? base.reviews ?? n.review, reviewsMax), offers: offers.slice(0, OFFERS_MAX) };
  const brand = text(pick('brand') ?? pick('manufacturer'), 120);
  const mpn = text(base.mpn, 80);
  const sku = text(base.sku, 80) ?? (offers.length === 1 ? offers[0].sku : undefined);
  const url = absolute(base.url, page) ?? absolute(n.url, page);
  const image = absolute(pick('image'), page);
  const rating = ratingOf(base.aggregateRating ?? n.aggregateRating);
  if (brand) product.brand = brand;
  if (gtin) product.gtin = gtin;
  if (mpn) product.mpn = mpn;
  if (sku) product.sku = sku;
  if (url) product.url = url;
  if (image) product.image = image;
  if (rating) product.rating = rating;
  return product;
}

/** The product a page is about, from what it publishes; null when it publishes none, or lists many. `reviews`: how many of its listed reviews to read (20; the shopping check counts more). */
export function readProduct(data: ProductData, pageUrl: string, { reviews }: { reviews?: number } = {}): Product | null {
  const linked = productsIn(data.jsonld.map(parseBlock));
  const marked = productsIn(data.items.map((i) => fromItem(i)));
  // One product in the JSON-LD is the page's, whatever cards of other things the markup holds; the markup still fills gaps.
  const names = new Set(linked.map((n) => text(n.name)));
  let found = names.size === 1 ? [...linked, ...marked.filter((n) => names.has(text(n.name)))] : [...linked, ...marked];
  if (!found.length) return null;
  const priced = (n: Node) => (build(n, pageUrl)?.offers.some((o) => o.price !== undefined) ? 1 : 0);
  const here = found.filter((n) => matchesPage(n, pageUrl) || list(n.hasVariant).filter(isNode).some((v) => matchesPage(v, pageUrl)));
  if (here.length) found = here;
  // A page of many things, none of them at its own address: a listing, not a product's page.
  else if (new Set(found.map((n) => text(n.name))).size > 3) return null;
  const best = [...found].sort((a, b) => priced(b) - priced(a) || Number(b.hasVariant !== undefined) - Number(a.hasVariant !== undefined))[0];
  const product = build(best, pageUrl, reviews);
  if (!product) return null;
  // The same product said twice (microdata beside JSON-LD, an offer apart): what one lacks the other may have.
  for (const other of found) {
    if (other === best) continue;
    const o = build(other, pageUrl, reviews);
    if (!o || (o.name !== product.name && !(product.gtin && o.gtin === product.gtin))) continue;
    if (!product.offers.some((x) => x.price !== undefined)) product.offers = o.offers;
    product.brand ??= o.brand;
    product.gtin ??= o.gtin;
    product.sku ??= o.sku;
    product.mpn ??= o.mpn;
    product.image ??= o.image;
    product.rating ??= o.rating;
    if (!product.reviews.length) product.reviews = o.reviews;
  }
  return product;
}

/** What a product is known by: its GTIN (the same at every shop), else the shop's number for it, else its address. */
export function productKey(p: Pick<Product, 'gtin' | 'sku'>, pageUrl: string): string | null {
  if (p.gtin) return `gtin:${p.gtin.padStart(14, '0')}`;
  const address = highlightKey(pageUrl);
  if (!address) return null;
  if (p.sku) return `${new URL(pageUrl).host.toLowerCase().replace(/^www\./, '')}|${p.sku}`;
  return address;
}

const sells = (o: ProductOffer) => o.availability === undefined || ['InStock', 'LimitedAvailability', 'OnlineOnly', 'InStoreOnly'].includes(o.availability);

/** The offer a page is about: the one at its address, else the cheapest that can be had and is new. */
export function mainOffer(p: Product, pageUrl: string): ProductOffer | undefined {
  const priced = p.offers.filter((o) => o.price !== undefined);
  const from = priced.length ? priced : p.offers;
  const here = from.filter((o) => sameAddress(o.url, pageUrl));
  const pool = here.length ? here : from;
  const rank = (o: ProductOffer) => (sells(o) ? 0 : 2) + (o.condition && o.condition !== 'New' ? 1 : 0);
  return [...pool].sort((a, b) => rank(a) - rank(b) || (a.price ?? Infinity) - (b.price ?? Infinity))[0];
}

/** The different prices a page offers (its variants, its sellers): more than one, and a watch asks which. */
export function priceChoices(p: Product): ProductOffer[] {
  const seen = new Set<string>();
  return p.offers.filter((o) => {
    if (o.price === undefined) return false;
    const k = `${o.price}|${o.currency ?? ''}|${o.variant ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
