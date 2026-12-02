// Step 3a: pooled, blind judging. Takes the union of the items every named variant delivered at each message, leaves out
// those already judged, and writes the rest as shuffled JSONL tasks with no variant labels: the typed message, the
// thread (title, first typed message, previous typed message, at most 2,000 characters) and the item's text. A judge marks each
// 0, 1 or 2 as the audit did (JUDGE.md in this folder). tid-to-message goes to a map the judges never see.
//   node pool.js --variants V0,V1 [--sets test] [--out tasks] [--shards 4] [--seed 7]
// With --count only prints how many tasks it would make (and of what kind).
import fs from 'node:fs';
import path from 'node:path';
import { OUT, rng, shuffle, writeJsonl } from './common.ts';
import { groupOf, indexMessages, JUDG_DIR, loadJudgments, loadRun, tidOf } from './judgments.ts';
import { loadSessions } from './world.ts';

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

const sessions = loadSessions(sets);
const idx = indexMessages(sessions);
const judged = loadJudgments();
const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

interface Task {
  tid: string;
  origin: string;
  message: string;
  thread: { title: string; first: string; previous: string };
  item: { type: string; text: string };
}
const tasks = new Map<string, Task>();
const map: { tid: string; mid: string; key: string; set: string; variants: string[] }[] = [];
const mapOf = new Map<string, (typeof map)[number]>();
for (const v of variants) {
  for (const r of loadRun(v)) {
    if (!sets.includes(r.set)) continue;
    const at = idx.get(r.mid);
    if (!at) continue;
    for (const it of r.items) {
      const tid = tidOf(r.mid, it.key);
      const mm = mapOf.get(tid) ?? (map.push({ tid, mid: r.mid, key: it.key, set: r.set, variants: [] }), map[map.length - 1]);
      mapOf.set(tid, mm);
      if (!mm.variants.includes(v)) mm.variants.push(v);
      if (tasks.has(tid)) continue;
      const { s, m } = at;
      const typed = s.msgs.filter((x) => x.typedNo >= 0 && x.i < m.i);
      const first = s.msgs.find((x) => x.typedNo === 0);
      const prev = typed[typed.length - 1];
      tasks.set(tid, {
        tid,
        origin: m.origin === 'injected' ? `injected (${m.sub ?? 'other'})` : m.origin === 'resume' ? 'resume (Continue where you left off)' : m.origin,
        message: clip((m.typed || m.raw).replace(/\s+/g, ' ').trim(), 1500),
        thread: { title: clip(s.title, 150), first: m.i === first?.i ? '' : clip(first?.typed ?? '', 450), previous: clip(prev?.typed ?? '', 450) },
        item: { type: it.type, text: it.text.replace(/\s+/g, ' ') },
      });
    }
  }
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
  old.set(m.tid, { ...m, variants: [...new Set([...(o?.variants ?? []), ...m.variants])] });
}
writeJsonl(mapFile, [...old.values()]);
console.log(`wrote ${shuffled.length} tasks in ${shards} file(s) as ${path.join(JUDG_DIR, outName)}-NN.jsonl`);
