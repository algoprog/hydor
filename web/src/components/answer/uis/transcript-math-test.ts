// Script test for what the transcript works out (transcript-math.ts): times, shares, search and the subtitle files.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/transcript-math-test.ts && node dist/dev/transcript-math-test.js
import assert from 'node:assert/strict';
import { asSrt, asText, asVtt, endTimes, findIn, lineAt, lineFrom, moment, pieces, shares, stamp, type Line } from './transcript-math';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};

const L = (start: number | null, speaker: string, text: string, end: number | null = null): Line => ({ start, end, speaker, text });
const talk = [L(0, 'Maya', 'Shall we start?'), L(4, 'Tom', 'Yes. The build is green.'), L(10, 'Maya', 'Good <news> & more', 12)];

test('a moment, however it is written', () => {
  assert.equal(moment(75), 75);
  assert.equal(moment('75'), 75);
  assert.equal(moment('1:15'), 75);
  assert.equal(moment('[00:01:15]'), 75);
  assert.equal(moment('00:01:15,500'), 75.5);
  assert.equal(moment('01:15.25'), 75.25);
  assert.equal(moment('1m 15s'), 75);
  assert.equal(moment('90s'), 90);
  assert.equal(moment('later'), null);
  assert.equal(moment(''), null);
  assert.equal(stamp(75.9), '1:15');
  assert.equal(stamp(3723), '1:02:03');
});

test('each line ends where the next begins, the last after about the time it takes to say', () => {
  assert.deepEqual(endTimes(talk), [4, 10, 12]);
  assert.deepEqual(endTimes([L(5, 'a', 'one two three four five six seven eight nine ten')]), [9]);
  assert.deepEqual(endTimes([L(5, 'a', 'hi'), L(null, 'b', 'x'), L(8, 'a', 'yo')]), [8, null, 10]);
});

test('the line being said, and a chapter’s first line', () => {
  assert.equal(lineAt(talk, -1), -1);
  assert.equal(lineAt(talk, 0), 0);
  assert.equal(lineAt(talk, 5), 1);
  assert.equal(lineAt(talk, 100), 2);
  assert.equal(lineFrom(talk, 4), 1);
  assert.equal(lineFrom(talk, 3), 1);
  assert.equal(lineFrom(talk, 99), 2);
});

test('who spoke how much, by time or else by words', () => {
  const s = shares(talk);
  assert.equal(s.byTime, true);
  assert.deepEqual(s.list.map((x) => [x.speaker, Math.round(x.share * 100), x.lines]), [['Maya', 50, 2], ['Tom', 50, 1]]);
  const w = shares([L(null, 'a', 'one two three'), L(null, 'b', 'one')]);
  assert.equal(w.byTime, false);
  assert.equal(w.list[0].share, 0.75);
});

test('search, whatever the accents and capitals', () => {
  assert.deepEqual(findIn('Un café, deux CAFÉS', 'cafe'), [[3, 7], [14, 18]]);
  assert.deepEqual(findIn('Καλημέρα σας', 'καλημερα'), [[0, 8]]);
  assert.deepEqual(findIn('It’s done', "it's"), [[0, 4]]);
  assert.deepEqual(findIn('abc', ''), []);
  assert.deepEqual(findIn('abc', 'z'), []);
  assert.deepEqual(findIn('😀 hi', 'hi'), [[3, 5]]);
});

test('a line cut at its highlights and matches', () => {
  const p = pieces('the build is green', [[4, 18]], [[4, 9]]);
  assert.deepEqual(p.map((x) => [x.text, x.marked, x.hit]), [['the ', false, null], ['build', true, 0], [' is green', true, null]]);
  assert.deepEqual(pieces('plain', [], []), [{ text: 'plain', marked: false, hit: null }]);
});

test('text, SRT and VTT', () => {
  assert.equal(asText(talk.slice(0, 2)), '[0:00] Maya: Shall we start?\n[0:04] Tom: Yes. The build is green.');
  assert.equal(asSrt(talk.slice(0, 2)), '1\n00:00:00,000 --> 00:00:04,000\nMaya: Shall we start?\n\n2\n00:00:04,000 --> 00:00:06,000\nTom: Yes. The build is green.\n');
  assert.equal(asVtt([talk[2]]), 'WEBVTT\n\n00:00:10.000 --> 00:00:12.000\n<v Maya>Good &lt;news&gt; &amp; more\n');
  assert.equal(asSrt([L(null, 'a', 'x')]), '');
});

console.log(`${passed}/${total} passed`);
