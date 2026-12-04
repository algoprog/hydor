// The review signals, counted on this computer, no model: the spread of stars and the dates of the reviews listed in the
// page's data, phrases for reviews that say they were free, rewarded or not verified in the review text the tab shows, and
// the ratings other shops and reviewers give. Each is a count; what it may mean is worded in shared/shop-words.ts.
import { outOfFive, parseBlock, type ProductReview } from '../../../shared/product.ts';
import { BURST, ENOUGH, type BurstSignal, type IncentiveSignal, type SpreadSignal, type StarsSignal } from '../../../shared/shop-check.ts';

/** How many reviews of a page's data are counted. */
export const REVIEWS_COUNTED = 500;

export function spreadOf(reviews: ProductReview[]): SpreadSignal {
  const stars: SpreadSignal['stars'] = [0, 0, 0, 0, 0];
  let listed = 0;
  for (const r of reviews) {
    if (r.rating === undefined) continue;
    listed++;
    stars[Math.min(5, Math.max(1, Math.round(r.rating))) - 1]++;
  }
  return { listed, stars };
}

const DAY = 86_400_000;
const dayOf = (s: string | undefined) => {
  const t = s ? Date.parse(/^\d{4}-\d\d-\d\d/.exec(s)?.[0] ?? s) : NaN;
  return Number.isFinite(t) && t > Date.UTC(1995, 0, 1) && t < Date.now() + 2 * DAY ? Math.floor(t / DAY) : null;
};
const written = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** The fullest few days of the dated reviews, named when they hold far more than their share. */
export function burstOf(reviews: ProductReview[]): BurstSignal {
  const days = reviews.map((r) => dayOf(r.date)).filter((d): d is number => d !== null).sort((a, b) => a - b);
  const dated = days.length;
  const span = dated ? days[dated - 1] - days[0] + 1 : 0;
  const out: BurstSignal = { dated, span };
  if (dated < ENOUGH.listed || span < BURST.span) return out;
  let best = { count: 0, from: 0, to: 0 };
  for (let i = 0, j = 0; i < dated; i++) {
    while (j < dated && days[j] - days[i] < BURST.days) j++;
    if (j - i > best.count) best = { count: j - i, from: days[i], to: days[j - 1] };
  }
  if (best.count >= Math.max(BURST.least, Math.ceil(dated * BURST.share))) out.burst = { count: best.count, from: written(best.from), to: written(best.to) };
  return out;
}

/** How reviews say they were given something, or were not verified, by language. */
export const INCENTIVE_PHRASES: Record<string, RegExp[]> = {
  en: [
    /\b(?:received|got|was (?:sent|given|provided))\b[^.!?]{0,60}\b(?:for free|free of charge|complimentary|as a (?:free )?sample)\b/iu,
    /\bin (?:exchange|return) for (?:an? |my )?(?:honest |unbiased )?(?:review|opinion|feedback)\b/iu,
    /\bincentivi[sz]ed\b/iu,
    /\b(?:collected|submitted|written) as part of (?:a |an )?(?:promotion|campaign|sweepstakes|contest)\b/iu,
    /\bvine (?:customer )?review of free product\b/iu,
    /\bfree (?:product|sample) (?:in exchange|for (?:review|testing|my))\b/iu,
    /\b(?:unverified|not verified) (?:purchase|buyer|review(?:er)?)\b/iu,
    /#(?:gifted|sponsored|ad)\b/iu,
  ],
  de: [/(?:kostenlos|gratis|unentgeltlich)[^.!?]{0,40}(?:zur Verfügung gestellt|erhalten|bekommen|testen)/iu, /zur Verfügung gestellt[^.!?]{0,40}(?:kostenlos|gratis)/iu, /im Rahmen (?:eines|einer) (?:Produkttests?|Testaktion|Aktion|Gewinnspiels)/iu, /nicht verifizierte[rns]? (?:Kauf|Bewertung)/iu],
  fr: [/(?:reçu|obtenu)[^.!?]{0,40}(?:gratuitement|offert)/iu, /produit (?:offert|gratuit) (?:pour|en échange)/iu, /en échange (?:d['’]un|de mon) (?:avis|commentaire|témoignage)/iu, /dans le cadre d['’]un (?:test produit|jeu[- ]concours|programme de test)/iu, /(?:achat|avis) non vérifié/iu],
  es: [/(?:recibí|me (?:enviaron|regalaron))[^.!?]{0,40}(?:gratis|gratuit)/iu, /a cambio de (?:una|mi) (?:opinión|reseña|valoración)/iu, /(?:compra|opinión|reseña) no verificada/iu],
  pt: [/(?:recebi|ganhei)[^.!?]{0,40}(?:grátis|de graça|gratuitamente)/iu, /em troca (?:de|da) (?:uma |minha )?(?:avaliação|opinião|resenha)/iu, /compra não verificada/iu],
  it: [/(?:ricevuto|ottenuto)[^.!?]{0,40}(?:gratis|gratuitamente|in omaggio)/iu, /in cambio di (?:una )?recensione/iu, /acquisto non verificato/iu],
  nl: [/gratis (?:ontvangen|gekregen)/iu, /in ruil voor (?:een )?(?:review|beoordeling)/iu, /niet[- ]geverifieerde/iu],
  el: [/(?:έλαβα|μου (?:έστειλαν|χάρισαν))[^.!;]{0,40}δωρεάν/iu, /δωρεάν δείγμα/iu, /με αντάλλαγμα (?:μια )?(?:κριτική|αξιολόγηση)/iu, /μη επαληθευμένη/iu],
  ja: [/無料(?:で|にて)(?:提供|いただ|もら|頂)/u, /モニター(?:として|で当選|キャンペーン)/u, /サンプリング(?:で|企画)/u],
  zh: [/免费(?:试用|领取|赠送|获得)/u, /好评返(?:现|利|款)/u, /未验证购买/u],
};

/** Reviews saying they were given something, among those shown, in the page's language and English. Nothing for a language without phrases. */
export function incentivesOf(lang: string, reviews: string[]): IncentiveSignal {
  const code = lang.toLowerCase().split(/[-_]/)[0] || 'en';
  const own = INCENTIVE_PHRASES[code];
  const shown = reviews.length;
  if (!own) return { shown };
  const all = code === 'en' ? own : [...own, ...INCENTIVE_PHRASES.en];
  return { shown, said: reviews.filter((r) => all.some((p) => p.test(r))).length };
}

/**
 * Run in the product's tab: the reviews it shows, as text. A page marks them in many ways, so the largest set of alike
 * visible elements whose class, id or marks speak of reviews is taken. It reads the page and changes nothing.
 */
export const REVIEWS_SCRIPT = `(() => {
  const marks = ['[itemprop~="review"]', '[data-hook="review"]', '[class*="review" i]', '[data-testid*="review" i]', '[class*="comment" i]', '[class*="opinion" i]', '[class*="avis" i]', '[class*="bewertung" i]', '[class*="rezension" i]', '[class*="resena" i]', '[class*="valoracion" i]', '[class*="recension" i]'];
  const groups = new Map();
  let seen = 0;
  for (const el of document.querySelectorAll(marks.join(','))) {
    if (++seen > 4000) break;
    if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
    const text = (el.innerText || '').trim();
    if (text.length < 30 || text.length > 5000) continue;
    const kind = el.tagName + '|' + [...el.classList].filter((c) => !/\\d{3,}|active|selected|odd|even|first|last/i.test(c)).sort().join('.') + '|' + (el.getAttribute('data-hook') || el.getAttribute('itemprop') || el.getAttribute('data-testid') || '').replace(/\\d+/g, '');
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push({ el, text });
  }
  let best = [], size = 0;
  for (const g of groups.values()) {
    const own = g.length > 600 ? g.slice(0, 600) : g;
    const outer = own.filter((a) => !own.some((b) => b !== a && b.el.contains(a.el)));
    const total = outer.reduce((n, x) => n + x.text.length, 0);
    if (outer.length > best.length || (outer.length === best.length && total > size)) { best = outer; size = total; }
  }
  return { lang: document.documentElement.lang || '', reviews: best.slice(0, 300).map((x) => x.text.slice(0, 3000)) };
})()`;

/** What REVIEWS_SCRIPT answered, counted. */
export function shownReviews(answer: unknown): IncentiveSignal {
  const a = (answer ?? {}) as { lang?: unknown; reviews?: unknown };
  const reviews = (Array.isArray(a.reviews) ? a.reviews : []).filter((r): r is string => typeof r === 'string').slice(0, 300);
  return incentivesOf(typeof a.lang === 'string' ? a.lang : '', reviews);
}

/** The ratings a page's data gives as a review of the thing (a tester's score), out of 5. */
export function reviewScores(jsonld: string[]): number[] {
  const out: number[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 8 || out.length >= 20) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    if (!v || typeof v !== 'object') return;
    const n = v as Record<string, unknown>;
    const types = [n['@type']].flat().map(String);
    // A tester's own review of the page, not the owners' reviews a shop lists under its product.
    if (types.some((t) => /(?:^|\/)(?:Critic)?Review$|ReviewArticle$/.test(t))) {
      const score = outOfFive(n.reviewRating);
      if (score !== undefined) out.push(score);
      return;
    }
    for (const [k, x] of Object.entries(n)) if (k !== 'review' && k !== 'reviews' && typeof x === 'object') walk(x, depth + 1);
  };
  for (const b of jsonld) walk(parseBlock(b), 0);
  return out;
}

/** The shop's stars beside those of other shops with enough ratings, and of pages that rate the item and sell nothing. */
export function starsOf(shop: StarsSignal['shop'], shops: { host: string; value: number; count?: number }[], reviewers: StarsSignal['reviewers']): StarsSignal {
  return {
    ...(shop ? { shop } : {}),
    shops: shops.filter((s): s is StarsSignal['shops'][number] => (s.count ?? 0) >= ENOUGH.ratings),
    reviewers,
  };
}
