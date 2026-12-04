// Script tests for asking across several tabs, without a browser: which tabs are copied, in what order, how much of each (cut at
// a paragraph, with a note), the ceiling for all of them, who is left out and why, and how many are read at once.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/snapshots-test.ts
//   DATA_DIR=/tmp/hydor-test-snapshots node dist/dev/snapshots-test.js
import assert from 'node:assert/strict';
import { ASK_MAX_TABS, ASK_PARALLEL, ASK_PER_TAB, ASK_TOTAL, CUT_NOTE, cutText, gatherPages, type AskSource } from './snapshots.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const src = (id: string, text: string | Error, o: Partial<AskSource> = {}): AskSource => ({
  id,
  title: `Page ${id}`,
  url: `https://site.example/${id}`,
  incognito: false,
  closed: false,
  read: async () => {
    if (text instanceof Error) throw text;
    return text;
  },
  ...o,
});
const paras = (n: number, size = 100) => Array.from({ length: n }, (_, i) => `${String(i).padStart(3, '0')} ${'w'.repeat(size - 4)}`).join('\n\n');

test('a short text is whole; a long one is cut at the end of a paragraph', () => {
  assert.deepEqual(cutText('abc', 10), { text: 'abc', cut: false });
  const c = cutText(paras(10), 450);
  assert.equal(c.cut, true);
  assert.ok(c.text.length <= 450);
  assert.ok(c.text.endsWith('w'), 'ends at a paragraph, not in the middle of one');
  assert.equal(c.text.split('\n\n').length, 4);
  // No paragraph break in the first half: a word end, then the limit itself.
  assert.equal(cutText('a'.repeat(100), 40).text.length, 40);
  assert.equal(cutText(`${'a '.repeat(30)}`, 41).text, 'a '.repeat(20).trim());
});

test('the pages come in the order the tabs were given, each with its title, address and size', async () => {
  const { pages, skipped } = await gatherPages([src('b', 'second page'), src('a', 'first page')]);
  assert.deepEqual(pages.map((p) => p.id), ['b', 'a']);
  assert.deepEqual(pages[0], { id: 'b', title: 'Page b', url: 'https://site.example/b', text: 'second page', chars: 11, cut: false });
  assert.deepEqual(skipped, []);
});

test('a page over its share is cut and says so in its last line', async () => {
  const { pages } = await gatherPages([src('a', paras(1000))]);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].cut, true);
  assert.ok(pages[0].chars <= ASK_PER_TAB);
  assert.ok(pages[0].text.endsWith(CUT_NOTE));
  assert.ok(!pages[0].text.slice(0, -CUT_NOTE.length).includes('left out'));
});

test('together the pages never pass the ceiling: the last ones get what is left, then none', async () => {
  const big = paras(600); // about 60,000 characters
  const { pages, skipped } = await gatherPages(Array.from({ length: 8 }, (_, i) => src(`t${i}`, big)));
  const sum = pages.reduce((n, p) => n + p.chars, 0);
  assert.ok(sum <= ASK_TOTAL, `${sum} characters`);
  assert.ok(pages.slice(0, 3).every((p) => p.chars <= ASK_PER_TAB));
  assert.ok(pages.every((p) => p.cut), 'each was cut');
  assert.ok(skipped.every((s) => s.why === 'too much text'));
  assert.equal(pages.length + skipped.length, 8, 'every tab is a page or named');
  assert.deepEqual(pages.map((p) => p.id), pages.map((_, i) => `t${i}`), 'the first tabs keep their pages');
});

test('private, closed, non-web and empty tabs are left out and named; the rest are copied', async () => {
  const { pages, skipped } = await gatherPages([
    src('ok', 'text'),
    src('priv', 'secret', { incognito: true }),
    src('gone', 'x', { closed: true }),
    src('own', 'x', { url: 'hydor://newtab' }),
    src('blank', '   \n '),
    src('broken', new Error('the page closed')),
    src('ok2', 'more'),
  ]);
  assert.deepEqual(pages.map((p) => p.id), ['ok', 'ok2']);
  assert.deepEqual(Object.fromEntries(skipped.map((s) => [s.id, s.why])), { priv: 'private', gone: 'closed', own: 'no page', blank: 'empty', broken: 'unreadable' });
});

test('a private tab’s page is never read', async () => {
  let read = false;
  const { pages, skipped } = await gatherPages([src('p', 'secret', { incognito: true, read: async () => ((read = true), 'secret') })]);
  assert.equal(read, false);
  assert.deepEqual(pages, []);
  assert.deepEqual(skipped, [{ id: 'p', why: 'private' }]);
});

test('at most eight tabs; a tab given twice is copied once', async () => {
  const many = Array.from({ length: 10 }, (_, i) => src(`t${i}`, `page ${i}`));
  const { pages, skipped } = await gatherPages([...many, src('t0', 'again')]);
  assert.equal(pages.length, ASK_MAX_TABS);
  assert.deepEqual(skipped.map((s) => [s.id, s.why]), [['t8', 'too many'], ['t9', 'too many'], ['t0', 'twice']]);
});

test('no more than four pages are read at once', async () => {
  let now = 0;
  let most = 0;
  const slow = (id: string) =>
    src(id, id, {
      read: async () => {
        most = Math.max(most, ++now);
        await new Promise((r) => setTimeout(r, 15));
        now--;
        return id;
      },
    });
  const { pages } = await gatherPages(Array.from({ length: 8 }, (_, i) => slow(`t${i}`)));
  assert.equal(pages.length, 8);
  assert.equal(most, ASK_PARALLEL);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
  }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
