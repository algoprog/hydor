// Step 3c: the metrics. Per variant against the baseline (the first variant named), over the messages of the sets, with a
// paired bootstrap over messages (10,000 resamples, 95% intervals; `--by session` resamples whole sessions instead).
// Separate tables for notes at first messages, later messages (typed ones and option clicks), resumes and injected
// messages, then wiki lines (every message) and skill hints (first messages). Per table and variant:
//   items per message           how many were delivered
//   precision 2, precision 1+   the share of delivered items judged 2, and 1 or 2 (over judged items)
//   unrelated per message       items judged 0
//   recall of the pool's 2s     of the items any named variant delivered at these messages and a judge marked 2, the share this one delivered
//   abstention                  of the messages whose pool holds no 2, the share where this variant delivered nothing
//   characters per message      the text of what was delivered
// Items without a judgment are left out of the precision counts and never count as a 2: the coverage line says how many
// there are, and a result with a gap is not to be trusted (pool.js writes the tasks for them).
//   node metrics.js --variants V0,V1,V2 [--sets test] [--name report] [--by message|session] [--boot 10000] [--judgments file] [--messages sample.json]
// --messages: only the messages of a pool.js sample (--budget), read from its file.
//   node metrics.js --selftest      V0 against itself and against a thinned copy of itself, on synthetic judgments
import fs from 'node:fs';
import path from 'node:path';
import { OUT, rng, type Item } from './common.ts';
import { groupOf, indexMessages, judgeKey, loadJudgments, loadRun, tidOf, type RunRow } from './judgments.ts';
import { loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const selftest = process.argv.includes('--selftest');
const sets = (arg('sets', selftest ? 'dev,test' : 'test') as string).split(',');
const by = arg('by', 'message') as 'message' | 'session';
const boot = Number(arg('boot', '10000'));
const name = arg('name', selftest ? 'selftest' : 'report') as string;
let variants = (arg('variants', selftest ? 'V0' : 'V0') as string).split(',');

const sessions = loadSessions(sets);
const idx = indexMessages(sessions);
const runs = new Map<string, RunRow[]>();
const only = arg('messages') ? new Set((JSON.parse(fs.readFileSync(arg('messages') as string, 'utf8')).mids as string[]) ?? []) : null;
for (const v of variants) runs.set(v, loadRun(v).filter((r) => sets.includes(r.set) && (!only || only.has(r.mid))));

let judgments = loadJudgments(arg('judgments'));
let synthetic = false;
if (selftest) {
  // Pipeline test only: a judgment from the hash of each task (about 15% twos, 30% ones), the baseline against itself and
  // against a copy thinned to its first item per message.
  synthetic = true;
  const base = runs.get('V0')!;
  runs.set('V0copy', base.map((r) => ({ ...r })));
  runs.set(
    'V0first1',
    base.map((r) => ({ ...r, items: r.items.filter((it, i, a) => i === a.findIndex((x) => x.type === it.type)), chars: Math.round(r.chars / Math.max(1, r.items.length)) })),
  );
  variants = ['V0', 'V0copy', 'V0first1'];
  judgments = new Map();
  for (const r of base)
    for (const it of r.items) {
      const tid = tidOf(r.mid, it.key);
      const h = parseInt(tid.slice(-6), 16) / 0xffffff;
      judgments.set(tid, { tid, score: h < 0.15 ? 2 : h < 0.45 ? 1 : 0, by: 'synthetic' });
    }
}
const baseName = variants[0];

type Kind = { id: string; title: string; type: Item['type']; groups: string[] };
const KINDS: Kind[] = [
  { id: 'first', title: 'Notes at first messages', type: 'note', groups: ['first'] },
  { id: 'later', title: 'Notes at later typed messages (option clicks included)', type: 'note', groups: ['later'] },
  { id: 'resume', title: 'Notes at resumes ("Continue where you left off")', type: 'note', groups: ['resume'] },
  { id: 'injected', title: 'Notes at injected messages (subagent replies, notices…)', type: 'note', groups: ['injected'] },
  { id: 'pointers', title: 'Pointers (`#id · title` lines, judged by the full text of the note they point to; reported apart from full notes)', type: 'pointer', groups: ['first', 'later', 'resume', 'injected'] },
  { id: 'wiki', title: 'Wiki lines (every message)', type: 'wiki', groups: ['first', 'later', 'resume', 'injected'] },
  { id: 'skills', title: 'Skill hints (first messages)', type: 'skill', groups: ['first'] },
];

const METRICS = ['items per message', 'precision 2', 'precision 1+', 'unrelated per message', 'recall of pool 2s', 'abstention', 'characters per message'] as const;
type Metric = (typeof METRICS)[number];

// A message's counts for a variant.
interface Cnt {
  n: number;
  nJ: number;
  c2: number;
  c1: number;
  c0: number;
  got2: number;
  chars: number;
}
interface Unit {
  mid: string;
  session: string;
  pool2: number;
  per: Record<string, Cnt>;
}

function unitsFor(kind: Kind): { units: Unit[]; coverage: { items: number; judged: number } } {
  const mids = [...idx.entries()].filter(([, { m }]) => kind.groups.includes(groupOf(m.origin))).map(([mid]) => mid);
  const rowOf = new Map<string, Map<string, RunRow>>();
  for (const v of variants) rowOf.set(v, new Map(runs.get(v)!.map((r) => [r.mid, r])));
  let items = 0;
  let judged = 0;
  const units: Unit[] = [];
  for (const mid of mids) {
    if (!rowOf.get(baseName)!.has(mid)) continue;
    const pool = new Map<string, number | undefined>();
    for (const v of variants)
      for (const it of rowOf.get(v)!.get(mid)?.items ?? []) if (it.type === kind.type) pool.set(it.key, judgments.get(tidOf(mid, judgeKey(it)))?.score);
    const pool2 = [...pool.values()].filter((s) => s === 2).length;
    const u: Unit = { mid, session: mid.split(':')[0], pool2, per: {} };
    for (const v of variants) {
      const mine = (rowOf.get(v)!.get(mid)?.items ?? []).filter((it) => it.type === kind.type);
      const c: Cnt = { n: mine.length, nJ: 0, c2: 0, c1: 0, c0: 0, got2: 0, chars: mine.reduce((s, it) => s + it.text.length + 3, 0) };
      for (const it of mine) {
        const s = judgments.get(tidOf(mid, judgeKey(it)))?.score;
        if (v === baseName) (items++, s != null && judged++);
        if (s == null) continue;
        c.nJ++;
        if (s === 2) (c.c2++, c.got2++, c.c1++);
        else if (s === 1) c.c1++;
        else c.c0++;
      }
      u.per[v] = c;
    }
    units.push(u);
  }
  return { units, coverage: { items, judged } };
}

function value(units: Unit[], pick: number[], v: string, m: Metric): number {
  let n = 0,
    nJ = 0,
    c2 = 0,
    c1 = 0,
    c0 = 0,
    got2 = 0,
    pool2 = 0,
    chars = 0,
    noPool = 0,
    noPoolEmpty = 0;
  for (const i of pick) {
    const u = units[i];
    const c = u.per[v];
    n += c.n;
    nJ += c.nJ;
    c2 += c.c2;
    c1 += c.c1;
    c0 += c.c0;
    got2 += c.got2;
    chars += c.chars;
    pool2 += u.pool2;
    if (u.pool2 === 0) (noPool++, c.n === 0 && noPoolEmpty++);
  }
  const k = pick.length;
  switch (m) {
    case 'items per message':
      return n / k;
    case 'precision 2':
      return nJ ? c2 / nJ : NaN;
    case 'precision 1+':
      return nJ ? c1 / nJ : NaN;
    case 'unrelated per message':
      return c0 / k;
    case 'recall of pool 2s':
      return pool2 ? got2 / pool2 : NaN;
    case 'abstention':
      return noPool ? noPoolEmpty / noPool : NaN;
    case 'characters per message':
      return chars / k;
  }
}

const q = (xs: number[], p: number) => {
  const a = xs.filter((x) => !Number.isNaN(x)).sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))] : NaN;
};
const f = (x: number, d = 2) => (Number.isNaN(x) ? '–' : x.toFixed(d));
const sign = (x: number, d = 2) => (Number.isNaN(x) ? '–' : `${x >= 0 ? '+' : ''}${x.toFixed(d)}`);

const md: string[] = [];
const json: Record<string, any> = { variants, sets, by, boot, synthetic };
if (synthetic) md.push('> SYNTHETIC JUDGMENTS: this run tests the pipeline only; its numbers say nothing.\n');
md.push(`# Memory evaluation: ${variants.join(', ')} on ${sets.join('+')} (paired bootstrap over ${by}s, ${boot} resamples, 95% intervals)\n`);
md.push(`Baseline: ${baseName}. Differences are variant minus baseline.\n`);
for (const kind of KINDS) {
  const { units, coverage } = unitsFor(kind);
  if (!units.length) continue;
  // The units resampled: messages, or whole sessions.
  const groups: number[][] = by === 'session' ? [...new Set(units.map((u) => u.session))].map((s) => units.flatMap((u, i) => (u.session === s ? [i] : []))) : units.map((_, i) => [i]);
  const rand = rng(20261202 + kind.id.length);
  const draws: number[][] = [];
  for (let b = 0; b < boot; b++) {
    const pick: number[] = [];
    for (let j = 0; j < groups.length; j++) pick.push(...groups[Math.floor(rand() * groups.length)]);
    draws.push(pick);
  }
  const all = units.map((_, i) => i);
  const totalPool2 = units.reduce((s, u) => s + u.pool2, 0);
  md.push(`## ${kind.title}\n`);
  md.push(`${units.length} messages; baseline items ${coverage.items}, judged ${coverage.judged} (${coverage.items ? Math.round((100 * coverage.judged) / coverage.items) : 100}%)${coverage.judged < coverage.items ? ' — **GAP: judge the rest before reading this**' : ''}; pool 2s: ${totalPool2}.\n`);
  md.push(`| ${['metric', baseName, ...variants.slice(1).flatMap((v) => [v, `Δ vs ${baseName} [95%]`])].join(' | ')} |`);
  md.push(`|${['---', '---', ...variants.slice(1).flatMap(() => ['---', '---'])].join('|')}|`);
  json[kind.id] = { messages: units.length, coverage, pool2: totalPool2, metrics: {} as Record<string, any> };
  for (const m of METRICS) {
    const b0 = value(units, all, baseName, m);
    const cells = [f(b0, m.includes('characters') ? 0 : 2)];
    const rec: Record<string, any> = { [baseName]: b0 };
    const base = draws.map((p) => value(units, p, baseName, m));
    for (const v of variants.slice(1)) {
      const x = value(units, all, v, m);
      const diffs = draws.map((p, i) => value(units, p, v, m) - base[i]);
      const lo = q(diffs, 0.025);
      const hi = q(diffs, 0.975);
      const d = m.includes('characters') ? 0 : 2;
      cells.push(f(x, d), `${sign(x - b0, d)} [${sign(lo, d)}, ${sign(hi, d)}]`);
      rec[v] = { value: x, diff: x - b0, lo, hi };
    }
    md.push(`| ${m} | ${cells.join(' | ')} |`);
    json[kind.id].metrics[m] = rec;
  }
  md.push('');
}
const dir = path.join(OUT, 'report');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${name}.md`), md.join('\n'));
fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(json, null, 1));
console.log(md.join('\n'));
