// Step 1 of choosing the thresholds for You've seen this before: a sample of the pages you visited, and for each the things of
// yours that are close to it, as pairs to label (README.md). It works on a COPY of the app's database (the notes, documents,
// wiki and highlights it matches against, and the history it samples), embeds each page on this computer, and writes pairs.json
// to a folder outside the repository. No network; no model but the embedding model the app itself uses.
//
//   SEEN_EVAL_DB=/path/to/copy.db node dist/dev/pairs.js [--out DIR] [--n 1000] [--max 300] [--pages pages.jsonl]
//
// --pages: your own pages as lines of JSON {"url","title","text"?,"at"?}, when you have the pages' words (a better test of the
// chip than the title alone, which is all the history keeps).
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../../server/db.ts';
import { embed } from '../../server/memory/embed.ts';
import { VECTOR_MODEL } from '../../server/memory/vectors.ts';
import { matchLocal } from '../../server/browser/local-match.ts';
import { neverWhy } from '../../server/browser/reads/never.ts';
import { historyText } from '../../server/browser/meaning.ts';
import { SEEN_SOURCES } from '../../shared/seen.ts';
import { FEW, idOf, LOOSE, MAX_PAIRS, assertOutside, OUT, pairsPath, pickPairs, sampleHistory, type HistoryRow, type Pair, type PairsFile, type PageRow } from './lib.ts';
import type { DB } from '../../server/db.ts';

const siteOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The pages to look at: your own file of pages, or the history, spread over sites and weeks, none that is never remembered. */
export function samplePages(db: DB, n: number, file?: string): PageRow[] {
  if (file) {
    const rows = fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { url: string; title?: string; text?: string; at?: number });
    const picked = sampleHistory(
      rows.map((r) => ({ url: r.url, title: r.title || r.url, at: r.at ?? 0 })),
      n,
      (u) => !!neverWhy(u),
    );
    const byUrl = new Map(rows.map((r) => [r.url, r]));
    return picked.map((h) => {
      const r = byUrl.get(h.url)!;
      const text = [r.title, r.text].filter(Boolean).join('\n').slice(0, 1800);
      return { id: idOf(h.url), url: h.url, title: h.title, site: siteOf(h.url), text, from: r.text ? 'captured' : 'title' };
    });
  }
  const hist = db.prepare('select url, title, at from browser_history order by at desc limit 200000').all() as HistoryRow[];
  return sampleHistory(hist, n, (u) => !!neverWhy(u)).map((h) => ({ id: idOf(h.url), url: h.url, title: h.title, site: siteOf(h.url), text: historyText(h.title, h.url), from: 'title' as const }));
}

export async function buildPairs(db: DB, o: { n: number; max: number; pages?: string; model?: string }): Promise<PairsFile> {
  const pages = samplePages(db, o.n, o.pages);
  const all: Pair[] = [];
  const kept: PageRow[] = [];
  for (const [i, p] of pages.entries()) {
    const v = (await embed(db, [p.text], 'query', { wait: true, timeoutMs: 60_000 }))?.[0];
    if (!v) throw new Error('The embedding model did not answer: set it up in Settings → Memory, or run on a computer where it is.');
    const found = await matchLocal(db, p.text, { sources: [...SEEN_SOURCES], vector: v, unasked: true, alike: true, allNotes: true, page: p.url, limit: 5 });
    let any = false;
    for (const m of found) {
      if (m.cosine === undefined || m.cosine < LOOSE.cosine) continue;
      const small = (m.n ?? 0) < FEW;
      if (!small && (m.stand == null || m.stand < LOOSE.stand)) continue;
      any = true;
      all.push({ id: idOf(`${p.id}|${m.source}|${m.ref}`), page: p.id, source: m.source as Pair['source'], ref: m.ref, title: m.title, place: m.place, passage: m.passage.replace(/\s+/g, ' ').trim().slice(0, 500), cosine: Math.round(m.cosine * 1000) / 1000, stand: m.stand == null ? null : Math.round(m.stand * 100) / 100, n: m.n ?? 0 });
    }
    if (any) kept.push(p);
    if ((i + 1) % 50 === 0) console.log(`${i + 1}/${pages.length} pages, ${all.length} pairs`);
  }
  const { pairs, coverage } = pickPairs(all, o.max);
  const have = new Set(pairs.map((p) => p.page));
  return { version: 1, model: o.model ?? VECTOR_MODEL, pages: kept.filter((p) => have.has(p.id)), pairs, coverage };
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const out = assertOutside(arg('--out') ?? OUT);
  const dbFile = process.env.SEEN_EVAL_DB;
  if (!dbFile) throw new Error('Set SEEN_EVAL_DB to a copy of the app’s database (README.md).');
  assertOutside(path.dirname(path.resolve(dbFile)));
  fs.mkdirSync(out, { recursive: true });
  const db = openDb(dbFile);
  const file = await buildPairs(db, { n: Number(arg('--n') ?? 1000), max: Number(arg('--max') ?? MAX_PAIRS), pages: arg('--pages') });
  fs.writeFileSync(pairsPath(out), JSON.stringify(file));
  console.log(`${file.pairs.length} pairs on ${file.pages.length} pages written to ${pairsPath(out)}`);
  for (const s of SEEN_SOURCES) console.log(`  ${s}: ${file.coverage[s].kept} of ${file.coverage[s].found}${file.coverage[s].truncated ? ' (the strongest; weaker ones left out)' : ''}`);
  db.close();
  process.exit(0);
}
if (process.argv[1] && /pairs\.(ts|js)$/.test(process.argv[1])) void main().catch((e) => (console.error(String(e.message ?? e)), process.exit(1)));
