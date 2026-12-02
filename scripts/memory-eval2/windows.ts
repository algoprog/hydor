// What E3b's reports share: the database copy, the transcripts read through the app's own timeline parser (with where outside
// data came into each), the windows before a `remember` call, and the sentence search for a quote the binding accepts.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { ClaudeParser } from '../../server/history/claude.ts';
import { bindingQuote, isTyped, outsideMessage, outsideStep, quoteSays, typedText, verifyQuote } from '../../server/memory/provenance.ts';
import { isCompaction } from '../../server/memory/given.ts';
import type { TimelineItem } from '../../shared/types.ts';
import { assertCopy, DB_COPY, OUT, readJsonl } from './common.ts';

assertCopy(DB_COPY);
export const db = new Database(DB_COPY, { readonly: true });
export const pathOf = new Map((db.prepare('select key, path from sessions').all() as { key: string; path: string }[]).map((r) => [r.key, r.path]));
export const extraOf = (key: string): Record<string, any> => {
  const r = db.prepare('select extra from app_sessions where key = ?').get(key) as { extra: string } | undefined;
  try {
    return r ? JSON.parse(r.extra) : {};
  } catch {
    return {};
  }
};

export interface Parsed {
  items: TimelineItem[];
  /** Index of each item that is a message the user typed. */
  typed: number[];
  compaction: number[];
  /** Index of each item that brought outside data, and what. */
  outside: { at: number; source: string }[];
  byId: Map<string, number>;
  byTs: number[];
}
const cache = new Map<string, Parsed | null>();
export function parse(key: string, startedByProgram: boolean): Parsed | null {
  const ck = `${key}|${startedByProgram}`;
  if (cache.has(ck)) return cache.get(ck)!;
  const file = pathOf.get(key);
  if (!file || !fs.existsSync(file)) {
    cache.set(ck, null);
    return null;
  }
  const p = new ClaudeParser({ retain: true, collectChunks: false });
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) if (line) p.feed(line);
  const items = p.items as TimelineItem[];
  const firstUser = startedByProgram ? items.find((it) => it.kind === 'user')?.id : undefined;
  const out: Parsed = { items, typed: [], compaction: [], outside: [], byId: new Map(), byTs: items.map((it) => it.ts ?? 0) };
  items.forEach((it, i) => {
    out.byId.set(it.id, i);
    if (it.kind === 'user' && it.id !== firstUser && isTyped(it)) out.typed.push(i);
    if (isCompaction(it)) out.compaction.push(i);
    const s = it.kind === 'tool' ? outsideStep(it.tool) : it.kind === 'user' ? outsideMessage(it.text) : null;
    if (s) out.outside.push({ at: i, source: s.replace(/:.*$/, '').slice(0, 30) });
  });
  cache.set(ck, out);
  return out;
}

export const lastBefore = (xs: number[], k: number) => {
  let r = -1;
  for (const x of xs) {
    if (x >= k) break;
    r = x;
  }
  return r;
};
export const nthLastBefore = (xs: number[], k: number, n: number) => {
  const before = xs.filter((x) => x < k);
  return before.length >= n ? before[before.length - n] : -1;
};

export interface Call {
  label: string;
  key: string;
  project: string;
  set: string | null;
  id: string;
  ts: number;
  input: Record<string, any>;
  error: boolean;
}
export const calls: Call[] = [];
for (const s of readJsonl<any>(path.join(OUT, 'calls-all.jsonl')))
  for (const r of s.remembers as any[]) calls.push({ label: s.label, key: s.key, project: s.project, set: s.set, id: r.id, ts: r.ts, input: r.input, error: !!r.error });

export const sentencesOf = (m: string): string[] => {
  const parts = m.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 16);
  const out = new Set<string>(parts);
  for (let i = 0; i + 1 < parts.length; i++) out.add(`${parts[i]} ${parts[i + 1]}`);
  if (m.trim().length >= 16) out.add(m.trim().slice(0, 500));
  return [...out].map((q) => q.slice(0, 500));
};


export interface QuoteInfo {
  anywhere: boolean;
  inLast3: boolean;
  inLast: boolean;
  binding: boolean;
  messages: number;
}
/** Whether a sentence of what the user typed before a basis-user call (here and in the lead's session) is a quote the binding accepts for its note. */
export function quoteInfo(c: Call, ps: Parsed, k: number): QuoteInfo {
  const ex = extraOf(c.key);
  const mine = ps.typed.filter((i) => i < k).map((i) => typedText((ps.items[i] as any).text));
  let lead: string[] = [];
  if (ex.parent && typeof ex.parent === 'string') {
    const lp = parse(ex.parent, !!extraOf(ex.parent).parent);
    if (lp) lead = lp.typed.filter((i) => (lp.byTs[i] ?? 0) <= c.ts).map((i) => typedText((lp.items[i] as any).text));
  }
  const all = [...lead, ...mine];
  const note = String(c.input.text ?? c.input.content ?? '');
  const accepted = (msgs: string[]) => msgs.some((m) => sentencesOf(m).some((q) => verifyQuote(q, all).ok && quoteSays(q, note).ok));
  const last3 = all.slice(-3);
  const accQuotes = all.flatMap((m) => sentencesOf(m).filter((q) => verifyQuote(q, all).ok && quoteSays(q, note).ok));
  return { anywhere: accepted(all), inLast3: accepted(last3), inLast: accepted(all.slice(-1)), binding: accQuotes.some((q) => bindingQuote(q)), messages: all.length };
}
