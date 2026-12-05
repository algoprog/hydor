// Unit & property-based tests for shared/collab.ts (OT convergence, cursor mapping, diffs, model ops, colors).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/collab-test.ts
//   DATA_DIR=/tmp/ht-p2 node dist/dev/collab-test.js
import {
  PEER_COLORS,
  applyModelOp,
  applyTextChanges,
  diffToTextChanges,
  mapPosition,
  peerColor,
  transformTextChanges,
  type TextChanges,
} from './collab.ts';

let passed = 0;
let failed = 0;

function ok(cond: unknown, label: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

function eq(a: unknown, b: unknown, label: string) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  if (same) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}\n  got:  ${JSON.stringify(a)}\n  want: ${JSON.stringify(b)}`);
  }
}

function throws(fn: () => unknown, label: string) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  ok(threw, label);
}

// ---- applyTextChanges ----------------------------------------------------------------------------------------------
eq(applyTextChanges('hello world', []), 'hello world', 'applyTextChanges: empty changes');
eq(applyTextChanges('hello world', [{ from: 5, to: 5, insert: ' brave' }]), 'hello brave world', 'applyTextChanges: insert');
eq(applyTextChanges('hello world', [{ from: 5, to: 11, insert: '' }]), 'hello', 'applyTextChanges: delete');
eq(
  applyTextChanges('alpha beta gamma', [
    { from: 0, to: 5, insert: 'ALPHA' },
    { from: 11, to: 16, insert: 'GAMMA!' },
  ]),
  'ALPHA beta GAMMA!',
  'applyTextChanges: multi-change batch',
);
throws(() => applyTextChanges('abc', [{ from: -1, to: 1, insert: '' }]), 'applyTextChanges: negative from throws');
throws(() => applyTextChanges('abc', [{ from: 1, to: 4, insert: '' }]), 'applyTextChanges: out of bounds to throws');
throws(
  () =>
    applyTextChanges('abcdef', [
      { from: 1, to: 4, insert: '' },
      { from: 3, to: 5, insert: 'x' },
    ]),
  'applyTextChanges: overlapping changes throw',
);

// ---- transformTextChanges: classic edge cases ----------------------------------------------------------------------
{
  const doc = 'hello';
  const a: TextChanges = [{ from: 5, to: 5, insert: ' world' }];
  const b: TextChanges = [{ from: 5, to: 5, insert: '!' }];

  // priority = 'left' -> a wins tie (goes first)
  const aAfterB_right = transformTextChanges(a, b, 'right');
  const bAfterA_left = transformTextChanges(b, a, 'left');
  eq(applyTextChanges(applyTextChanges(doc, b), aAfterB_right), 'hello! world', 'same-offset insert: right -> b before a');
  eq(applyTextChanges(applyTextChanges(doc, a), bAfterA_left), 'hello! world', 'same-offset insert: left symmetry');

  const aAfterB_left = transformTextChanges(a, b, 'left');
  const bAfterA_right = transformTextChanges(b, a, 'right');
  eq(applyTextChanges(applyTextChanges(doc, b), aAfterB_left), 'hello world!', 'same-offset insert: left -> a before b');
  eq(applyTextChanges(applyTextChanges(doc, a), bAfterA_right), 'hello world!', 'same-offset insert: right symmetry');
}

{
  // Overlapping deletes
  const doc = '0123456789';
  const a: TextChanges = [{ from: 2, to: 6, insert: '' }]; // deletes 2345
  const b: TextChanges = [{ from: 4, to: 8, insert: '' }]; // deletes 4567
  const a1 = transformTextChanges(a, b, 'right');
  const b1 = transformTextChanges(b, a, 'left');
  eq(applyTextChanges(applyTextChanges(doc, b), a1), '0189', 'overlapping deletes: A after B');
  eq(applyTextChanges(applyTextChanges(doc, a), b1), '0189', 'overlapping deletes: B after A');
}

{
  // Insert inside deleted range
  const doc = '0123456';
  const a: TextChanges = [{ from: 3, to: 3, insert: 'XYZ' }];
  const b: TextChanges = [{ from: 1, to: 5, insert: '' }];
  const a1 = transformTextChanges(a, b, 'right');
  const b1 = transformTextChanges(b, a, 'left');
  eq(applyTextChanges(applyTextChanges(doc, b), a1), '0XYZ56', 'insert inside deleted range: A after B');
  eq(applyTextChanges(applyTextChanges(doc, a), b1), '0XYZ56', 'insert inside deleted range: B after A');
}

{
  // Replacement inside larger delete vs larger delete
  const doc = 'abcdefgh';
  const a: TextChanges = [{ from: 2, to: 5, insert: 'XX' }];
  const b: TextChanges = [{ from: 1, to: 7, insert: 'Y' }];
  const a1 = transformTextChanges(a, b, 'right');
  const b1 = transformTextChanges(b, a, 'left');
  eq(
    applyTextChanges(applyTextChanges(doc, b), a1),
    applyTextChanges(applyTextChanges(doc, a), b1),
    'replacement inside larger replacement converges',
  );
}

{
  // Multi-change batches
  const doc = 'one two three four five';
  const a: TextChanges = [
    { from: 0, to: 3, insert: '1' },
    { from: 8, to: 13, insert: '3' },
    { from: 19, to: 23, insert: '5' },
  ];
  const b: TextChanges = [
    { from: 4, to: 7, insert: 'TWO' },
    { from: 14, to: 18, insert: 'FOUR' },
  ];
  const a1 = transformTextChanges(a, b, 'right');
  const b1 = transformTextChanges(b, a, 'left');
  eq(applyTextChanges(applyTextChanges(doc, b), a1), '1 TWO 3 FOUR 5', 'disjoint multi-change batches A after B');
  eq(applyTextChanges(applyTextChanges(doc, a), b1), '1 TWO 3 FOUR 5', 'disjoint multi-change batches B after A');
}

{
  // Empty changes
  const a: TextChanges = [{ from: 2, to: 4, insert: 'z' }];
  eq(transformTextChanges([], a, 'left'), [], 'empty A transforms to []');
  eq(transformTextChanges(a, [], 'left'), a, 'empty B keeps A unchanged');
}

// ---- Randomized property-based TP1 convergence tests (300 pairs) ---------------------------------------------------
{
  let seed = 0x12345678;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const randInt = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const randStr = (len: number) => {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789 \n';
    let s = '';
    for (let i = 0; i < len; i++) s += chars[randInt(0, chars.length - 1)];
    return s;
  };
  const randChanges = (docLen: number): TextChanges => {
    const count = randInt(0, 5);
    const out: TextChanges = [];
    let cursor = 0;
    for (let k = 0; k < count && cursor <= docLen; k++) {
      const from = randInt(cursor, docLen);
      const to = randInt(from, Math.min(docLen, from + 8));
      const insert = rand() < 0.35 ? '' : randStr(randInt(0, 6));
      if (to > from || insert.length > 0) {
        out.push({ from, to, insert });
      }
      cursor = to;
    }
    return out;
  };

  let allConverged = true;
  for (let trial = 0; trial < 300; trial++) {
    const doc = randStr(randInt(0, 40));
    const a = randChanges(doc.length);
    const b = randChanges(doc.length);

    const docA = applyTextChanges(doc, a);
    const docB = applyTextChanges(doc, b);

    const ab1 = applyTextChanges(docB, transformTextChanges(a, b, 'right'));
    const ba1 = applyTextChanges(docA, transformTextChanges(b, a, 'left'));

    const ab2 = applyTextChanges(docB, transformTextChanges(a, b, 'left'));
    const ba2 = applyTextChanges(docA, transformTextChanges(b, a, 'right'));

    if (ab1 !== ba1 || ab2 !== ba2) {
      allConverged = false;
      console.error(`TP1 divergence at trial ${trial}:`, { doc, a, b, ab1, ba1, ab2, ba2 });
      break;
    }
  }
  ok(allConverged, 'TP1 randomized convergence over 300 trials (both priorities)');
}

// ---- mapPosition ---------------------------------------------------------------------------------------------------
{
  const changes: TextChanges = [
    { from: 2, to: 2, insert: 'XX' },
    { from: 5, to: 8, insert: 'Y' },
  ];
  eq(mapPosition(1, changes, 1), 1, 'mapPosition before change');
  eq(mapPosition(2, changes, -1), 2, 'mapPosition at insert with assoc -1');
  eq(mapPosition(2, changes, 1), 4, 'mapPosition at insert with assoc 1');
  eq(mapPosition(5, changes, -1), 7, 'mapPosition at delete start');
  eq(mapPosition(6, changes, -1), 7, 'mapPosition inside delete with assoc -1');
  eq(mapPosition(6, changes, 1), 8, 'mapPosition inside delete with assoc 1');
  eq(mapPosition(8, changes, 1), 8, 'mapPosition at delete end');
  eq(mapPosition(10, changes, 1), 10, 'mapPosition after all changes');
}

// ---- diffToTextChanges ---------------------------------------------------------------------------------------------
{
  const cases: [string, string][] = [
    ['same', 'same'],
    ['', 'hello'],
    ['hello', ''],
    ['hello world', 'hello brave world'],
    ['abcdef', 'abXYZef'],
    ['foo\nbar\nbaz', 'foo\nqux\nbaz'],
  ];
  for (const [before, after] of cases) {
    const diff = diffToTextChanges(before, after);
    eq(applyTextChanges(before, diff), after, `diffToTextChanges roundtrip: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  }
}

// ---- applyModelOp --------------------------------------------------------------------------------------------------
{
  const book = { v: 1, sheets: [{ id: 's1', name: 'Sheet1', cells: { A1: { v: 'Item' } } }] };
  const updated = applyModelOp(book, { kind: 'sheet-cell', sheetId: 's1', ref: 'B1', value: { v: 42 } }) as any;
  eq(updated.sheets[0].cells.B1, { v: 42 }, 'applyModelOp: sheet-cell sets cell');
  ok(book.sheets[0].cells['B1' as keyof typeof book.sheets[0]['cells']] === undefined, 'applyModelOp: does not mutate input workbook');

  const cleared = applyModelOp(updated, { kind: 'sheet-cell', sheetId: 's1', ref: 'B1', value: null }) as any;
  ok(!('B1' in cleared.sheets[0].cells), 'applyModelOp: sheet-cell null deletes cell');

  const doc = { v: 1, blocks: [{ id: 'b1', type: 'para', runs: [{ t: 'hi' }] }] };
  const doc2 = applyModelOp(doc, { kind: 'doc-block', blockId: 'b1', block: { id: 'b1', type: 'para', runs: [{ t: 'hello' }] } }) as any;
  eq(doc2.blocks[0].runs[0].t, 'hello', 'applyModelOp: doc-block updates existing block');
  const doc3 = applyModelOp(doc2, { kind: 'doc-block', blockId: 'b2', block: { type: 'para', runs: [{ t: 'new' }] } }) as any;
  eq(doc3.blocks.length, 2, 'applyModelOp: doc-block appends new block');
  eq(doc3.blocks[1].id, 'b2', 'applyModelOp: doc-block sets id');

  const deck = { v: 1, slides: [{ id: 'sl1', els: [], notes: 'a' }] };
  const deck2 = applyModelOp(deck, { kind: 'slide-patch', slideId: 'sl1', slide: { notes: 'updated' } }) as any;
  eq(deck2.slides[0].notes, 'updated', 'applyModelOp: slide-patch merges partial slide');
  eq(deck2.slides[0].els, [], 'applyModelOp: slide-patch keeps existing els');

  const diag = { v: 1, pages: [{ id: 'p1', name: 'Page 1', items: [] }], grid: 10 };
  const diag2 = applyModelOp(diag, { kind: 'diagram-patch', model: { grid: 20 } }) as any;
  eq(diag2.grid, 20, 'applyModelOp: diagram-patch merges top-level fields');
  eq(diag2.pages.length, 1, 'applyModelOp: diagram-patch keeps pages when omitted');
}

// ---- PEER_COLORS & peerColor ---------------------------------------------------------------------------------------
eq(PEER_COLORS.length, 8, 'PEER_COLORS has 8 colors');
ok(PEER_COLORS.includes(peerColor('alice')), 'peerColor returns color from PEER_COLORS');
eq(peerColor('alice'), peerColor('alice'), 'peerColor is deterministic');

console.log(`shared/collab-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
