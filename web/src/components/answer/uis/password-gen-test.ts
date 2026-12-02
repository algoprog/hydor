// Script test for the password generator (password-gen.ts): only the characters asked for, at least one of each set, what
// a site refuses never, pronounceable ones as built, and sensible bits.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/password-gen-test.ts && node dist/dev/password-gen-test.js
import assert from 'node:assert/strict';
import { AMBIGUOUS, makePassword, randomBelow, SYMBOLS, type PasswordOptions } from './password-gen';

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

const base: PasswordOptions = { style: 'random', length: 20, lower: true, upper: true, digits: true, symbols: true, symbolSet: SYMBOLS, forbid: '', avoidAmbiguous: false };

test('random below n', () => {
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const x = randomBelow(7);
    assert.ok(x >= 0 && x < 7 && Number.isInteger(x));
    seen.add(x);
  }
  assert.equal(seen.size, 7);
});

test('random: the sets asked for, one of each, nothing refused', () => {
  for (let i = 0; i < 200; i++) {
    const { password } = makePassword({ ...base, length: 8, forbid: '<>%a', avoidAmbiguous: true })!;
    assert.equal(password.length, 8);
    assert.match(password, /[a-z]/);
    assert.match(password, /[A-Z]/);
    assert.match(password, /[0-9]/);
    assert.match(password, /[^A-Za-z0-9]/);
    for (const c of `<>%a${AMBIGUOUS}`) assert.ok(!password.includes(c), `${c} in ${password}`);
  }
  assert.match(makePassword({ ...base, symbols: false, upper: false })!.password, /^[a-z0-9]{20}$/);
  assert.match(makePassword({ ...base, symbolSet: '#_' })!.password, /^[A-Za-z0-9#_]+$/);
  assert.equal(makePassword({ ...base, lower: false, upper: false, digits: false, symbols: false }), null);
  const bits = makePassword(base)!.bits;
  assert.ok(bits > 120 && bits < 20 * Math.log2(85) + 0.01, String(bits));
});

test('pronounceable: syllables, one capital, one digit', () => {
  for (let i = 0; i < 200; i++) {
    const { password, bits } = makePassword({ ...base, style: 'pronounceable' })!;
    assert.equal(password.length, 20);
    assert.equal(password[6], '-');
    assert.equal(password[13], '-');
    assert.equal(password.replace(/[^0-9]/g, '').length, 1, password);
    assert.equal(password.replace(/[^A-Z]/g, '').length, 1, password);
    assert.match(password, /^[A-Za-z0-9-]+$/);
    assert.ok(bits > 50 && bits < 80, String(bits));
  }
  assert.match(makePassword({ ...base, style: 'pronounceable', symbols: false, digits: false, upper: false, length: 12 })!.password, /^([bdfghjkmnprstvz][aeiou][bdfghjkmnprstvz]){4}$/);
});

console.log(`${passed}/${total}`);
