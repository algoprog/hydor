// Script test for the links a full-screen program broke over several rows of a terminal (links.ts): found whole with
// their start and end, and left alone where the rows do not belong together. Screens are made up row by row.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/terminal/links-test.ts && node dist/dev/links-test.js
import assert from 'node:assert/strict';
import { brokenLinks, selectedLink, type BrokenLink, type Screen } from './links';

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

type RowSpec = string | { text: string; wrapped?: boolean; cols?: number[] };

/** A screen of the given rows: their text without the blanks at the end, columns 0, 1, 2… unless given. */
function screen(width: number, rows: RowSpec[]): Screen & { height: number } {
  return {
    width,
    height: rows.length,
    row(y) {
      const spec = rows[y];
      if (spec === undefined) return undefined;
      const { text: raw, wrapped, cols } = typeof spec === 'string' ? { text: spec, wrapped: false, cols: undefined } : spec;
      const text = raw.trimEnd();
      return { text, cols: (cols ?? Array.from({ length: text.length }, (_, i) => i)).slice(0, text.length), wrapped: !!wrapped };
    },
  };
}

/** The url in pieces of n characters. */
function cut(url: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < url.length; i += n) out.push(url.slice(i, i + n));
  return out;
}

const lastOf = <T>(a: T[]): T => a[a.length - 1];
const pad = (n: number) => ' '.repeat(n);

/** A made-up sign-in link, of the kind Google's OAuth page takes. */
const googleWith = (state: string, challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM') =>
  'https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071006060591-example.apps.googleusercontent.com' +
  `&code_challenge=${challenge}&code_challenge_method=S256&prompt=consent` +
  '&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code' +
  '&scope=' +
  [
    'cloud-platform',
    'userinfo.email',
    'userinfo.profile',
    'cclog',
    'experimentsandconfigs',
  ]
    .map((s) => `https%3A%2F%2Fwww.googleapis.com%2Fauth%2F${s}`)
    .join('+') +
  `&state=${state}`;
const GOOGLE = googleWith('a1B2c3D4e5F6g7H8i9J0kL');

/** A link of n characters that fits on one row or breaks anywhere in a plain way. */
const FILLER = 'segment-one/segment_two=value&other=thing%20more+stuff-';
const link = (n: number) => ('https://example.com/' + FILLER.repeat(30)).slice(0, n);

/** What brokenLinks has to give for each row: the links that cover it. */
function checkRows(scr: { height: number } & Screen, expected: BrokenLink[], label = '') {
  for (let y = 0; y < scr.height; y++) {
    const want = expected.filter((l) => y >= l.start.y && y <= l.end.y);
    assert.deepEqual(brokenLinks(scr, y), want, `${label} row ${y}`.trim());
  }
}

/** Antigravity CLI's sign-in screen: the link in pieces behind one space. */
function antigravity(width: number, url = GOOGLE) {
  const pieces = cut(url, width - 2);
  const rows = [
    ' ▐▛███▜▌  Antigravity CLI',
    '',
    ' Your browser should open automatically. If not:',
    '',
    ...pieces.map((p) => ' ' + p),
    '',
    " If you aren't automatically redirected, paste the authorization code below:",
  ];
  const first = 4;
  const last = first + pieces.length - 1;
  const expected: BrokenLink = { url, start: { x: 1, y: first }, end: { x: lastOf(pieces).length, y: last } };
  return { scr: screen(width, rows), pieces, first, last, expected };
}

/** The link in a box: '│ ' + piece + ' │', as wide as the screen. */
function boxed(width: number, url = GOOGLE) {
  const pieces = cut(url, width - 4);
  const rows = ['┌' + '─'.repeat(width - 2) + '┐', ...pieces.map((p) => '│ ' + p.padEnd(width - 4) + ' │'), '└' + '─'.repeat(width - 2) + '┘'];
  const expected: BrokenLink = { url, start: { x: 2, y: 1 }, end: { x: 2 + lastOf(pieces).length - 1, y: pieces.length } };
  return { scr: screen(width, rows), pieces, expected };
}

test('the made-up sign-in link has the shape the other tests need', () => {
  assert.match(GOOGLE, /^https:\/\/accounts\.google\.com\/o\/oauth2\/auth\?access_type=offline&client_id=/);
  assert.match(GOOGLE, /&code_challenge=[A-Za-z0-9_-]{43}&code_challenge_method=S256&/);
  assert.match(GOOGLE, /&state=[A-Za-z0-9]{22}$/);
  assert.ok(GOOGLE.length > 600 && GOOGLE.length < 800, `length ${GOOGLE.length}`);
  assert.ok(!/\s/.test(GOOGLE));
  assert.equal(link(130).length, 130);
});

test('1. Antigravity CLI: one space of margin, pieces of columns - 2, at six widths', () => {
  for (const width of [160, 184, 140, 100, 80, 60]) {
    const { scr, pieces, expected } = antigravity(width);
    assert.ok(pieces.length >= 3, `width ${width}: ${pieces.length} rows`);
    checkRows(scr, [expected], `width ${width}`);
  }
});

test('2. no margin: each piece exactly as wide as the screen, not marked wrapped', () => {
  for (const width of [80, 100, 60]) {
    const pieces = cut(GOOGLE, width);
    const scr = screen(width, ['Open this link:', ...pieces, '', 'Code:']);
    const expected = { url: GOOGLE, start: { x: 0, y: 1 }, end: { x: lastOf(pieces).length - 1, y: pieces.length } };
    checkRows(scr, [expected], `width ${width}`);
  }
});

test('3. words before it: "Visit " + the link, filled to the width, going on at column 0', () => {
  for (const width of [80, 100]) {
    const pieces = cut('Visit ' + GOOGLE, width);
    const scr = screen(width, ['Sign in to continue', '', ...pieces, '', 'Done.']);
    const expected = { url: GOOGLE, start: { x: 6, y: 2 }, end: { x: lastOf(pieces).length - 1, y: 1 + pieces.length } };
    checkRows(scr, [expected], `width ${width}`);
  }
});

test('4. a hanging indent: "  URL: " + the link, the next rows behind 7 blanks', () => {
  for (const width of [80, 100]) {
    const pieces = cut(GOOGLE, width - 7);
    const rows = pieces.map((p, i) => (i ? pad(7) : '  URL: ') + p);
    const scr = screen(width, ['', ...rows, '', 'next']);
    const expected = { url: GOOGLE, start: { x: 7, y: 1 }, end: { x: 7 + lastOf(pieces).length - 1, y: pieces.length } };
    checkRows(scr, [expected], `width ${width}`);
  }
});

test('5. in a box: the end is the last character of the link, not the border', () => {
  for (const width of [80, 100]) {
    const { scr, expected } = boxed(width);
    checkRows(scr, [expected], `width ${width}`);
    assert.ok(expected.end.x < width - 3, 'the end is inside the box');
  }
});

test('6a. a narrow dialog without borders on a wide screen: three rows or more are found', () => {
  const margin = pad(40);
  for (const url of [link(130), GOOGLE]) {
    const pieces = cut(url, 60);
    const scr = screen(200, ['', margin + 'Sign in', '', ...pieces.map((p) => margin + p), '', margin + 'Done']);
    const expected = { url, start: { x: 40, y: 3 }, end: { x: 40 + lastOf(pieces).length - 1, y: 2 + pieces.length } };
    assert.ok(pieces.length >= 3);
    checkRows(scr, [expected], `${pieces.length} rows`);
  }
});

test('6b. a narrow dialog with only two rows (one full, a shorter rest) is left alone', () => {
  const margin = pad(40);
  const pieces = cut(link(90), 60);
  assert.equal(pieces.length, 2);
  assert.ok(lastOf(pieces).length < 60);
  const scr = screen(200, ['', margin + 'Sign in', '', ...pieces.map((p) => margin + p), '', margin + 'Done']);
  checkRows(scr, []);
});

test('7. words after it on its last row: the last piece + " to sign in"', () => {
  // A width where the last piece is long enough to hold "&state=x1".
  const url = googleWith('x1');
  let width = 80;
  while (lastOf(cut(url, width - 2)).length < 12) width--;
  const pieces = cut(url, width - 2);
  assert.ok(lastOf(pieces).endsWith('&state=x1'));
  const rows = pieces.map((p, i) => ' ' + p + (i === pieces.length - 1 ? ' to sign in' : ''));
  const scr = screen(width, ['', ...rows, '', ' Paste the code:']);
  const expected = { url, start: { x: 1, y: 1 }, end: { x: lastOf(pieces).length, y: pieces.length } };
  checkRows(scr, [expected]);
  assert.ok(url.endsWith('&state=x1'));
});

test('8. in brackets: the url has no bracket and ends before the closing one', () => {
  const width = 80;
  const first = GOOGLE.slice(0, width - 3);
  const rest = cut(GOOGLE.slice(width - 3), width - 2);
  assert.ok(lastOf(rest).length >= 1 && lastOf(rest).length <= width - 2);
  const rows = [' (' + first, ...rest.map((p, i) => ' ' + p + (i === rest.length - 1 ? ')' : ''))];
  const scr = screen(width, ['Link', '', ...rows, '', 'Done']);
  const expected = { url: GOOGLE, start: { x: 2, y: 2 }, end: { x: lastOf(rest).length, y: 2 + rest.length } };
  checkRows(scr, [expected]);
});

test('9. a full stop right after the last piece is left out of the url and the end', () => {
  const { pieces, first } = antigravity(80);
  const rows = ['Link', '', ...pieces.map((p, i) => ' ' + p + (i === pieces.length - 1 ? '.' : '')), '', 'Done'];
  const scr = screen(80, rows);
  assert.ok(first > 0);
  const expected = { url: GOOGLE, start: { x: 1, y: 2 }, end: { x: lastOf(pieces).length, y: 1 + pieces.length } };
  checkRows(scr, [expected]);
});

/** A link that fills one row to the screen's edge (behind one space, or from column 0), then the rows that follow it. */
function edgeCases(follow: string[], variants: ('margin' | 'none')[] = ['margin', 'none']) {
  const width = 80;
  for (const v of variants) {
    const text = v === 'margin' ? ' ' + link(width - 1) : link(width);
    assert.equal(text.length, width);
    checkRows(screen(width, ['Open:', text, ...follow]), [], v);
  }
}

test('10a. not joined: a link that ends mid-row and a word in the next row', () => {
  checkRows(screen(80, ['Open:', ' See https://example.com/short/path=1&b=2', ' later', '', 'Done']), []);
});

test('10b. not joined: a link that ends at the screen’s edge and a sentence', () => {
  edgeCases(['and then continue', '', 'Done']);
});

test('10c. not joined: a link that ends at the screen’s edge and a numbered list', () => {
  edgeCases(['1. Open the page', '2. Sign in']);
});

test('10d. not joined: a link that ends at the screen’s edge and a row that starts with another link', () => {
  edgeCases(['https://example.org/next', '', 'Done']);
});

test('10e. not joined: a link that ends at the screen’s edge and a blank row', () => {
  edgeCases(['', 'Done']);
});

test('10f. not joined: a link that ends at the screen’s edge and a row behind another margin', () => {
  // 3 blanks where the link's row has 1.
  edgeCases(['   abc%3Ddef&ghi=jkl', '', 'Done'], ['margin']);
});

test('11. two links one after the other, with a blank row between and without: each whole on its own rows', () => {
  const other = googleWith('Zz9Yy8Xx7Ww6Vv5Uu4Tt3S', 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE');
  assert.notEqual(other, GOOGLE);
  for (const width of [80, 100]) {
    for (const gap of [true, false]) {
      const rows: string[] = ['Sign in with either link:', ''];
      const expected: BrokenLink[] = [];
      [GOOGLE, other].forEach((url, i) => {
        if (i && gap) rows.push('');
        const pieces = cut(url, width - 2);
        expected.push({ url, start: { x: 1, y: rows.length }, end: { x: lastOf(pieces).length, y: rows.length + pieces.length - 1 } });
        rows.push(...pieces.map((p) => ' ' + p));
      });
      rows.push('', ' Paste the code:');
      checkRows(screen(width, rows), expected, `width ${width}, ${gap ? 'a blank row between' : 'no blank row'}`);
    }
  }
});

test('12. a link the terminal wrapped itself is left to the web links addon', () => {
  for (const width of [80, 100]) {
    const pieces = cut(GOOGLE, width);
    const rows: RowSpec[] = ['Open this link:', ...pieces.map((p, i) => (i ? { text: p, wrapped: true } : p)), '', 'Done'];
    checkRows(screen(width, rows), [], `width ${width}`);
  }
});

test('13. a wide character before it: the start is the column, not the index', () => {
  const width = 80;
  const first = '日 ' + GOOGLE.slice(0, width - 3);
  // 日 takes two columns: the blank is column 2 and the link starts at column 3.
  const cols = [0, 2, ...Array.from({ length: width - 3 }, (_, i) => 3 + i)];
  assert.equal(cols.length, first.length);
  const rest = cut(GOOGLE.slice(width - 3), width);
  const scr = screen(width, ['Link', { text: first, cols }, ...rest, '', 'Done']);
  const expected = { url: GOOGLE, start: { x: 3, y: 1 }, end: { x: lastOf(rest).length - 1, y: 1 + rest.length } };
  checkRows(scr, [expected]);
  assert.notEqual(expected.start.x, first.indexOf('https'));
});

test('14. rows outside the screen give nothing', () => {
  const { scr } = antigravity(80);
  assert.deepEqual(brokenLinks(scr, -1), []);
  assert.deepEqual(brokenLinks(scr, 1000), []);
});

test('15a. selectedLink: the rows of the Antigravity screen as selected give the url', () => {
  const { scr, pieces, first } = antigravity(80);
  assert.equal(selectedLink(scr, pieces.join('\n '), first), GOOGLE);
});

test('15b. selectedLink: rows joined by \\r\\n and a blank', () => {
  const { scr, pieces, first } = antigravity(80);
  assert.equal(selectedLink(scr, pieces.join('\r\n '), first), GOOGLE);
});

test('15c. selectedLink: a selection that starts in the blank row above the link', () => {
  const { scr, pieces, first } = antigravity(80);
  assert.equal(selectedLink(scr, '\n ' + pieces.join('\n '), first - 1), GOOGLE);
});

test('15d. selectedLink: in a box, with the borders between the rows', () => {
  const { scr, pieces } = boxed(80);
  assert.equal(selectedLink(scr, pieces.join(' │\n│ '), 1), GOOGLE);
});

test('15e. selectedLink: only a part of the link, one row, or other text of two rows is none', () => {
  const { scr, pieces, first } = antigravity(80);
  assert.ok(pieces.length > 3);
  assert.equal(selectedLink(scr, pieces.slice(0, 3).join('\n '), first), null, 'a part of it');
  assert.equal(selectedLink(scr, pieces[0], first), null, 'one row');
  assert.equal(selectedLink(scr, 'Your browser should open\n automatically. If not:', first - 2), null, 'other text of two rows');
});

console.log(`\n${passed} of ${total} passed`);
