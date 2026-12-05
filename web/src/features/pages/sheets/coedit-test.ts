// OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/pages/sheets/coedit-test.ts && node dist/dev/coedit-test.js
// Tests what live editing of a spreadsheet keeps right (coedit.ts): that Undo never takes back what others did (their
// changes are put on older steps of the history when it goes back to them), that the open sheet stays open when sheets
// come and go, and that the selection goes out and comes in as the same JSON.
import assert from 'node:assert/strict';
import type { Workbook } from '@shared/sheets';
import type { LivePeer } from '../../../lib/live-channel';
import { activeAfter, addRemote, boxesOn, bringUp, dotsOn, noRemotes, readSelection, selectionJson, sheetKeys, type Apply } from './coedit';
import { applyPatch, cellsPatch, insertPatch, metaOf, metaPatch, type Patch } from './ops';

const book = (): Workbook => ({ v: 1, sheets: [{ id: 's1', name: 'One', cells: { A1: { v: 1 }, A2: { v: 2 } } }, { id: 's2', name: 'Two', cells: { A1: { v: 'x' } } }] });

/** What the channel's apply does: a change by cell keys and ids, on whatever model it is given. */
const setCell = (sheet: string, key: string, v: number): Apply => (m) => {
  const sh = m.sheets.find((s) => s.id === sheet);
  if (sh) sh.cells[key] = { v };
  return m;
};
const setComment = (sheet: string, text: string): Apply => (m) => {
  const sh = m.sheets.find((s) => s.id === sheet);
  if (sh) sh.comments = [{ id: 'c1', cell: 'A1', thread: [{ id: 't', author: 'o', text, at: 0 }] } as never];
  return m;
};
const removeSheet = (sheet: string): Apply => (m) => ({ ...m, sheets: m.sheets.filter((s) => s.id !== sheet) });

// A step of the history made before another's change gets it when it is gone back to: Undo of a column's width keeps
// the comment somebody put on the sheet after it.
{
  let b = book();
  const r = noRemotes();
  const steps: Patch[] = [];
  const p = metaPatch(b.sheets[0], { cols: { 1: { w: 200 } } })!;
  p.gen = r.gen;
  b = applyPatch(b, p, false);
  steps.push(p);
  const remote = setComment('s1', 'hello');
  b = remote(b);
  addRemote(r, remote, steps);
  assert.equal(r.gen, 1);
  const q = bringUp(steps.pop()!, r)!;
  assert.equal(q.k, 'meta');
  b = applyPatch(b, q, true);
  assert.equal(b.sheets[0].cols, undefined, 'the width is taken back');
  assert.equal(b.sheets[0].comments?.length, 1, 'the comment of the other stays');
  // Redo puts the width back and keeps the comment too.
  b = applyPatch(b, bringUp(q, r)!, false);
  assert.deepEqual(b.sheets[0].cols, { 1: { w: 200 } });
  assert.equal(b.sheets[0].comments?.length, 1);
}

// A whole-workbook step (rows put in) brought up to date: Undo gives back the workbook with the others' cell in it.
{
  let b = book();
  const r = noRemotes();
  const p = insertPatch(b, 0, 'row', 0, 1);
  p.gen = r.gen;
  b = applyPatch(b, p, false);
  assert.equal(b.sheets[0].cells.A2.v, 1);
  const before = structuredClone(p.k === 'book' ? p.before : b);
  const remote = setCell('s2', 'B5', 9);
  b = remote(b);
  addRemote(r, remote, [p]);
  const q = bringUp(p, r)!;
  assert.equal(q.k === 'book' && q.before.sheets[1].cells.B5.v, 9);
  assert.equal(q.k === 'book' && q.after.sheets[1].cells.B5.v, 9);
  b = applyPatch(b, q, true);
  assert.equal(b.sheets[0].cells.A1.v, 1, 'the rows are taken out');
  assert.equal(b.sheets[1].cells.B5.v, 9);
  assert.deepEqual(before.sheets[0].cells, { A1: { v: 1 }, A2: { v: 2 } });
  // Brought up to date once: asking again with nothing new is the same step.
  assert.equal(bringUp(q, r), q);
}

// Changes of others pile up only while a step needs them: with no steps in the history none are kept.
{
  const r = noRemotes();
  addRemote(r, setCell('s1', 'A1', 5), []);
  addRemote(r, setCell('s1', 'A1', 6), []);
  assert.equal(r.gen, 2);
  assert.equal(r.list.length, 0);
  const old: Patch = { k: 'meta', sheet: 's1', before: {}, after: { freeze: { rows: 1 } }, gen: 2 };
  addRemote(r, setCell('s1', 'A2', 7), [old]);
  addRemote(r, setCell('s1', 'A3', 8), [old]);
  assert.equal(r.list.length, 2, 'both come after the step');
  const step: Patch = { k: 'meta', sheet: 's1', before: {}, after: { freeze: { rows: 1 } }, gen: 4 };
  addRemote(r, setCell('s1', 'A4', 9), [step]);
  assert.equal(r.list.length, 1, 'the one the step has had already is let go');
}

// A step on a sheet another removed has nothing left to go back to.
{
  const b = book();
  const r = noRemotes();
  const meta = metaPatch(b.sheets[1], { freeze: { rows: 1 } })!;
  meta.gen = 0;
  const cells = cellsPatch(b, 1, { B1: { v: 3 } })!;
  const remote = removeSheet('s2');
  const after = remote(b);
  addRemote(r, remote, [meta, cells]);
  assert.equal(bringUp(meta, r), null);
  assert.equal(bringUp(cells, r), cells, 'a cell step is as it was (it changes nothing on a sheet that is gone)');
  const multi: Patch = { k: 'multi', list: [meta, cells], gen: 0 };
  const left = bringUp(multi, r);
  assert.deepEqual(left?.k === 'multi' && left.list.map((q) => q.k), ['cells'], 'what was on the sheet that is gone is left out');
  assert.equal(metaOf(b.sheets[0]).freeze, undefined);
}

// The sheet open stays the same sheet when sheets come before it, and the nearest takes its place when it is removed.
{
  assert.equal(activeAfter(['a', 'b', 'c'], 1, ['x', 'a', 'b', 'c']), 2);
  assert.equal(activeAfter(['a', 'b', 'c'], 1, ['a', 'c']), 1, 'the one that came to its place');
  assert.equal(activeAfter(['a', 'b', 'c'], 2, ['a', 'b']), 1, 'the last, when it was the last');
  assert.equal(activeAfter(['a'], 0, ['z']), 0);
  assert.equal(sheetKeys(book()) === sheetKeys(book()), true);
  const b = book();
  b.sheets[0].name = 'Renamed';
  assert.notEqual(sheetKeys(b), sheetKeys(book()));
}

// The selection goes out as JSON and comes back as the same range and cell; what is not one is passed over.
{
  const j = selectionJson('s1', { r1: 1, c1: 1, r2: 4, c2: 3 }, 1, 1);
  assert.deepEqual(j, { sheet: 's1', range: 'B2:D5', cell: 'B2' });
  assert.deepEqual(readSelection(j), { sheet: 's1', x: { r1: 1, c1: 1, r2: 4, c2: 3 }, cell: { r: 1, c: 1 } });
  assert.deepEqual(selectionJson('s1', { r1: 0, c1: 0, r2: 0, c2: 0 }, 0, 0), { sheet: 's1', range: 'A1', cell: 'A1' });
  assert.equal(readSelection(null), null);
  assert.equal(readSelection({ sheet: 1, range: 'A1' }), null);
  assert.equal(readSelection({ sheet: 's1', range: 'nonsense' }), null);
  assert.deepEqual(readSelection({ sheet: 's1', range: 'A1:B2' })?.cell, { r: 0, c: 0 });
}

// The others are drawn on their sheet only (not this browser), and a dot goes on the tab of each other sheet they are on.
{
  const peer = (id: string, sel: unknown, o: Partial<LivePeer> = {}): LivePeer => ({ peerId: id, name: id, color: '#ff0000', self: false, canEdit: true, selection: sel, ...o });
  const peers = [
    peer('me', { sheet: 's1', range: 'A1' }, { self: true }),
    peer('ann', { sheet: 's1', range: 'B2:C3', cell: 'B2' }),
    peer('bob', { sheet: 's2', range: 'A1' }, { canEdit: false, color: '#00ff00' }),
    peer('cy', null),
    peer('di', { sheet: 's2', range: 'oops' }),
  ];
  const on1 = boxesOn(peers, 's1');
  assert.deepEqual(on1.map((b) => [b.key, b.watching]), [['ann', false]]);
  assert.deepEqual(boxesOn(peers, 's2').map((b) => [b.key, b.watching]), [['bob', true]]);
  assert.deepEqual([...dotsOn(peers, 's1')], [['s2', ['#00ff00']]]);
}
console.log('coedit-test: ok');
