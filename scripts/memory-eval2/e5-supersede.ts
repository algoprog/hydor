// E5, supersession and preservation, on the integration build. Runs the tidy-up's supersede step (supersede.ts) and the tidy
// merge step (tidy.ts, the other rewrite that preserve.ts checks) on a scratch copy of the base database, with the app's own
// one-shot helper (counted), and records for the report (e5-report.ts):
//   OUT/runs/<label>/pairs.jsonl     every pair the helper was asked about: both notes as they were, dates, bases, shared names,
//                                    the label and its reason, the rewrite for a conditional, and what the step then did
//   OUT/runs/<label>/rewrites.jsonl  every rewrite the helper wrote (supersede conditional, tidy merge): the notes it rewrote, the
//                                    text, and whether the preservation check applied it, kept it back (with what it said was
//                                    missing) or something else stopped it
//   node e5-supersede.js --label E5 [--rounds 4] [--merge-rounds 2]
// A round of the supersede step is one tidy-up's worth (trustTuning.supersedePairs pairs, asked ten at a time); rounds go on
// while there are pairs, as the tidy-ups of the following days would. The merge step looks at the 200 most recently changed
// notes of the store a round, as a tidy-up does. Nothing here touches the live database: the copy is made from base.db.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { backfill, stopMeaning } from '../../server/memory/embed.ts';
import { helperAsk, applyTidy, nearGroups, TIDY_SYSTEM } from '../../server/memory/tidy.ts';
import { supersedePairs, supersedeStep, SUPERSEDE_SYSTEM, type Pair } from '../../server/memory/supersede.ts';
import { batches, day } from '../../server/memory/tidy-parts.ts';
import { entries, getEntry, memorySchema } from '../../server/memory/store.ts';
import type { KeptRewrite, MemoryEntry } from '../../shared/memory.ts';
import { assertCopy, DB_BASE, OUT, writeJson } from './common.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const ROUNDS = Number(arg('rounds', '4'));
const MERGE_ROUNDS = Number(arg('merge-rounds', '2'));
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
assertCopy(DB_BASE);
const file = path.join(dir, 'store.db');
fs.copyFileSync(DB_BASE, file);
const db = new Database(file) as any;
db.pragma('journal_mode = MEMORY');
memorySchema(db);
try {
  await backfill(db);
} catch (e) {
  console.warn(`vectors: ${(e as Error).message}`);
}

// ---- the helper, counted ----------------------------------------------------------------------------------------------

interface Call {
  system: string;
  prompt: string;
  raw: any;
  ms: number;
  ok: boolean;
}
const log: Call[] = [];
const inner = helperAsk(db);
const ask = async (q: any) => {
  const rec: Call = { system: q.system, prompt: String(q.prompt ?? ''), raw: null, ms: 0, ok: false };
  log.push(rec);
  const t0 = Date.now();
  try {
    rec.raw = await inner(q);
    rec.ok = true;
    return rec.raw;
  } finally {
    rec.ms = Date.now() - t0;
  }
};

const now = Date.now();
const basisWord = (e: MemoryEntry) => (e.basis === 'user' ? 'the user said so' : e.basis === 'checked' ? 'checked' : e.basis === 'inferred' ? 'unchecked' : 'not recorded');
const snap = (e: MemoryEntry) => ({ id: e.id, scope: e.scope, scopeKey: e.scopeKey, text: e.text, created: e.createdAt, changed: e.updatedAt, basis: basisWord(e), uses: e.uses });

const pairsOut: any[] = [];
const rewrites: any[] = [];

// ---- 1. the supersede step, in rounds ---------------------------------------------------------------------------------

const totalPairs = supersedePairs(db, now, 100_000).length;
let heldTotal = 0;
for (let round = 1; round <= ROUNDS; round++) {
  const planned: Pair[] = supersedePairs(db, now);
  if (!planned.length) break;
  const startCalls = log.length;
  const before = new Map(planned.flatMap((p) => [p.older, p.newer]).map((e) => [e.id, e.text]));
  const r = await supersedeStep(db, ask as any, now);
  heldTotal += r.held;
  // The answers, per pair, in the order the step asked: ten a prompt.
  const said = new Map<number, any>();
  let k = 0;
  for (const c of log.slice(startCalls).filter((c) => c.system === SUPERSEDE_SYSTEM)) {
    const n = (c.prompt.match(/^Pair \d+ /gm) ?? []).length;
    const list: any[] = Array.isArray(c.raw?.pairs) ? c.raw.pairs : [];
    for (let i = 0; i < n; i++) said.set(k + i, list.find((s) => Number(s?.pair) === i + 1));
    k += n;
  }
  const keptNow = new Map(r.kept.map((x) => [x.entry, x]));
  planned.forEach((p, i) => {
    const s = said.get(i);
    const older = getEntry(db, p.older.id);
    const newer = getEntry(db, p.newer.id);
    const label_ = s && ['duplicate', 'supersedes', 'conditional', 'distinct'].includes(String(s.label)) ? String(s.label) : null;
    let outcome = 'not answered';
    if (label_ === 'distinct') outcome = 'both stand';
    else if (label_ === 'duplicate') outcome = older?.status !== 'active' || newer?.status !== 'active' ? 'one archived' : 'unchanged';
    else if (label_ === 'supersedes') outcome = older?.status !== 'active' ? 'older archived' : 'unchanged (held: the older is known better)';
    else if (label_ === 'conditional') outcome = keptNow.has(p.older.id) ? 'rewrite kept back by the check' : older && older.text !== p.older.text ? 'older rewritten' : 'unchanged';
    pairsOut.push({
      round,
      older: snap(p.older),
      newer: snap(p.newer),
      keys: p.keys,
      label: label_,
      why: typeof s?.why === 'string' ? s.why.slice(0, 160) : '',
      rewrite: label_ === 'conditional' && typeof s?.text === 'string' ? s.text : undefined,
      outcome,
    });
    if (label_ === 'conditional' && typeof s?.text === 'string')
      rewrites.push({ step: 'supersede', entry: p.older.id, sources: [before.get(p.older.id)], rewrite: s.text, status: keptNow.has(p.older.id) ? 'kept' : older && older.text !== p.older.text ? 'applied' : 'stopped', missing: keptNow.get(p.older.id)?.missing ?? [] });
  });
  console.log(`supersede round ${round}: ${planned.length} pairs, ${r.changes.length} changes, ${r.held} held, ${r.kept.length} rewrites kept back`);
  if (!r.pairs) break;
}

// ---- 2. the tidy merge step ------------------------------------------------------------------------------------------

/** A note as the tidy-up shows it to the helper (tidy.ts `shown`, copied: the evaluation builds the same prompt). */
const tidyShown = (e: MemoryEntry) => {
  const when = `added ${day(e.createdAt)}${e.updatedAt !== e.createdAt ? `, changed ${day(e.updatedAt)}` : ''}${e.uses ? `, needed ${e.uses} times` : ''}${e.basis === 'inferred' ? ', unchecked' : ''}${e.expiresAt ? `, true until ${day(e.expiresAt)}` : ''}`;
  return `[${e.id}] (${when}) ${e.text.replace(/<(\/?)(notes)\b/gi, '‹$1$2')}`;
};
const placeName = (e: MemoryEntry) => (e.scope === 'global' ? 'about the user' : `about the project in ${e.scopeKey}`);
const mergeStats = { rounds: 0, groups: 0, asks: 0, merges: 0 };
const recent = db.prepare("select id from memory_entries where status = 'active' and kind = 'note' and scope != 'session' and (expires_at is null or expires_at > ?) order by updated_at desc limit 200 offset ?");
for (let round = 0; round < MERGE_ROUNDS; round++) {
  const changed = (recent.all(now, round * 200) as { id: number }[]).map((r) => getEntry(db, r.id)!).filter(Boolean);
  if (!changed.length) break;
  const groups = nearGroups(db, changed, now);
  mergeStats.rounds++;
  mergeStats.groups += groups.length;
  for (const part of batches(groups, (g) => g.reduce((n, e) => n + e.text.length + 60, 0), 10, 7000)) {
    const prompt = [`Today is ${day(now)}.`, '<notes>', ...part.flatMap((g, i) => [`Group ${i + 1} (${placeName(g[0])}):`, ...g.map(tidyShown), '']), '</notes>', 'Answer with the JSON object only.'].join('\n');
    const raw = await ask({ system: TIDY_SYSTEM, prompt });
    mergeStats.asks++;
    const kept: KeptRewrite[] = [];
    const snaps = new Map(part.flat().map((e) => [e.id, e.text]));
    const changes = applyTidy(db, raw, part, now, kept);
    for (const op of Array.isArray(raw?.ops) ? raw.ops : []) {
      if (op?.op !== 'merge' || typeof op.text !== 'string') continue;
      const ids: number[] = (Array.isArray(op.ids) ? op.ids : []).map(Number).filter((id: number) => snaps.has(id));
      if (ids.length < 2) continue;
      mergeStats.merges++;
      const k = kept.find((x) => ids.includes(x.entry));
      const applied = changes.some((c) => c.action === 'updated' && ids.includes(c.entry) && c.after === op.text.trim());
      rewrites.push({ step: 'tidy', entry: k?.entry ?? ids[0], sources: ids.map((id) => snaps.get(id)), rewrite: op.text, status: k ? 'kept' : applied ? 'applied' : 'stopped', missing: k?.missing ?? [] });
    }
  }
  console.log(`merge round ${round + 1}: ${groups.length} groups, ${mergeStats.merges} merges so far`);
}

// ---- what it cost and found -------------------------------------------------------------------------------------------

const countBy = <T>(xs: T[], f: (x: T) => string) => xs.reduce<Record<string, number>>((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {});
const meta = {
  label,
  when: new Date().toISOString(),
  activeNotes: (entries(db, { kinds: ['note'], limit: 5000 }) as MemoryEntry[]).length,
  pairsAvailable: totalPairs,
  pairsAsked: pairsOut.length,
  labels: countBy(pairsOut, (p) => p.label ?? 'not answered'),
  outcomes: countBy(pairsOut, (p) => `${p.label ?? 'none'}: ${p.outcome}`),
  held: heldTotal,
  rewrites: countBy(rewrites, (r) => `${r.step}: ${r.status}`),
  merge: mergeStats,
  helper: {
    calls: log.length,
    failed: log.filter((c) => !c.ok).length,
    promptChars: log.reduce((n, c) => n + c.prompt.length + c.system.length, 0),
    answerChars: log.reduce((n, c) => n + JSON.stringify(c.raw ?? '').length, 0),
    seconds: Math.round(log.reduce((n, c) => n + c.ms, 0) / 1000),
  },
};
fs.writeFileSync(path.join(dir, 'pairs.jsonl'), pairsOut.map((p) => JSON.stringify(p)).join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'rewrites.jsonl'), rewrites.map((p) => JSON.stringify(p)).join('\n') + '\n');
writeJson(path.join(dir, 'meta.json'), meta);
console.log(JSON.stringify(meta, null, 1));
stopMeaning();
db.close();
fs.rmSync(file, { force: true });
process.exit(0);
