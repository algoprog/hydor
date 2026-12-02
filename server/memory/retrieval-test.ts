// Checks for what retrieval and delivery gained (docs/memory-internals.md, "Retrieval and delivery"): that with every new
// key of memoryTuning at its off value what memory delivers is what it delivered before (golden-retrieval.json, written
// by synthetic.ts on the code before them), and the pointers, the Benjamini–Hochberg gate, alphaGlobal, unusedOffset
// and the logged exploration. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/retrieval-test.ts
//   DATA_DIR=/tmp/hydor-test-retrieval node dist/dev/retrieval-test.js
import assert from 'node:assert/strict';
import type { MemoryEntry } from '../../shared/memory.ts';
import { messageAdditions } from './deliver.ts';
import { backfill } from './embed.ts';
import { draw, exploreLog, exploreTuning, logExplore, propensity, setExploreRandom, sweepExplore } from './explore.ts';
import { givenRefs } from './given.ts';
import { memoryBlock, memoryParts } from './inject.ts';
import { choosePointers, POINTER_HEAD, pointerIdsIn } from './pointers.ts';
import { bhSelect, findNotes, judge, memoryTuning, normalQuantile, normalSf, zMin } from './search.ts';
import * as store from './store.ts';
import goldenRaw from './golden-retrieval.json';
import { NOW, populate, runScenario, scratch, T0, useFakeEmbedder, useRealEmbedder, type Synthetic } from './synthetic.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

/** Every new key at the value that leaves delivery as it was before them. */
const OFF = { pointers: false, keys: false, childPackage: false, gate: 'zmin', alphaGlobal: memoryTuning.alphaStart, prior: 'boost', unusedOffset: 0, explore: 0 };
const DEFAULTS = { ...memoryTuning };

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

async function withTuning<T>(t: Record<string, unknown>, fn: () => Promise<T> | T): Promise<T> {
  const was = { ...memoryTuning } as Record<string, unknown>;
  Object.assign(memoryTuning, t);
  try {
    return await fn();
  } finally {
    Object.assign(memoryTuning, was);
  }
}

/** A scratch store with the made-up embedder, its notes embedded; closed after `fn`. */
async function inStore<T>(fn: (s: Synthetic, ids: Record<string, number>) => Promise<T>): Promise<T> {
  useFakeEmbedder();
  const s = scratch();
  try {
    const ids = populate(s);
    await backfill(s.db);
    return await fn(s, ids);
  } finally {
    s.close();
    useRealEmbedder();
  }
}

const golden = goldenRaw as Record<string, any>;

// ---- every new key off: what it was before -----------------------------------------------------------------------

test('shipped defaults, as the dev set judged them: keys on; pointers and the subagent package off; alphaGlobal 0.3 and unusedOffset 0.5', () => {
  assert.deepEqual(
    { pointers: DEFAULTS.pointers, keys: DEFAULTS.keys, childPackage: DEFAULTS.childPackage, gate: DEFAULTS.gate, alphaGlobal: DEFAULTS.alphaGlobal, prior: DEFAULTS.prior, unusedOffset: DEFAULTS.unusedOffset, explore: DEFAULTS.explore },
    { pointers: false, keys: true, childPackage: false, gate: 'zmin', alphaGlobal: 0.3, prior: 'boost', unusedOffset: 0.5, explore: 0 },
  );
});

test('with every new key at its off value, a start, a later message and Custom’s block deliver what they delivered before (items, text, what was given)', async () => {
  const got = await runScenario(OFF);
  assert.deepEqual(Object.keys(got).sort(), Object.keys(golden).sort());
  for (const k of Object.keys(golden)) assert.deepEqual(got[k], golden[k], `${k} differs from what was delivered before`);
  // And nothing new was made: no log of exploration.
});

test('with the shipped defaults the notes given are the same as before, and pointers come only as one more block', async () => {
  const got = await runScenario({ ...OFF, pointers: true, keys: true, childPackage: true });
  let pointed = 0;
  const strip = (t: string) => {
    const i = t.indexOf(POINTER_HEAD);
    if (i < 0) return t;
    pointed++;
    // The block of pointers is the last thing before the end (or a blank line).
    const rest = t.slice(i + POINTER_HEAD.length).split('\n').filter((l, j) => j > 0 && !/^#\d+ · /.test(l));
    return (t.slice(0, i).trimEnd() + (rest.join('\n').trim() ? `\n\n${rest.join('\n').trim()}` : '')).trim();
  };
  for (const i of [0, 1, 2, 3, 4]) {
    assert.deepEqual(got[`find${i}`], golden[`find${i}`], `find${i}: the notes found`);
    assert.equal(strip(got[`later${i}`] as string), (golden[`later${i}`] as string).trim(), `later${i}`);
    assert.deepEqual((got[`start${i}`] as any).requestIds, golden[`start${i}`].requestIds, `start${i}: the notes of the start`);
    assert.deepEqual((got[`block${i}`] as any).ids, golden[`block${i}`].ids);
  }
  assert.ok(pointed > 0, 'a delivery with more than it could give has pointers');
  // What a session was given in full is unchanged; pointers are other refs.
  assert.deepEqual((got.given as string[]).filter((r) => / n:\d+$/.test(r)), (golden.given as string[]).filter((r) => / n:\d+$/.test(r)));
  assert.ok((got.given as string[]).some((r) => / p:\d+$/.test(r)));
  assert.deepEqual(got.counts, golden.counts, 'a pointer is never counted as given');
});

// ---- the normal tail, Benjamini–Hochberg, the shares -------------------------------------------------------------

test('normalSf is the upper tail of the normal, the inverse of normalQuantile', () => {
  assert.ok(Math.abs(normalSf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normalSf(1.959964) - 0.025) < 1e-7);
  assert.ok(Math.abs(normalSf(-1.959964) - 0.975) < 1e-7);
  for (const p of [0.5, 0.1, 1e-3, 1e-5, 1e-8, 1e-12]) assert.ok(Math.abs(normalSf(normalQuantile(1 - p)) / p - 1) < 1e-4, `p = ${p}`);
});

test('bhSelect: the Benjamini–Hochberg set at a false discovery rate, the classic example', () => {
  const p = [0.039, 0.001, 0.205, 0.008, 0.041, 0.042, 0.06, 0.074, 0.212, 0.216];
  // At q = 0.05 of 10 tests: thresholds 0.005, 0.01, 0.015…: the two smallest pass, no others.
  assert.deepEqual([...bhSelect(p, 10, 0.05)].sort(), [1, 3]);
  // At q = 0.1 the step-up rule takes the six smallest: rank 6 (0.06 ≤ 6·0.1/10) passes, and with it ranks 3 and 4, which fail their own thresholds.
  assert.deepEqual([...bhSelect(p, 10, 0.1)].sort((a, b) => a - b), [0, 1, 3, 4, 5, 6]);
  // At q = 0.25 all ten pass (rank 10: 0.216 ≤ 0.25).
  assert.equal(bhSelect(p, 10, 0.25).size, 10);
  // More tests than p-values given (the others were not looked at, not rejected): a harder bar.
  assert.deepEqual([...bhSelect([0.001, 0.008], 1000, 0.05)], []);
  assert.deepEqual([...bhSelect([], 10, 0.1)], []);
});

const stats = { n: 5000, mean: 0.2, sd: 0.04 };
const rowsAt = (zs: number[], share = 1, unused = false) => zs.map((z, i) => ({ id: i + 1, sim: stats.mean + z * stats.sd, share, unused }));

test('judge: zmin is the bar of today; bh lets a crowd of notes just under that bar pass together and a lone one not', () => {
  const bar = zMin(stats.n, memoryTuning.alphaStart);
  const lone = judge(rowsAt([bar - 0.2]), stats, { alpha: memoryTuning.alphaStart, near: false });
  assert.equal(lone.get(1)!.relevant, false);
  assert.ok(judge(rowsAt([bar + 0.01]), stats, { alpha: memoryTuning.alphaStart, near: false }).get(1)!.relevant);
  // Thirty notes at z = 3.4 each (p = 3.4e-4): zmin refuses them (its bar is 3.67), bh at q = 0.1 takes them (rank 30 ≤ 30·0.1/5000 = 6e-4).
  const crowd = rowsAt(Array(30).fill(3.4));
  assert.equal([...judge(crowd, stats, { alpha: memoryTuning.alphaStart, near: false }).values()].filter((j) => j.relevant).length, 0);
  const bh = withTuning({ gate: 'bh', fdrQ: 0.1 }, () => judge(crowd, stats, { alpha: memoryTuning.alphaStart, near: false }));
  return bh.then((r) => {
    assert.equal([...r.values()].filter((j) => j.relevant).length, 30);
    return withTuning({ gate: 'bh', fdrQ: 0.1 }, () => {
      const one = judge(rowsAt([3.4]), stats, { alpha: memoryTuning.alphaStart, near: false });
      assert.equal(one.get(1)!.relevant, false, 'one note at the same z does not pass: bh asks more of a lone note');
      // A strict rate takes none of the crowd.
      return withTuning({ fdrQ: 0.001 }, () => assert.equal([...judge(crowd, stats, { alpha: memoryTuning.alphaStart, near: false }).values()].filter((j) => j.relevant).length, 0));
    });
  });
});

test('judge: a smaller share (alphaGlobal under alphaStart) asks more of a note under both gates, and with too few notes a cosine decides', async () => {
  const bar = zMin(stats.n, memoryTuning.alphaStart);
  const z = bar + 0.3;
  assert.ok(judge(rowsAt([z], 1), stats, { alpha: memoryTuning.alphaStart, near: false }).get(1)!.relevant);
  assert.equal(judge(rowsAt([z], 0.001), stats, { alpha: memoryTuning.alphaStart, near: false }).get(1)!.relevant, false);
  await withTuning({ gate: 'bh', fdrQ: 0.1 }, () => {
    assert.ok(judge(rowsAt([6], 1), stats, { alpha: 0.6, near: false }).get(1)!.relevant);
    assert.equal(judge(rowsAt([4.2], 1e-6), stats, { alpha: 0.6, near: false }).get(1)!.relevant, false, 'weighted: its p divided by its share');
  });
  const few = judge([{ id: 1, sim: 0.35, share: 1, unused: false }, { id: 2, sim: 0.2, share: 1, unused: false }], { n: 5, mean: 0.1, sd: 0.05 }, { alpha: 0.6, near: false });
  assert.deepEqual([few.get(1)!.relevant, few.get(2)!.relevant, few.get(1)!.z], [true, false, undefined]);
});

test('judge: the unused offset raises the bar of a note given often and never used, and the pointer band is the stretch under the bar', async () => {
  const bar = zMin(stats.n, memoryTuning.alphaStart);
  const rows = [
    { id: 1, sim: stats.mean + (bar + 0.5) * stats.sd, share: 1, unused: false },
    { id: 2, sim: stats.mean + (bar + 0.5) * stats.sd, share: 1, unused: true },
    { id: 3, sim: stats.mean + (bar - 0.5) * stats.sd, share: 1, unused: false },
    { id: 4, sim: stats.mean + (bar - 1.5) * stats.sd, share: 1, unused: false },
  ];
  const plain = judge(rows, stats, { alpha: memoryTuning.alphaStart, near: true });
  assert.deepEqual([1, 2, 3, 4].map((i) => plain.get(i)!.relevant), [true, true, false, false]);
  assert.deepEqual([1, 2, 3, 4].map((i) => !!plain.get(i)!.near), [false, false, true, false], 'z within pointerBand (1.0) under the bar');
  await withTuning({ unusedOffset: 1 }, () => {
    const r = judge(rows, stats, { alpha: memoryTuning.alphaStart, near: true });
    assert.deepEqual([1, 2].map((i) => r.get(i)!.relevant), [true, false], 'the unused one needs a whole deviation more');
    assert.ok(r.get(2)!.near, 'and is just under its higher bar');
  });
  // A floor on the cosine for the pointer band.
  const floored = judge(rows, stats, { alpha: memoryTuning.alphaStart, near: true, floor: stats.mean + (bar - 0.4) * stats.sd });
  assert.ok(!floored.get(3)!.near, 'a cosine under the floor is not a candidate');
});

// ---- the gate, the shares and the offset in findNotes ------------------------------------------------------------

test('findNotes: gate bh finds what zmin finds when notes stand out far; alphaGlobal and unusedOffset change what passes', async () => {
  await inStore(async (s, ids) => {
    const q = 'Payments are configured in server/pay.ts only; never edit the generated client.';
    const asks = (extra: Record<string, unknown> = {}) => withTuning(extra, () => findNotes(s.db, { places: [{ scope: 'global', scopeKey: '' }, s.place], query: q, now: NOW, unasked: true }));
    const base = await asks();
    assert.ok(base.find((f) => f.entry.id === ids.pay)!.relevant);
    const bh = await asks({ gate: 'bh' });
    assert.ok(bh.find((f) => f.entry.id === ids.pay)!.relevant, 'a note that stands out far passes bh');
    assert.deepEqual(bh.filter((f) => f.relevant).map((f) => f.entry.id).sort(), base.filter((f) => f.relevant).map((f) => f.entry.id).sort());
    // The user's own notes ask more while the session is in a project: alphaGlobal ≈ 0.
    const gq = 'The user prefers short answers without a summary at the end.';
    const inProject = (a: Record<string, unknown>) => withTuning(a, () => findNotes(s.db, { places: [{ scope: 'global', scopeKey: '' }, s.place], query: gq, now: NOW, unasked: true }));
    assert.ok((await inProject({})).find((f) => f.entry.id === ids.glob1)!.relevant);
    assert.equal((await inProject({ alphaGlobal: 1e-30 })).find((f) => f.entry.id === ids.glob1)!.relevant, false, 'a stricter bar for a note about the user in a project');
    const alone = await withTuning({ alphaGlobal: 1e-30 }, () => findNotes(s.db, { places: [{ scope: 'global', scopeKey: '' }], query: gq, now: NOW, unasked: true }));
    assert.ok(alone.find((f) => f.entry.id === ids.glob1)!.relevant, 'not in a project: no change');
    // The note’s own place is not asked more: the project's note stays.
    assert.ok((await withTuning({ alphaGlobal: 1e-30 }, () => findNotes(s.db, { places: [{ scope: 'global', scopeKey: '' }, s.place], query: q, now: NOW, unasked: true }))).find((f) => f.entry.id === ids.pay)!.relevant);
    // Given often and never used: asked more when given without asking only (a note with no exact name in it).
    const rq = 'Refunds are issued from the admin page and take five working days to reach the customer.';
    s.db.prepare('update memory_entries set given = 6 where id = ?').run(ids.refund);
    const unused = (o: { unasked: boolean }) => withTuning({ unusedOffset: 100 }, () => findNotes(s.db, { places: [s.place], query: rq, now: NOW, ...o }));
    assert.ok((await findNotes(s.db, { places: [s.place], query: rq, now: NOW, unasked: true })).find((f) => f.entry.id === ids.refund)!.relevant);
    assert.equal((await unused({ unasked: true })).find((f) => f.entry.id === ids.refund)!.relevant, false);
    assert.ok((await unused({ unasked: false })).find((f) => f.entry.id === ids.refund)!.relevant, 'a look-up is not held to it');
    s.db.prepare('update memory_entries set uses = 1 where id = ?').run(ids.refund);
    assert.ok((await unused({ unasked: true })).find((f) => f.entry.id === ids.refund)!.relevant, 'a note that was used is not');
    s.db.prepare('update memory_entries set given = 4, uses = 0 where id = ?').run(ids.refund);
    assert.ok((await unused({ unasked: true })).find((f) => f.entry.id === ids.refund)!.relevant, 'given fewer than 5 times is not');
  });
});

/** Pointers are off as shipped: the tests of them turn them on, with the bar of the notes about the user as it was. */
const ptest = (name: string, fn: () => void | Promise<void>) => test(name, () => withTuning({ pointers: true, alphaGlobal: DEFAULTS.alphaStart, unusedOffset: 0 }, fn));

// ---- pointers ---------------------------------------------------------------------------------------------------

const retryQuery = 'how do the stripe webhooks retry after a failure';

ptest('pointers: what passed and did not fit becomes one line each, recorded as p:<id>, never given', async () => {
  await inStore(async (s, ids) => {
    const key = 'claude:p1';
    const text = await messageAdditions(s.db, { key, cwd: s.repo, query: retryQuery, cls: 'full', now: NOW, mark: true });
    const [notes, point] = text.split(`\n\n${POINTER_HEAD}\n`);
    assert.ok(notes.startsWith('From memory, newly relevant to this message:'));
    const given = [...notes.matchAll(/\[#(\d+)\]/g)].map((m) => Number(m[1]));
    assert.equal(given.length, 3, 'the budget of a message');
    const lines = point.split('\n');
    assert.equal(lines.length, 3, 'three left out: three pointers');
    for (const l of lines) assert.match(l, /^#\d+ · .{3,}$/);
    const pointed = lines.map((l) => Number(/^#(\d+)/.exec(l)![1]));
    assert.ok(pointed.every((id) => !given.includes(id)), 'not a note given in full');
    assert.ok(lines.some((l) => l.startsWith(`#${ids.retry} · Webhook retries`)), 'the note’s title, when it has one');
    const refs = givenRefs(s.db, key);
    assert.deepEqual([...refs].filter((r) => r.startsWith('p:')).sort(), pointed.map((i) => `p:${i}`).sort());
    assert.deepEqual([...refs].filter((r) => r.startsWith('n:')).sort(), given.map((i) => `n:${i}`).sort());
    // Counted as given: only the three given in full.
    const counts = s.db.prepare('select id, given from memory_entries where id in (' + pointed.join(',') + ')').all() as { id: number; given: number }[];
    assert.ok(counts.every((c) => c.given === 0));
    // Again: nothing given twice, and a pointer does not stand for the note: what was left out comes in full now, with no pointer repeated.
    const again = await messageAdditions(s.db, { key, cwd: s.repo, query: retryQuery, cls: 'full', now: NOW, mark: true });
    assert.deepEqual([...again.matchAll(/\[#(\d+)\]/g)].map((m) => Number(m[1])).sort(), pointed.sort(), again);
    assert.ok(!again.includes(POINTER_HEAD));
    assert.equal(await messageAdditions(s.db, { key, cwd: s.repo, query: retryQuery, cls: 'full', now: NOW, mark: true }), '', 'and then nothing');
  });
});

ptest('pointers: pointerMax, pointers off, lean and tiny classes, and nothing already in view', async () => {
  await inStore(async (s) => {
    const count = async (key: string, t: Record<string, unknown>, cls: 'full' | 'lean' | 'tiny' = 'full') => {
      const text = await withTuning(t, () => messageAdditions(s.db, { key, cwd: s.repo, query: retryQuery, cls, now: NOW }));
      return text.includes(POINTER_HEAD) ? text.split(`${POINTER_HEAD}\n`)[1].split('\n').filter((l) => /^#\d+ · /.test(l)).length : 0;
    };
    assert.equal(await count('claude:m1', { pointerMax: 1 }), 1);
    assert.equal(await count('claude:m2', { pointerMax: 2 }), 2);
    assert.equal(await count('claude:m3', { pointers: false }), 0);
    assert.equal(await count('claude:m4', {}, 'lean'), 1, 'a lean class gets one at most');
    assert.equal(await count('claude:m5', {}, 'tiny'), 0);
    // The notes of the start (instructions or the first message) are in view: no pointer to them.
    const parts = await memoryParts(s.db, { cwd: s.repo, key: 'claude:m6', session: false, query: retryQuery, k: 2, now: NOW });
    const pointed = pointerIdsIn(parts.request);
    assert.deepEqual(pointed.length, 3);
    assert.ok(pointed.every((id) => !parts.requestIds.includes(id) && !parts.stableIds.includes(id)));
    assert.deepEqual(parts.pointerIds, pointed);
    // Custom’s block has them too, and keeps them as p: refs of the session.
    const block = await memoryBlock(s.db, { cwd: s.repo, key: 'claude:m7', session: true, query: retryQuery, k: 2, now: NOW });
    assert.deepEqual(pointerIdsIn(block.text).length, 3);
    assert.deepEqual(block.pointerIds, pointerIdsIn(block.text));
  });
});

ptest('pointers: the notes just under the bar are pointers too, best first; with none passing, only them', async () => {
  await inStore(async (s) => {
    // A bar no note reaches, and a band that holds every note alike enough to be found at all.
    const t = { alphaTurn: 1e-8, pointerBand: 100, startFloor: 0.15 };
    const text = await withTuning(t, () => messageAdditions(s.db, { key: 'claude:n1', cwd: s.repo, query: retryQuery, cls: 'full', now: NOW }));
    assert.ok(text.startsWith(POINTER_HEAD), text);
    const lines = text.split('\n').slice(1);
    assert.equal(lines.length, 3);
    // Best z first: the ones the query is most alike.
    const found = await withTuning(t, () => findNotes(s.db, { places: [s.place], query: retryQuery, now: NOW, unasked: true, alpha: 1e-8 }));
    const near = found.filter((f) => f.near).sort((a, b) => b.z! - a.z!).map((f) => f.entry.id);
    assert.deepEqual(lines.map((l) => Number(/^#(\d+)/.exec(l)![1])), near.slice(0, 3));
    assert.ok(found.every((f) => !f.relevant || f.exact));
    // With a narrow band nothing is just under it; and the cosine floor still holds.
    const none = await withTuning({ ...t, pointerBand: 0.001 }, () => messageAdditions(s.db, { key: 'claude:n2', cwd: s.repo, query: retryQuery, cls: 'full', now: NOW }));
    assert.equal(none, '');
    assert.equal(await withTuning({ ...t, startFloor: 0.9 }, () => messageAdditions(s.db, { key: 'claude:n3', cwd: s.repo, query: retryQuery, cls: 'full', now: NOW })), '');
    // A note whose topic is given is not pointed to.
    const topic = store.addEntry(s.db, { scope: 'repo', scopeKey: s.repo, kind: 'topic', text: 'Webhook retries sum-up' }, { source: 'auto' });
    store.setLinks(s.db, topic.id, near.slice(0, 3));
    const picks = choosePointers(s.db, { passed: [], near: found.filter((f) => f.near), skip: new Set([topic.id]), room: 1000 });
    assert.ok(picks.ids.every((id) => !near.slice(0, 3).includes(id)), 'a note a given topic sums up');
  });
});

ptest('choosePointers: room, title length and the characters a pointer costs', () => {
  const e = (id: number, text: string, title?: string) => ({ id, scope: 'repo', scopeKey: 'x', kind: 'note', text, title, status: 'active', createdAt: 0, updatedAt: 0, uses: 0, given: 0, hits: 0, source: 'agent' }) as MemoryEntry;
  const db = scratch().db;
  const long = e(1, 'word '.repeat(60), undefined);
  const out = choosePointers(db, { passed: [long, e(2, 'short note about refunds', 'Refunds')], near: [], skip: new Set(), room: 140 });
  assert.ok(out.lines.every((l) => l.length <= 140));
  assert.ok(out.lines[0] === POINTER_HEAD);
  // Too little room for the head and a line: none.
  assert.deepEqual(choosePointers(db, { passed: [e(3, 'a note', 'Title')], near: [], skip: new Set(), room: 20 }), { lines: [], ids: [] });
  // Pointer lines stay a line (a title keeps no newline).
  assert.ok(!choosePointers(db, { passed: [e(4, 'one\ntwo\nthree four')], near: [], skip: new Set(), room: 500 }).lines.some((l) => l.includes('\n') && !l.startsWith(POINTER_HEAD)));
});

// ---- exploration ------------------------------------------------------------------------------------------------

test('draw: the first note whose draw succeeds is shown, the chance of the i-th is explore·(1 − explore)^i', () => {
  const seq = [0.9, 0.2, 0.1];
  let i = 0;
  const d = draw([{ entry: 1, z: 3 }, { entry: 2, z: 2.5 }, { entry: 3, z: 2 }], 0.5, () => seq[i++]);
  assert.deepEqual(d.map((x) => x.shown), [false, true, false], 'at most one');
  assert.deepEqual(d.map((x) => x.p), [0.5, 0.25, 0.125]);
  assert.equal(i, 2, 'no draw after the first success');
  assert.equal(propensity(0.1, 0), 0.1);
  assert.ok(Math.abs(propensity(0.1, 2) - 0.081) < 1e-12);
  // Over many draws each note is shown as often as its propensity says (unbiased).
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const shown = [0, 0, 0];
  const N = 20000;
  for (let n = 0; n < N; n++) draw([{ entry: 0 }, { entry: 1 }, { entry: 2 }], 0.3, rnd).forEach((x, j) => (shown[j] += x.shown ? 1 : 0));
  shown.forEach((c, j) => assert.ok(Math.abs(c / N - propensity(0.3, j)) < 0.015, `note ${j}: ${c / N} against ${propensity(0.3, j)}`));
});

test('explore: with explore on the notes in the band are drawn and logged with their propensity; off, nothing is logged', async () => {
  await inStore(async (s) => {
    const t = { alphaTurn: 1e-8, pointerBand: 100, startFloor: 0.15 };
    // Off: no log, no table.
    await withTuning({ ...t, pointers: false }, () => messageAdditions(s.db, { key: 'claude:e0', cwd: s.repo, query: retryQuery, cls: 'full', now: NOW }));
    assert.equal(s.db.prepare("select count(*) as n from sqlite_master where name = 'memory_explore'").pluck().get(), 0);
    // On, pointers off: only the drawn note is a pointer. Draws: not the first, the second.
    const seq = [0.9, 0.1];
    let k = 0;
    setExploreRandom(() => seq[k++] ?? 0.99);
    try {
      const text = await withTuning({ ...t, pointers: false, explore: 0.5 }, () => messageAdditions(s.db, { key: 'claude:e1', cwd: s.repo, query: retryQuery, cls: 'full', now: NOW + 5 }));
      const lines = text.split('\n').slice(1);
      assert.equal(lines.length, 1, 'at most one');
      const log = exploreLog(s.db);
      assert.ok(log.length >= 2 && log.every((r) => r.key === 'claude:e1' && r.at === NOW + 5));
      assert.deepEqual(log.slice(0, 3).map((r) => r.shown), [false, true, false]);
      assert.deepEqual(log.slice(0, 3).map((r) => r.p), [0.5, 0.25, 0.125]);
      assert.equal(Number(/^#(\d+)/.exec(lines[0])![1]), log[1].entry, 'the one logged as shown');
      assert.ok(log.every((r) => r.z != null && r.z > 0), 'with how far it stood from the bar');
      assert.equal(givenRefs(s.db, 'claude:e1').has(`p:${log[1].entry}`), true);
    } finally {
      setExploreRandom(null);
    }
  });
});

test('sweepExplore: rows older than keepDays go, newer stay', async () => {
  const s = scratch();
  try {
    const DAY = 86400_000;
    const d = [{ entry: 1, z: 1, p: 0.5, shown: false }];
    logExplore(s.db, 'a', d, NOW - (exploreTuning.keepDays + 1) * DAY);
    logExplore(s.db, 'b', d, NOW - (exploreTuning.keepDays - 1) * DAY);
    logExplore(s.db, 'c', d, NOW);
    assert.equal(exploreTuning.keepDays, 180);
    assert.equal(sweepExplore(s.db, NOW), 1);
    assert.deepEqual(exploreLog(s.db).map((r) => r.key), ['b', 'c']);
    assert.equal(sweepExplore(s.db, NOW), 0);
  } finally {
    s.close();
  }
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 6).join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
void T0;
process.exit(passed === tests.length ? 0 : 1);
