// Script tests for what the slides editor does when others change the deck live (live.ts): the undo history that takes
// their changes too, the slide on view and the picks that follow them, how selections are told and read. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/pages/slides/live-test.ts && node dist/dev/live-test.js
import type { Deck, El } from '@shared/slides';
import { applyPatch, diffModel, mapOffset, transformPatch } from '@shared/collab-model';
import type { LivePeer } from '../../../lib/live-channel';
import { elPath, followIndex, initials, keepPicks, ensureNotes, mapCaret, setNotes, moveSlideById, moveSlidesById, patchHistory, presences, readSelection, runsPath, selectionOf } from './live';
import type { History } from './ops';

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};

const box = (id: string, x = 0): El => ({ id, type: 'shape', kind: 'rect', x, y: 0, w: 10, h: 10, paras: [] }) as unknown as El;
const group = (id: string, els: El[]): El => ({ id, type: 'group', x: 0, y: 0, w: 10, h: 10, els }) as unknown as El;
const deckOf = (...slides: { id: string; els?: El[] }[]): Deck => ({ ratio: '16:9', theme: {}, slides: slides.map((s) => ({ id: s.id, els: s.els ?? [] })) }) as unknown as Deck;
const ids = (d: Deck) => d.slides.map((s) => s.id).join('');

// ---- the slide on view -------------------------------------------------------------------------------------------------
{
  const a = deckOf({ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' });
  ok(followIndex(a, deckOf({ id: 'x' }, { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }), 2) === 3, 'a slide put before the one on view: still on it');
  ok(followIndex(a, deckOf({ id: 'a' }, { id: 'b' }, { id: 'd' }), 2) === 2, 'the one on view removed: the one after takes its place');
  ok(followIndex(a, deckOf({ id: 'a' }, { id: 'b' }, { id: 'c' }), 3) === 2, 'the last removed: the one before');
  ok(followIndex(a, deckOf({ id: 'a' }), 2) === 0, 'several removed: the nearest left');
  ok(followIndex(a, deckOf({ id: 'z' }), 1) === 0, 'all of them replaced: the first');
  ok(followIndex(a, deckOf({ id: 'd' }, { id: 'c' }, { id: 'b' }, { id: 'a' }), 0) === 3, 'reordered: follows the slide');
  ok(followIndex(a, deckOf(), 1) === 0, 'an empty deck: 0');
}

// ---- picks -------------------------------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 's1', els: [box('a'), group('g', [box('in')])] }, { id: 's2', els: [box('b')] });
  const all = { sel: ['a', 'in', 'gone'], scope: ['g'], picks: ['s1', 's9'] };
  const k = keepPicks(d, 0, all);
  ok(k.sel.join() === 'a,in' && k.scope.join() === 'g' && k.picks.join() === 's1', 'what is gone is dropped from the picks');
  const same = { sel: ['a'], scope: [], picks: [] };
  ok(keepPicks(d, 0, same) === same, 'nothing gone: the same object (no redraw)');
  ok(keepPicks(deckOf({ id: 's1', els: [box('a')] }), 0, { sel: ['in'], scope: ['g'], picks: [] }).scope.length === 0, 'a group that is gone is left');
  ok(keepPicks(d, 1, { sel: ['a', 'b'], scope: [], picks: [] }).sel.join() === 'b', 'only parts of the slide on view');
  ok(keepPicks(deckOf(), 0, all).sel.length === 0, 'no slides: no picks');
}

// ---- history -----------------------------------------------------------------------------------------------------------
{
  // Others' change: every box moves to x = 5 where it is, and a part "n" is added to slide s1. Snapshots without a part keep none of it.
  const apply = (d: Deck): Deck => ({ ...d, slides: d.slides.map((s) => (s.id === 's1' ? { ...s, els: [...s.els.map((e) => ({ ...e, x: 5 }) as El), box('n')] } : s)) });
  const d0 = deckOf({ id: 's1', els: [box('a')] });
  const d1 = deckOf({ id: 's1', els: [box('a'), box('mine')] });
  const h: History = { past: [d0], future: [deckOf({ id: 's1', els: [box('a'), box('mine'), box('later')] })], last: { key: 'k', at: 1 } };
  const p = patchHistory(h, apply);
  ok(p.past.length === 1 && p.future.length === 1, 'the history keeps its steps');
  ok(p.past[0].slides[0].els.map((e) => e.id).join() === 'a,n', 'an older snapshot has the others’ change');
  ok(p.future[0].slides[0].els.some((e) => e.id === 'n') && p.future[0].slides[0].els.some((e) => e.id === 'later'), 'and so does the redo stack, with its own part');
  ok(p.last?.key === 'k', 'and the last step’s key');
  // Undo then gives the deck of before, plus what others did: what was done here is gone, theirs is not.
  const live = apply(d1);
  const undone = p.past[p.past.length - 1];
  ok(live.slides[0].els.some((e) => e.id === 'mine') && !undone.slides[0].els.some((e) => e.id === 'mine') && undone.slides[0].els.some((e) => e.id === 'n'), 'Undo takes back only what was done here');
  const bad = patchHistory(h, () => {
    throw new Error('no');
  });
  ok(bad.past[0] === d0, 'a snapshot the patch fails on is left as it is');
  void d1;
}

// ---- paths -------------------------------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 's1', els: [box('a'), group('g', [group('h', [box('deep')])])] });
  ok(JSON.stringify(elPath(d, 's1', 'a')) === '["slides",{"id":"s1"},"els",{"id":"a"}]', 'a part on the slide');
  ok(JSON.stringify(elPath(d, 's1', 'deep')) === '["slides",{"id":"s1"},"els",{"id":"g"},"els",{"id":"h"},"els",{"id":"deep"}]', 'a part in groups');
  ok(elPath(d, 's1', 'none') === null && elPath(d, 'zz', 'a') === null, 'a part or slide that is not there');
  ok(JSON.stringify(runsPath(elPath(d, 's1', 'a')!, 2)).endsWith('"paras",2,"runs"]'), 'the runs of paragraph 2');
}

// ---- a slide dragged in the list ---------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' });
  ok(ids(moveSlideById(d, 'a', 'c')) === 'bcad', 'a slide dropped on another goes there, by ids');
  // Others added a slide in front and removed one while it was dragged: the drop still lands by id.
  const moved = deckOf({ id: 'x' }, { id: 'a' }, { id: 'c' }, { id: 'd' });
  ok(ids(moveSlideById(moved, 'a', 'd')) === 'xcda', 'after others’ changes the drop lands on the same slide');
  ok(moveSlideById(d, 'a', 'gone') === d && moveSlideById(d, 'gone', 'a') === d, 'a slide that is gone: nothing moves');
  ok(ids(moveSlidesById(d, ['a', 'b', 'zz'], 'd')) === 'cdab', 'slides picked together, those gone left out');
  ok(moveSlidesById(d, ['a'], 'gone') === d, 'target gone: nothing moves');
}

// ---- carets ------------------------------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 's1', els: [box('a')] });
  const el = elPath(d, 's1', 'a')!;
  const at = (p: unknown) => JSON.stringify(p);
  // A paragraph split above the caret's (paragraph 2): the caret's index is one more; its offset follows the same way.
  const split = {
    mapPath: (p: (string | number | { id: string })[]) => (p[p.length - 2] === 2 ? [...p.slice(0, -2), 3, 'runs'] : p),
    mapOffset: (_p: unknown, o: number) => o + 4,
  };
  ok(at(mapCaret(split, el, 2, 5)) === '{"para":3,"offset":9}', 'a paragraph split above: the caret’s paragraph moves one down, the offset by mapOffset');
  ok(at(mapCaret({ mapPath: (p) => p, mapOffset: (_p, o) => o }, el, 1, 3)) === '{"para":1,"offset":3}', 'nothing moved: where it was');
  ok(mapCaret({ mapPath: () => null, mapOffset: () => -1 }, el, 0, 2) === null, 'its paragraph taken out: none');
}

// ---- speaker notes typed in together ---------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 's1' });
  ok(setNotes(d, 0, '', false) === d && setNotes(d, 0, '', true).slides[0].notes === '', 'empty notes: absent alone, a string live');
  ok(setNotes(setNotes(d, 0, 'x', true), 0, '', true).slides[0].notes === '' && !('notes' in setNotes(setNotes(d, 0, 'x', false), 0, '', false).slides[0]), 'emptied: kept as a string live, taken out alone');
  ok(ensureNotes(d, 0).slides[0].notes === '' && ensureNotes(setNotes(d, 0, 'hi', true), 0).slides[0].notes === 'hi', 'ensure only makes absent notes a string');
  ok(setNotes(d, 5, 'x', true) === d, 'a slide that is not there');
  // Two people type at once into the same empty notes, a character each in turn (a1 b1 a2 b2 …), each at their own caret,
  // through the engine's patches: from a notes string every character survives.
  const notesOf = (m: Deck) => m.slides[0].notes ?? '';
  const room = (start: Deck, n: number) => {
    let model = start;
    let ca = 0;
    let cb = 0;
    const path = ['slides', { id: 's1' }, 'notes'];
    for (let i = 1; i <= n; i++) {
      // Both type from the room as it is; the server takes A's change first, then B's rebased over it.
      const a = setNotes(model, 0, `${notesOf(model).slice(0, ca)}a${i}${notesOf(model).slice(ca)}`, true);
      const b = setNotes(model, 0, `${notesOf(model).slice(0, cb)}b${i}${notesOf(model).slice(cb)}`, true);
      const pa = diffModel(model, a);
      const pb = diffModel(model, b);
      const pb2 = transformPatch(pb, pa, true);
      const na = mapOffset(pb2, path as never, ca + 2, 1);
      const nb = mapOffset(pa, path as never, cb + 2, 1);
      model = applyPatch(applyPatch(model, pa), pb2);
      ca = na;
      cb = nb;
    }
    return notesOf(model);
  };
  const got = room(ensureNotes(deckOf({ id: 's1' }), 0), 8);
  ok(got.length === 32 && (got.match(/a/g) ?? []).length === 8 && (got.match(/b/g) ?? []).length === 8, `from empty notes as a string all 32 characters survive (${got})`);
}

// ---- who is where --------------------------------------------------------------------------------------------------------
{
  const d = deckOf({ id: 's1', els: [box('a'), box('b')] });
  ok(selectionOf(d, 0, ['a', 'gone'])?.els.join() === 'a', 'a selection tells only parts that are there');
  ok(selectionOf(d, 5, [])?.slide === 's1', 'a slide index past the end: the last');
  ok(selectionOf(deckOf(), 0, []) === null, 'no slide: no selection');
  ok(selectionOf(d, 0, ['a'], { el: 'a', para: 1, offset: 3 })?.text?.offset === 3 && selectionOf(d, 0, [], { el: 'gone', para: 0, offset: 0 })?.text === undefined, 'a caret only in a part that is there');
  ok(readSelection(null) === null && readSelection({ els: [] }) === null && readSelection('x') === null, 'a selection that is not one is read as none');
  const r = readSelection({ slide: 's1', els: ['a', 3, 'b'], text: { el: 'a', offset: 4.7 } })!;
  ok(r.els.join() === 'a,b' && r.text?.offset === 4 && r.text.para === 0, 'a sloppy one is made tidy');
  ok(readSelection({ slide: 's1', els: [], text: { el: 'a', offset: NaN } })?.text === undefined, 'a caret without an offset is left out');
  const peers: LivePeer[] = [
    { peerId: '1', name: 'Me', color: '#111111', self: true, canEdit: true, selection: { slide: 's1', els: [] } },
    { peerId: '2', name: 'Ada Lovelace', color: '#222222', self: false, canEdit: true, selection: { slide: 's1', els: ['a'] } },
    { peerId: '3', name: 'Bo', color: '#333333', self: false, canEdit: false, selection: null },
    { peerId: '4', name: 'Cy', color: '#444444', self: false, canEdit: false, selection: { slide: 's2', els: [] } },
  ];
  const ps = presences(peers);
  ok(ps.map((p) => p.peerId).join() === '2,4', 'the others with a place, not this browser');
  ok(initials('Ada Lovelace') === 'AL' && initials('bo') === 'B' && initials('  ') === '?' && initials('Mary Ann Smith') === 'MS', 'initials');
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
