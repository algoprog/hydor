// Script test for the fill-in template maths (template-math.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/template-math-test.ts && node dist/dev/template-math-test.js
import assert from 'node:assert/strict';
import { fill, keyOf, parse, placeholders } from './template-math';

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

test('placeholders in {single} and {{double}} braces', () => {
  const segs = parse('Dear {name}, your {{order number}} ships on {date}.');
  assert.deepEqual(placeholders(segs), [{ key: 'name', name: 'name' }, { key: 'order_number', name: 'order number' }, { key: 'date', name: 'date' }]);
  assert.equal(segs.map((s) => (s.kind === 'text' ? s.text : s.raw)).join(''), 'Dear {name}, your {{order number}} ships on {date}.');
});

test('a placeholder used twice is one field, written one way or another', () => {
  const segs = parse('{Name} and {name} and {NAME}');
  assert.equal(placeholders(segs).length, 1);
  assert.equal(keyOf('Your name'), 'your_name');
  assert.equal(keyOf('your_name'), 'your_name');
  assert.equal(keyOf(' your-name '), 'your_name');
});

test('code and JSON braces are not placeholders', () => {
  assert.equal(placeholders(parse('const a = {};\nfunction f() { return 1; }\n{"a": 1}')).length, 0);
  assert.equal(placeholders(parse('Use ${HOME} and {} and { } here')).length, 1); // ${HOME} → {HOME}
});

test('filling: values in, empty ones flagged, optional ones dropped', () => {
  const segs = parse('Hi {name}{ title},\n\nI would like {amount} by {date}.');
  const r = fill(segs, { name: 'Sam', amount: '2 days' }, new Set(['title']));
  assert.equal(r.text, 'Hi Sam,\n\nI would like 2 days by {date}.');
  assert.deepEqual(r.missing, ['date']);
  assert.deepEqual(r.pieces.filter((p) => p.state !== 'text').map((p) => [p.state, p.key]), [['filled', 'name'], ['skipped', 'title'], ['filled', 'amount'], ['missing', 'date']]);
  const all = fill(segs, { name: 'Sam', title: 'Dr', amount: '2 days', date: 'Friday' });
  assert.equal(all.text, 'Hi SamDr,\n\nI would like 2 days by Friday.');
  assert.deepEqual(all.missing, []);
});

test('whitespace-only values count as empty; a missing one is listed once', () => {
  const r = fill(parse('{a} {a} {b}'), { a: '   ', b: ' x ' });
  assert.deepEqual(r.missing, ['a']);
  assert.equal(r.text, '{a} {a} x');
});

console.log(`${passed}/${total} passed`);
