// Step 3a: pooled, blind judging. Takes the union of the items every named variant delivered at each message, leaves out
// those already judged, and writes the rest as shuffled JSONL tasks with no variant labels: the typed message, the
// thread (title, first typed message, previous typed message, at most 2,000 characters) and the item's text. A judge marks each
// 0, 1 or 2 as the audit did (JUDGE.md in this folder). tid-to-message goes to a map the judges never see.
//   node pool.js --variants V0,V1 [--sets test] [--out tasks] [--shards 4] [--seed 7] [--budget 800] [--sample-file F]
// With --count only prints how many tasks it would make (and of what kind).
// --budget N judges only a random sample of the messages: at most about N tasks, drawn in each message kind (first, later, resume,
// injected) by its own share of the pool, so the sample is proportional by kind. Within a kind the messages are put in a random
// order (seeded) and taken while the tasks still not judged stay within the kind's share (a message nothing was delivered at counts as
// one: it costs no task). The messages go to --sample-file (default OUT/judgments/<out>-sample.json) the first time; a file that exists is
// used as it is, so a later pool (another variant, more marks) never moves the sample. metrics.js --messages <that file> reads the same sample.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, rng, shuffle, textAt, writeJsonl, type Item } from './common.ts';
import { groupOf, indexMessages, JUDG_DIR, judgeKey, loadJudgments, loadRun, tidOf } from './judgments.ts';
import { loadNotes, loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const variants = (arg('variants') ?? 'V0').split(',');
const sets = (arg('sets', 'test') as string).split(',');
const outName = arg('out', 'tasks') as string;
const shards = Number(arg('shards', '1'));
const seed = Number(arg('seed', '7'));
const countOnly = process.argv.includes('--count');
const budget = Number(arg('budget', '0'));
const sampleFile = arg('sample-file', path.join(JUDG_DIR, `${outName}-sample.json`)) as string;

const sessions = loadSessions(sets);
const idx = indexMessages(sessions);
const judged = loadJudgments();
const noteById = new Map(loadNotes().map((n) => [n.id, n]));
const judgeText = (it: Item, ts: number) => {
  const n = it.type === 'pointer' ? noteById.get(it.id!) : undefined;
  return n ? textAt(n, ts) : it.text;
};
const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

interface Task {
  tid: string;
  origin: string;
  message: string;
  thread: { title: string; first: string; previous: string };
  item: { type: string; text: string };
}
const tasks = new Map<string, Task>();
const map: { tid: string; mid: string; key: string; set: string; variants: string[]; /** variants that delivered it only as a pointer are not told apart here: this says some variant did (never shown to a judge) */ pointerIn?: string[] }[] = [];
const mapOf = new Map<string, (typeof map)[number]>();
for (const v of variants) {
  for (const r of loadRun(v)) {
    if (!sets.includes(r.set)) continue;
    const at = idx.get(r.mid);
    if (!at) continue;
    for (const it of r.items) {
      const tid = tidOf(r.mid, judgeKey(it));
      const mm = mapOf.get(tid) ?? (map.push({ tid, mid: r.mid, key: judgeKey(it), set: r.set, variants: [] }), map[map.length - 1]);
      mapOf.set(tid, mm);
      if (!mm.variants.includes(v)) mm.variants.push(v);
      if (it.type === 'pointer' && !(mm.pointerIn ?? []).includes(v)) mm.pointerIn = [...(mm.pointerIn ?? []), v];
      if (tasks.has(tid)) continue;
      const { s, m } = at;
      const typed = s.msgs.filter((x) => x.typedNo >= 0 && x.i < m.i);
      const first = s.msgs.find((x) => x.typedNo === 0);
      const prev = typed[typed.length - 1];
      tasks.set(tid, {
        tid,
        origin: m.origin === 'injected' ? `injected (${m.sub ?? 'other'})` : m.origin === 'resume' ? 'resume (Continue where you left off)' : m.origin,
        message: clip((m.typed || m.raw).replace(/\s+/g, ' ').trim(), s.set === 'child' ? 6000 : 1500),
        thread: { title: clip(s.title, 150), first: m.i === first?.i ? '' : clip(first?.typed ?? '', 450), previous: clip(prev?.typed ?? '', 450) },
        item: { type: it.type === 'pointer' ? 'note' : it.type, text: judgeText(it, m.ts).replace(/\s+/g, ' ') },
      });
    }
  }
}
// The sample of messages (--budget): fixed in a file the first time.
let sample: Set<string> | null = null;
if (budget || fs.existsSync(sampleFile)) {
  if (fs.existsSync(sampleFile)) sample = new Set((JSON.parse(fs.readFileSync(sampleFile, 'utf8')).mids as string[]) ?? []);
  else {
    const mids = new Set<string>();
    for (const v of variants) for (const r of loadRun(v)) if (sets.includes(r.set) && idx.get(r.mid)) mids.add(r.mid);
    const kindOf = (mid: string) => groupOf(idx.get(mid)!.m.origin);
    const openBy = new Map<string, number>();
    for (const t of tasks.values()) if (!judged.has(t.tid)) openBy.set(mapOf.get(t.tid)!.mid, (openBy.get(mapOf.get(t.tid)!.mid) ?? 0) + 1);
    const strata = new Map<string, string[]>();
    for (const mid of mids) (strata.get(kindOf(mid)) ?? strata.set(kindOf(mid), []).get(kindOf(mid))!).push(mid);
    const total = [...openBy.values()].reduce((a, b) => a + b, 0);
    const f = Math.min(1, budget / Math.max(1, total));
    const chosen: string[] = [];
    const info: Record<string, { messages: number; sampled: number; tasks: number; share: number }> = {};
    const rand = rng(seed + 1);
    for (const [g, list] of [...strata].sort()) {
      const gTasks = list.reduce((n, m) => n + (openBy.get(m) ?? 0), 0);
      const room = Math.round(f * gTasks);
      let cum = 0;
      let n = 0;
      for (const mid of shuffle(list.sort(), rand)) {
        const k = openBy.get(mid) ?? 0;
        if (cum + k > room) break;
        cum += k;
        chosen.push(mid);
        n++;
      }
      info[g] = { messages: list.length, sampled: n, tasks: cum, share: gTasks };
    }
    if (!countOnly) fs.mkdirSync(path.dirname(sampleFile), { recursive: true });
    if (!countOnly) fs.writeFileSync(sampleFile, JSON.stringify({ seed, budget, variants, sets, poolTasks: total, fraction: f, strata: info, mids: chosen.sort() }, null, 1));
    sample = new Set(chosen);
    console.log(`sample: ${chosen.length} of ${mids.size} messages; tasks in the pool ${total}, sampled ${Object.values(info).reduce((a, b) => a + b.tasks, 0)}; ${JSON.stringify(info)}`);
  }
}
if (sample) {
  for (const [tid] of tasks) if (!sample.has(mapOf.get(tid)!.mid)) (tasks.delete(tid), mapOf.delete(tid));
  for (let i = map.length - 1; i >= 0; i--) if (!sample.has(map[i].mid)) map.splice(i, 1);
}
const open = [...tasks.values()].filter((t) => !judged.has(t.tid));
const count = (ts: Task[]) => ({ total: ts.length, note: ts.filter((t) => t.item.type === 'note').length, wiki: ts.filter((t) => t.item.type === 'wiki').length, skill: ts.filter((t) => t.item.type === 'skill').length });
const byGroup: Record<string, number> = {};
for (const t of open) {
  const g = groupOf(mapOf.get(t.tid)!.mid ? idx.get(mapOf.get(t.tid)!.mid)!.m.origin : '');
  byGroup[g] = (byGroup[g] ?? 0) + 1;
}
console.log(JSON.stringify({ variants, sets, pooled: count([...tasks.values()]), alreadyJudged: tasks.size - open.length, toJudge: count(open), toJudgeByMessageKind: byGroup }, null, 1));
if (countOnly) process.exit(0);
const shuffled = shuffle(open, rng(seed));
fs.mkdirSync(JUDG_DIR, { recursive: true });
const per = Math.ceil(shuffled.length / shards) || 1;
for (let s = 0; s < shards; s++) writeJsonl(path.join(JUDG_DIR, `${outName}-${String(s + 1).padStart(2, '0')}.jsonl`), shuffled.slice(s * per, (s + 1) * per));
// The map of every task seen (judged or not), merged with earlier ones.
const mapFile = path.join(JUDG_DIR, 'task-map.jsonl');
const old = new Map<string, any>();
if (fs.existsSync(mapFile)) for (const l of fs.readFileSync(mapFile, 'utf8').split('\n')) if (l) old.set(JSON.parse(l).tid, JSON.parse(l));
for (const m of map) {
  const o = old.get(m.tid);
  old.set(m.tid, { ...m, variants: [...new Set([...(o?.variants ?? []), ...m.variants])], ...(m.pointerIn || o?.pointerIn ? { pointerIn: [...new Set([...(o?.pointerIn ?? []), ...(m.pointerIn ?? [])])] } : {}) });
}
writeJsonl(mapFile, [...old.values()]);
console.log(`wrote ${shuffled.length} tasks in ${shards} file(s) as ${path.join(JUDG_DIR, outName)}-NN.jsonl`);
