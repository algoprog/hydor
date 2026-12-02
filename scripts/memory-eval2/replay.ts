// Step 2, the retrieval replay. Bundled against one checkout of the app (run-replay.sh) and run on a scratch copy of
// the base database, with the memory code's tuning set from the command line. For every message of the dev and test
// sessions, in time order across sessions, the store is as it stood then (world.ts) and the app's own memory feature is
// called as the app calls it:
//   first message and resumes   memory.spawn(): the start block's notes and the wiki's lines, and the skills that fit
//   every other message         memory.aboutMessage(): what newly bears on it (typed or injected)
// What each delivered goes to OUT/runs/<label>/deliveries.jsonl (one Delivery per message), the settings and timings
// to meta.json. Usage: node replay.js --label V0 [--sets dev,test] [--tuning '{"ctxWeight":1}'] [--only <session labels>]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { kvSet } from '../../server/db.ts';
import { memory } from '../../server/memory/index.ts';
import * as search from '../../server/memory/search.ts';
import { embed, stopMeaning, requestVector } from '../../server/memory/embed.ts';
import { matchSkills } from '../../server/skillpack/match.ts';
import { visibleSkills } from '../../server/skillpack/library.ts';
import { OUT, writeJson, type Delivery, type Item, type Msg, type SessionRec } from './common.ts';
import { parseItems } from './items.ts';
import { at, fakeDeps, loadNotes, loadSessions, scratchDb, Store, type FakeSession } from './world.ts';

const arg = (name: string, d?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const sets = (arg('sets', 'dev,test') as string).split(',');
const tuning = JSON.parse(arg('tuning', '{}') as string) as Record<string, unknown>;
const only = arg('only')?.split(',');
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });

// ---- the tuning ---------------------------------------------------------------------------------------------------
const tun = (search as any).memoryTuning as Record<string, unknown> | undefined;
if (Object.keys(tuning).length) {
  if (!tun) throw new Error('this checkout has no memoryTuning in server/memory/search.ts: it cannot be tuned (the baseline takes no --tuning)');
  for (const k of Object.keys(tuning)) if (!(k in tun)) throw new Error(`unknown tuning key ${k}; this checkout has ${Object.keys(tun).join(', ')}`);
  Object.assign(tun, tuning);
}

const notes = loadNotes();
const byId = new Map(notes.map((n) => [n.id, n]));
let sessions = loadSessions(sets);
if (only) sessions = sessions.filter((s) => only.includes(s.label));
const db = scratchDb(path.join(dir, 'run.db'));
// A replay measures what is delivered. The candidate also looks at what is typed to learn rules from it (capture.ts, with the
// helper): that is E1's, so it is off here, which also keeps a replay from calling the helper.
kvSet(db, 'memory.learn.enabled', '0');
const store = new Store(db, notes, { keys: !!tun?.keys });
const fake = new Map<string, FakeSession>();
const d = fakeDeps(db, fake);

// The model starts once, before the clock is moved.
const warm = await embed(db as any, ['warm up'], 'query', { wait: true, timeoutMs: 300_000 });
if (!warm) throw new Error('search by meaning is not up: set HYDOR_EMBED_PYTHON and download the model (README.md)');

interface Todo {
  s: SessionRec;
  m: Msg;
}
const todo: Todo[] = sessions.flatMap((s) => s.msgs.map((m) => ({ s, m })));
todo.sort((a, b) => a.m.ts - b.m.ts || a.s.label.localeCompare(b.s.label) || a.m.i - b.m.i);
const out: (Delivery & { set: string; label: string; i: number; origin: string; via: string; ts: number; stableChars?: number })[] = [];
const started = Date.now();
let errors = 0;
for (const { s, m } of todo) {
  const sess = fake.get(s.key) ?? fake.set(s.key, { key: s.key, cwd: s.cwd, title: s.title, items: [] }).get(s.key)!;
  store.advance(m.ts);
  const id = `${s.label}:${m.i}`;
  let items: Item[] = [];
  let raw = '';
  let stableChars: number | undefined;
  let error: string | undefined;
  const text = m.raw || m.typed;
  try {
    if (m.via === 'spawn') {
      const resume = m.origin !== 'first';
      // A Hydor subagent (set 'child', extract-children.ts): started with its lead as parent, and the notes the lead had been given
      // before it began are what that session's given list holds (the candidate's package reads them; V0 ignores both).
      if (s.lead) {
        const put = db.prepare('insert or ignore into memory_given (key, ref, at, used) values (?, ?, ?, 0)');
        for (const g of s.leadGiven ?? []) if (g.ts < m.ts && byId.has(g.id)) put.run(s.lead, `n:${g.id}`, g.ts);
      }
      const add = await at(m.ts, () => memory.spawn!({ agent: 'claude', key: s.key, cwd: s.cwd, runId: `run-${s.label}-${m.i}`, resume, extra: s.lead ? { parent: s.lead } : {}, prompt: text } as any, d));
      raw = (add as any)?.notes?.[0] ?? '';
      stableChars = ((add as any)?.instructions?.[0] ?? '').length;
      items = parseItems(raw, byId);
      // Skills fit only a new session's first message (skillpack/index.ts wantsFit).
      if (!resume && text.trim()) {
        try {
          const own = visibleSkills(s.cwd, undefined, (k) => k.file.includes('/.claude/skills/'));
          const found = await at(m.ts, async () => matchSkills(db as any, own, text.trim(), { vector: await requestVector(db as any, text.trim()) }));
          for (const f of found) items.push({ key: `s:${f.skill.name}`, type: 'skill', text: `${f.skill.name}: ${f.skill.description.replace(/\s+/g, ' ').slice(0, 200)}` });
          raw += found.length ? `\nSkills that fit this task, found by its first message:\n${found.map((f) => `- ${f.skill.name}: ${f.skill.description.slice(0, 200)}`).join('\n')}` : '';
        } catch (e) {
          error = `skills: ${(e as Error).message}`;
        }
      }
    } else {
      raw = (await at(m.ts, () => memory.aboutMessage!(text, s.key, d))) ?? '';
      items = parseItems(raw, byId);
    }
  } catch (e) {
    error = (e as Error).stack?.split('\n').slice(0, 3).join(' | ') ?? String(e);
    errors++;
  }
  if (m.typed) sess.items.push({ id: `u${m.i}`, kind: 'user', text: m.typed });
  out.push({ mid: id, set: s.set, label: s.label, i: m.i, origin: m.origin, via: m.via, ts: m.ts, items, chars: raw.length, ...(stableChars != null ? { stableChars } : {}), raw, ...(error ? { error } : {}) });
  if (out.length % 50 === 0) console.log(`${out.length}/${todo.length} (${Math.round((Date.now() - started) / 1000)} s, ${errors} errors)`);
}
fs.writeFileSync(path.join(dir, 'deliveries.jsonl'), out.map((r) => JSON.stringify(r)).join('\n') + '\n');
let commit = '';
try {
  commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.resolve(process.cwd()) }).toString().trim();
} catch {}
writeJson(path.join(dir, 'meta.json'), { label, sets, tuning, tuningDefaults: tun ?? null, commit, messages: out.length, errors, seconds: Math.round((Date.now() - started) / 1000), when: new Date().toISOString() });
console.log(`done: ${out.length} messages, ${errors} errors, ${Math.round((Date.now() - started) / 1000)} s`);
stopMeaning();
db.close();
fs.rmSync(path.join(dir, 'run.db'), { force: true });
fs.rmSync(path.join(dir, 'run.db-journal'), { force: true });
process.exit(0);
