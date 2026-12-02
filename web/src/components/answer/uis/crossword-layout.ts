// How a crossword's words are laid on its grid (learn-crossword.tsx): the letters each answer puts in cells, and, when the
// agent gives no positions, a layout that interlocks the words, the same every time for the same words. Pure, so a script
// tests it (crossword-layout-test.ts).

export type Dir = 'across' | 'down';

export interface WordIn {
  word: string;
  row?: number | null;
  col?: number | null;
  dir?: string | null;
}

export interface Placed {
  /** Which of the words given it is. */
  i: number;
  letters: string[];
  row: number;
  col: number;
  dir: Dir;
  /** Its clue's number. */
  num: number;
}

export interface Layout {
  rows: number;
  cols: number;
  /** In reading order of their numbers, across before down. */
  words: Placed[];
  /** Whether the positions are the ones given. */
  given: boolean;
}

export const key = (r: number, c: number) => `${r},${c}`;
export const step = (d: Dir): [number, number] => (d === 'across' ? [0, 1] : [1, 0]);
export const cellsOf = (w: Pick<Placed, 'row' | 'col' | 'dir' | 'letters'>): string[] => w.letters.map((_, k) => key(w.row + step(w.dir)[0] * k, w.col + step(w.dir)[1] * k));

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s: string): string[] => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s));

/** A letter as it is written in a cell: upper case, and without accents in Latin and Greek (é is E, ά is Α). */
export function plainLetter(s: string): string {
  return s
    .toUpperCase()
    .normalize('NFD')
    .replace(/([\p{Script=Latin}\p{Script=Greek}])[̀-ͯ]+/gu, '$1')
    .normalize('NFC');
}

/** An answer's letters, one a cell: spaces, hyphens, apostrophes and the rest are left out. */
export function gridLetters(word: string): string[] {
  return graphemes(plainLetter(word)).filter((g) => /^[\p{L}\p{N}]/u.test(g));
}

/** An answer's lengths as clues give them: "7", "3,4" for two words, "4-2" for a hyphen. */
export function enumeration(word: string): string {
  const parts = word.trim().split(/(\s+|[-–])/);
  let out = '';
  for (let k = 0; k < parts.length; k += 2) {
    const n = gridLetters(parts[k]).length;
    if (!n) continue;
    if (out) out += /[-–]/.test(parts[k - 1] ?? '') ? '-' : ',';
    out += String(n);
  }
  return out;
}

interface Cell {
  ch: string;
  across: boolean;
  down: boolean;
}
interface Put {
  i: number;
  letters: string[];
  row: number;
  col: number;
  dir: Dir;
}

class Grid {
  cells = new Map<string, Cell>();
  at = new Map<string, [number, number][]>();
  put: Put[] = [];
  crossings = 0;
  r0 = 0;
  r1 = -1;
  c0 = 0;
  c1 = -1;

  /** How many letters a word there would share with those placed; -1 when it cannot go there. */
  fits(letters: string[], row: number, col: number, dir: Dir): number {
    const [dr, dc] = step(dir);
    const n = letters.length;
    if (this.cells.has(key(row - dr, col - dc)) || this.cells.has(key(row + dr * n, col + dc * n))) return -1;
    let shared = 0;
    for (let k = 0; k < n; k++) {
      const r = row + dr * k;
      const c = col + dc * k;
      const there = this.cells.get(key(r, c));
      if (there) {
        if (there.ch !== letters[k] || there[dir]) return -1;
        shared++;
      } else if (this.cells.has(key(r + dc, c + dr)) || this.cells.has(key(r - dc, c - dr))) return -1;
    }
    return shared < n ? shared : -1;
  }

  add(p: Put, shared: number) {
    const [dr, dc] = step(p.dir);
    p.letters.forEach((ch, k) => {
      const r = p.row + dr * k;
      const c = p.col + dc * k;
      let cell = this.cells.get(key(r, c));
      if (!cell) {
        cell = { ch, across: false, down: false };
        this.cells.set(key(r, c), cell);
        const list = this.at.get(ch);
        if (list) list.push([r, c]);
        else this.at.set(ch, [[r, c]]);
      }
      cell[p.dir] = true;
    });
    const end = [p.row + dr * (p.letters.length - 1), p.col + dc * (p.letters.length - 1)];
    if (!this.put.length) [this.r0, this.r1, this.c0, this.c1] = [p.row, end[0], p.col, end[1]];
    else [this.r0, this.r1, this.c0, this.c1] = [Math.min(this.r0, p.row), Math.max(this.r1, end[0]), Math.min(this.c0, p.col), Math.max(this.c1, end[1])];
    this.crossings += shared;
    this.put.push(p);
  }

  /** The best place for a word that crosses one placed: more shared letters, then the smaller, squarer grid. */
  best(i: number, letters: string[]): { p: Put; shared: number; score: number } | null {
    let best: { p: Put; shared: number; score: number } | null = null;
    letters.forEach((ch, k) => {
      for (const [r, c] of this.at.get(ch) ?? []) {
        const cell = this.cells.get(key(r, c))!;
        if (cell.across && cell.down) continue;
        const dir: Dir = cell.across ? 'down' : 'across';
        const [dr, dc] = step(dir);
        const row = r - dr * k;
        const col = c - dc * k;
        const shared = this.fits(letters, row, col, dir);
        if (shared < 1) continue;
        const h = Math.max(this.r1, row + dr * (letters.length - 1)) - Math.min(this.r0, row) + 1;
        const w = Math.max(this.c1, col + dc * (letters.length - 1)) - Math.min(this.c0, col) + 1;
        const score = shared * 60 - (h + w) * 4 - Math.abs(h - w) * 2 - Math.max(0, w - 13) * 12;
        if (!best || score > best.score) best = { p: { i, letters, row, col, dir }, shared, score };
      }
    });
    return best;
  }
}

/** One try: the words in this order, each at its best place; one that crosses nothing yet waits, and at last goes below. */
function lay(order: { i: number; letters: string[] }[]): { g: Grid; apart: number } {
  const g = new Grid();
  let apart = 0;
  let wait = [...order];
  const first = wait.shift();
  if (first) g.add({ ...first, row: 0, col: 0, dir: 'across' }, 0);
  while (wait.length) {
    const next: typeof wait = [];
    for (const w of wait) {
      const b = g.best(w.i, w.letters);
      if (b) g.add(b.p, b.shared);
      else next.push(w);
    }
    if (next.length === wait.length) {
      const w = next.shift()!;
      g.add({ ...w, row: g.r1 + 2, col: g.c0, dir: 'across' }, 0);
      apart++;
    }
    wait = next;
  }
  return { g, apart };
}

/** The same numbers every time: a layout must not change between two looks at the same card. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 0x100000000;
  };
}

function interlock(words: { i: number; letters: string[] }[]): Put[] {
  const sorted = [...words].sort((a, b) => b.letters.length - a.letters.length || a.i - b.i);
  const rand = seeded(7);
  const tries = words.length > 18 ? 30 : 80;
  let best: { put: Put[]; score: number } | null = null;
  for (let t = 0; t < tries; t++) {
    let order = sorted;
    if (t > 0) {
      // Longer words still tend to come first; each try jostles them.
      order = sorted
        .map((w, k) => ({ w, at: k + rand() * (t % 3 === 0 ? words.length : 5) }))
        .sort((a, b) => a.at - b.at)
        .map((x) => x.w);
    }
    const { g, apart } = lay(order);
    const h = g.r1 - g.r0 + 1;
    const w = g.c1 - g.c0 + 1;
    const score = -apart * 100000 + g.crossings * 90 - h * w - Math.abs(h - w) * 5 - Math.max(0, w - 13) * 60;
    if (!best || score > best.score) best = { put: g.put.map((p) => ({ ...p, row: p.row - g.r0, col: p.col - g.c0 })), score };
  }
  return best?.put ?? [];
}

/** The positions the agent gave, when every word has one and no two disagree on a letter; else null. */
function asGiven(words: (WordIn & { i: number; letters: string[] })[]): Put[] | null {
  const out: Put[] = [];
  const seen = new Map<string, string>();
  const along = new Set<string>();
  for (const w of words) {
    const dir = /^a/i.test(w.dir ?? '') ? 'across' : /^d/i.test(w.dir ?? '') ? 'down' : null;
    if (!dir || typeof w.row !== 'number' || typeof w.col !== 'number' || !Number.isInteger(w.row) || !Number.isInteger(w.col) || Math.abs(w.row) > 60 || Math.abs(w.col) > 60) return null;
    const p: Put = { i: w.i, letters: w.letters, row: w.row, col: w.col, dir };
    const keys = cellsOf(p);
    for (let k = 0; k < keys.length; k++) {
      const there = seen.get(keys[k]);
      if ((there && there !== w.letters[k]) || along.has(`${dir} ${keys[k]}`)) return null;
      seen.set(keys[k], w.letters[k]);
      along.add(`${dir} ${keys[k]}`);
    }
    out.push(p);
  }
  if (!out.length) return null;
  const r0 = Math.min(...out.map((p) => p.row));
  const c0 = Math.min(...out.map((p) => p.col));
  return out.map((p) => ({ ...p, row: p.row - r0, col: p.col - c0 }));
}

/** At most this many words are laid out: more would not read as one puzzle. */
export const MAX_WORDS = 40;

export function layoutCrossword(input: WordIn[]): Layout {
  const words = input
    .slice(0, MAX_WORDS)
    .map((w, i) => ({ ...w, i, letters: gridLetters(w.word) }))
    .filter((w) => w.letters.length >= 2 && w.letters.length <= 30);
  const fixed = asGiven(words);
  const put = fixed ?? interlock(words);
  const rows = put.reduce((n, p) => Math.max(n, p.row + (p.dir === 'down' ? p.letters.length : 1)), 0);
  const cols = put.reduce((n, p) => Math.max(n, p.col + (p.dir === 'across' ? p.letters.length : 1)), 0);
  const starts = [...new Set(put.map((p) => key(p.row, p.col)))]
    .map((k) => k.split(',').map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const num = new Map(starts.map(([r, c], n) => [key(r, c), n + 1]));
  const numbered = put.map((p) => ({ ...p, num: num.get(key(p.row, p.col))! })).sort((a, b) => a.num - b.num || (a.dir === 'across' ? -1 : 1));
  return { rows, cols, words: numbered, given: !!fixed };
}
