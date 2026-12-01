// Script tests for picking several sessions in the sidebar (selection.ts): a key toggled, a range from the anchor in the
// order the rows show, a range added, what a click on a row does, and what leaves the selection. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/sessions/selection-test.ts && node dist/dev/selection-test.js
import assert from 'node:assert/strict';
import { addRange, clearSelection, clickKind, clickRow, EMPTY, getRows, pruneKeys, rangeKeys, rowClicked, selectRow, setRows, setSelection, toggleKey, toggleRow, unique, useSelection } from './selection';

const order = ['a', 'b', 'c', 'd', 'e', 'f'];

let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('toggling a key adds it, and takes it out when it is there', () => {
  assert.deepEqual(toggleKey([], 'a'), ['a']);
  assert.deepEqual(toggleKey(['a', 'c'], 'b'), ['a', 'c', 'b']);
  assert.deepEqual(toggleKey(['a', 'b', 'c'], 'b'), ['a', 'c']);
});

test('a range runs from the anchor to the row in the order the rows show, either way', () => {
  assert.deepEqual(rangeKeys(order, 'b', 'd'), ['b', 'c', 'd']);
  assert.deepEqual(rangeKeys(order, 'e', 'c'), ['c', 'd', 'e']);
  assert.deepEqual(rangeKeys(order, 'c', 'c'), ['c']);
});

test('a range with no anchor, or an anchor that is not among the rows, is the row alone', () => {
  assert.deepEqual(rangeKeys(order, null, 'c'), ['c']);
  assert.deepEqual(rangeKeys(order, undefined, 'c'), ['c']);
  assert.deepEqual(rangeKeys(order, 'zzz', 'c'), ['c']);
  assert.deepEqual(rangeKeys(order, 'a', 'zzz'), ['zzz']);
});

test('adding a range keeps what was picked, in its places, and puts the new keys after', () => {
  assert.deepEqual(addRange(['f', 'a'], ['a', 'b', 'c']), ['f', 'a', 'b', 'c']);
  assert.deepEqual(addRange([], ['b', 'c']), ['b', 'c']);
  assert.deepEqual(unique(['a', 'b', 'a', 'c', 'b']), ['a', 'b', 'c']);
});

test('sessions that left the list drop out', () => {
  const alive = new Set(['a', 'c']);
  assert.deepEqual(pruneKeys(['a', 'b', 'c'], (k) => alive.has(k)), ['a', 'c']);
  assert.deepEqual(pruneKeys([], () => false), []);
});

test('how a click was made: Ctrl or ⌘ toggles, Shift ranges, both add a range', () => {
  assert.equal(clickKind({}), 'plain');
  assert.equal(clickKind({ ctrlKey: true }), 'toggle');
  assert.equal(clickKind({ metaKey: true }), 'toggle');
  assert.equal(clickKind({ shiftKey: true }), 'range');
  assert.equal(clickKind({ ctrlKey: true, shiftKey: true }), 'addRange');
  assert.equal(clickKind({ metaKey: true, shiftKey: true }), 'addRange');
});

test('Ctrl+click picks a row without opening it and makes it the anchor; again lets it go', () => {
  const r = clickRow(EMPTY, 'b', 'toggle', order);
  assert.deepEqual(r, { sel: { keys: ['b'], anchor: 'b' }, open: false });
  const s = clickRow(r.sel, 'd', 'toggle', order);
  assert.deepEqual(s.sel, { keys: ['b', 'd'], anchor: 'd' });
  const t = clickRow(s.sel, 'd', 'toggle', order);
  assert.deepEqual(t, { sel: { keys: ['b'], anchor: 'd' }, open: false });
});

test('Shift+click picks from the anchor to the row, and replaces what was picked', () => {
  const r = clickRow({ keys: ['a', 'f'], anchor: 'b' }, 'd', 'range', order);
  assert.deepEqual(r, { sel: { keys: ['b', 'c', 'd'], anchor: 'b' }, open: false });
  // Another Shift+click goes from the same anchor.
  assert.deepEqual(clickRow(r.sel, 'a', 'range', order).sel, { keys: ['a', 'b'], anchor: 'b' });
});

test('Shift+click with no anchor starts at the open session when it is listed, else is the row alone', () => {
  assert.deepEqual(clickRow(EMPTY, 'd', 'range', order, 'b').sel, { keys: ['b', 'c', 'd'], anchor: 'b' });
  assert.deepEqual(clickRow(EMPTY, 'd', 'range', order, 'zzz').sel, { keys: ['d'], anchor: 'd' });
  assert.deepEqual(clickRow(EMPTY, 'd', 'range', order, null).sel, { keys: ['d'], anchor: 'd' });
  // An anchor that left the rows counts as none.
  assert.deepEqual(clickRow({ keys: ['x'], anchor: 'x' }, 'c', 'range', order, 'a').sel, { keys: ['a', 'b', 'c'], anchor: 'a' });
});

test('Ctrl+Shift+click adds the range to what was picked', () => {
  const r = clickRow({ keys: ['f'], anchor: 'b' }, 'd', 'addRange', order);
  assert.deepEqual(r, { sel: { keys: ['f', 'b', 'c', 'd'], anchor: 'b' }, open: false });
});

test('a plain click with some picked clears them and opens the session; with none picked it only opens', () => {
  assert.deepEqual(clickRow({ keys: ['a', 'b'], anchor: 'a' }, 'c', 'plain', order), { sel: EMPTY, open: true });
  const r = clickRow(EMPTY, 'c', 'plain', order);
  assert.equal(r.open, true);
  assert.equal(r.sel, EMPTY);
});

test('a tap on a touch screen picks the row while any is picked, and opens it otherwise', () => {
  assert.deepEqual(clickRow({ keys: ['a'], anchor: 'a' }, 'c', 'plain', order, null, true), { sel: { keys: ['a', 'c'], anchor: 'c' }, open: false });
  assert.deepEqual(clickRow({ keys: ['a', 'c'], anchor: 'c' }, 'c', 'plain', order, null, true).sel, { keys: ['a'], anchor: 'c' });
  assert.equal(clickRow(EMPTY, 'c', 'plain', order, null, true).open, true);
});

test('the store: a click on a row is told whether it only picked, with the rows the list published', () => {
  clearSelection();
  setRows(order, 'a');
  assert.deepEqual(getRows(), { order, open: 'a' });
  assert.equal(rowClicked('c', {}), false);
  assert.equal(rowClicked('c', { shiftKey: true }), true);
  assert.deepEqual(useSelection.getState().keys, ['a', 'b', 'c']);
  assert.equal(rowClicked('e', { metaKey: true }), true);
  assert.deepEqual(useSelection.getState().keys, ['a', 'b', 'c', 'e']);
  assert.equal(useSelection.getState().anchor, 'e');
  // A plain click clears and opens.
  assert.equal(rowClicked('d', {}), false);
  assert.deepEqual(useSelection.getState().keys, []);
  toggleRow('b');
  selectRow('c');
  selectRow('c');
  assert.deepEqual(useSelection.getState(), { keys: ['b', 'c'], anchor: 'c' });
  setSelection(['x', 'x', 'y'], 'x');
  assert.deepEqual(useSelection.getState().keys, ['x', 'y']);
  // A touch tap while some are picked picks.
  assert.equal(rowClicked('z', {}, true), true);
  assert.deepEqual(useSelection.getState().keys, ['x', 'y', 'z']);
  clearSelection();
  assert.deepEqual(useSelection.getState().keys, []);
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exit(1);
