// Amounts of money as pages write them: "€1.299,00", "$1,299.00", "1 299 kr", "EUR 289". Shared by the watches (server/browser/watch)
// and the product reader (shared/product.ts). Plain parsing: nothing is converted between currencies.

/** Symbols pages put by a price, and the currency each stands for ("$" is read as the dollar of the page: USD). */
const SYMBOLS: [string, string][] = [
  ['R$', 'BRL'],
  ['A$', 'AUD'],
  ['C$', 'CAD'],
  ['CA$', 'CAD'],
  ['US$', 'USD'],
  ['HK$', 'HKD'],
  ['NZ$', 'NZD'],
  ['€', 'EUR'],
  ['$', 'USD'],
  ['£', 'GBP'],
  ['¥', 'JPY'],
  ['₹', 'INR'],
  ['₩', 'KRW'],
  ['₺', 'TRY'],
  ['₽', 'RUB'],
  ['₪', 'ILS'],
  ['zł', 'PLN'],
  ['Kč', 'CZK'],
];

const CODES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'BRL', 'MXN', 'INR', 'KRW', 'TRY', 'RUB', 'ILS', 'ZAR', 'AED'];

const WORDS: Record<string, string> = { euro: 'EUR', euros: 'EUR', dollar: 'USD', dollars: 'USD', pound: 'GBP', pounds: 'GBP' };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const CUR = [...SYMBOLS.map(([s]) => esc(s)), ...CODES, ...Object.keys(WORDS), 'kr'].sort((a, b) => b.length - a.length).join('|');
/** Every mark of a currency, as a part of a pattern (matched without regard to case). */
export const MONEY_MARKS = CUR;
/** A number as written: digits with thousands marks (space, thin space, dot, comma, apostrophe) and perhaps decimals. */
const NUM = String.raw`\d{1,3}(?:[   .,'’]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d)`;

/** The currency a symbol, code or word stands for ('kr' says no which crown: SEK). */
export function currencyOf(mark: string): string | undefined {
  const m = mark.trim();
  if (!m) return undefined;
  const sym = SYMBOLS.find(([s]) => s === m);
  if (sym) return sym[1];
  const up = m.toUpperCase();
  if (CODES.includes(up)) return up;
  if (WORDS[m.toLowerCase()]) return WORDS[m.toLowerCase()];
  if (m.toLowerCase() === 'kr') return 'SEK';
  return undefined;
}

/**
 * The value of a number as written. With both dots and commas the last is the decimal mark; with one kind only, three digits
 * after the last one make it a thousands mark ("1.299", "2,200"), else the decimal mark ("12,5", "0,329"). `comma`: the text is
 * written with decimals after a comma, so "1,799" there is not thousands (a price by the litre).
 */
export function amountOf(text: string, comma?: boolean): number | null {
  const t = text.replace(/[   '’]/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const dot = t.lastIndexOf('.');
  const com = t.lastIndexOf(',');
  let decimal: '.' | ',' | '' = '';
  if (dot >= 0 && com >= 0) decimal = dot > com ? '.' : ',';
  else if (dot >= 0 || com >= 0) {
    const mark = dot >= 0 ? '.' : ',';
    const parts = t.split(mark);
    const tail = parts[parts.length - 1];
    if (parts.length === 2 && (tail.length !== 3 || parts[0] === '0')) decimal = mark;
    else if (parts.length === 2 && comma === true && mark === ',') decimal = ',';
  }
  const whole = decimal ? t.slice(0, t.lastIndexOf(decimal)) : t;
  const frac = decimal ? t.slice(t.lastIndexOf(decimal) + 1) : '';
  const n = Number(whole.replace(/[.,]/g, '') + (frac ? `.${frac}` : ''));
  return Number.isFinite(n) ? n : null;
}

export interface FoundPrice {
  value: number;
  currency: string;
  /** Where it starts in the text. */
  at: number;
  raw: string;
  /** Written as an earlier or a list price ("was €399", "RRP £50"): not what it sells for. */
  old: boolean;
}

const BEFORE_OLD = /(?:\bwas\b|\bwere\b|\bold price\b|\blist price\b|\bregular(?:ly)?\b|\brrp\b|\bmsrp\b|\buvp\b|\bbefore\b|\boriginally\b|\binstead of\b|\bstatt\b|\bprice before\b|\bsave\b|\byou save\b|\bsaving\b)[:\s]*$/i;

const PRICE = new RegExp(String.raw`(?:(?<![\p{L}\p{N}])(${CUR})\s?(${NUM})|(?<![\p{L}\p{N}.,])(${NUM})\s?(${CUR})(?![\p{L}]))`, 'giu');

/** The prices written in a text, in order, each with its currency (a number with none by it is not a price). */
export function findPrices(text: string): FoundPrice[] {
  const out: FoundPrice[] = [];
  for (const m of text.matchAll(PRICE)) {
    const currency = currencyOf(m[1] ?? m[4] ?? '');
    const num = m[2] ?? m[3];
    if (!currency || num === undefined) continue;
    // "1,799 €" is a European price with three decimals; "€2,399" is two thousand, as English writes it in euros too.
    const value = amountOf(num, usesComma(currency) && m[4] !== undefined);
    if (value === null) continue;
    const at = m.index ?? 0;
    out.push({ value, currency, at, raw: m[0].trim(), old: BEFORE_OLD.test(text.slice(Math.max(0, at - 24), at)) });
  }
  return out;
}

/** Whether a currency's own countries usually write decimals with a comma. */
const usesComma = (currency: string): boolean => ['EUR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'BRL', 'TRY', 'RUB'].includes(currency);

/** A price as the app shows it: "€289", "€1,299.50", "SEK 1,299". */
export function formatMoney(value: number, currency?: string): string {
  const whole = Math.abs(value - Math.round(value)) < 0.005;
  if (!currency) return whole ? String(Math.round(value)) : value.toFixed(2);
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(value);
  } catch {
    return `${whole ? Math.round(value) : value.toFixed(2)} ${currency}`;
  }
}
