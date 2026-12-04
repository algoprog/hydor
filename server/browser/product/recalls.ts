// The US Consumer Product Safety Commission's list of recalls (saferproducts.gov), asked by the brand's name. Its search
// finds the word inside other words ("Anker" in "Trankerloop"), so a recall is shown only when the brand and the model
// words both stand in it as words of their own.
import type { CheckedProduct, CheckRecall } from '../../../shared/shop-check.ts';
import { cleanUrl } from './clean-url.ts';
import { idKey, modelWords, nameWords } from './match.ts';

export const RECALLS_API = 'https://www.saferproducts.gov/RestWebServices/Recall';
const RECALLS_MAX = 5;

/** The one request: the recalls of products whose name carries the brand. */
export const recallsUrl = (brand: string) => `${RECALLS_API}?format=json&ProductName=${encodeURIComponent(brand)}`;

interface Record_ {
  Title?: unknown;
  Description?: unknown;
  URL?: unknown;
  RecallDate?: unknown;
  Products?: { Name?: unknown; Model?: unknown; Description?: unknown }[];
  Manufacturers?: { Name?: unknown }[];
  Hazards?: { Name?: unknown }[];
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const lower = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The words of a text, a model number kept as one. */
const wordsIn = (s: string) => new Set(lower(s).split(/[^\p{L}\p{N}./-]+/u).flatMap((w) => {
  const c = w.replace(/^[./-]+|[./-]+$/g, '');
  return /\d/.test(c) ? [c.replace(/[./-]/g, '')] : c.split(/[./-]/);
}).filter(Boolean));

export function matchingRecalls(answer: unknown, p: Pick<CheckedProduct, 'name' | 'brand' | 'mpn'>): CheckRecall[] {
  if (!p.brand || !Array.isArray(answer)) return [];
  const brand = [...wordsIn(p.brand)];
  const model = modelWords(p.name, p.brand);
  const rare = nameWords(p.name, p.brand);
  const mpn = idKey(p.mpn);
  const out: CheckRecall[] = [];
  for (const r of answer as Record_[]) {
    const products = (Array.isArray(r?.Products) ? r.Products : []).map((x) => `${str(x.Name)} ${str(x.Model)} ${str(x.Description)}`).join(' ');
    const makers = (Array.isArray(r?.Manufacturers) ? r.Manufacturers : []).map((x) => str(x.Name)).join(' ');
    const words = wordsIn(`${str(r?.Title)} ${products} ${makers} ${str(r?.Description)}`);
    if (!brand.length || !brand.every((w) => words.has(w))) continue;
    const hasMpn = mpn.length >= 4 && /\d/.test(mpn) && words.has(mpn);
    // Model numbers when the name has them; else the name's other telling words, in the title and the products' names.
    const named = wordsIn(`${str(r.Title)} ${products}`);
    if (!hasMpn && !(model.length ? model.every((w) => words.has(w)) : rare.length >= 2 && rare.every((w) => named.has(w)))) continue;
    const url = cleanUrl(str(r.URL));
    const title = str(r.Title).trim();
    if (!url || !title) continue;
    const date = /^\d{4}-\d\d-\d\d/.exec(str(r.RecallDate))?.[0];
    const hazard = str(r.Hazards?.[0]?.Name).trim();
    out.push({ title: title.slice(0, 300), url, ...(date ? { date } : {}), ...(hazard ? { hazard: hazard.slice(0, 500) } : {}) });
  }
  return out.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, RECALLS_MAX);
}
