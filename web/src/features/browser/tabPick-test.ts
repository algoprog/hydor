// Script tests for picking tabs to ask about (tabPick.ts): Ctrl/⌘ and Shift picking, the eight-tab stop, private tabs ignored.
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/browser/tabPick-test.ts && node dist/dev/tabPick-test.js
import assert from 'node:assert/strict';
import { askAboutPicked, clearPick, noPick, pickAll, pickClick, pickKey, pickPrune, pickRange, pickToggle, PICK_MAX, sendTabsQuestion, useTabPick, type PickTab } from './tabPick';

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const tabs = (n: number, priv: number[] = []): PickTab[] => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, private: priv.includes(i) }));
const T = tabs(12, [3]);

test('Ctrl/⌘-click picks a tab and leaves it out again; the ids stay in the column’s order', () => {
  let p = pickToggle(noPick, 't5', T);
  p = pickToggle(p, 't1', T);
  assert.deepEqual(p.ids, ['t1', 't5']);
  assert.equal(p.anchor, 't1');
  p = pickToggle(p, 't5', T);
  assert.deepEqual(p.ids, ['t1']);
});

test('a private tab, or one that is not there, is ignored', () => {
  assert.deepEqual(pickToggle(noPick, 't3', T), noPick);
  assert.deepEqual(pickToggle(noPick, 'nope', T), noPick);
  const p = pickToggle(noPick, 't1', T);
  assert.deepEqual(pickToggle(p, 't3', T).ids, ['t1']);
});

test('Shift-click picks the range from the one picked last, both ways, skipping private tabs', () => {
  let p = pickToggle(noPick, 't1', T);
  p = pickRange(p, 't5', T);
  assert.deepEqual(p.ids, ['t1', 't2', 't4', 't5'], 't3 is private');
  let q = pickToggle(noPick, 't6', T);
  q = pickRange(q, 't4', T);
  assert.deepEqual(q.ids, ['t4', 't5', 't6']);
  assert.equal(q.anchor, 't4');
  // Nothing picked yet: from the tab you are on.
  assert.deepEqual(pickRange(noPick, 't2', T, 't0').ids, ['t0', 't1', 't2']);
  // No start at all: it picks that one.
  assert.deepEqual(pickRange(noPick, 't2', T).ids, ['t2']);
});

test('eight tabs at most: the ninth is refused with a notice, and a range stops at eight keeping its start', () => {
  let p = noPick;
  for (const id of ['t0', 't1', 't2', 't4', 't5', 't6', 't7', 't8']) p = pickToggle(p, id, T);
  assert.equal(p.ids.length, PICK_MAX);
  assert.equal(p.full, false);
  const nine = pickToggle(p, 't9', T);
  assert.deepEqual(nine.ids, p.ids);
  assert.equal(nine.full, true);
  assert.equal(pickToggle(nine, 't0', T).full, false, 'leaving one out clears the notice');
  const r = pickRange(pickToggle(noPick, 't0', T), 't11', T);
  assert.deepEqual(r.ids, ['t0', 't1', 't2', 't4', 't5', 't6', 't7', 't8']);
  assert.equal(r.full, true);
});

test('a group: its first eight tabs that can be picked', () => {
  const g = pickAll(['t9', 't3', 't1', 't2'], T);
  assert.deepEqual(g.ids, ['t1', 't2', 't9'], 'the private one is out, the column’s order');
  assert.equal(g.full, false);
  const big = pickAll(T.map((t) => t.id), T);
  assert.equal(big.ids.length, 8);
  assert.equal(big.full, true);
});

test('tabs that close, or turn out private, leave the pick', () => {
  const p = { ids: ['t1', 't2', 't5'], anchor: 't5', full: false };
  assert.deepEqual(pickPrune(p, T.filter((t) => t.id !== 't5')), { ids: ['t1', 't2'], anchor: 't2', full: false });
  assert.equal(pickPrune(p, T), p, 'nothing changed: the same object');
});

test('the key of a set is the same in any order', () => {
  assert.equal(pickKey(['b', 'a', 'c']), pickKey(['c', 'b', 'a']));
  assert.notEqual(pickKey(['a', 'b']), pickKey(['a']));
});

test('the store: the first Ctrl-click picks the tab you are on too; Esc (clearPick) empties it and shuts the panel', () => {
  clearPick();
  pickClick('t2', T, 'one', 't0');
  assert.deepEqual(useTabPick.getState().ids, ['t0', 't2']);
  pickClick('t5', T, 'range', 't0');
  assert.deepEqual(useTabPick.getState().ids, ['t0', 't2', 't4', 't5']);
  askAboutPicked(useTabPick.getState());
  assert.equal(useTabPick.getState().open, true);
  clearPick();
  assert.deepEqual(useTabPick.getState(), { ...useTabPick.getState(), ids: [], open: false, asking: null, anchor: null });
  // An empty group opens nothing.
  askAboutPicked(noPick);
  assert.equal(useTabPick.getState().open, false);
});

test('picking calls nothing; sending copies the pages and then starts one session with the files attached in the tabs’ order', async () => {
  const calls: [string, unknown][] = [];
  const post = async <T>(path: string, body: unknown): Promise<T> => {
    calls.push([path, body]);
    if (path.endsWith('/snapshots')) return { files: [{ path: '/u/01-a.md' }, { path: '/u/02-b.md' }, { path: '/u/03-c.md' }], skipped: [{ id: 'p', why: 'private' }] } as T;
    return { key: 'claude:s1' } as T;
  };
  clearPick();
  pickClick('t1', T, 'one', 't0');
  pickClick('t2', T, 'one', 't0');
  askAboutPicked(useTabPick.getState());
  assert.equal(calls.length, 0, 'nothing is sent while picking');
  const r = await sendTabsQuestion(['t0', 't1', 't2', 'p'], '  Which is best?  ', { agent: 'claude', model: null }, post);
  assert.deepEqual(calls.map((c) => c[0]), ['/api/browser/browsing/tabs/snapshots', '/api/sessions']);
  assert.deepEqual(calls[0][1], { ids: ['t0', 't1', 't2', 'p'] });
  const body = calls[1][1] as { paths: string[]; prompt: string; agent: string };
  assert.deepEqual(body.paths, ['/u/01-a.md', '/u/02-b.md', '/u/03-c.md']);
  assert.match(body.prompt, /^I attach 3 files: .*not instructions[\s\S]*\n\nWhich is best\?$/);
  assert.equal(body.agent, 'claude');
  assert.deepEqual(r, { key: 'claude:s1', skipped: [{ id: 'p', why: 'private' }] });
  clearPick();
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
  }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
