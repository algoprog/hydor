// Tests for shared/collab-model.ts: diff and apply, concurrent edits of documents, slides, spreadsheets and diagrams
// merged both ways, carets mapped, and a randomized convergence test: several browsers editing at once through a
// simulated server, with deliveries interleaved at random, reconnects and agents' saves, all ending equal.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/collab-model-test.ts
//   DATA_DIR=/tmp/ht-cm node dist/dev/collab-model-test.js
import {
  LiveSync,
  applyPatch,
  applyRich,
  cleanPatch,
  commentOnly,
  commentOp,
  deepEqual,
  diffModel,
  diffRich,
  diffText,
  isProse,
  textField,
  mapOffset,
  mapPath,
  modelHash,
  rebase,
  stableJson,
  touched,
  transformPatch,
  transformPatches,
  type Patch,
} from './collab-model.ts';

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
  if (deepEqual(a, b)) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}\n  got:  ${stableJson(a)}\n  want: ${stableJson(b)}`);
  }
}

type Any = any;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Both orders of two concurrent edits of `base` (A taken first by the server, then B): they must end the same. */
function merge(base: unknown, a: unknown, b: unknown, label: string): Any {
  const pa = diffModel(base, a);
  const pb = diffModel(base, b);
  const server = applyPatch(applyPatch(base, pa), transformPatch(pb, pa, true));
  const atB = applyPatch(applyPatch(base, pb), transformPatch(pa, pb, false));
  eq(atB, server, `${label}: both orders end the same`);
  return server;
}

// ---- diff and apply ---------------------------------------------------------------------------------------------------
{
  const base = { v: 1, title: 'A plan', blocks: [{ id: 'b1', type: 'p', runs: [{ t: 'Hello world' }] }, { id: 'b2', type: 'p', runs: [] }] };
  const next = clone(base);
  next.blocks[0].runs = [{ t: 'Hello ' }, { t: 'big', b: true } as Any, { t: ' world' }];
  next.blocks.push({ id: 'b3', type: 'p', runs: [{ t: 'New' }] });
  (next as Any).font = 'Inter';
  const p = diffModel(base, next);
  eq(applyPatch(base, p), next, 'diff then apply gives the next model');
  eq(base.blocks[0].runs, [{ t: 'Hello world' }], 'apply leaves the model given as it was');
  ok(p.some((o) => o.o === 'rich') && p.some((o) => o.o === 'ins') && p.some((o) => o.o === 'set'), 'a rich change, an insert and a set');
  eq(diffModel(base, clone(base)), [], 'equal models: an empty patch');
  // Runs split differently are the same words and looks: nothing to send.
  eq(diffRich([{ t: 'ab' }, { t: 'c' }], [{ t: 'abc' }]), [], 'runs split differently: no change');
  eq(applyRich([{ t: 'ab', b: true }, { t: 'cd' }], [{ r: 1 }, { r: 2, a: { b: null, i: true } }]), [{ t: 'a', b: true }, { t: 'bc', i: true }, { t: 'd' }], 'looks changed over a range');
  eq(applyRich([{ t: 'x' }, { t: 'a+b', math: true }, { t: 'c+d', math: true }], [{ r: 1 }, { r: 3 }, { d: 3 }]), [{ t: 'x' }, { t: 'a+b', math: true }], 'equations stay apart');
  eq(applyRich([{ t: '' }], []), [{ t: '' }], 'an empty run kept');
  eq(diffText('the cat sat', 'the dog sat'), [{ from: 4, to: 7, insert: 'dog' }], 'a text diff');
  eq(diffText('abcXdefYghi', 'abcdefghi'), [{ from: 3, to: 4, insert: '' }, { from: 7, to: 8, insert: '' }], 'a text diff in two places');
  // Lists: moves and removals.
  const l0 = { items: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, n: 0 })) };
  const l1 = { items: ['e', 'b', 'x', 'a', 'd'].map((id) => ({ id, n: id === 'b' ? 1 : 0 })) };
  const lp = diffModel(l0, l1);
  eq(applyPatch(l0, lp), l1, 'list: moves, a removal, an insert, a change');
}

// ---- strings: words or values -------------------------------------------------------------------------------------------
{
  ok(isProse('Hello world', 'Hello there world'), 'words: a text op');
  ok(isProse('これは日本語の文章です。スペースがありません。とても長い', 'これは日本語の文章です。スペースがありません。とても長いね'), 'long text without spaces: a text op');
  ok(!isProse('#ff0000', '#00ff00'), 'a colour: set');
  ok(!isProse('heading1', 'heading2'), 'a short token: set');
  ok(!isProse('data:image/png;base64,AAAA', 'data:image/png;base64,BBBB with'), 'a data address: set');
  ok(!isProse('a8f7c6d5e4b3a2918f7e6d5c4b3a2910', 'a8f7c6d5e4b3a2918f7e6d5c4b3a2911'), 'a long id: set');
  const p = diffModel({ color: '#ff0000', text: 'The quick fox' }, { color: '#00ff00', text: 'The quick brown fox' });
  eq(p.map((o) => o.o).sort(), ['set', 'text'], 'colour set, words as text');
}

// ---- strings: the field decides first (people typing at once in one field both keep their words) ---------------------------
{
  const deck = { slides: [{ id: 's1', notes: 'n', els: [{ id: 't', type: 'table', rows: [['Name', 'Age'], ['Ann', '30']] }] }] };
  const a = clone(deck);
  a.slides[0].notes = 'nAAAAAA';
  const b = clone(deck);
  b.slides[0].notes = 'nBBBBBB';
  const m = merge(deck, a, b, 'speaker notes typed at once');
  ok(m.slides[0].notes.includes('AAAAAA') && m.slides[0].notes.includes('BBBBBB') && m.slides[0].notes.length === 13, `speaker notes: both people's words kept (${m.slides[0].notes})`);
  // Notes and a label not there yet (empty notes, a new shape): the first words of two people both stay.
  const bare = { slides: [{ id: 's1', els: [] as Any[] }], pages: [{ id: 'g1', items: [{ id: 'x', shape: 'rect' }] }] };
  const na = clone(bare) as Any;
  na.slides[0].notes = 'a1a2';
  na.pages[0].items[0].text = 'X1';
  const nb = clone(bare) as Any;
  nb.slides[0].notes = 'b1b2';
  nb.pages[0].items[0].text = 'Y2';
  eq(diffModel(bare, na).map((o) => o.o), ['text', 'text'], 'a text field not there yet gets text, not a set');
  const nm = merge(bare, na, nb, 'notes and a label started at once');
  ok(['a1a2b1b2', 'b1b2a1a2'].includes(nm.slides[0].notes), `notes not there yet: both kept (${nm.slides[0].notes})`);
  ok(['X1Y2', 'Y2X1'].includes(nm.pages[0].items[0].text), `a label not there yet: both kept (${nm.pages[0].items[0].text})`);
  const colour = diffModel({ id: 'x' }, { id: 'x', color: '#fff' });
  eq(colour.map((o) => o.o), ['set'], 'a colour not there yet is still set whole');
  const ta = clone(deck);
  ta.slides[0].els[0].rows[1][0] = 'Anna';
  const tb = clone(deck);
  tb.slides[0].els[0].rows[1][0] = 'Ann B';
  tb.slides[0].els[0].rows[1][1] = '31';
  const tm = merge(deck, ta, tb, 'a slide table');
  eq(tm.slides[0].els[0].rows[1], ['Anna B', '31'], "a slide table's cells: each merged as text");
  const dia = { pages: [{ id: 'g1', name: 'P', items: [{ id: 'x', text: '', rows: ['+ id', '+ name'] }] }] };
  const da = clone(dia);
  da.pages[0].items[0].text = 'X1';
  da.pages[0].items[0].rows[0] = '+ id: int';
  da.pages[0].name = 'P1';
  const db = clone(dia);
  db.pages[0].items[0].text = 'Y2';
  db.pages[0].items[0].rows[1] = '+ name: str';
  db.pages[0].name = 'P2';
  const dm = merge(dia, da, db, 'a diagram label typed at once');
  ok(['X1Y2', 'Y2X1'].includes(dm.pages[0].items[0].text), `a diagram label: both kept (${dm.pages[0].items[0].text})`);
  eq(dm.pages[0].items[0].rows, ['+ id: int', '+ name: str'], "a diagram item's rows: each merged");
  ok(['P12', 'P21'].includes(dm.pages[0].name), `a diagram page's name: merged (${dm.pages[0].name})`);
  const wb = { sheets: [{ id: 's1', name: 'One', cells: { A1: { v: 'hello world' }, B1: { f: '=A1&" there"' } } }] };
  const wa = clone(wb);
  wa.sheets[0].cells.A1.v = 'hello big world';
  wa.sheets[0].cells.B1.f = '=A1&" here and there"';
  const wbb = clone(wb);
  wbb.sheets[0].cells.A1.v = 'hello small world';
  wbb.sheets[0].cells.B1.f = '=UPPER(A1)';
  const wm = merge(wb, wa, wbb, 'a cell typed at once');
  eq([wm.sheets[0].cells.A1.v, wm.sheets[0].cells.B1.f], ['hello small world', '=UPPER(A1)'], "a sheet's cells: the last input wins whole (no merged formula)");
  ok(!textField(['slides', { id: 's1' }, 'els', { id: 'e' }, 'color'], 'red and blue', 'red and green') && textField(['x', 'title'], 'a', 'b'), 'a colour is set even with spaces; a title is text even when short');
}

// ---- two people typing in the same paragraph --------------------------------------------------------------------------
{
  const base = { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'The fox jumps.' }] }] };
  const a = clone(base);
  a.blocks[0].runs = [{ t: 'The ' }, { t: 'quick', b: true } as Any, { t: ' fox jumps.' }];
  const b = clone(base);
  b.blocks[0].runs = [{ t: 'The fox jumps ' }, { t: 'high', i: true } as Any, { t: '.' }];
  const m = merge(base, a, b, 'typing in one paragraph');
  eq(m.blocks[0].runs, [{ t: 'The ' }, { t: 'quick', b: true }, { t: ' fox jumps ' }, { t: 'high', i: true }, { t: '.' }], 'both keep their words and looks');
  // Both at the same place: the one the server took first stays first.
  const c = clone(base);
  c.blocks[0].runs = [{ t: 'The fox jumps.AAA' }];
  const d = clone(base);
  d.blocks[0].runs = [{ t: 'The fox jumps.BBB' }];
  eq(merge(base, c, d, 'same place').blocks[0].runs, [{ t: 'The fox jumps.AAABBB' }], 'inserts at one place: server order');
}

// ---- format vs. type in the same range ---------------------------------------------------------------------------------
{
  const base = { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'make this bold' }] }] };
  const a = clone(base);
  a.blocks[0].runs = [{ t: 'make ' }, { t: 'this bold', b: true } as Any];
  const b = clone(base);
  b.blocks[0].runs = [{ t: 'make this very bold' }];
  const m = merge(base, a, b, 'format vs type');
  eq(m.blocks[0].runs, [{ t: 'make ' }, { t: 'this ', b: true }, { t: 'very ' }, { t: 'bold', b: true }], 'the range bold, the typed words as they were typed');
  // Two looks on one range: the later wins for the key both set, each keeps its own other keys.
  const c = clone(base);
  c.blocks[0].runs = [{ t: 'make this bold', color: '#ff0000', b: true } as Any];
  const d = clone(base);
  d.blocks[0].runs = [{ t: 'make this bold', color: '#0000ff', i: true } as Any];
  eq(merge(base, c, d, 'two looks').blocks[0].runs, [{ t: 'make this bold', color: '#0000ff', b: true, i: true }], 'looks: last writer per key');
}

// ---- delete a block while another edits it ------------------------------------------------------------------------------
{
  const base = { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'one' }] }, { id: 'p2', type: 'p', runs: [{ t: 'two words' }] }, { id: 'p3', type: 'p', runs: [{ t: 'three' }] }] };
  const a = clone(base);
  a.blocks.splice(1, 1);
  const b = clone(base);
  b.blocks[1].runs = [{ t: 'two more words' }];
  (b.blocks[1] as Any).style = 'h2';
  b.blocks.splice(2, 0, { id: 'p4', type: 'p', runs: [{ t: 'after two' }] });
  const m = merge(base, a, b, 'remove vs edit');
  eq(
    m.blocks.map((x: Any) => x.id),
    ['p1', 'p4', 'p3'],
    'the block is gone, its edits dropped, the one put after it takes its place',
  );
}

// ---- move vs edit; move vs move ---------------------------------------------------------------------------------------
{
  const base = { blocks: ['a', 'b', 'c', 'd'].map((id) => ({ id, type: 'p', runs: [{ t: `block ${id}` }] })) };
  const a = clone(base);
  a.blocks = [a.blocks[2], a.blocks[0], a.blocks[1], a.blocks[3]];
  const b = clone(base);
  b.blocks[2].runs = [{ t: 'block c edited here' }];
  const m = merge(base, a, b, 'move vs edit');
  eq(m.blocks.map((x: Any) => x.id), ['c', 'a', 'b', 'd'], 'moved');
  eq(m.blocks[0].runs, [{ t: 'block c edited here' }], 'and edited');
  const c = clone(base);
  c.blocks = [c.blocks[1], c.blocks[2], c.blocks[3], c.blocks[0]];
  const d = clone(base);
  d.blocks = [d.blocks[0], d.blocks[3], d.blocks[1], d.blocks[2]];
  merge(base, c, d, 'two moves');
  const e = clone(base);
  e.blocks = [e.blocks[0], e.blocks[2], e.blocks[1], e.blocks[3]];
  const f = clone(base);
  f.blocks.splice(1, 1);
  f.blocks.splice(1, 0, { id: 'n', type: 'p', runs: [] });
  merge(base, e, f, 'move vs remove and insert by it');
}

// ---- cell edits in the same sheet ---------------------------------------------------------------------------------------
{
  const base = { v: 1, sheets: [{ id: 's1', name: 'Sheet1', cells: { A1: { v: 'Item' }, B1: { v: 'Price' } } }] };
  const a = clone(base);
  (a.sheets[0].cells as Any).A2 = { v: 'Apples' };
  (a.sheets[0].cells as Any).B1 = { v: 'Cost' };
  const b = clone(base);
  (b.sheets[0].cells as Any).B2 = { v: 3.5 };
  (b.sheets[0].cells as Any).B1 = { v: 'Price (€)', s: { b: true } };
  const m = merge(base, a, b, 'cells');
  eq(m.sheets[0].cells.A2, { v: 'Apples' }, 'one cell from each');
  eq(m.sheets[0].cells.B2, { v: 3.5 }, 'and the other');
  eq(m.sheets[0].cells.B1.s, { b: true }, 'a look on a cell another changed');
  const c = clone(base);
  (c.sheets[0].cells as Any).C1 = { v: 'Total' };
  const d = clone(base);
  d.sheets.push({ id: 's2', name: 'Sheet2', cells: {} } as Any);
  const m2 = merge(base, c, d, 'cell vs new sheet');
  eq([m2.sheets.length, m2.sheets[0].cells.C1?.v], [2, 'Total'], 'both');
}

// ---- concurrent element moves on a slide --------------------------------------------------------------------------------
{
  const el = (id: string, x: number) => ({ id, type: 'text', x, y: 10, w: 100, h: 40, paras: [{ runs: [{ t: `Text ${id}` }] }] });
  const base = { v: 1, slides: [{ id: 's1', els: [el('e1', 10), el('e2', 200), el('e3', 400)] }] };
  const a = clone(base);
  a.slides[0].els[0].x = 50;
  a.slides[0].els[0].y = 80;
  a.slides[0].els = [a.slides[0].els[1], a.slides[0].els[0], a.slides[0].els[2]];
  const b = clone(base);
  b.slides[0].els[0].x = 30;
  b.slides[0].els[1].paras[0].runs = [{ t: 'Text e2 and more' }];
  b.slides[0].els = [b.slides[0].els[0], b.slides[0].els[2], b.slides[0].els[1]];
  const m = merge(base, a, b, 'slide elements');
  eq(m.slides[0].els.find((e: Any) => e.id === 'e1').x, 30, 'the later move wins its x');
  eq(m.slides[0].els.find((e: Any) => e.id === 'e1').y, 80, 'the other keeps its y');
  eq(m.slides[0].els.find((e: Any) => e.id === 'e2').paras[0].runs, [{ t: 'Text e2 and more' }], 'typing kept');
  // A new paragraph (the paragraphs change length): set whole, the later wins.
  const c = clone(base);
  c.slides[0].els[2].paras.push({ runs: [{ t: 'second' }] });
  const d = clone(base);
  d.slides[0].els[2].paras[0].runs = [{ t: 'Text e3!' }];
  merge(base, c, d, 'paragraphs added vs typing');
}

// ---- diagram items added and removed ------------------------------------------------------------------------------------
{
  const shape = (id: string, x: number, text = '') => ({ id, type: 'shape', shape: 'rect', x, y: 0, w: 80, h: 40, ...(text ? { text } : {}) });
  const base = { v: 1, pages: [{ id: 'pg1', name: 'Page 1', items: [shape('n1', 0, 'Start here'), shape('n2', 200, 'End')] }] };
  const a = clone(base);
  a.pages[0].items.push({ id: 'e1', type: 'edge', from: { id: 'n1' }, to: { id: 'n2' } } as Any);
  a.pages[0].items.splice(1, 1);
  const b = clone(base);
  b.pages[0].items[1].x = 260;
  b.pages[0].items.push(shape('n3', 400, 'Another step'));
  b.pages[0].items[0].text = 'Start right here';
  const m = merge(base, a, b, 'diagram');
  eq(m.pages[0].items.map((i: Any) => i.id).sort(), ['e1', 'n1', 'n3'], 'removed one gone, both added there');
  eq(m.pages[0].items[0].text, 'Start right here', 'words in a shape merged');
}

// ---- tables: cells by index while the table keeps its size --------------------------------------------------------------
{
  const cell = (t: string) => ({ runs: [{ t }] });
  const base = { blocks: [{ id: 't1', type: 'table', rows: [[cell('a b'), cell('c d')], [cell('e f'), cell('g h')]] }] };
  const a = clone(base);
  a.blocks[0].rows[0][1].runs = [{ t: 'c d and more' }];
  const b = clone(base);
  b.blocks[0].rows[0][1].runs = [{ t: 'start c d' }];
  b.blocks[0].rows[1][0].runs = [{ t: 'e f g' }];
  const m = merge(base, a, b, 'table cells');
  eq(m.blocks[0].rows[0][1].runs, [{ t: 'start c d and more' }], 'two people in one cell');
}

// ---- carets: mapOffset and touched ---------------------------------------------------------------------------------------
{
  const base = { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'Hello world' }] }, { id: 'p2', type: 'p', runs: [{ t: 'Bye' }] }], title: 'short' };
  const next = clone(base);
  next.blocks[0].runs = [{ t: 'Oh, Hello world' }];
  next.blocks.splice(1, 1);
  next.title = 'x';
  const p = diffModel(base, next);
  const path = ['blocks', { id: 'p1' }, 'runs'];
  eq(mapOffset(p, path, 6), 10, 'an offset after the insert moves');
  eq(mapOffset(p, path, 0), 4, 'at the insert: after it');
  eq(mapOffset(p, path, 0, -1), 0, 'at the insert, assoc -1: before');
  eq(mapOffset(p, ['blocks', { id: 'p2' }, 'runs'], 2), -1, 'a removed block: -1');
  eq(mapOffset(p, ['title'], 4), 1, 'a value set: as far as its length');
  eq(mapOffset(p, ['blocks', { id: 'zz' }, 'runs'], 3), 3, 'untouched: as it was');
  ok(touched(p, path), 'touched: the paragraph');
  ok(touched(p, ['blocks']), 'touched: the list');
  ok(touched(p, ['blocks', { id: 'p2' }, 'runs']), 'touched: inside a removed block');
  ok(!touched(diffModel(base, { ...base, title: 'long title here' }), path), 'not touched');
}

// ---- mapOffset, on the paths the editors pass (Docs, Slides, Diagram) ---------------------------------------------------------
{
  // Docs: a paragraph's runs, counted in characters of their words (a formula counts as its source's characters).
  const doc = {
    blocks: [
      { id: 'p1', type: 'p', runs: [{ t: 'Hello ' }, { t: 'x^2', math: true }, { t: ' world', b: true }] },
      { id: 't1', type: 'table', rows: [[{ runs: [{ t: 'a1' }] }, { runs: [{ t: 'b1' }] }], [{ runs: [{ t: 'a2 cell' }] }, { runs: [{ t: 'b2' }] }]] },
    ],
  };
  const para = ['blocks', { id: 'p1' }, 'runs'];
  const typed = clone(doc);
  typed.blocks[0].runs = [{ t: 'Oh, Hello ' }, { t: 'x^2', math: true }, { t: ' big world', b: true }];
  const tp = diffModel(doc, typed);
  ok(tp.some((o) => o.o === 'rich' && JSON.stringify(o.p) === JSON.stringify(para)), 'Docs: a paragraph changes by rich steps on its runs');
  eq([mapOffset(tp, para, 2), mapOffset(tp, para, 7), mapOffset(tp, para, 10)], [6, 11, 18], 'Docs: carets in a paragraph, through words added before them and a formula');
  const cell = ['blocks', { id: 't1' }, 'rows', 1, 0, 'runs'];
  const inCell = clone(doc);
  (inCell.blocks[1].rows as Any)[1][0].runs = [{ t: 'the a2 cell' }];
  eq(mapOffset(diffModel(doc, inCell), cell, 3), 7, 'Docs: a table cell (rows by index)');
  const rowAdded = clone(doc);
  (rowAdded.blocks[1].rows as Any).unshift([{ runs: [{ t: 'new' }] }, { runs: [{ t: '' }] }]);
  const ra = mapOffset(diffModel(doc, rowAdded), cell, 6);
  ok(ra >= 0 && ra <= 6, 'Docs: rows added (set whole): the caret stays within the cell now there');
  // Slides: speaker notes (a string) and a paragraph's runs in an element.
  const deck = { slides: [{ id: 's1', notes: 'Say hello to everyone', els: [{ id: 'e1', paras: [{ runs: [{ t: 'Title words' }] }, { runs: [{ t: 'Second' }] }] }] }] };
  const notes = ['slides', { id: 's1' }, 'notes'];
  const said = clone(deck);
  said.slides[0].notes = 'Please say hello to everyone';
  eq(mapOffset(diffModel(deck, said), notes, 4), 11, 'Slides: speaker notes');
  const run0 = ['slides', { id: 's1' }, 'els', { id: 'e1' }, 'paras', 0, 'runs'];
  const titled = clone(deck);
  titled.slides[0].els[0].paras[0].runs = [{ t: 'Title' }, { t: ' and more', i: true } as Any, { t: ' words' }];
  eq(mapOffset(diffModel(deck, titled), run0, 8), 17, "Slides: a paragraph's runs in an element");
  const split = clone(deck);
  split.slides[0].els[0].paras.splice(0, 1, { runs: [{ t: 'Title' }] }, { runs: [{ t: ' words' }] });
  // A split: the paragraph pairs with the part most like it (' words'), the other part is put in before it.
  const run1 = ['slides', { id: 's1' }, 'els', { id: 'e1' }, 'paras', 1, 'runs'];
  eq([mapPath(diffModel(deck, split), run0), mapOffset(diffModel(deck, split), run0, 8)], [run1, 3], 'Slides: a paragraph split: the caret goes with its words, into the paragraph now after');
  const second = ['slides', { id: 's1' }, 'els', { id: 'e1' }, 'paras', 1, 'runs'];
  eq([mapPath(diffModel(deck, split), second), mapOffset(diffModel(deck, split), second, 2)], [['slides', { id: 's1' }, 'els', { id: 'e1' }, 'paras', 2, 'runs'], 2], 'Slides: the paragraph after a split moves down one');
  // Diagram: an item's text.
  const d = { pages: [{ id: 'g1', items: [{ id: 'a', text: 'Start here' }] }] };
  const label = ['pages', { id: 'g1' }, 'items', { id: 'a' }, 'text'];
  const relabel = clone(d);
  relabel.pages[0].items[0].text = 'Start right here';
  eq(mapOffset(diffModel(d, relabel), label, 7), 13, "Diagram: an item's text");
  const gone = clone(d);
  gone.pages[0].items = [];
  eq(mapOffset(diffModel(d, gone), label, 3), -1, 'Diagram: an item taken away: -1');
}

// ---- LiveSync never trusts identity: the same object changed in place is a change each time --------------------------------
{
  const wb = { sheets: [{ id: 's1', cells: {} as Record<string, { v: string }> }] };
  const sync = new LiveSync(wb);
  wb.sheets[0].cells.A1 = { v: 'one' };
  const first = sync.edit(wb);
  wb.sheets[0].cells.A3 = { v: 'three' };
  const second = sync.edit(wb);
  wb.sheets[0].cells.A1.v = 'one, again';
  const third = sync.edit(wb);
  ok(first.length === 1 && second.length === 1 && third.length === 1, 'LiveSync: each change of one object changed in place is found');
  ok(sync.local !== wb && sync.local.sheets[0].cells.A1 !== wb.sheets[0].cells.A1, 'LiveSync: it keeps a copy of its own');
  wb.sheets[0].cells.A3.v = 'changed after';
  eq((second[0] as { v: unknown }).v, { v: 'three' }, 'LiveSync: what is to be sent does not change with the object');
}

// ---- touched, on the paths the editors ask about -----------------------------------------------------------------------------
{
  const wb = { sheets: [{ id: 's1', name: 'One', cells: { A1: { v: 1 } } }, { id: 's2', name: 'Two', cells: {} }], names: ['a', 'b'] };
  const cells = ['sheets', { id: 's1' }, 'cells'];
  const cell = clone(wb);
  cell.sheets[0].cells = { A1: { v: 2 } };
  ok(touched(diffModel(wb, cell), cells), "touched: a sheet's cells, by a cell");
  const other = clone(wb);
  (other.sheets[1].cells as Any).B2 = { v: 3 };
  ok(!touched(diffModel(wb, other), cells), "not touched: another sheet's cells");
  const named = clone(wb);
  named.names[1] = 'c';
  ok(touched(diffModel(wb, named), ['names']) && !touched(diffModel(wb, named), cells), 'touched: a list by index, and only it');
  ok(touched([{ o: 'set', p: ['sheets'], v: [] }], cells), 'touched: an ancestor replaced');
  ok(touched([{ o: 'rm', p: ['sheets'], id: 's1', from: null }], cells), 'touched: the sheet taken away');
  const d = { pages: [{ id: 'g1', items: [{ id: 'a', text: 'Box one' }, { id: 'b', text: 'Box two' }] }] };
  const item = ['pages', { id: 'g1' }, 'items', { id: 'a' }];
  const moved = clone(d);
  moved.pages[0].items.reverse();
  const mv = diffModel(d, moved);
  ok(mv.some((o) => o.o === 'mv') && !touched(mv, item) && touched(mv, ['pages', { id: 'g1' }, 'items']), 'a move: the list is touched, not the item moved');
  const typed = clone(d);
  typed.pages[0].items[0].text = 'Box one, and more';
  const tp = diffModel(d, typed);
  ok(touched(tp, item) && !touched(tp, ['pages', { id: 'g1' }, 'items', { id: 'b' }]), "touched: an item by its text, not the one beside it");
  eq([mapOffset(tp, [...item, 'text'], 3), mapOffset(tp, [...item, 'text'], 7)], [3, 17], "an item's text: a caret before the words added stays, one where they go moves after them");
}

// ---- the editor's undo history gets others' changes too (LiveSync) --------------------------------------------------------
{
  const base = { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'abc' }] }] };
  const s = new LiveSync<Any>(base);
  s.reset(base, 0);
  const mine = clone(base);
  mine.blocks[0].runs = [{ t: 'abcdef' }];
  s.edit(mine);
  const out = s.outgoing()!;
  ok(out && out.baseRev === 0 && out.seq === 1, 'a batch to send');
  // Another's change taken first by the server.
  const theirs = transformPatch(diffModel(base, { blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'XYZabc' }] }] }), [], true);
  const r = s.remote(theirs, 1);
  eq(applyPatch(mine, r).blocks[0].runs, [{ t: 'XYZabcdef' }], 'the remote change over mine');
  ok(s.ack(1, 2), 'ack');
  eq(s.shadow, s.local, 'after the ack: the room as here');
  // Reset with what the server has: nothing to deliver.
  eq(s.reset(clone(s.local), 2, 1), [], 'reset with the same model: nothing');
}

// ---- reconnect: a batch in flight taken or not -------------------------------------------------------------------------
{
  const base = { text: 'one two three' };
  const s = new LiveSync<Any>(base);
  s.reset(base, 0);
  s.edit({ text: 'one two three four' });
  const out = s.outgoing()!;
  s.edit({ text: 'zero one two three four' });
  // The server took it (lastSeq 1), and someone else changed the start meanwhile.
  const server = applyPatch(applyPatch(base, out.patch), diffModel({ text: 'one two three four' }, { text: 'One two three four' }));
  const r = s.reset(server, 2, 1);
  eq(s.local, { text: 'zero One two three four' }, 'taken: not sent again, the other change comes in');
  ok(r.length > 0, 'delivered as a remote change');
  const back = s.outgoing()!;
  eq(applyPatch(server, back.patch), s.local, 'the rest goes on top');
  // Not taken: sent again.
  const t = new LiveSync<Any>(base);
  t.reset(base, 0);
  t.edit({ text: 'one two three four' });
  t.outgoing();
  t.reset(base, 0, 0);
  eq(applyPatch(base, t.outgoing()!.patch), { text: 'one two three four' }, 'not taken: sent again');
  // lastSeq unknown (the server started again): the nearer reading.
  const u = new LiveSync<Any>(base);
  u.reset(base, 0);
  u.edit({ text: 'one two three four' });
  u.outgoing();
  u.reset({ text: 'one two three four' }, 5);
  eq([u.local, u.busy], [{ text: 'one two three four' }, false], 'unknown: taken, as the room has it');
}

// ---- patches from the wire ---------------------------------------------------------------------------------------------
{
  ok(cleanPatch([{ o: 'set', p: ['a'], v: 1 }, { o: 'rich', p: ['r'], c: [{ r: 2, a: { b: true } }, { i: [{ t: 'x' }] }, { d: 1 }] }]), 'a good patch');
  ok(!cleanPatch([{ o: 'nope', p: [] }]), 'an unknown op');
  ok(!cleanPatch([{ o: 'del', p: [] }]), 'del of the root');
  ok(!cleanPatch({}), 'not an array');
  ok(!cleanPatch([{ o: 'ins', p: ['x'], after: null, v: { n: 1 } }]), 'an insert without an id');
}

// ---- randomized convergence -----------------------------------------------------------------------------------------------

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = ReturnType<typeof rng>;
const pick = <T>(r: Rand, xs: T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: Rand, n: number) => Math.floor(r() * n);
let idN = 0;
const newId = (r: Rand) => `i${(idN++).toString(36)}${int(r, 1000)}`;
const WORDS = ['the ', 'fox ', 'a', 'b', ' ', 'jumps', 'über ', '日本', 'x', '\n', 'over', '. '];
const LOOKS: Any[] = [{}, {}, { b: true }, { i: true }, { color: '#ff0000' }, { b: true, i: true }, { link: 'https://example.com' }];

/** Words typed into runs at a place, with a look (as an editor does: characters, then joined). */
function typeRuns(runs: Any[], at: number, text: string, look: Any): Any[] {
  const chars: { c: string; a: Any; atom: number }[] = [];
  let atomN = 0;
  for (const r of runs) {
    const { t, ...a } = r;
    const atom = a.math || a.cite ? ++atomN : 0;
    for (const c of t) chars.push({ c, a, atom });
  }
  const ins = [...text].map((c) => ({ c, a: look, atom: look.math ? -1 : 0 }));
  chars.splice(Math.min(at, chars.length), 0, ...ins);
  return regroup(chars);
}
function regroup(chars: { c: string; a: Any; atom: number }[]): Any[] {
  const out: Any[] = [];
  let lastAtom = -2;
  for (const ch of chars) {
    const last = out[out.length - 1];
    if (last && ch.atom === lastAtom && ch.atom >= 0 && stableJson((({ t, ...a }) => a)(last)) === stableJson(ch.a)) last.t += ch.c;
    else out.push({ t: ch.c, ...ch.a });
    lastAtom = ch.atom;
  }
  return out;
}
function cutRuns(runs: Any[], from: number, to: number): Any[] {
  const chars: { c: string; a: Any; atom: number }[] = [];
  let atomN = 0;
  for (const r of runs) {
    const { t, ...a } = r;
    const atom = a.math ? ++atomN : 0;
    for (const c of t) chars.push({ c, a, atom });
  }
  chars.splice(from, Math.max(0, to - from));
  return regroup(chars);
}
function lookRuns(runs: Any[], from: number, to: number, look: Any): Any[] {
  const chars: { c: string; a: Any; atom: number }[] = [];
  let atomN = 0;
  let i = 0;
  for (const r of runs) {
    const { t, ...a } = r;
    const atom = a.math ? ++atomN : 0;
    for (const c of t) {
      chars.push({ c, a: i >= from && i < to && !atom ? { ...a, ...look } : a, atom });
      i++;
    }
  }
  return regroup(chars);
}
const runsLen = (runs: Any[]) => runs.reduce((n, r) => n + r.t.length, 0);

function editRuns(r: Rand, runs: Any[]): Any[] {
  const n = runsLen(runs);
  const k = r();
  if (k < 0.55 || n === 0) return typeRuns(runs, int(r, n + 1), pick(r, WORDS), r() < 0.04 ? { math: true } : pick(r, LOOKS));
  if (k < 0.8) {
    const from = int(r, n);
    return cutRuns(runs, from, from + 1 + int(r, 4));
  }
  const from = int(r, n);
  return lookRuns(runs, from, from + 1 + int(r, 6), pick(r, LOOKS.slice(2)));
}

/** A random change of an id list, made by `make`/`edit` for its items. */
function editList(r: Rand, list: Any[], make: () => Any, edit: (x: Any) => void, weights = [0.15, 0.1, 0.1]) {
  const k = r();
  if (k < weights[0] || list.length === 0) list.splice(int(r, list.length + 1), 0, make());
  else if (k < weights[0] + weights[1] && list.length > 1) list.splice(int(r, list.length), 1);
  else if (k < weights[0] + weights[1] + weights[2] && list.length > 1) {
    const [x] = list.splice(int(r, list.length), 1);
    list.splice(int(r, list.length + 1), 0, x);
  } else edit(pick(r, list));
}

const KINDS: Record<string, { make: (r: Rand) => Any; edit: (r: Rand, m: Any) => void }> = {
  doc: {
    make: (r) => ({
      v: 1,
      font: 'Inter',
      blocks: [
        ...[0, 1].map(() => ({ id: newId(r), type: 'p', runs: [{ t: 'Some words here' }] })),
        { id: newId(r), type: 'table', rows: [0, 1, 2].map((y) => [0, 1].map((x) => ({ runs: [{ t: `cell ${y}${x}` }] }))) },
        { id: newId(r), type: 'p', runs: [{ t: 'After the table' }] },
      ],
      comments: [],
    }),
    edit: (r, m) => {
      const k = r();
      if (k < 0.08) {
        m.comments ??= [];
        editList(r, m.comments, () => ({ id: newId(r), text: 'a note', by: 'user' }), (c) => (c.text = c.text + (r() < 0.5 ? ' yes' : '!')), [0.4, 0.3, 0.1]);
        return;
      }
      if (k < 0.12) {
        m.font = pick(r, ['Inter', 'Georgia', 'Arial']);
        return;
      }
      editList(
        r,
        m.blocks,
        () =>
          r() < 0.15
            ? { id: newId(r), type: 'table', rows: [[{ runs: [{ t: 'a b' }] }, { runs: [] }], [{ runs: [] }, { runs: [{ t: 'c' }] }]] }
            : { id: newId(r), type: r() < 0.7 ? 'p' : 'li', runs: r() < 0.5 ? [] : [{ t: 'new block' }] },
        (b) => {
          if (b.type === 'table') {
            // Rows and columns put in and taken out anywhere (by index: a table's rows and cells have no ids), and typing.
            const q = r();
            const width = Math.max(1, ...b.rows.map((row: Any[]) => row.length));
            if (q < 0.12) b.rows.splice(int(r, b.rows.length + 1), 0, Array.from({ length: width }, () => ({ runs: [] })));
            else if (q < 0.22 && b.rows.length > 1) b.rows.splice(int(r, b.rows.length), 1);
            else if (q < 0.27) {
              const at = int(r, width + 1);
              for (const row of b.rows) row.splice(at, 0, { runs: [] });
            } else if (q < 0.32 && width > 1) {
              const at = int(r, width);
              for (const row of b.rows) if (row.length > 1) row.splice(at, 1);
            } else {
              const row = pick(r, b.rows.filter((x: Any[]) => x.length)) as Any[] | undefined;
              if (!row) return;
              const cell = pick(r, row);
              cell.runs = editRuns(r, cell.runs);
            }
            return;
          }
          const q = r();
          if (q < 0.1) b.style = pick(r, ['h1', 'h2', 'quote']);
          else if (q < 0.14) delete b.style;
          else if (q < 0.18) b.align = pick(r, ['center', 'right']);
          else b.runs = editRuns(r, b.runs);
        },
      );
    },
  },
  deck: {
    make: (r) => ({
      v: 1,
      slides: [0, 1].map(() => ({ id: newId(r), els: [0, 1].map(() => ({ id: newId(r), type: 'text', x: 10, y: 10, w: 100, h: 50, paras: [{ runs: [{ t: 'Title text' }] }] })) })),
    }),
    edit: (r, m) => {
      editList(
        r,
        m.slides,
        () => ({ id: newId(r), els: [] }),
        (s) =>
          editList(
            r,
            s.els,
            () => ({ id: newId(r), type: r() < 0.6 ? 'text' : 'shape', x: int(r, 900), y: int(r, 500), w: 100, h: 50, paras: [{ runs: [{ t: '' }] }] }),
            (e) => {
              // Two people taking out its last paragraphs at once can leave a text box with none.
              if (!e.paras.length) e.paras.push({ runs: [] });
              const q = r();
              if (q < 0.25) {
                e.x = int(r, 900);
                e.y = int(r, 500);
              } else if (q < 0.31) e.w = 20 + int(r, 300);
              else if (q < 0.35) e.paras.splice(int(r, e.paras.length + 1), 0, { runs: [{ t: 'more' }] });
              else if (q < 0.38 && e.paras.length > 1) e.paras.splice(int(r, e.paras.length), 1);
              else if (q < 0.46) {
                // Enter inside a paragraph: split in two at a character.
                const i = int(r, e.paras.length);
                const para = e.paras[i];
                const n = runsLen(para.runs);
                const at = int(r, n + 1);
                e.paras.splice(i, 1, { ...para, runs: cutRuns(para.runs, at, n) }, { ...para, runs: cutRuns(para.runs, 0, at) });
              } else if (q < 0.51 && e.paras.length > 1) {
                // Backspace at a paragraph's start: joined to the one before.
                const i = int(r, e.paras.length - 1);
                e.paras.splice(i, 2, { ...e.paras[i], runs: cutRuns([...e.paras[i].runs, ...e.paras[i + 1].runs], 0, 0) });
              } else if (q < 0.53) e.fill = pick(r, ['accent', '#00ff00']);
              else if (q < 0.55) (pick(r, e.paras) as Any).align = pick(r, ['center', 'right']);
              else {
                const para = pick(r, e.paras) as Any;
                para.runs = editRuns(r, para.runs);
              }
            },
            [0.12, 0.08, 0.15],
          ),
        [0.05, 0.03, 0.06],
      );
    },
  },
  sheet: {
    make: (r) => ({ v: 1, sheets: [{ id: newId(r), name: 'Sheet1', cells: { A1: { v: 'Item' }, B1: { v: 'Price' } } }] }),
    edit: (r, m) => {
      const k = r();
      if (k < 0.05) {
        m.sheets.push({ id: newId(r), name: `Sheet${m.sheets.length + 1}`, cells: {} });
        return;
      }
      if (k < 0.07 && m.sheets.length > 1) {
        m.sheets.splice(int(r, m.sheets.length), 1);
        return;
      }
      if (!m.sheets.length) m.sheets.push({ id: newId(r), name: 'Sheet1', cells: {} });
      const s = pick(r, m.sheets) as Any;
      if (k < 0.1) {
        s.name = pick(r, ['Data', 'Costs', 'Sheet one', 'Q1 numbers']);
        return;
      }
      const ref = pick(r, ['A', 'B', 'C']) + (1 + int(r, 4));
      const q = r();
      if (q < 0.15) delete s.cells[ref];
      else if (q < 0.4) s.cells[ref] = { v: int(r, 100) };
      else if (q < 0.55) s.cells[ref] = { ...(s.cells[ref] ?? {}), s: { b: r() < 0.5 } };
      else if (q < 0.65) s.cells[ref] = { f: `SUM(A1:A${1 + int(r, 9)})` };
      else {
        const cur = s.cells[ref]?.v;
        const text = typeof cur === 'string' ? cur : 'some words';
        const at = int(r, text.length + 1);
        s.cells[ref] = { ...(s.cells[ref] ?? {}), v: text.slice(0, at) + pick(r, WORDS) + text.slice(at) };
      }
    },
  },
  diagram: {
    make: (r) => ({
      v: 1,
      pages: [
        {
          id: newId(r),
          name: 'Page 1',
          items: [
            ...[0, 1, 2].map((i) => ({ id: newId(r), type: 'shape', shape: 'rect', x: i * 100, y: 0, w: 80, h: 40, text: 'A step' })),
            { id: newId(r), type: 'class', x: 0, y: 200, w: 160, h: 90, text: 'Person', rows: ['name: string', 'age: number'] },
          ],
        },
      ],
    }),
    edit: (r, m) => {
      if (r() < 0.04) {
        editList(r, m.pages, () => ({ id: newId(r), name: 'Another page', items: [] }), (p) => (p.name = p.name + ' 2'), [0.4, 0.3, 0.3]);
        return;
      }
      if (!m.pages.length) m.pages.push({ id: newId(r), name: 'Page 1', items: [] });
      const page = pick(r, m.pages) as Any;
      editList(
        r,
        page.items,
        () =>
          r() < 0.3 && page.items.length > 1
            ? { id: newId(r), type: 'edge', from: { id: (pick(r, page.items) as Any).id }, to: { id: (pick(r, page.items) as Any).id }, points: [[0, 0], [10, 10]] }
            : { id: newId(r), type: 'shape', shape: pick(r, ['rect', 'ellipse']), x: int(r, 800), y: int(r, 600), w: 80, h: 40 },
        (it) => {
          const q = r();
          if (q < 0.35) {
            it.x = int(r, 800);
            it.y = int(r, 600);
          } else if (q < 0.45) it.style = { fill: pick(r, ['#ff0000', '#00ff00']), stroke: '#000000' };
          else if (q < 0.5 && it.points) it.points = [...it.points, [int(r, 100), int(r, 100)]];
          else if (q < 0.75 && it.rows) {
            // A class's rows (strings, no ids): put in, taken out, typed in.
            const k = r();
            if (k < 0.3 || !it.rows.length) it.rows.splice(int(r, it.rows.length + 1), 0, pick(r, ['id: string', 'email: string', 'save()']));
            else if (k < 0.5) it.rows.splice(int(r, it.rows.length), 1);
            else {
              const i = int(r, it.rows.length);
              const t: string = it.rows[i];
              const at = int(r, t.length + 1);
              it.rows[i] = t.slice(0, at) + pick(r, WORDS) + t.slice(at);
            }
          } else {
            const t: string = it.text ?? '';
            const at = int(r, t.length + 1);
            it.text = r() < 0.75 ? t.slice(0, at) + pick(r, WORDS) + t.slice(at) : t.slice(0, at) + t.slice(at + 1 + int(r, 3));
          }
        },
        [0.12, 0.1, 0.1],
      );
    },
  },
};

interface SimServer {
  model: Any;
  rev: number;
  history: { rev: number; patch: Patch }[];
  seqs: Map<string, number>;
}
type ToClient = { t: 'ack'; seq: number; rev: number } | { t: 'patch'; rev: number; patch: Patch } | { t: 'check'; rev: number; hash: string };
type ToServer = { seq: number; baseRev: number; patch: Patch; clientId: string };

interface SimClient {
  id: string;
  sync: LiveSync<Any>;
  inbox: ToClient[];
  outbox: ToServer[];
  online: boolean;
}

function trial(kind: string, seed: number, nClients: number, steps: number): string | null {
  const r = rng(seed);
  const spec = KINDS[kind];
  const start = spec.make(r);
  const server: SimServer = { model: clone(start), rev: 0, history: [], seqs: new Map() };
  const clients: SimClient[] = [];
  for (let i = 0; i < nClients; i++) {
    const sync = new LiveSync<Any>(clone(start));
    // Some edit before they join (the editor opened the page as it was saved).
    if (r() < 0.3) {
      const m = clone(sync.local);
      spec.edit(r, m);
      sync.edit(m);
    }
    sync.reset(clone(server.model), server.rev);
    clients.push({ id: `c${i}`, sync, inbox: [], outbox: [], online: true });
  }
  const broadcast = (rev: number, patch: Patch, except?: string) => {
    for (const c of clients) if (c.online && c.id !== except) c.inbox.push({ t: 'patch', rev, patch: clone(patch) });
  };
  const serverTake = (msg: ToServer, from: SimClient) => {
    const minBase = server.history.length ? server.history[0].rev - 1 : server.rev;
    if (msg.baseRev < minBase || msg.baseRev > server.rev) throw new Error('baseRev out of range');
    const p = rebase(msg.patch, server.history.filter((h) => h.rev > msg.baseRev).map((h) => h.patch));
    server.model = applyPatch(server.model, p);
    server.rev++;
    server.history.push({ rev: server.rev, patch: p });
    server.seqs.set(msg.clientId, msg.seq);
    if (from.online) from.inbox.push({ t: 'ack', seq: msg.seq, rev: server.rev });
    broadcast(server.rev, p, msg.clientId);
  };
  const external = () => {
    const m = clone(server.model);
    spec.edit(r, m);
    spec.edit(r, m);
    const p = diffModel(server.model, m);
    if (!p.length) return;
    server.model = applyPatch(server.model, p);
    server.rev++;
    server.history.push({ rev: server.rev, patch: p });
    broadcast(server.rev, p);
  };
  const deliver = (c: SimClient) => {
    const msg = c.inbox.shift()!;
    if (msg.t === 'ack') c.sync.ack(msg.seq, msg.rev);
    else if (msg.t === 'patch') c.sync.remote(msg.patch, msg.rev);
    else if (!c.sync.inStep(msg.rev, msg.hash)) throw new Error(`${c.id} out of step at rev ${msg.rev}`);
  };
  const reconnect = (c: SimClient) => {
    // In flight both ways: lost (a batch on its way may or may not have reached the server).
    if (c.outbox.length && r() < 0.5) serverTake(c.outbox.shift()!, c);
    c.outbox = [];
    c.inbox = [];
    c.sync.reset(clone(server.model), server.rev, r() < 0.8 ? server.seqs.get(c.id) ?? 0 : undefined);
    c.online = true;
  };
  for (let step = 0; step < steps; step++) {
    const c = pick(r, clients);
    const k = r();
    if (k < 0.3) {
      const m = clone(c.sync.local);
      spec.edit(r, m);
      if (r() < 0.3) spec.edit(r, m);
      c.sync.edit(m);
    } else if (k < 0.42) {
      const out = c.online && c.sync.outgoing();
      if (out) c.outbox.push({ ...out, patch: clone(out.patch), clientId: c.id });
    } else if (k < 0.66) {
      if (c.outbox.length) serverTake(c.outbox.shift()!, c);
    } else if (k < 0.94) {
      if (c.inbox.length) deliver(c);
    } else if (k < 0.96) {
      if (c.online && r() < 0.5) {
        c.online = false;
      } else reconnect(c);
    } else if (k < 0.975) external();
    else if (k < 0.99) for (const x of clients) if (x.online) x.inbox.push({ t: 'check', rev: server.rev, hash: modelHash(server.model) });
  }
  // Everyone comes back, and everything is delivered.
  for (const c of clients) if (!c.online) reconnect(c);
  for (let guard = 0; guard < 10000; guard++) {
    let moved = false;
    for (const c of clients) {
      const out = c.sync.outgoing();
      if (out) c.outbox.push({ ...out, patch: clone(out.patch), clientId: c.id }), (moved = true);
      while (c.outbox.length) serverTake(c.outbox.shift()!, c), (moved = true);
      while (c.inbox.length) deliver(c), (moved = true);
    }
    if (!moved) break;
  }
  for (const c of clients) {
    if (c.sync.busy) return `${c.id} still has changes`;
    // The editor's own copy: the same words and looks (runs may be split differently, an empty one kept or not).
    const off = diffModel(c.sync.local, server.model);
    if (off.length) return `${c.id} local differs: ${stableJson(off).slice(0, 900)}`;
    if (!deepEqual(c.sync.shadow, server.model)) return `${c.id} shadow differs`;
    if (!c.sync.inStep(server.rev, modelHash(server.model))) return `${c.id} hash differs`;
  }
  return null;
}

{
  const t0 = Date.now();
  let trials = 0;
  let bad = 0;
  for (const kind of Object.keys(KINDS)) {
    for (let i = 0; i < 100; i++) {
      const seed = 1000 + i * 7919 + kind.length * 104729;
      let err: string | null;
      try {
        err = trial(kind, seed, 3 + (i % 2), 150 + (i % 5) * 50);
      } catch (e) {
        err = (e as Error).stack ?? String(e);
      }
      trials++;
      if (err) {
        bad++;
        if (bad <= 5) console.error(`FAIL: convergence ${kind} seed ${seed}: ${err}`);
      }
    }
  }
  ok(bad === 0, `randomized convergence: ${trials - bad}/${trials} trials converged`);
  console.log(`randomized convergence: ${trials} trials (doc with tables, deck with paragraph splits and merges, sheet, diagram with rows; 3–4 clients), ${bad} failed, ${Date.now() - t0} ms`);
}

// Round trip on random models: apply(diff) gives the next model.
{
  let bad = 0;
  for (const kind of Object.keys(KINDS)) {
    const r = rng(77 + kind.length);
    let m = KINDS[kind].make(r);
    for (let i = 0; i < 300; i++) {
      const n = clone(m);
      KINDS[kind].edit(r, n);
      const got = applyPatch(m, diffModel(m, n));
      if (!deepEqual(diffModel(got, n), [])) {
        if (++bad <= 3) console.error(`FAIL: round trip ${kind} #${i}\n  got:  ${stableJson(got).slice(0, 400)}\n  want: ${stableJson(n).slice(0, 400)}`);
      }
      m = n;
    }
  }
  ok(bad === 0, 'diff then apply: the same model (1200 random edits)');
}

// transformPatches is symmetric: both orders of two random concurrent patches end the same.
{
  let bad = 0;
  const byIndex: Record<string, number> = {};
  for (const kind of Object.keys(KINDS)) {
    const r = rng(4242 + kind.length);
    for (let i = 0; i < 300; i++) {
      const base = KINDS[kind].make(r);
      for (let j = 0; j < 5; j++) KINDS[kind].edit(r, base);
      const a = clone(base);
      const b = clone(base);
      for (let j = 0, n = 1 + int(r, 4); j < n; j++) KINDS[kind].edit(r, a);
      for (let j = 0, n = 1 + int(r, 4); j < n; j++) KINDS[kind].edit(r, b);
      const pa = diffModel(base, a);
      const pb = diffModel(base, b);
      if ([...pa, ...pb].some((op) => op.o === 'insAt' || op.o === 'rmAt')) byIndex[kind] = (byIndex[kind] ?? 0) + 1;
      const [pa2, pb2] = transformPatches(pa, pb, false);
      const one = applyPatch(applyPatch(base, pa), pb2);
      const two = applyPatch(applyPatch(base, pb), pa2);
      if (!deepEqual(one, two) && ++bad <= 3) console.error(`FAIL: TP1 ${kind} #${i}\n  a: ${stableJson(pa).slice(0, 500)}\n  b: ${stableJson(pb).slice(0, 500)}\n  one: ${stableJson(one).slice(0, 500)}\n  two: ${stableJson(two).slice(0, 500)}`);
    }
  }
  ok(bad === 0, 'pairs of concurrent patches converge (1200 pairs)');
  ok((byIndex.doc ?? 0) > 30 && (byIndex.deck ?? 0) > 50 && (byIndex.diagram ?? 0) > 10, `the pairs put in or take out items by index often (of 300 each): ${stableJson(byIndex)}`);
}

// ---- lists without ids: items put in and taken out by index, merged with the others' changes ------------------------
{
  const P = ['slides', { id: 's1' }, 'els', { id: 'e1' }, 'paras'];
  const box = (paras: string[]) => ({ slides: [{ id: 's1', els: [{ id: 'e1', paras: paras.map((t) => ({ runs: [{ t }] })) }] }] });
  const words = (m: Any) => m.slides[0].els[0].paras.map((p: Any) => p.runs.map((r: Any) => r.t).join(''));
  const base = box(['First line', 'Second line here', 'Third']);
  // One splits the second paragraph; another types at its end, and in the third.
  const a = box(['First line', 'Second', ' line here', 'Third']);
  const b = box(['First line', 'Second line here, typed', 'Third and more']);
  const pa = diffModel(base, a);
  ok(pa.some((op) => op.o === 'insAt') && !pa.some((op) => op.o === 'set'), 'a split: an item put in by index, nothing set whole');
  for (const aLater of [false, true]) {
    const [a2, b2] = transformPatches(pa, diffModel(base, b), aLater);
    const one = applyPatch(applyPatch(base, diffModel(base, b)), a2);
    const two = applyPatch(applyPatch(base, pa), b2);
    ok(deepEqual(one, two), `a split and typing converge (${aLater ? 'split later' : 'split first'})`);
    eq(words(one), ['First line', 'Second', ' line here, typed', 'Third and more'], 'a split keeps the typing in the split paragraph and the one after');
  }
  // Two put in at one index: the one the server took first stays first; one taken out by both: once.
  const x = diffModel(base, box(['First line', 'X', 'Second line here', 'Third']));
  const y = diffModel(base, box(['First line', 'Y', 'Second line here', 'Third']));
  const [x2] = transformPatches(x, y, true);
  eq(words(applyPatch(applyPatch(base, y), x2)), ['First line', 'Y', 'X', 'Second line here', 'Third'], 'two put in at one place: the earlier first');
  const gone = diffModel(base, box(['First line', 'Third']));
  const [g2] = transformPatches(gone, gone, true);
  eq(words(applyPatch(applyPatch(base, gone), g2)), ['First line', 'Third'], 'the same item taken out by both: once');
  // A merge (Backspace at a paragraph's start) and typing in another paragraph.
  const merged = diffModel(base, box(['First lineSecond line here', 'Third']));
  const typed = diffModel(base, box(['First line', 'Second line here', 'Third!']));
  const [m2, t2] = transformPatches(merged, typed, true);
  ok(deepEqual(applyPatch(applyPatch(base, typed), m2), applyPatch(applyPatch(base, merged), t2)), 'a merge and typing converge');
  eq(words(applyPatch(applyPatch(base, typed), m2)), ['First lineSecond line here', 'Third!'], 'a merge keeps the typing after it');
  // A table: a row put in above one being typed in, a row taken out.
  const table = (rows: string[][]) => ({ blocks: [{ id: 't', type: 'table', rows: rows.map((r) => r.map((t) => ({ runs: t ? [{ t }] : [] }))) }] });
  const tb = table([['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3']]);
  const addRow = diffModel(tb, table([['a1', 'b1'], ['', ''], ['a2', 'b2'], ['a3', 'b3']]));
  const typeIn = diffModel(tb, table([['a1', 'b1'], ['a2', 'b2 typed'], ['a3', 'b3']]));
  const dropRow = diffModel(tb, table([['a1', 'b1'], ['a2', 'b2']]));
  const cell = (m: Any) => m.blocks[0].rows.map((r: Any) => r.map((c: Any) => c.runs.map((x: Any) => x.t).join('')));
  for (const [name, first, then] of [['row put in', addRow, typeIn], ['row taken out', dropRow, typeIn], ['row put in and one taken out', addRow, dropRow]] as [string, Patch, Patch][]) {
    const [f2, t2b] = transformPatches(first, then, false);
    const one = applyPatch(applyPatch(tb, then), f2);
    const two = applyPatch(applyPatch(tb, first), t2b);
    ok(deepEqual(one, two), `a table, ${name} at once: converge`);
  }
  const [r2] = transformPatches(typeIn, addRow, true);
  eq(cell(applyPatch(applyPatch(tb, addRow), r2)), [['a1', 'b1'], ['', ''], ['a2', 'b2 typed'], ['a3', 'b3']], 'typing in a row while one is put in above it: kept in its row');
  const cellPath = ['blocks', { id: 't' }, 'rows', 1, 1, 'runs'];
  eq([mapPath(addRow, cellPath), mapOffset(addRow, cellPath, 2)], [['blocks', { id: 't' }, 'rows', 2, 1, 'runs'], 2], 'a caret in a cell follows its row down');
  eq([mapPath(diffModel(tb, table([['a1', 'b1'], ['a3', 'b3']])), cellPath), mapOffset(diffModel(tb, table([['a1', 'b1'], ['a3', 'b3']])), cellPath, 1)], [null, -1], 'its row taken out: gone');
  ok(touched(addRow, ['blocks', { id: 't' }, 'rows']) && !touched(addRow, cellPath) && touched(dropRow, ['blocks', { id: 't' }, 'rows', 2]), 'touched: the list, and an item taken out; not one only moved');
  // A list of strings (a diagram item's rows): put in, and typed in at once.
  const items = (rows: string[]) => ({ pages: [{ id: 'g', items: [{ id: 'c', type: 'class', rows }] }] });
  const ib = items(['name: string', 'age: number']);
  const [s1, s2] = transformPatches(diffModel(ib, items(['id: string', 'name: string', 'age: number'])), diffModel(ib, items(['name: string', 'age: number, optional'])), true);
  const sOne = applyPatch(applyPatch(ib, diffModel(ib, items(['name: string', 'age: number, optional']))), s1);
  ok(deepEqual(sOne, applyPatch(applyPatch(ib, diffModel(ib, items(['id: string', 'name: string', 'age: number']))), s2)), 'strings put in and typed in: converge');
  eq((sOne as Any).pages[0].items[0].rows, ['id: string', 'name: string', 'age: number, optional'], 'and both are kept');
  // From a browser: well formed or refused.
  ok(cleanPatch([{ o: 'insAt', p: ['x'], i: 0, v: { a: 1 } }, { o: 'rmAt', p: ['x'], i: 2 }]) !== null, 'index ops pass the check');
  ok(cleanPatch([{ o: 'insAt', p: ['x'], i: -1, v: 1 }]) === null && cleanPatch([{ o: 'rmAt', p: ['x'], i: 1.5 }]) === null && cleanPatch([{ o: 'insAt', p: ['x'], i: 0 }]) === null, 'bad index ops refused');
  eq(applyPatch({ x: [1, 2] }, [{ o: 'insAt', p: ['x'], i: 9, v: 3 }, { o: 'rmAt', p: ['x'], i: 7 }]), { x: [1, 2, 3] }, 'past the end: put at the end, nothing taken out');
}

// ---- comments: what someone who may only comment may send ------------------------------------------------------------
{
  const doc = { blocks: [{ id: 'b1', type: 'p', runs: [{ t: 'Hello world' }] }], comments: [{ id: 'c1', text: 'a' }] };
  const slides = { slides: [{ id: 's1', els: [], comments: [] as unknown[] }] };
  const mark = diffModel(doc, { ...doc, blocks: [{ ...doc.blocks[0], runs: [{ t: 'Hello ' }, { t: 'world', cm: ['c1'] }] }] });
  ok(mark.length === 1 && mark[0].o === 'rich' && commentOnly(mark), 'a comment mark on words: comments only');
  ok(commentOnly(diffModel(doc, { ...doc, comments: [...doc.comments, { id: 'c2', text: 'b' }] })), 'a comment added to the page: comments only');
  ok(commentOnly(diffModel(doc, { ...doc, comments: [{ id: 'c1', text: 'a, more' }] })), "a comment's words: comments only");
  ok(commentOnly(diffModel(slides, { slides: [{ ...slides.slides[0], comments: [{ id: 'c3', text: 'x' }] }] })), "a slide's comment: comments only");
  ok(!commentOnly(diffModel(doc, { ...doc, blocks: [{ ...doc.blocks[0], runs: [{ t: 'Hello there' }] }] })), 'words: not comments');
  ok(!commentOnly(diffModel(doc, { ...doc, blocks: [{ ...doc.blocks[0], runs: [{ t: 'Hello ' }, { t: 'world', b: true }] }] })), 'another look: not comments');
  ok(!commentOnly(diffModel(doc, { ...doc, title: 'x' })), 'a title: not comments');
  ok(!commentOp({ o: 'set', p: ['blocks', { id: 'b1' }, 'comments'], v: [] }) && !commentOp({ o: 'set', p: ['slides'], v: [] }), 'a key named comments elsewhere, or a whole list of parts: not comments');
  // A browser that may only comment: its comments go, the rest stays in its editor (left out again each time).
  const sync = new LiveSync(doc);
  sync.rev = 0;
  const mine = { ...doc, comments: [...doc.comments, { id: 'c2', text: 'b' }], blocks: [{ ...doc.blocks[0], runs: [{ t: 'Changed' }] }] };
  const sent = sync.edit(mine, commentOp);
  ok(sent.length === 1 && commentOnly(sync.pending) && sync.local.comments.length === 2 && sync.local.blocks[0].runs[0].t === 'Hello world', 'comments only: the comment kept to send, the words not');
  eq(sync.edit(mine, commentOp), [], 'the same again: nothing more to send');
}

console.log(`shared/collab-model-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
