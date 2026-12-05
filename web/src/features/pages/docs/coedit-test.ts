// Script tests for what editing a document live with others needs apart from the page (coedit.ts): where words are in the
// model's paths, a caret mapped through a change of another's (and moved to the nearest block left when its own went),
// the selection as it is told and read back, and the undo history kept in step with others' changes. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/pages/docs/coedit-test.ts && node dist/dev/coedit-test.js
import type { Doc, Block } from '@shared/docs';
import type { LivePath } from '../../../lib/live-channel';
import { LATER_MAX, mapPos, mapSelection, nearestLeft, parseSelection, patched, placeIn, runsPath, selectionJson, settle } from './coedit';

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};
const same = (a: unknown, b: unknown, what: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

const para = (id: string, t: string): Block => ({ id, type: 'p', runs: t ? [{ t }] : [] });
const table = (id: string, cells: string[][]): Block => ({ id, type: 'table', rows: cells.map((r) => r.map((t) => ({ runs: t ? [{ t }] : [] }))) });
const doc = (blocks: Block[]): Doc => ({ v: 1, page: { size: 'a4', margin: 25 }, font: 'Arial', size: 11, blocks });
const text = (d: Doc, id: string) => (d.blocks.find((b) => b.id === id) as { runs: { t: string }[] }).runs.map((r) => r.t).join('');

// What the channel's mapOffset says for a change that puts `ins` characters at `at` in the paragraph `id`.
const same_ = (p: LivePath): LivePath | null => p;
const insertion = (id: string, at: number, ins: number) => ({
  mapPath: same_,
  mapOffset: (p: LivePath, o: number) => ((p[1] as { id: string })?.id === id && p[2] === 'runs' ? (o > at ? o + ins : o) : o),
});
const removal = (gone: string[]) => ({ mapPath: same_, mapOffset: (p: LivePath, o: number) => (gone.includes((p[1] as { id: string })?.id) ? -1 : o) });

// ---- paths -----------------------------------------------------------------------------------------------------------
same(runsPath({ b: 'a', o: 3 }), ['blocks', { id: 'a' }, 'runs'], 'a paragraph’s words');
same(runsPath({ b: 't', c: [1, 2], o: 0 }), ['blocks', { id: 't' }, 'rows', 1, 2, 'runs'], 'a table cell’s words');

// ---- a caret through a change ----------------------------------------------------------------------------------------
{
  const old = doc([para('a', 'hello world'), para('b', 'second'), para('c', 'third')]);
  // Another typed 4 characters at 2 in "a": the caret at 6 moves to 10, one at 1 stays.
  const next = doc([para('a', 'heXXXXllo world'), para('b', 'second'), para('c', 'third')]);
  same(mapPos({ b: 'a', o: 6 }, old, next, insertion('a', 2, 4)), { b: 'a', o: 10 }, 'a caret after the change moves on');
  same(mapPos({ b: 'a', o: 1 }, old, next, insertion('a', 2, 4)), { b: 'a', o: 1 }, 'a caret before it stays');
  same(mapPos({ b: 'b', o: 3 }, old, next, insertion('a', 2, 4)), { b: 'b', o: 3 }, 'a caret in another block stays');
  // Its words got shorter than the offset: clamped.
  const short = doc([para('a', 'hi'), para('b', 'second'), para('c', 'third')]);
  same(mapPos({ b: 'a', o: 9 }, old, short, { mapPath: same_, mapOffset: (_p, o) => o }), { b: 'a', o: 2 }, 'a caret past the end of the words goes to the end');
  // Its block went: the end of the one before, else the start of the one after.
  const gone = doc([para('a', 'hello world'), para('c', 'third')]);
  same(mapPos({ b: 'b', o: 3 }, old, gone, removal(['b'])), { b: 'a', o: 11 }, 'a caret in a removed block: the end of the one before');
  const first = doc([para('b', 'second'), para('c', 'third')]);
  same(mapPos({ b: 'a', o: 3 }, old, first, removal(['a'])), { b: 'b', o: 0 }, 'a removed first block: the start of the next');
  const only = doc([para('x', '')]);
  same(mapPos({ b: 'a', o: 3 }, old, only, removal(['a', 'b', 'c'])), { b: 'x', o: 0 }, 'everything went: the start of what is there');
  // Two blocks went together: the nearest one left, going outwards.
  const two = doc([para('a', 'hello world')]);
  same(mapPos({ b: 'c', o: 2 }, old, two, removal(['b', 'c'])), { b: 'a', o: 11 }, 'two blocks went: the nearest left');
  // Equal distance: the one before wins; a table before it is entered at its last cell.
  const withTable = doc([table('t', [['x', 'yy']]), para('b', 'second'), para('c', 'third')]);
  const noB = doc([table('t', [['x', 'yy']]), para('c', 'third')]);
  same(nearestLeft(withTable, noB, 'b'), { b: 't', c: [0, 1], o: 2 }, 'a table’s last cell, after a removed block');
}
{
  // A cell: its words are in the rows' path; a row that went moves the caret to the table's start.
  const old = doc([table('t', [['one', 'two'], ['three', 'four']])]);
  const mapOffset = (p: LivePath, o: number) => (p.length === 6 && p[3] === 1 && p[4] === 0 ? o + 2 : o);
  const next = doc([table('t', [['one', 'two'], ['xxthree', 'four']])]);
  same(mapPos({ b: 't', c: [1, 0], o: 3 }, old, next, { mapPath: same_, mapOffset }), { b: 't', c: [1, 0], o: 5 }, 'a caret in a table cell, mapped by the cell’s path');
  // A row put in above the caret's row (the channel's mapPath moves its index by one); the offset is of the original path.
  const rowIn = doc([table('t', [['one', 'two'], ['new', 'row'], ['three', 'four']])]);
  const mapPath = (p: LivePath): LivePath | null => (p[2] === 'rows' && typeof p[3] === 'number' && p[3] >= 1 ? [p[0], p[1], p[2], p[3] + 1, ...p.slice(4)] : p);
  const orig: LivePath[] = [];
  const inRow = { mapPath, mapOffset: (p: LivePath, o: number) => (orig.push(p), o) };
  same(mapPos({ b: 't', c: [1, 1], o: 2 }, old, rowIn, inRow), { b: 't', c: [2, 1], o: 2 }, 'a row put in above: the caret’s row is one more');
  same(orig[0], ['blocks', { id: 't' }, 'rows', 1, 1, 'runs'], 'and its offset is mapped on the original path');
  same(mapPos({ b: 't', c: [0, 1], o: 1 }, old, rowIn, inRow), { b: 't', c: [0, 1], o: 1 }, 'a row below: the caret stays');
  same(mapSelection({ block: 't', offset: 1, cell: [1, 0], focusBlock: 't', focusOffset: 2, focusCell: [1, 1] }, old, rowIn, inRow), { block: 't', offset: 1, cell: [2, 0], focusBlock: 't', focusOffset: 2, focusCell: [2, 1] }, 'another’s cells move with the rows too');
  // A row taken out (mapPath says null): the table's start.
  const gone = doc([table('t', [['one', 'two']])]);
  same(mapPos({ b: 't', c: [1, 1], o: 2 }, old, gone, { mapPath: (p) => (p[3] === 1 ? null : p), mapOffset: (_p, o) => o }), { b: 't', c: [0, 0], o: 0 }, 'its row taken out: the table’s start');
  const rowGone = doc([table('t', [['one', 'two']])]);
  const p = mapPos({ b: 't', c: [1, 1], o: 2 }, old, rowGone, { mapPath: same_, mapOffset: (_p, o) => o });
  same(p, { b: 't', c: [0, 0], o: 0 }, 'a cell that went: the table’s start');
  // The block is no longer one with words (a table now a paragraph).
  const turned = doc([para('t', 'plain')]);
  same(mapPos({ b: 't', c: [0, 0], o: 1 }, old, turned, { mapPath: same_, mapOffset: (_p, o) => o }), { b: 't', o: 0 }, 'a table made a paragraph: its start');
}

// ---- the selection as it is told -------------------------------------------------------------------------------------
{
  same(selectionJson({ a: { b: 'a', o: 3 }, f: { b: 'a', o: 3 } }), { block: 'a', offset: 3 }, 'a caret: a block and an offset');
  same(selectionJson({ a: { b: 'a', o: 3 }, f: { b: 'b', o: 1 } }), { block: 'a', offset: 3, focusBlock: 'b', focusOffset: 1 }, 'a stretch: where it ends too');
  same(selectionJson({ a: { b: 't', c: [1, 2], o: 0 }, f: { b: 't', c: [0, 0], o: 4 } }), { block: 't', offset: 0, cell: [1, 2], focusBlock: 't', focusOffset: 4, focusCell: [0, 0] }, 'in a table: the cells');
  same(selectionJson(null), null, 'nothing');
  same(selectionJson({ a: { b: 'a', o: 1 }, f: { b: 'a', o: 1 } }, 'img'), { block: 'img', offset: 0, picked: true }, 'a picture picked');
  const s = parseSelection({ block: 'a', offset: 3, focusBlock: 'b', focusOffset: 1 })!;
  same([s.a, s.f, s.picked], [{ b: 'a', o: 3 }, { b: 'b', o: 1 }, false], 'read back');
  const c = parseSelection({ block: 'a', offset: 3 })!;
  ok(c.a === c.f, 'a caret: the same place both ends');
  ok(parseSelection(null) === null && parseSelection({ block: 3, offset: 1 }) === null && parseSelection({ block: 'a', offset: NaN }) === null && parseSelection('x') === null, 'what is no selection is none');
  same(parseSelection({ block: 'a', offset: -4.7, cell: [1, -1] })!.a, { b: 'a', o: 0 }, 'a bad offset or cell is made right');
  // Their caret kept where their words are while their editor catches up.
  const old = doc([para('a', 'hello world')]);
  const next = doc([para('a', 'heXXXXllo world')]);
  same(mapSelection({ block: 'a', offset: 6, focusBlock: 'a', focusOffset: 8 }, old, next, insertion('a', 2, 4)), { block: 'a', offset: 10, focusBlock: 'a', focusOffset: 12 }, 'another’s stretch moves with the words');
  same(mapSelection({ block: 'a', offset: 6 }, old, next, insertion('a', 2, 4)), { block: 'a', offset: 10 }, 'another’s caret too');
  same(mapSelection({ block: 'img', offset: 0, picked: true }, old, next, insertion('a', 2, 4)), { block: 'img', offset: 0, picked: true }, 'a picked picture is left as it is');
  same(mapSelection(null, old, next, insertion('a', 2, 4)), null, 'no selection stays none');
}
{
  const d = doc([para('a', 'abc'), table('t', [['x']])]);
  same(placeIn(d, { b: 'a', o: 9 }), { b: 'a', o: 3 }, 'clamped');
  same(placeIn(d, { b: 't', c: [0, 0], o: 1 }), { b: 't', c: [0, 0], o: 1 }, 'a cell’s place is kept');
  ok(placeIn(d, { b: 'zz', o: 0 }) === null && placeIn(d, { b: 't', c: [3, 3], o: 0 }) === null && placeIn(d, { b: 'a', c: [0, 0], o: 0 }) === null, 'a place that is not there');
}

// ---- the undo history ------------------------------------------------------------------------------------------------
{
  // Another's change (an edit of block "b", and a new block after it) goes on an older version once it is gone back to, so
  // undoing one's own typing in "a" leaves what the other wrote.
  const start = doc([para('a', 'abc'), para('b', 'beta')]);
  const mine = doc([para('a', 'abcXYZ'), para('b', 'beta')]);
  const theirs = (m: Doc): Doc => ({ ...m, blocks: [...m.blocks.map((b) => (b.id === 'b' ? para('b', 'beta!') : b)), para('n', 'new')] });
  let step = { doc: start, later: undefined as ((m: Doc) => Doc)[] | undefined };
  const now = theirs(mine);
  step = patched(step, theirs);
  ok(step.doc === start && step.later?.length === 1, 'the older version is not touched until it is gone back to');
  const back = settle(step);
  same([text(back, 'a'), text(back, 'b'), back.blocks.length], ['abc', 'beta!', 3], 'undo: my words go, theirs stay');
  ok(text(now, 'a') === 'abcXYZ', 'and the one shown keeps both');
  ok(settle({ doc: start }) === start, 'a step with nothing of others’ is its document itself');
  // Several changes go on in the order they were made.
  let s2 = { doc: start, later: undefined as ((m: Doc) => Doc)[] | undefined };
  s2 = patched(s2, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.id === 'b' ? para('b', text(m, 'b') + '1') : b)) }));
  s2 = patched(s2, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.id === 'b' ? para('b', text(m, 'b') + '2') : b)) }));
  same(text(settle(s2), 'b'), 'beta12', 'in the order they came');
  // A long run of them is put on the version, so the lists stay short, with the same result.
  let s3 = { doc: start, later: undefined as ((m: Doc) => Doc)[] | undefined };
  for (let i = 0; i < LATER_MAX * 2 + 5; i++) s3 = patched(s3, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.id === 'b' ? para('b', text(m, 'b') + '.') : b)) }));
  ok((s3.later?.length ?? 0) <= LATER_MAX, `the lists stay short (${s3.later?.length})`);
  same(text(settle(s3), 'b').length, 'beta'.length + LATER_MAX * 2 + 5, 'and none is lost');
  // A document that ends in a picture gets its last paragraph back.
  const pic: Block = { id: 'p', type: 'image', src: 'naget-asset:x', w: 0.5 };
  const s4 = patched({ doc: start, later: undefined as ((m: Doc) => Doc)[] | undefined }, (m) => ({ ...m, blocks: [...m.blocks, pic] }));
  same(settle(s4).blocks.map((b) => b.type), ['p', 'p', 'image', 'p'], 'the page always ends in a paragraph');
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
