// Making passwords (code-password.tsx), in the browser with crypto.getRandomValues: random characters from the sets asked
// for (without those a site refuses), or a pronounceable one built from syllables; and how strong each way is, in bits,
// worked out from how it is made. Nothing here reads a password from anywhere. Pure, so a script tests it
// (password-gen-test.ts).

export interface PasswordOptions {
  style: 'random' | 'pronounceable';
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  /** The symbols to pick from when symbols are on. */
  symbolSet: string;
  /** Characters a site refuses. */
  forbid: string;
  avoidAmbiguous: boolean;
}

export const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?';
export const AMBIGUOUS = 'O0Il1|';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const CONSONANTS = 'bdfghjkmnprstvz';
const VOWELS = 'aeiou';

/** A whole number from 0 to n−1, each as likely: random 32-bit numbers, those past the last whole multiple of n thrown away. */
export function randomBelow(n: number): number {
  if (!(n > 1)) return 0;
  const buf = new Uint32Array(1);
  const limit = 0x100000000 - (0x100000000 % n);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}
const pick = (s: string) => s[randomBelow(s.length)];

const allowed = (set: string, o: PasswordOptions) => [...new Set(set)].filter((c) => !o.forbid.includes(c) && !(o.avoidAmbiguous && AMBIGUOUS.includes(c))).join('');

/** The sets in use, each without what is refused; a set with nothing left is out. */
export function setsOf(o: PasswordOptions): string[] {
  return [o.lower ? LOWER : '', o.upper ? UPPER : '', o.digits ? DIGITS : '', o.symbols ? o.symbolSet.replace(/[\s\p{L}\p{N}]/gu, '') : ''].map((s) => allowed(s, o)).filter(Boolean);
}

export interface Made {
  password: string;
  /** How hard it is to guess when the way it was made is known. */
  bits: number;
}

/** Random characters, at least one of each set when there is room for it. */
function random(o: PasswordOptions): Made | null {
  const sets = setsOf(o);
  if (!sets.length) return null;
  const pool = sets.join('');
  const each = o.length >= sets.length;
  let password = '';
  for (let t = 0; t < 5000; t++) {
    password = Array.from({ length: o.length }, () => pick(pool)).join('');
    if (!each || sets.every((s) => [...password].some((c) => s.includes(c)))) break;
  }
  // The share of all strings from the pool that hold one of each set (inclusion and exclusion), which are those drawn from.
  let share = 1;
  if (each) {
    share = 0;
    for (let m = 0; m < 1 << sets.length; m++) {
      let gone = 0;
      let sign = 1;
      sets.forEach((s, k) => {
        if (m & (1 << k)) {
          gone += s.length;
          sign = -sign;
        }
      });
      share += sign * ((pool.length - gone) / pool.length) ** o.length;
    }
  }
  return { password, bits: o.length * Math.log2(pool.length) + Math.log2(Math.max(share, 1e-12)) };
}

/**
 * Syllables that can be said: blocks of consonant-vowel-consonant twice ("tavmok"), apart by a hyphen (or the first symbol
 * allowed) when symbols are on, with one capital and one digit at the end of a block when those are on.
 */
function pronounceable(o: PasswordOptions): Made | null {
  const consonants = allowed(CONSONANTS, o);
  const vowels = allowed(VOWELS, o);
  if (consonants.length < 2 || !vowels || (!o.lower && !o.upper)) return random(o);
  const symbols = o.symbols ? allowed(o.symbolSet.replace(/[\s\p{L}\p{N}]/gu, ''), o) : '';
  const sep = symbols.includes('-') ? '-' : (symbols[0] ?? '');
  const size = sep ? 7 : 6;
  const chars: string[] = [];
  const letters: number[] = [];
  const ends: number[] = [];
  let bits = 0;
  const bitsAt: number[] = [];
  for (let p = 0; p < o.length; p++) {
    const in_ = p % size;
    if (sep && in_ === 6 && p < o.length - 1) {
      chars.push(sep);
      continue;
    }
    const set = in_ % 6 === 1 || in_ % 6 === 4 ? vowels : consonants;
    chars.push(pick(set));
    bitsAt[p] = Math.log2(set.length);
    bits += bitsAt[p];
    letters.push(p);
    if (in_ % 6 === 5 || p === o.length - 1) ends.push(p);
  }
  if (!o.lower) for (const p of letters) chars[p] = chars[p].toUpperCase();
  const digits = o.digits ? allowed(DIGITS, o) : '';
  let digitAt = -1;
  if (digits && ends.length) {
    digitAt = ends[randomBelow(ends.length)];
    chars[digitAt] = pick(digits);
    bits += Math.log2(ends.length) + Math.log2(digits.length) - Math.max(...ends.map((p) => bitsAt[p]));
  }
  if (o.lower && o.upper) {
    const can = letters.filter((p) => p !== digitAt && allowed(chars[p].toUpperCase(), o));
    if (can.length) {
      const p = can[randomBelow(can.length)];
      chars[p] = chars[p].toUpperCase();
      bits += Math.log2(can.length);
    }
  }
  return { password: chars.join(''), bits: Math.max(0, bits) };
}

export const makePassword = (o: PasswordOptions): Made | null => (o.style === 'pronounceable' ? pronounceable(o) : random(o));

/** Guesses a second someone who has stolen a fast hash could try: what the time to crack is worked out with. */
export const GUESSES = 1e11;
/** Seconds to guess it, on average half of all there are. */
export const crackSeconds = (bits: number) => 2 ** (bits - 1) / GUESSES;

export type Strength = 'weak' | 'fair' | 'strong' | 'very';
export const strengthOf = (bits: number): Strength => (bits < 45 ? 'weak' : bits < 65 ? 'fair' : bits < 90 ? 'strong' : 'very');
