// What you type after "Tell me when" read as a plain rule where it is one: a price compared with an amount, in or out of
// stock, a word that appears or goes, or any change. Anything else is a condition in words, which a model reads when the
// part changes. Read on this computer, as you type, so the form can say how it will be read.
import { amountOf, currencyOf, MONEY_MARKS } from './money.ts';
import type { WatchCondition, WatchRule } from './watch.ts';
import { WATCH_WORDS_MAX } from './watch.ts';

// Every mark an amount is written with, as the app writes them too ("R$1,299", "SEK 1,299").
const CUR = `(?:${MONEY_MARKS})`;
const NUMBER = String.raw`\d{1,3}(?:[ .,'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const MONEY = String.raw`(?:(${CUR})\s?)?(${NUMBER})(?:\s?(${CUR}))?`;

/** The words a price comparison may start with ("the price drops below"). */
const SUBJECT = String.raw`(?:(?:the\s+|its\s+)?(price|cost|it|this)\s+)?(?:(?:is|gets|goes|falls|drops|rises|climbs|comes|reaches)\s+)?(?:(?:down|up)\s+)?`;
const OPS: [string, '<' | '<=' | '>' | '>='][] = [
  ['under|below|less than|cheaper than|lower than|<', '<'],
  ['at most|no more than|not more than|up to|maximum(?: of)?|max|≤|<=', '<='],
  ['over|above|more than|higher than|>', '>'],
  ['at least|no less than|≥|>=', '>='],
];

/** Words that may lead a condition and say nothing: "tell me when", "if the item". */
const LEAD = /^(?:(?:please\s+)?(?:tell|notify|alert|ping|message) me\s+)?(?:(?:when|if|once|as soon as|whenever)\s+)?/;

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();

function priceRule(t: string): WatchRule | null {
  for (const [words, op] of OPS) {
    const m = new RegExp(`^${SUBJECT}(?:${words})\\s*${MONEY}$`, 'i').exec(t);
    if (m) return money(op, m[1], m[2], m[3], m[4]);
  }
  // "€300 or less", "300 EUR or more", "price 300 or less"
  const m = new RegExp(`^${SUBJECT}${MONEY}\\s+(or less|or lower|or under|or below|and below|and under|or more|or higher|or above|and above|and over)$`, 'i').exec(t);
  if (m) return money(/less|lower|under|below/.test(m[5]) ? '<=' : '>=', m[1], m[2], m[3], m[4]);
  return null;
}

function money(op: '<' | '<=' | '>' | '>=', subject: string | undefined, before: string | undefined, num: string, after: string | undefined): WatchRule | null {
  const currency = currencyOf(norm(before ?? after ?? '')) ?? undefined;
  // A bare number is a price only when the words say so ("price below 300"); "below 10" alone is anything.
  if (!currency && subject !== 'price' && subject !== 'cost') return null;
  // As you type it: "€2,200" and "2.200 €" are two thousand two hundred.
  const amount = amountOf(num);
  return amount === null ? null : { kind: 'price', op, amount, ...(currency ? { currency } : {}) };
}

/** A mark as currencyOf knows it (what you typed is compared in small letters). */
const norm = (c: string) => (/^[a-z]{3}$/.test(c) ? c.toUpperCase() : /^[a-z]*\$$/.test(c) ? c.toUpperCase() : c === 'kč' ? 'Kč' : c);

const ITEM = String.raw`(?:(?:it|this|that|the (?:item|product|part|thing)|item|product)(?:'s)?\s+)?`;
const BE = String.raw`(?:(?:is|are|becomes|become|comes|come|gets|get|goes|go|returns|return|will be)\s+)?`;

function stockRule(t: string): WatchRule | null {
  const out = new RegExp(`^${ITEM}${BE}(?:out of stock|sold out|unavailable|no longer (?:available|in stock)|not (?:available|in stock)(?: any ?more)?)$`);
  if (out.test(t)) return { kind: 'stock', want: 'out' };
  const back = new RegExp(`^${ITEM}${BE}(?:(?:back )?in stock|(?:back and )?available|back|restocked|re-stocked|no longer (?:sold out|out of stock|unavailable)|not (?:sold out|out of stock)(?: any ?more)?)(?: again)?$`);
  // "back" alone is anything ("when I am back"): only after the item or a verb.
  if (back.test(t) && t !== 'back') return { kind: 'stock', want: 'in' };
  return null;
}

function containsRule(raw: string): WatchRule | null {
  const t = raw.replace(/[“”]/g, '"').replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
  const subject = String.raw`^(?:(?:please\s+)?(?:tell|notify|alert) me\s+)?(?:(?:when|if|once)\s+)?(?:(?:it|this|the (?:page|part|text))\s+)?`;
  const verbs = String.raw`(?:contains?|mentions?|says?|includes?|shows?)`;
  const word = String.raw`(?:"([^"]{1,200})"|'([^']{1,200})'|([\p{L}\p{N}][\p{L}\p{N}_-]*))`;
  const gone = new RegExp(`${subject}(?:no longer|does not|doesn't|not)\\s+${verbs}\\s+(?:the word\\s+)?${word}(?:\\s+any ?more)?$`, 'iu').exec(t);
  if (gone) return { kind: 'contains', text: gone[1] ?? gone[2] ?? gone[3], want: false };
  const has = new RegExp(`${subject}(?:now\\s+)?${verbs}\\s+(?:the word\\s+)?${word}$`, 'iu').exec(t);
  if (has) return { kind: 'contains', text: has[1] ?? has[2] ?? has[3], want: true };
  return null;
}

const ANY = /^(?:(?:there(?:'s| is)? )?any(?:thing)? ?(?:change[sd]?)?|(?:it|this|the (?:page|part))?\s*changes?|something changes|changes?)$/;

/** What you typed, read. */
export function parseCondition(typed: string): WatchCondition {
  const text = String(typed ?? '').replace(/\s+/g, ' ').trim().slice(0, WATCH_WORDS_MAX);
  const t = clean(text).replace(LEAD, '').trim();
  if (!t || ANY.test(t) || ANY.test(clean(text))) return { text, rule: { kind: 'any' } };
  const rule = priceRule(t) ?? stockRule(t) ?? containsRule(text) ?? ({ kind: 'words', text } as WatchRule);
  return { text, rule };
}
