// Step 4b, save-time consolidation. Every historical `remember` call (OUT/calls-all.jsonl: all top-level sessions since
// 31 October, deduplicated by tool_use id) is replayed in time order against the notes of that moment.
//   --part vectors   Needs no new code: for each call that adds a note (no `replaces`), the notes and findings of the same
//                    place alive then are ranked by cosine to the new text (the model's document vectors, as the tool embeds
//                    it); a call is "caught" when one is at 0.95 or more (the tool says "Already remembered"), "prompted" when
//                    the nearest is from NEAR up to 0.95 (the consolidation of workstream B would save nothing and show up to 3),
//                    else "saved". Prompt rate at each NEAR, and the duplicate catch rate: for the groups of
//                    research/memory-audit/store.md (section 4), the share of later members whose earlier member would
//                    have been among the 3 shown when the later one was made.
//   --part tool      Runs the build's own `remember` tool on each call, on the store as it stood, inside a savepoint that is
//                    rolled back, and records its answer: with the base build "Remembered as", "Already remembered in other
//                    words as", "Updated"; with workstream B's, whatever it says when it asks to merge (classified by the
//                    words "distinct" / "replaces" in an answer that saved nothing). Reads the checkout it was bundled against.
//   node saves.js --part vectors [--near 0.75,0.8,0.85] [--sets all|dev,test]
//   node saves.js --part tool --label V0 [--sets all|dev,test]
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { embed, meaningReady, stopMeaning } from '../../server/memory/embed.ts';
import { memoryTools } from '../../server/memory/tools.ts';
import { BYTES, quantize } from '../../server/memory/vectors.ts';
import { aliveAt, OUT, readJson, readJsonl, REPO, sha, versionAt, writeJson, type NoteRec, type RememberCall } from './common.ts';
import { at, fakeDeps, loadNotes, scratchDb, Store, type FakeSession } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const part = arg('part', 'vectors');
const sets = arg('sets', 'all') as string;
const SAME = 0.95;

interface CallSession {
  label: string;
  key: string;
  project: string;
  cwd: string;
  repo: string;
  set: string | null;
  remembers: RememberCall[];
}
const sessions = readJsonl<CallSession>(path.join(OUT, 'calls-all.jsonl')).filter((s) => sets === 'all' || sets.split(',').includes(s.set ?? ''));
const calls = sessions.flatMap((s) => s.remembers.map((r) => ({ s, r }))).sort((a, b) => a.r.ts - b.r.ts);
const notes = loadNotes();
const placeOf = (s: CallSession, r: RememberCall) => {
  const scope = ['global', 'repo', 'session'].includes(String(r.input.scope)) ? String(r.input.scope) : 'global';
  return { scope, scopeKey: scope === 'repo' ? s.repo : scope === 'session' ? s.key : '' };
};

// Vectors of the calls' texts (kept, so this runs again without the model).
const vf = path.join(OUT, 'vec-calls.json');
const vec: Record<string, string> = fs.existsSync(vf) ? JSON.parse(fs.readFileSync(vf, 'utf8')) : {};
const docs: Record<string, string> = JSON.parse(fs.readFileSync(path.join(OUT, 'vec-docs.json'), 'utf8'));
const f32 = (b64: string) => new Float32Array(Buffer.from(b64, 'base64').buffer.slice(0));
const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
async function ensureVectors(texts: string[]) {
  const todo = [...new Set(texts)].filter((t) => !vec[sha(t)] && !docs[sha(t)]);
  if (!todo.length) return;
  const mem = new Database(':memory:');
  mem.exec('create table kv (k text primary key, v text not null)');
  console.log(`embedding ${todo.length} texts`);
  for (let i = 0; i < todo.length; i += 64) {
    const p = todo.slice(i, i + 64);
    const v = await embed(mem as any, p.map((t) => t.trim().slice(0, 2000)), 'document', { wait: true, timeoutMs: 300_000 });
    if (!v) throw new Error('the model did not answer (HYDOR_EMBED_PYTHON?)');
    p.forEach((t, j) => (vec[sha(t)] = Buffer.from(v[j].buffer, v[j].byteOffset, v[j].byteLength).toString('base64')));
  }
  fs.writeFileSync(vf, JSON.stringify(vec));
}
const vectorOf = (t: string) => f32(vec[sha(t)] ?? docs[sha(t)]);

if (part === 'vectors') {
  const adds = calls.filter(({ r }) => r.input.replaces == null && typeof r.input.text === 'string' && String(r.input.text).trim().length >= 3 && !r.error);
  await ensureVectors(adds.map(({ r }) => String(r.input.text)));
  const nears = (arg('near', '0.75,0.8,0.85') as string).split(',').map(Number);
  const vecs = new Map<string, Float32Array>();
  const noteVec = (n: NoteRec, ts: number) => {
    const k = `${n.id}:${versionAt(n, ts)}`;
    if (!vecs.has(k)) vecs.set(k, f32(docs[sha(n.versions[versionAt(n, ts)].text)]));
    return vecs.get(k)!;
  };
  /** The nearest alive notes and findings of a place to a text at a time. */
  const nearest = (text: string, place: { scope: string; scopeKey: string }, ts: number, k = 3) => {
    const v = vectorOf(text);
    return notes
      .filter((n) => (n.kind === 'note' || n.kind === 'finding') && n.scope === place.scope && n.scopeKey === place.scopeKey && aliveAt(n, ts - 1) && (n.expires == null || n.expires > ts) && docs[sha(n.versions[versionAt(n, ts)].text)])
      .map((n) => ({ id: n.id, sim: dot(v, noteVec(n, ts)) }))
      .sort((a, b) => b.sim - a.sim)
      .slice(0, k);
  };
  const res: Record<string, any> = { calls: calls.length, adds: adds.length, byNear: {} };
  const rows: { id: string; ts: number; top: { id: number; sim: number }[] }[] = [];
  let exact = 0;
  for (const { s, r } of adds) {
    const place = placeOf(s, r);
    const text = String(r.input.text).trim();
    const top = nearest(text, place, r.ts);
    const same = notes.some((n) => n.scope === place.scope && n.scopeKey === place.scopeKey && n.deleted == null && n.versions[versionAt(n, r.ts)].text.trim() === text && aliveAt(n, r.ts - 1));
    if (same) exact++;
    rows.push({ id: r.id, ts: r.ts, top });
  }
  const open = rows.filter((x) => !(x.top[0]?.sim >= SAME));
  res.alreadyAtSame = rows.length - open.length;
  res.exactText = exact;
  for (const near of nears) {
    const prompted = open.filter((x) => x.top.some((t) => t.sim >= near && t.sim < SAME)).length;
    res.byNear[near] = { prompted, ofAdds: open.length, rate: open.length ? prompted / open.length : null };
  }
  // Duplicate groups of the store audit.
  const md = fs.readFileSync(path.join(REPO, 'research/memory-audit/store.md'), 'utf8');
  const sec = md.slice(md.indexOf('## 4.'), md.indexOf('## 5.'));
  const groups = [...sec.slice(0, sec.indexOf('Cross-group')).matchAll(/\{([\d,]+)\}/g)].map((m) => m[1].split(',').map(Number));
  const byId = new Map(notes.map((n) => [n.id, n]));
  const catchBy: Record<string, { later: number; shown: number; viaRemember: number; shownViaRemember: number }> = {};
  for (const near of nears) catchBy[near] = { later: 0, shown: 0, viaRemember: 0, shownViaRemember: 0 };
  for (const g of groups) {
    const ms = g.map((id) => byId.get(id)).filter((n): n is NoteRec => !!n).sort((a, b) => a.created - b.created);
    for (let j = 1; j < ms.length; j++) {
      const later = ms[j];
      const text = later.versions[0].text;
      if (!docs[sha(text)]) continue;
      const v = f32(docs[sha(text)]);
      const earlier = new Set(ms.slice(0, j).map((n) => n.id));
      const top = notes
        .filter((n) => (n.kind === 'note' || n.kind === 'finding') && n.scope === later.scope && n.scopeKey === later.scopeKey && n.id !== later.id && aliveAt(n, later.created - 1) && docs[sha(n.versions[versionAt(n, later.created - 1)].text)])
        .map((n) => ({ id: n.id, sim: dot(v, f32(docs[sha(n.versions[versionAt(n, later.created - 1)].text)])) }))
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 3);
      for (const near of nears) {
        const c = catchBy[near];
        const hit = top.some((t) => t.sim >= near && earlier.has(t.id));
        c.later++;
        if (hit) c.shown++;
        if (later.source === 'agent') {
          c.viaRemember++;
          if (hit) c.shownViaRemember++;
        }
      }
    }
  }
  res.duplicateGroups = groups.length;
  res.duplicateCatch = Object.fromEntries(Object.entries(catchBy).map(([k, c]) => [k, { ...c, rate: c.later ? c.shown / c.later : null, rateViaRemember: c.viaRemember ? c.shownViaRemember / c.viaRemember : null }]));
  writeJson(path.join(OUT, 'report', 'saves-vectors.json'), res);
  console.log(JSON.stringify(res, null, 1));
  stopMeaning();
  process.exit(0);
}

// ---- the build's own tool ------------------------------------------------------------------------------------------
const label = arg('label');
if (!label) throw new Error('--label NAME is needed for --part tool');
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
const db = scratchDb(path.join(dir, 'saves.db'));
const store = new Store(db, notes);
const fake = new Map<string, FakeSession>();
const d = fakeDeps(db, fake);
if (!(await embed(db as any, ['warm up'], 'query', { wait: true, timeoutMs: 300_000 }))) throw new Error('search by meaning is not up (HYDOR_EMBED_PYTHON)');
const out: unknown[] = [];
let n = 0;
for (const { s, r } of calls) {
  store.advance(r.ts);
  fake.set(s.key, fake.get(s.key) ?? { key: s.key, cwd: s.cwd, title: '', items: [] });
  const ctx: any = { runId: `run-${s.label}`, key: s.key, agent: 'claude', cwd: s.cwd, deps: d };
  const tool = memoryTools(ctx).find((t) => t.name === 'remember');
  let answer = '';
  let error = false;
  db.exec('savepoint replay');
  try {
    const res = await at(r.ts, () => tool!.run({ ...r.input }, ctx));
    answer = typeof res === 'string' ? res : res.text;
  } catch (e) {
    answer = (e as Error).message;
    error = true;
  } finally {
    db.exec('rollback to replay');
    db.exec('release replay');
  }
  const kind = error ? 'error' : /^Remembered as #/.test(answer) ? 'saved' : /^Updated #/.test(answer) ? 'updated' : /^Already remembered|^Already kept/.test(answer) ? 'already' : /^Not saved|distinct: true/i.test(answer) ? 'prompted' : 'other';
  out.push({ id: r.id, label: s.label, ts: r.ts, replaces: r.input.replaces ?? null, kind, shown: [...answer.matchAll(/#(\d+)/g)].map((m) => Number(m[1])), answer: answer.slice(0, 1200), historical: r.result.slice(0, 200) });
  if (++n % 100 === 0) console.log(`${n}/${calls.length}`);
}
fs.writeFileSync(path.join(dir, 'saves.jsonl'), out.map((x) => JSON.stringify(x)).join('\n') + '\n');
const count: Record<string, number> = {};
for (const x of out as { kind: string }[]) count[x.kind] = (count[x.kind] ?? 0) + 1;
console.log(JSON.stringify({ label, calls: calls.length, byKind: count }));
stopMeaning();
db.close();
fs.rmSync(path.join(dir, 'saves.db'), { force: true });
process.exit(0);
