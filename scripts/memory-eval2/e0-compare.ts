// E0: with every new flag off the candidate must deliver exactly what V0 delivers. Compares two replay runs message by message:
// the delivered text (`raw`), the items parsed from it and the size of the part that stays the same for a session. Prints the
// counts and, for the first differences, which items one run gave and the other did not (their keys, not their texts).
//   node e0-compare.js --a V0 --b C0 [--sets dev,test] [--show 10]
// Writes OUT/runs/<b>/e0-vs-<a>.json (every differing message). Exit code 1 when anything differs.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, writeJson } from './common.ts';
import { loadRun, type RunRow } from './judgments.ts';

type Row = RunRow & { raw?: string; stableChars?: number };

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const a = arg('a');
const b = arg('b');
if (!a || !b) throw new Error('--a RUN --b RUN are needed');
const sets = (arg('sets', 'dev,test') as string).split(',');
const show = Number(arg('show', '10'));
const ra = new Map((loadRun(a) as Row[]).filter((r) => sets.includes(r.set)).map((r) => [r.mid, r]));
const rb = new Map((loadRun(b) as Row[]).filter((r) => sets.includes(r.set)).map((r) => [r.mid, r]));
const diffs: any[] = [];
let same = 0;
let onlyA = 0;
let onlyB = 0;
for (const [mid, x] of ra) {
  const y = rb.get(mid);
  if (!y) {
    onlyA++;
    continue;
  }
  const ka = x.items.map((i) => i.key);
  const kb = y.items.map((i) => i.key);
  if ((x.raw ?? '') === (y.raw ?? '') && (x.stableChars ?? 0) === (y.stableChars ?? 0) && !x.error === !y.error) {
    same++;
    continue;
  }
  diffs.push({
    mid,
    set: x.set,
    origin: x.origin,
    sameItems: ka.length === kb.length && ka.every((k, i) => k === kb[i]),
    sameSet: [...ka].sort().join() === [...kb].sort().join(),
    onlyA: ka.filter((k) => !kb.includes(k)),
    onlyB: kb.filter((k) => !ka.includes(k)),
    charsA: (x.raw ?? '').length,
    charsB: (y.raw ?? '').length,
    stableA: x.stableChars,
    stableB: y.stableChars,
    errorA: x.error,
    errorB: y.error,
  });
}
for (const mid of rb.keys()) if (!ra.has(mid)) onlyB++;
const summary = {
  a,
  b,
  sets,
  messagesA: ra.size,
  messagesB: rb.size,
  identical: same,
  different: diffs.length,
  onlyInA: onlyA,
  onlyInB: onlyB,
  differentButSameItems: diffs.filter((d) => d.sameItems).length,
  differentOrderOnly: diffs.filter((d) => !d.sameItems && d.sameSet).length,
  differentItems: diffs.filter((d) => !d.sameSet).length,
  exact: !diffs.length && !onlyA && !onlyB,
};
fs.mkdirSync(path.join(OUT, 'runs', b), { recursive: true });
writeJson(path.join(OUT, 'runs', b, `e0-vs-${a}.json`), { summary, diffs });
console.log(JSON.stringify(summary, null, 1));
for (const d of diffs.slice(0, show)) console.log(JSON.stringify(d));
process.exit(summary.exact ? 0 : 1);
