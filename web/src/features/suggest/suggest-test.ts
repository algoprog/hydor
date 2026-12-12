// Script tests for what is Hydor's own in word suggestions' page code: the words as Docs shows them and the model's (docmap.ts),
// how the `grayling` package is joined to this app (look.tsx: every element has this app's class and no default one, the
// words and the key are the app's, the attributes the app's own parts look for), and whole sentences (sentence.ts, the state;
// sentence-fixer.ts, run against a stand-in box and server). The rules of the word suggester itself are the package's, and
// tested in its repository. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/suggest/suggest-test.ts && node dist/dev/suggest-test.js
import { BOX_CLASS, DEFAULT_CLASSES, DEFAULT_LABELS, allowed, type Field, type Mark, type Place } from 'grayling/web';
import { SUGGEST_DEFAULTS, type SentenceAnswer, type SentenceRequest } from '@shared/suggest';
import type { Run } from '@shared/docs';
import { hiddenIn, modelAt, visible, visibleAt } from './docmap';

import { attributes, classes, labels } from './look';
import { checked, Corrector, locate, pieces, SentenceList, worth, type BoxState, type TypoFix } from './sentence';
import { SentenceFixer, sentenceGate, typoFixesOf, type KeyIn, type SentenceBox, type TypoSource } from './sentence-fixer';

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};
const eq = (a: unknown, b: unknown, what: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);

// ---- Docs: the words as the page shows them, and the model's
const runs: Run[] = [{ t: 'See ' }, { t: 'fn1', fn: true }, { t: ' the teh' }, { t: 'old', del: 'x' }, { t: ' cat' }];
eq(visible(runs), 'See  the teh cat', 'only what shows');
eq([modelAt(runs, 0, 'start'), modelAt(runs, 4, 'start'), modelAt(runs, 4, 'end'), modelAt(runs, 5, 'start'), modelAt(runs, 12, 'end'), modelAt(runs, 12, 'start')], [0, 7, 4, 8, 15, 18], 'a visible place as a place in the model');
eq([visibleAt(runs, 0), visibleAt(runs, 4), visibleAt(runs, 7), visibleAt(runs, 8), visibleAt(runs, 18), visibleAt(runs, 99)], [0, 4, 4, 5, 12, 16], 'and back');
eq([hiddenIn(runs, 0, 4), hiddenIn(runs, 4, 8), hiddenIn(runs, 7, 15), hiddenIn(runs, 15, 18), hiddenIn(runs, 18, 19)], [false, true, false, true, false], 'whether something that does not show would be replaced too');

// ---- how the package is joined to the app
eq(Object.keys(classes).sort(), Object.keys(DEFAULT_CLASSES).sort(), 'a class for every element the package draws');
for (const [k, v] of Object.entries(classes)) ok(!/grayling-/.test(v), `${k}: no default class of the package is left (the app's own look draws it)`);
ok(BOX_CLASS === 'grayling-box', 'the class a box carries while suggestions are on is the one Grayling’s desktop app looks for');
eq(Object.keys(labels).sort(), Object.keys(DEFAULT_LABELS).sort(), 'every word is the app’s');
eq([labels.replace('the'), labels.keep(), labels.complete('world'), labels.tab()], ['Replace with the', 'Keep as typed', 'Complete with world', 'Tab'], 'the same English sentences as before (the translations know them)');
eq([labels.suggestion('world', 'Tab'), labels.correction('their', 'thier', 'Tab')], ['Suggestion: world. Tab takes it.', 'Correction: their for thier. Tab takes it.'], 'what a screen reader is told, as the package says it');
eq(attributes.grey, { 'data-tip': 'suggest', 'data-tip-through': '' }, 'the tip points at the grey words');
eq(attributes.chip, { 'data-suggest-chip': '', 'data-keeps-editing': '' }, 'a click on a chip leaves the caret, and editing goes on');
// The switches: on by default, off where it is switched off.
const gate = { enabled: true, state: 'ready' as const, where: SUGGEST_DEFAULTS.where, browser: true, midText: true, fixTypos: true };
ok(allowed(gate, 'chat') && allowed(gate, 'docs') && allowed(gate, 'notes') && allowed(gate, 'other'), 'on everywhere at first');
ok(!allowed({ ...gate, where: { ...gate.where, docs: false } }, 'docs') && allowed({ ...gate, where: { ...gate.where, docs: false } }, 'chat'), 'a place switched off');
ok(!allowed({ ...gate, browser: false }, 'chat') && !allowed({ ...gate, enabled: false }, 'chat'), 'off for this browser, and off');

// ---- whole sentences: what a finished sentence is
eq(locate('Ok. I has a apple. ')?.start, 4, 'a sentence begins after the one before it');
eq(locate('Ok. I has a apple. ')?.end, 18, 'and ends with its mark');
ok(!locate('I has a apple.'), 'no space after the mark yet: not finished');
ok(!locate('I has a apple '), 'no mark: not finished');
ok(!!locate('He said "I has a apple." '), 'a closing quote after the mark');
ok(!locate('I met Dr. '), 'a full stop after an abbreviation ends nothing');
eq(locate('I met Dr. Smith today. ')?.start, 0, 'nor does one inside the sentence begin another');
ok(!locate('pi is 3.14 '), 'a number is no mark');
eq(locate('First line\nSecond one here. ')?.start, 11, 'a line break begins a sentence');
ok(!!locate('我有一个苹果。'), 'a wide mark ends a sentence with no space after it');
ok(worth('I has a apple.') && worth('Wonderful!') && !worth('Ok.') && !worth('a b.'), 'worth asking: three letters, and two words or six letters');

// ---- the state: off by default, asked once a sentence is finished, and what shows
eq(SUGGEST_DEFAULTS.fixSentences, false, 'whole sentences are off until turned on');
const g0 = { enabled: true, state: 'ready' as const, where: SUGGEST_DEFAULTS.where, browser: true, midText: true, fixTypos: true };
eq(sentenceGate(g0, SUGGEST_DEFAULTS.fixSentences, 'chat'), { sentences: false, typos: true }, 'off by default: no sentence is asked about (typos still are looked for)');
eq(sentenceGate(g0, true, 'chat'), { sentences: true, typos: true }, 'on with the setting');
eq(sentenceGate({ ...g0, browser: false }, true, 'chat'), { sentences: false, typos: false }, 'nothing where suggestions are off');

const bx = (before: string, after = '', extra: Partial<BoxState> = {}): BoxState => ({ id: '', before, after, ...extra });
/** A corrector that has seen `was` and is told `now`: the acts. */
const typedTo = (c: Corrector, was: string, now: string, on = true) => (c.observe(bx(was), on), c.observe(bx(now), on));
{
  const c = new Corrector(new SentenceList());
  eq(typedTo(c, 'Ok. I has a apple', 'Ok. I has a apple.'), [], 'the mark alone asks nothing');
  eq(c.observe(bx('Ok. I has a apple. '), true), [{ kind: 'ask', id: 1, text: 'I has a apple.', before: 'Ok.' }], 'the mark and a space ask, with the text before it');
  eq(c.observe(bx('Ok. I has a apple. '), false), [{ kind: 'cancel', id: 1 }], 'turned off: what was out is cancelled');
  eq(typedTo(c, 'I has a apple.', 'I has a apple. ', false), [], 'and nothing is asked');
}
{
  const c = new Corrector(new SentenceList());
  eq(c.observe(bx('Ok. I has a apple. '), true), [], 'a first read asks nothing');
  eq(typedTo(c, '', 'Ok. This sentence was pasted all at once. '), [], 'a paste asks nothing');
  eq(typedTo(c, 'I has a apple.', 'I has a apple. ', true).length, 1, 'typing asks');
  eq(c.observe(bx('I has a apple. x'), true), [{ kind: 'cancel', id: 1 }], 'typing on cancels what is out');
  eq(typedTo(c, 'I has a apple.', 'I has a apple. '), [], 'a sentence is asked about once in a box');
}
{
  const c = new Corrector(new SentenceList());
  c.observe(bx('I has a apple.', ' more'), true);
  eq(c.observe(bx('I has a apple. ', 'x more'), true), [], 'nothing is asked when the text after the caret changed');
}
const fix = (text: string, edits: [number, number, string][]): SentenceAnswer => ({ text, edits: edits.map(([start, end, replacement]) => ({ start, end, replacement, kind: 'other' })) });
const HAS = fix('I have an apple.', [
  [2, 5, 'have'],
  [6, 7, 'an'],
]);
{
  const c = new Corrector(new SentenceList());
  typedTo(c, 'Ok. I has a apple.', 'Ok. I has a apple. ');
  ok(c.answered(1, HAS, bx('Ok. I has a apple. ')), 'the answer waits for the words typed wrong');
  ok(c.syncTypos([]), 'and shows');
  const v = c.view!;
  eq(v.marks, [{ start: 6, end: 9 }, { start: 10, end: 11 }], 'the changed words are marked, in the box’s text');
  eq([v.chip.text, v.chip.span, v.chip.with, v.chip.replaces], ['I have an apple.', { start: 6, end: 11 }, 'have an', 'has a'], 'Tab replaces from the first change to the last');
  eq(pieces(v.chip.text, v.chip.changed), [{ text: 'I ', changed: false }, { text: 'have', changed: true }, { text: ' ', changed: false }, { text: 'an', changed: true }, { text: ' apple.', changed: false }], 'the chip shows what changed');
  eq(c.observe(bx('Ok. I has a apple.  \n'), true), [], 'a space or a line break more is no change');
  ok(!!c.view, 'and it still shows');
  c.observe(bx('Ok. I has a apple.  \nA'), true);
  ok(!c.view, 'typing on hides it');
}
{
  // An answer for a box that changed since is dropped.
  const c = new Corrector(new SentenceList());
  typedTo(c, 'I has a apple.', 'I has a apple. ');
  c.observe(bx('I has a apple. T'), true);
  ok(!c.answered(1, HAS, bx('I has a apple. T')), 'a stale answer is dropped');
  ok(!c.syncTypos([]) && !c.view, 'nothing shows');
}
{
  const c = new Corrector(new SentenceList());
  typedTo(c, 'I has a apple.', 'I has a apple. ');
  for (const bad of [fix('I have an apple.', [[2, 5, 'have']]), fix('I has a apple.', [[2, 5, 'has']]), fix('x', [[2, 99, 'x']]), fix('I hav\u0007e a apple.', [[2, 5, 'hav\u0007e']])])
    ok(!checked('I has a apple.', bad), `an answer that does not fit is never shown: ${JSON.stringify(bad.edits)}`);
  eq(checked('I 😀 has it.', fix('I 😀 have it.', [[4, 7, 'have']])), [{ start: 5, end: 8, replacement: 'have' }], 'edits in characters are read as offsets of the text, after a wide character');
}

// ---- one set per sentence: the words typed wrong in it join the changes
const T = (at: number, start: number, typed: string, word: string, open = false): TypoFix => ({ at, start, end: start + typed.length, typed, word, open });
{
  const c = new Corrector(new SentenceList());
  typedTo(c, 'Ok. I has a aple.', 'Ok. I has a aple. ');
  c.answered(1, fix('I have an aple.', [
    [2, 5, 'have'],
    [6, 7, 'an'],
  ]), bx('Ok. I has a aple. '));
  c.syncTypos([T(7, 12, 'aple', 'apple'), T(8, 0, 'Ok', 'OK')]);
  const v = c.view!;
  eq([v.chip.text, v.chip.span, v.chip.with, v.typos], ['I have an apple.', { start: 6, end: 16 }, 'have an apple', [7]], 'a word typed wrong in the sentence joins the engine’s changes; one outside it does not');
  eq(v.marks, [{ start: 6, end: 9 }, { start: 10, end: 11 }, { start: 12, end: 16 }], 'and is marked with them');
  const a = c.take()!;
  eq([a.start, a.end, a.with, a.typos], [6, 16, 'have an apple', [7]], 'Tab: one change, with the joined mark going with the text');
}
{
  const c = new Corrector(new SentenceList());
  typedTo(c, 'I has a aple.', 'I has a aple. ');
  c.answered(1, fix('I have an apples.', [
    [2, 5, 'have'],
    [6, 7, 'an'],
    [8, 12, 'apples'],
  ]), bx('I has a aple. '));
  c.syncTypos([T(3, 8, 'aple', 'apple'), T(4, 2, 'ha', 'he', true)]);
  eq([c.view!.chip.text, c.view!.typos, c.view!.covered], ['I have an apples.', [], [3]], 'where the engine changed the word its change wins (the mark is covered); a word still being typed is left out');
  eq(c.dismiss(), [3], 'Esc drops the covered mark too');
}
{
  // Off, with words typed wrong looked for: two in a finished sentence are one set, one is not.
  const page = new SentenceList();
  const c = new Corrector(page);
  c.setTypoSets(true);
  eq(typedTo(c, 'Teh cat sat on teh mat', 'Teh cat sat on teh mat.', false), [], 'nothing is asked with the setting off');
  eq(c.observe(bx('Teh cat sat on teh mat. '), false), [], 'nothing is asked when it is finished either');
  ok(!c.syncTypos([T(1, 0, 'Teh', 'The')]) && !c.view, 'one word typed wrong is its own chip, as always');
  ok(c.syncTypos([T(1, 0, 'Teh', 'The'), T(2, 15, 'teh', 'the')]), 'two are one set');
  eq([c.view!.chip.text, c.view!.chip.with, c.view!.typos], ['The cat sat on the mat.', 'The cat sat on the', [1, 2]], 'with every fix in it');
  eq(c.dismiss(), [1, 2], 'Esc: every word of the set stays as typed');
  ok(!c.view, 'and nothing shows');
  c.observe(bx('Teh cat sat on teh mat. '), false);
  const d = new Corrector(page);
  d.setTypoSets(true);
  typedTo(d, 'Teh cat sat on teh mat', 'Teh cat sat on teh mat. ', false);
  ok(!d.syncTypos([T(1, 0, 'Teh', 'The'), T(2, 15, 'teh', 'the')]) && !d.view, 'a dismissed sentence is not offered again, in another box either');
}
{
  // Typo sets off (Correct typos off): with the setting off, nothing waits at all.
  const c = new Corrector(new SentenceList());
  typedTo(c, 'Teh cat sat on teh mat.', 'Teh cat sat on teh mat. ', false);
  ok(!c.syncTypos([T(1, 0, 'Teh', 'The'), T(2, 15, 'teh', 'the')]), 'nothing is joined when words typed wrong are not looked for');
}
{
  // The engine had nothing: the words typed wrong are a set when there are two.
  const c = new Corrector(new SentenceList());
  c.setTypoSets(true);
  typedTo(c, 'Teh cat sat on teh mat.', 'Teh cat sat on teh mat. ');
  ok(c.answered(1, null, bx('Teh cat sat on teh mat. ')), 'nothing to fix still waits for the words typed wrong');
  ok(c.syncTypos([T(1, 0, 'Teh', 'The'), T(2, 15, 'teh', 'the')]) && c.view!.chip.text === 'The cat sat on the mat.', 'and shows them as one set');
}
// The marks of the word suggester as the set reads them.
{
  const m = (at: number, typed: string, word: string, left: string, open = false, id?: string): Mark => ({ at, typed, word, left, open, conf: 0.9, id });
  const f: Field = { before: 'Ok. Teh cat sat on teh mat. ', after: '' };
  eq(typoFixesOf([m(1, 'Teh', 'The', 'Ok. '), m(2, 'teh', 'the', 'Ok. Teh cat sat on '), m(3, 'gone', 'went', 'x'), m(4, 'Teh', 'The', 'Ok. ', false, 'p2')], f), [T(1, 4, 'Teh', 'The'), T(2, 19, 'teh', 'the')], 'the marks that stand in the box, with where (not those of another box)');
  eq(typoFixesOf([m(1, 'Teh', 'The', 'Ok. ')], { ...f, composing: true }), [], 'none while an input method composes');
}

// ---- run against a box and a server
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class FakeBox implements SentenceBox {
  place: Place = 'chat';
  before = '';
  after = '';
  composing = false;
  replaced: [number, number, string][] = [];
  read(): Field {
    return { before: this.before, after: this.after, composing: this.composing };
  }
  replace(start: number, end: number, text: string) {
    this.replaced.push([start, end, text]);
    const all = this.before + this.after;
    const tail = all.length - Math.max(this.before.length, end);
    const next = all.slice(0, start) + text + all.slice(end);
    this.before = next.slice(0, next.length - tail);
    this.after = next.slice(next.length - tail);
    return true;
  }
}
class FakeTypos implements TypoSource {
  marks: TypoFix[] = [];
  dropped: number[] = [];
  removed: number[] = [];
  list() {
    return this.marks;
  }
  drop(ats: number[]) {
    this.dropped.push(...ats);
    this.marks = this.marks.filter((m) => !ats.includes(m.at));
  }
  remove(ats: number[]) {
    this.removed.push(...ats);
    this.marks = this.marks.filter((m) => !ats.includes(m.at));
  }
}
interface Ask {
  req: SentenceRequest;
  signal: AbortSignal;
  answer: (a: SentenceAnswer | null) => void;
}
function rig(on = true) {
  const box = new FakeBox();
  const typos = new FakeTypos();
  const asks: Ask[] = [];
  const shown: (string | null)[] = [];
  const sw = { on, typos: true };
  const fixer = new SentenceFixer(
    box,
    typos,
    {
      send: (req, signal) => new Promise((answer) => asks.push({ req, signal, answer })),
      gate: () => ({ sentences: sw.on, typos: sw.typos }),
      client: 'tab-1',
      pause: 0,
    },
    (s) => shown.push(s?.chip.text ?? null),
    new SentenceList(),
  );
  /** Type `s`, a character at a time, the fixer looking after each as the page does. */
  const type = (s: string) => {
    for (const ch of s) {
      box.before += ch;
      fixer.sync();
    }
  };
  return { box, typos, asks, shown, fixer, type, sw };
}
const key = (k: string, extra: Partial<KeyIn> = {}) => {
  const e = { key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, prevented: false, stopped: false, preventDefault: () => (e.prevented = true), stopPropagation: () => (e.stopped = true), ...extra };
  return e;
};
{
  const r = rig(false);
  r.type('I has a apple. ');
  await sleep(5);
  eq(r.asks.length, 0, 'off (the default): a finished sentence is never sent');
}
{
  const r = rig();
  r.typos.marks = [T(5, 12, 'aple', 'apple')];
  r.type('Ok. I has a aple. ');
  ok(!r.fixer.key(key('Tab')), 'Tab is not the sentence’s while nothing shows');
  await sleep(5);
  eq(r.asks.length, 1, 'a finished sentence is sent once, after the pause');
  eq(r.asks[0].req, { surface: 'chat', text: 'I has a aple.', before: 'Ok.', client: 'tab-1' }, 'the sentence, what stood before it and the page’s id');
  // A space more is typed while the request is out: the answer is still for this box.
  r.type(' ');
  r.asks[0].answer(fix('I have an aple.', [
    [2, 5, 'have'],
    [6, 7, 'an'],
  ]));
  await sleep(5);
  eq(r.shown, ['I have an apple.'], 'the corrected sentence shows, with the word typed wrong in it put right too');
  const tab = key('Tab');
  ok(r.fixer.key(tab) && tab.prevented, 'Tab is taken');
  eq(r.box.replaced, [[6, 16, 'have an apple']], 'every change in one replacement, at the offsets of the box as it is now');
  eq([r.box.before, r.box.after], ['Ok. I have an apple.  ', ''], 'the box holds the corrected sentence, the caret after the spaces typed');
  eq(r.typos.removed, [5], 'the mark that was joined goes with the text');
  ok(!r.fixer.showing && r.shown[r.shown.length - 1] === null, 'nothing shows after');
  r.type('Next');
  await sleep(5);
  eq(r.asks.length, 1, 'the corrected sentence is not asked about again');
}
{
  const r = rig();
  r.typos.marks = [T(1, 0, 'Teh', 'The'), T(2, 15, 'teh', 'the')];
  r.type('Teh cat sit on teh mat. ');
  await sleep(5);
  r.asks[0].answer(fix('Teh cat sat on teh mat.', [[8, 11, 'sat']]));
  await sleep(5);
  eq(r.fixer.showing?.chip.text, 'The cat sat on the mat.', 'a mix of a grammar mistake and words typed wrong is one set');
  const esc = key('Escape');
  ok(r.fixer.key(esc) && esc.prevented && esc.stopped, 'Esc is taken, and goes no further');
  eq(r.typos.dropped, [1, 2], 'every word typed wrong of the set is dropped (not marked again in this box)');
  eq([r.box.before, r.box.replaced.length], ['Teh cat sit on teh mat. ', 0], 'and the sentence stays as typed');
  ok(!r.fixer.showing, 'nothing shows');
  ok(!r.fixer.key(key('Escape')), 'then Esc is the box’s again');
}
{
  const r = rig();
  r.type('I has a apple. ');
  await sleep(5);
  const ask = r.asks[0];
  r.type('Th');
  ok(ask.signal.aborted, 'typing on gives up the request out (the server, and the engine, are told)');
  ask.answer(HAS);
  await sleep(5);
  ok(!r.fixer.showing && r.shown.every((x) => x === null), 'its answer, stale, is dropped');
}
{
  const r = rig();
  r.type('I has a apple.');
  r.type(' ');
  r.type('T');
  await sleep(5);
  eq(r.asks.length, 0, 'typing on in the pause sends nothing');
}
{
  const r = rig();
  r.type('I has a apple. ');
  await sleep(5);
  r.asks[0].answer(HAS);
  await sleep(5);
  ok(!r.fixer.key(key('Tab', { isComposing: true })) && !r.fixer.key(key('Tab', { shiftKey: true })), 'not while an input method composes, nor Shift+Tab');
  r.box.composing = true;
  r.fixer.sync();
  ok(!r.fixer.showing, 'an input method composing hides it');
}
{
  const r = rig();
  r.type('I has a apple. ');
  await sleep(5);
  r.asks[0].answer(HAS);
  await sleep(5);
  r.sw.on = false;
  r.sw.typos = false;
  r.fixer.sync();
  ok(!r.fixer.showing, 'turned off, what shows goes');
}

console.log(failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`);
process.exit(failed ? 1 : 0);
