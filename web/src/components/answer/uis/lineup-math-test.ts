// Script test for where a lineup's players stand (lineup-math.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/lineup-math-test.ts && node dist/dev/lineup-math-test.js
import assert from 'node:assert/strict';
import { heightFor, labelWidths, placePlayers, readFormation, shortName, sideOf, spread, sportOf, type Lined } from './lineup-math';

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
const p = (position = '', number = '', x: number | null = null, y: number | null = null): Lined => ({ position, number, x, y });
const eleven = Array.from({ length: 11 }, () => p());
const rowsOf = (spots: { y: number }[]) => {
  const m = new Map<number, number>();
  spots.forEach((s) => m.set(s.y, (m.get(s.y) ?? 0) + 1));
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
};

test('sports and formations', () => {
  assert.equal(sportOf(''), 'football');
  assert.equal(sportOf('Soccer'), 'football');
  assert.equal(sportOf('ice hockey', 6), 'hockey');
  assert.equal(sportOf('hockey', 11), 'field-hockey');
  assert.equal(sportOf('Field hockey'), 'field-hockey');
  assert.equal(sportOf('NBA basketball'), 'basketball');
  assert.deepEqual(readFormation('4-3-3'), [4, 3, 3]);
  assert.deepEqual(readFormation('4–2–3–1'), [4, 2, 3, 1]);
  assert.deepEqual(readFormation('352'), [3, 5, 2]);
  assert.deepEqual(readFormation('4-4-2 (diamond)'), [4, 4, 2]);
  assert.equal(readFormation('attacking'), null);
  assert.equal(readFormation(''), null);
});

test('football places by formation, the keeper added', () => {
  for (const [f, rows] of [['4-3-3', [1, 4, 3, 3]], ['4-2-3-1', [1, 4, 2, 3, 1]], ['3-5-2', [1, 3, 5, 2]], ['1-4-3-3', [1, 4, 3, 3]]] as [string, number[]][]) {
    const spots = placePlayers('football', f, eleven);
    assert.deepEqual(rowsOf(spots), rows, f);
    assert.ok(spots.every((s) => s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100));
  }
  const spots = placePlayers('football', '4-3-3', eleven);
  assert.deepEqual(spots[0], { x: 50, y: 5 });
  assert.deepEqual(spots.slice(1, 5).map((s) => s.x), [11, 37, 63, 89], 'left to right');
});

test('sides named by positions are honoured', () => {
  assert.equal(sideOf('LB'), -1);
  assert.equal(sideOf('RCB'), 0.5);
  assert.equal(sideOf('RDM'), 1);
  assert.equal(sideOf('LCM'), -0.5);
  assert.equal(sideOf('CAM'), 0);
  assert.equal(sideOf('Right winger'), 1);
  assert.equal(sideOf('Left centre back'), -0.5);
  assert.equal(sideOf('CM'), 0);
  assert.equal(sideOf('ST'), 0);
  const players = ['GK', 'RB', 'RCB', 'LCB', 'LB', 'CM', 'CM', 'CM', 'RW', 'ST', 'LW'].map((q) => p(q));
  const s = placePlayers('football', '4-3-3', players);
  assert.ok(s[4].x < s[3].x && s[3].x < s[2].x && s[2].x < s[1].x, 'LB, LCB, RCB, RB from the left');
  assert.ok(s[10].x < s[9].x && s[9].x < s[8].x);
});

test('x and y given win; five-a-side; more players than places', () => {
  assert.deepEqual(placePlayers('football', '4-3-3', [p('', '', 10, 120)])[0], { x: 10, y: 100 });
  assert.deepEqual(rowsOf(placePlayers('football', '1-2-1', Array.from({ length: 5 }, () => p()))), [1, 1, 2, 1]);
  assert.equal(placePlayers('volleyball', '', Array.from({ length: 8 }, () => p())).length, 8);
});

test('basketball by position, hockey, rugby by number, volleyball by zone', () => {
  const b = placePlayers('basketball', '', ['C', 'PG', 'SF', 'PF', 'SG'].map((q) => p(q)));
  assert.ok(b[1].y > b[0].y, 'the point guard is out front, the centre by the basket');
  assert.ok(b[4].x > b[2].x);
  const h = placePlayers('hockey', '', ['G', 'D', 'D', 'LW', 'C', 'RW'].map((q) => p(q)));
  assert.deepEqual(h.map((s) => s.y), [7, 36, 36, 72, 66, 72]);
  const r = placePlayers('rugby', '', [15, 2, 10].map((n) => p('', String(n))));
  assert.deepEqual(r, [{ x: 50, y: 7 }, { x: 50, y: 93 }, { x: 52, y: 44 }]);
  const v = placePlayers('volleyball', '5-1', ['4', '1'].map((q) => p(q)));
  assert.deepEqual(v, [{ x: 20, y: 79 }, { x: 80, y: 30 }]);
});

test('short names', () => {
  assert.equal(shortName('Lionel Messi'), 'Messi');
  assert.equal(shortName('Virgil van Dijk'), 'van Dijk');
  assert.equal(shortName('Alexis Mac Allister'), 'Mac Allister');
  assert.equal(shortName('Rodrigo De Paul'), 'De Paul');
  assert.equal(shortName('Ángel Di María'), 'Di María');
  assert.equal(shortName('Vinícius Júnior'), 'Vinícius Júnior');
  assert.equal(shortName('Alisson'), 'Alisson');
  assert.equal(shortName('Son'), 'Son');
  assert.equal(shortName('Lionel Messi (captain)'), 'Messi');
  assert.equal(shortName('Konstantopoulopoulos'), 'Konstantopoulop…');
});

test('markers kept apart, and their names to the room they have', () => {
  const s = spread([{ x: 100, y: 0 }, { x: 100, y: 5 }, { x: 100, y: 200 }], 40, 44, 300);
  assert.ok(Math.abs(s[0].x - s[1].x) >= 39);
  assert.equal(s[2].x, 100);
  assert.deepEqual(labelWidths([{ x: 50, y: 0 }, { x: 110, y: 0 }, { x: 150, y: 100 }], 40, 300), [57, 57, 96]);
  assert.equal(heightFor([{ x: 0, y: 5 }, { x: 0, y: 25 }, { x: 0, y: 45 }], 50), 250);
});

console.log(`${passed}/${total} passed`);
