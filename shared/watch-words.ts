// What the app says about watches: how a condition is read, and the sentence a note carries. Written without a model:
// numbers from the numbers, words from the first lines that came and went. The server puts them in your language with the
// app's own dictionaries, as the pages do.
import { formatMoney } from './money.ts';
import type { WatchRule } from './watch.ts';

const money = (r: Extract<WatchRule, { kind: 'price' }>) => formatMoney(r.amount, r.currency);

/** "I will read this as…", under the box you type the condition in. */
export function readingOf(rule: WatchRule): string {
  switch (rule.kind) {
    case 'any':
      return 'I will tell you about any change.';
    case 'price':
      return rule.op === '<' ? `I will read this as: price below ${money(rule)}` : rule.op === '<=' ? `I will read this as: price ${money(rule)} or less` : rule.op === '>' ? `I will read this as: price above ${money(rule)}` : `I will read this as: price ${money(rule)} or more`;
    case 'stock':
      return rule.want === 'in' ? 'I will read this as: back in stock (or available)' : 'I will read this as: out of stock (or sold out)';
    case 'contains':
      return rule.want ? `I will read this as: it contains “${rule.text}”` : `I will read this as: it no longer contains “${rule.text}”`;
    case 'words':
      return 'A model reads each change and decides.';
  }
}

/** The condition in a line, for the list. */
export function conditionLine(rule: WatchRule, text: string): string {
  switch (rule.kind) {
    case 'any':
      return 'Any change';
    case 'price':
      return rule.op === '<' ? `Price below ${money(rule)}` : rule.op === '<=' ? `Price ${money(rule)} or less` : rule.op === '>' ? `Price above ${money(rule)}` : `Price ${money(rule)} or more`;
    case 'stock':
      return rule.want === 'in' ? 'Back in stock' : 'Out of stock';
    case 'contains':
      return rule.want ? `Contains “${rule.text}”` : `No longer contains “${rule.text}”`;
    case 'words':
      return text;
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export interface Told {
  rule: WatchRule;
  /** For prices: what it was and what it is now. */
  price?: { from?: number; to: number; currency?: string };
  /** The price a restock was found at. */
  stockPrice?: { value: number; currency: string };
  /** For "any change" and unjudged changes: the first lines that came and went. */
  added?: string;
  removed?: string;
}

/** The sentence of a note, from what changed. */
export function sentenceOf(t: Told): string {
  switch (t.rule.kind) {
    case 'price': {
      const p = t.price;
      if (!p) return 'The price changed';
      const to = formatMoney(p.to, p.currency);
      return p.from !== undefined && p.from !== p.to ? `Price went from ${formatMoney(p.from, p.currency)} to ${to}` : `Price is now ${to}`;
    }
    case 'stock':
      if (t.rule.want === 'out') return 'Out of stock now';
      return t.stockPrice ? `Back in stock at ${formatMoney(t.stockPrice.value, t.stockPrice.currency)}` : 'Back in stock';
    case 'contains':
      return t.rule.want ? `It now says “${t.rule.text}”` : `“${t.rule.text}” is gone`;
    default:
      return changeLine(t.added, t.removed);
  }
}

/** "Added: … · Removed: …", from the first line that came and the first that went. */
export function changeLine(added?: string, removed?: string): string {
  const a = added && clip(added, 140);
  const r = removed && clip(removed, 140);
  if (a && r) return `Added: ${a} · Removed: ${r}`;
  if (a) return `Added: ${a}`;
  if (r) return `Removed: ${r}`;
  return 'The page changed';
}

/** A change a model did not judge, because today's calls are used up or it did not answer. */
export const unjudgedLine = (line: string, why: 'cap' | 'failed'): string => (why === 'cap' ? `Changed (not judged: today’s model calls are used up). ${line}` : `Changed (not judged: the model did not answer). ${line}`);

/** Under the form: why the watch is checked in the app, or what the server reads differently. */
export const TRIAL_OWN_DIFFERS = 'Checked in this app, because the server reads something else there (a page drawn by scripts, a sign-in, or another country).';
export const TRIAL_OWN_MISSING = 'Checked in this app, because the server does not find that part (a page drawn by scripts, or one behind a sign-in).';
export const TRIAL_OWN_FAILED = 'Checked in this app, because the server cannot load the page.';
export const TRIAL_FETCH_DIFFERS = 'The server reads something else there than you see. It watches what the server reads.';
export const TRIAL_NOWHERE = 'The server could not read that part of the page.';

/** Why the runner paused a watch. */
export const LOST_REASON = 'The part could not be found any more';
export const CHALLENGE_REASON = 'The site asks to check that a person is there. A watch can check it in the app, with your own sign-ins.';
export const APP_WAIT_REASON = 'Waits for the app to be open';
