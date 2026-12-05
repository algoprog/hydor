// OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/pages/diagram/coedit-test.ts && node dist/dev/coedit-test.js
// Tests what live editing of a diagram keeps right (coedit.ts): that Undo never takes back what others did (their
// changes are put on older snapshots when Undo goes back to them), that what did not change stays the same object,
// that the open page stays open when pages come and go, that a drag handing up its page keeps what others did meanwhile,
// and that the selection goes out and comes in as the same JSON.
import assert from 'node:assert/strict';
import type { Diagram, DiagramPage, DiagramShape } from '@shared/diagram';
import type { LivePeer } from '../../../lib/live-channel';
import { applyPatch, LiveSync, mapOffset, rebase, type Patch } from '@shared/collab-model';
import { activeAfter, addRemote, boxesOn, bringUp, dotsOn, followWords, keepPicked, mergePage, noGesture, noRemotes, noteRemote, readSelection, reuse, selectionJson, settle, stamp, type Apply, type LabelEdit } from './coedit';

const box = (id: string, x: number, text?: string): DiagramShape => ({ id, type: 'shape', shape: 'rect', x, y: 0, w: 80, h: 40, ...(text !== undefined ? { text } : {}) });
const model = (): Diagram => ({ v: 1, pages: [{ id: 'p1', name: 'One', items: [box('a', 0, 'A'), box('b', 100, 'B')] }, { id: 'p2', name: 'Two', items: [box('c', 0)] }] }) as Diagram;
const page = (d: Diagram, id: string) => d.pages.find((p) => p.id === id)!;

/** What the channel's apply does: a change by ids, on whatever model it is given (it may change it in place). */
const moveTo = (pageId: string, id: string, x: number): Apply => (m) => {
  const it = page(m, pageId).items.find((i) => i.id === id) as DiagramShape | undefined;
  if (it) it.x = x;
  return m;
};
const addBox = (pageId: string, id: string): Apply => (m) => {
  page(m, pageId).items.push(box(id, 300));
  return m;
};
const removeItem = (pageId: string, id: string): Apply => (m) => {
  const p = page(m, pageId);
  p.items = p.items.filter((i) => i.id !== id);
  return m;
};
const removePage = (id: string): Apply => (m) => ({ ...m, pages: m.pages.filter((p) => p.id !== id) });

/** The editor's way of taking a change of another: made on a copy of the shown model, kept for the history. */
function take(shown: Diagram, apply: Apply, r: ReturnType<typeof noRemotes>, history: Diagram[]): Diagram {
  const next = reuse(shown, apply(structuredClone(shown)));
  addRemote(r, apply, next, history);
  return next;
}

// A snapshot made before another's change gets it when Undo goes back to it: Undo of my move keeps the box somebody added.
{
  const r = noRemotes();
  const past: Diagram[] = [];
  let shown = model();
  // I move a: the snapshot before it goes to the history.
  stamp(r, shown);
  past.push(shown);
  shown = structuredClone(shown);
  (page(shown, 'p1').items[0] as DiagramShape).x = 50;
  // Another adds a box on the same page, and moves b.
  shown = take(shown, addBox('p1', 'n'), r, past);
  shown = take(shown, moveTo('p1', 'b', 140), r, past);
  assert.equal(r.gen, 2);
  const back = bringUp(past.pop()!, r);
  assert.equal((page(back, 'p1').items[0] as DiagramShape).x, 0, 'my move is taken back');
  assert.equal((page(back, 'p1').items[1] as DiagramShape).x, 140, 'the move of the other stays');
  assert.ok(page(back, 'p1').items.some((i) => i.id === 'n'), 'the box of the other stays');
  // The snapshot itself was never changed.
  assert.equal(page(model(), 'p1').items.length, 2);
  // Brought up to date once, it is up to date: nothing more is put on it.
  assert.equal(bringUp(back, r), back);
}

// A snapshot that missed nothing comes back as it is; the changes no snapshot needs any longer are let go.
{
  const r = noRemotes();
  let shown = model();
  stamp(r, shown);
  assert.equal(bringUp(shown, r), shown);
  shown = take(shown, moveTo('p1', 'a', 5), r, []);
  assert.equal(r.list.length, 0, 'no history: nothing is kept for it');
  const old = model();
  stamp(r, old);
  shown = take(shown, moveTo('p1', 'a', 6), r, [old]);
  assert.equal(r.list.length, 1, 'kept for the snapshot made before it');
  shown = take(shown, moveTo('p1', 'a', 7), r, [old]);
  assert.equal(r.list.length, 2);
  assert.equal(page(bringUp(old, r), 'p1').items[0].id, 'a');
  assert.equal((page(bringUp(old, r), 'p1').items[0] as DiagramShape).x, 7);
}

// What did not change is the same object (the canvas draws by object); a no-op change is the same model.
{
  const m = model();
  const next = reuse(m, moveTo('p1', 'a', 9)(structuredClone(m)));
  assert.notEqual(next, m);
  assert.notEqual(page(next, 'p1'), page(m, 'p1'));
  assert.notEqual(page(next, 'p1').items[0], page(m, 'p1').items[0]);
  assert.equal(page(next, 'p1').items[1], page(m, 'p1').items[1], 'the other item');
  assert.equal(page(next, 'p2'), page(m, 'p2'), 'the other page');
  assert.equal(reuse(m, structuredClone(m)), m);
  const added = reuse(m, addBox('p2', 'z')(structuredClone(m)));
  assert.equal(page(added, 'p1'), page(m, 'p1'));
  assert.equal(page(added, 'p2').items[0], page(m, 'p2').items[0]);
  assert.equal(page(added, 'p2').items.length, 2);
}

// The open page stays open when pages come, go or move; when it was removed the nearest takes its place.
{
  assert.equal(activeAfter(['a', 'b', 'c'], 1, ['a', 'b', 'c']), 1);
  assert.equal(activeAfter(['a', 'b', 'c'], 1, ['z', 'a', 'b', 'c']), 2);
  assert.equal(activeAfter(['a', 'b', 'c'], 1, ['a', 'c']), 1);
  assert.equal(activeAfter(['a', 'b', 'c'], 2, ['a', 'b']), 1);
  assert.equal(activeAfter(['a', 'b'], 0, ['b']), 0);
  assert.equal(activeAfter(['a'], 0, ['b']), 0);
  assert.equal(activeAfter([], 0, ['b']), 0);
  const m = model();
  const next = reuse(m, removePage('p2')(structuredClone(m)));
  assert.deepEqual(next.pages.map((p) => p.id), ['p1']);
  assert.equal(page(next, 'p1'), page(m, 'p1'));
}

// Picked items that are gone are dropped (the same array when all are there).
{
  const p = page(model(), 'p1');
  const sel = ['a', 'b'];
  assert.equal(keepPicked(sel, p), sel);
  assert.deepEqual(keepPicked(['a', 'x'], p), ['a']);
  assert.deepEqual(keepPicked(['a'], undefined), []);
}

// A drag hands up its page as it was when it began: the item it moved wins, what others did meanwhile stays.
{
  const g = noGesture();
  const base: DiagramPage = page(model(), 'p1');
  // The drag moves a (a copy of the page as it began, a new object for a only).
  const made: DiagramPage = { ...base, items: [{ ...(base.items[0] as DiagramShape), x: 40 }, base.items[1]] };
  // Meanwhile another moves b, adds n and changes the page's name.
  let shown: Diagram = { v: 1, pages: [base] } as Diagram;
  for (const f of [moveTo('p1', 'b', 170), addBox('p1', 'n'), (m: Diagram) => ((page(m, 'p1').name = 'Renamed'), m)]) {
    const next = reuse(shown, f(structuredClone(shown)));
    noteRemote(g, page(shown, 'p1'), page(next, 'p1'));
    shown = next;
  }
  const merged = mergePage(g, made, page(shown, 'p1'));
  assert.equal(merged.name, 'Renamed', 'the page is as it now is');
  assert.deepEqual(merged.items.map((i) => [i.id, (i as DiagramShape).x]), [['a', 40], ['b', 170], ['n', 300]]);
  // A gesture that changed nothing: the page as it is.
  assert.equal(mergePage(g, base, page(shown, 'p1')).items.length, 3);
  // Nothing happened meanwhile: what the gesture made.
  const g2 = noGesture();
  const same = mergePage(g2, made, base);
  assert.deepEqual(same.items.map((i) => (i as DiagramShape).x), [40, 100]);
  // The page it hands up is the page itself: it is left as it is.
  assert.equal(mergePage(g2, base, base), base);
}

// An item another removed while it was dragged stays removed, touched or not; a copy the drag made stays.
{
  const g = noGesture();
  const base = page(model(), 'p1');
  const made: DiagramPage = { ...base, items: [{ ...(base.items[0] as DiagramShape), x: 40 }, { ...(base.items[1] as DiagramShape), x: 150 }, box('copy', 70)] };
  const shown: Diagram = { v: 1, pages: [base] } as Diagram;
  const next = reuse(shown, removeItem('p1', 'a')(structuredClone(shown)));
  noteRemote(g, base, page(next, 'p1'));
  const merged = mergePage(g, made, page(next, 'p1'));
  assert.deepEqual(merged.items.map((i) => i.id), ['b', 'copy']);
  assert.equal((merged.items[0] as DiagramShape).x, 150, 'the drag wins for b');
  // After a change here the others' changes are part of the page: a later gesture starts from it.
  settle(g);
  assert.equal(g.removed.size + g.added.size, 0);
}

// The selection goes out as JSON and comes back as the same page and items; what is not one is passed over.
{
  assert.deepEqual(selectionJson('p1', ['a', 'b']), { page: 'p1', items: ['a', 'b'] });
  assert.deepEqual(selectionJson('p1', []), { page: 'p1', items: [] });
  assert.equal(selectionJson(undefined, ['a']), null);
  assert.deepEqual(readSelection(selectionJson('p1', ['a'])), { page: 'p1', items: ['a'] });
  assert.equal(readSelection(null), null);
  assert.equal(readSelection({ page: 1, items: [] }), null);
  assert.equal(readSelection({ page: 'p1' }), null);
  assert.deepEqual(readSelection({ page: 'p1', items: ['a', 3, null, 'b'] }), { page: 'p1', items: ['a', 'b'] });
}

// The others are drawn on their page only (not this browser), those with nothing picked get no outline, and a dot goes on the tab of each other page they are on.
{
  const peer = (id: string, sel: unknown, o: Partial<LivePeer> = {}): LivePeer => ({ peerId: id, name: id, color: '#ff0000', self: false, canEdit: true, selection: sel, ...o });
  const peers = [
    peer('me', { page: 'p1', items: ['a'] }, { self: true }),
    peer('ann', { page: 'p1', items: ['a', 'b'] }),
    peer('bob', { page: 'p2', items: ['c'] }, { canEdit: false, color: '#00ff00' }),
    peer('cy', null),
    peer('di', { page: 'p1', items: [] }),
    peer('ed', { page: 'p2', items: [] }, { color: '#0000ff' }),
    peer('flo', 'nonsense'),
  ];
  assert.deepEqual(boxesOn(peers, 'p1').map((b) => [b.key, b.ids, b.watching]), [['ann', ['a', 'b'], false]]);
  assert.deepEqual(boxesOn(peers, 'p2').map((b) => [b.key, b.watching]), [['bob', true]]);
  assert.deepEqual([...dotsOn(peers, 'p1')], [['p2', ['#00ff00', '#0000ff']]]);
  // On p2: ann and di (p1, both red); a peer with nothing picked still counts for the page it is on.
  assert.deepEqual([...dotsOn(peers, 'p2')], [['p1', ['#ff0000', '#ff0000']]]);
}

// Two browsers type in the same label at once, each keystroke committed as the label's words taken from the draft (which
// has the other's characters in it by then): through the real engine (LiveSync, the server's rebase and text ops) both end
// with every character of both, each browser's in the order it typed them.
{
  type Msg = { kind: 'ack'; seq: number; rev: number } | { kind: 'remote'; patch: Patch; rev: number };
  const path = ['pages', { id: 'p1' }, 'items', { id: 'a' }, 'text'];
  const textOf = (d: Diagram) => (page(d, 'p1').items.find((i) => i.id === 'a') as DiagramShape).text ?? '';
  const typedBy = { a: 'abcdefghijklmnop', b: 'ABCDEFGHIJKLMNOP' };
  /** Two browsers and the room, the label holding `initial`; both have its label editor open, the caret at the end. */
  const scenario = (initial: string | undefined, every: number, seed: number) => {
    const start = (): Diagram => ({ v: 1, pages: [{ id: 'p1', name: 'One', items: [box('a', 0, initial)] }] }) as Diagram;
    const room = { model: start(), rev: 0, log: [] as Patch[] };
    const mk = () => {
      const sync = new LiveSync<Diagram>(start());
      sync.reset(structuredClone(room.model), 0);
      return { sync, draft: initial ?? '', caret: (initial ?? '').length, inbox: [] as Msg[] };
    };
    type Client = ReturnType<typeof mk>;
    const A = mk();
    const B = mk();
    const other = (c: Client) => (c === A ? B : A);
    const send = (c: Client) => {
      const out = c.sync.outgoing();
      if (!out) return;
      const patch = rebase(out.patch, room.log.slice(out.baseRev));
      room.model = applyPatch(room.model, patch);
      room.log.push(patch);
      room.rev++;
      c.inbox.push({ kind: 'ack', seq: out.seq, rev: room.rev });
      other(c).inbox.push({ kind: 'remote', patch, rev: room.rev });
    };
    /** The browser takes the next message: an ack lets the next batch go; another's change is made on what it shows, and the label editor follows it. */
    const receive = (c: Client) => {
      const m = c.inbox.shift();
      if (!m) return;
      if (m.kind === 'ack') {
        c.sync.ack(m.seq, m.rev);
        return send(c);
      }
      const was = c.sync.local;
      const r = c.sync.remote(m.patch, m.rev);
      const got = followWords({ id: 'a', part: 'text', value: c.draft }, page(was, 'p1').items[0], page(c.sync.local, 'p1').items[0], { from: c.caret, to: c.caret }, (o) => mapOffset(r, path, o));
      if (got) {
        c.draft = got.edit.value;
        c.caret = got.to;
      }
    };
    /** One keystroke: a character in the draft at the caret, and the label's words made the draft. */
    const type = (c: Client, ch: string) => {
      c.draft = c.draft.slice(0, c.caret) + ch + c.draft.slice(c.caret);
      c.caret += ch.length;
      const next = structuredClone(c.sync.local);
      (page(next, 'p1').items[0] as DiagramShape).text = c.draft;
      c.sync.edit(next);
      send(c);
    };
    let rnd = seed;
    const chance = () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 8; i++)
      for (const [c, k] of [[A, typedBy.a.slice(i * 2, i * 2 + 2)], [B, typedBy.b.slice(i * 2, i * 2 + 2)]] as [Client, string][]) {
        for (const ch of k) type(c, ch);
        for (let j = 0; j < every; j++) if (chance() < 0.5) receive(chance() < 0.5 ? A : B);
      }
    for (let guard = 0; guard < 1000 && (A.inbox.length || B.inbox.length); guard++) {
      receive(A);
      receive(B);
    }
    return { a: textOf(A.sync.local), b: textOf(B.sync.local), room: textOf(room.model), draftA: A.draft, draftB: B.draft };
  };
  // The characters of each, wherever the other's fall among them, are all there and in the order they were typed.
  const only = (t: string, n: 'a' | 'b') => [...t].filter((ch) => typedBy[n].includes(ch)).join('');
  // (A label with no words at all, `undefined`, is set whole as a first value unless the engine merges it as text.)
  for (const initial of ['', '12', undefined]) {
    for (const [every, seed] of [[0, 1], [1, 7], [3, 42], [5, 99]]) {
      const r = scenario(initial, every, seed);
      const what = `from ${JSON.stringify(initial)}, ${every} messages between keystrokes`;
      assert.equal(r.a, r.b, `${what}: both browsers show the same words`);
      assert.equal(r.a, r.room, `${what}: and the room's`);
      assert.equal(r.draftA, r.a, `${what}: the draft is the label`);
      assert.equal(r.draftB, r.b);
      assert.equal(r.a.length, (initial ?? '').length + 32, `${what}: all 32 characters are there: ${r.a}`);
      assert.equal(only(r.a, 'a'), typedBy.a, `${what}: A's characters, in order`);
      assert.equal(only(r.a, 'b'), typedBy.b, `${what}: B's characters, in order`);
    }
  }
  // The caret of the one who types stays in its place when the other types before it.
  {
    const was = { ...box('a', 0), text: 'hello' };
    const now = { ...box('a', 0), text: 'XXhello' };
    const got = followWords({ id: 'a', part: 'text', value: 'hello' }, was, now, { from: 5, to: 5 }, (o) => (o >= 0 ? o + 2 : o));
    assert.equal(got?.edit.value, 'XXhello');
    assert.equal(got?.from, 7);
    // Typed and not in the item yet: left alone. Same words: nothing to do.
    assert.equal(followWords({ id: 'a', part: 'text', value: 'hellox' }, was, now, { from: 6, to: 6 }, (o) => o), null);
    assert.equal(followWords({ id: 'a', part: 'text', value: 'hello' }, was, was, { from: 5, to: 5 }, (o) => o), null);
    // A class's rows are followed as the lines they are.
    const rows = followWords({ id: 'a', part: 'rows', value: 'x\ny' }, { ...box('a', 0), rows: ['x', 'y'] }, { ...box('a', 0), rows: ['x', 'y', 'z'] }, { from: 3, to: 3 }, () => 99);
    assert.equal(rows?.edit.value, 'x\ny\nz');
    assert.equal(rows?.from, 3);
  }
}
console.log('coedit-test: ok');
