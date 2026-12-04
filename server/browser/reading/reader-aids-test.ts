// Script tests for reader view's reading aids: Easy to read (words spread at least three times as far as letters, a column
// of at most 30 em, text at least 18 px, italics upright), the band ruler in a real headless Chromium when there is one
// (it follows a pointer move, ↓ and ↑, and the end of a selection, and goes when switched off), and Explain hard words
// with a stand-in model (terms kept only when the article has them, each first occurrence once, an explanation that opens
// on a click and on Enter and closes with Esc, nothing asked twice for the same words).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/reader-aids-test.ts
//   DATA_DIR=/tmp/hydor-test-aids node dist/dev/reader-aids-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../../db.ts';
import { setBrowsingPrefs, browsingPrefs } from '../browsing.ts';
import { readerCss, ReaderViews } from '../reader-view.ts';
import { PageTranslations } from '../translate.ts';
import { rulerScript } from './aids.ts';
import { ReadingJobs, type ModelQuestion } from './job.ts';
import { withPage } from './page-for-tests.ts';
import { ReadingModes, type ReadingModeTab } from './routes.ts';
import { HardWords, MAX_TERMS, placedTerms } from './terms.ts';
import { passagesOfBlocks } from './passages.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (what: string, fn: () => boolean | Promise<boolean>, ms = 8000) => {
  const t0 = Date.now();
  while (!(await fn())) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await wait(15);
  }
};

const dir = process.env.DATA_DIR!;
fs.mkdirSync(dir, { recursive: true });
const db = openDb(path.join(dir, `aids-${process.pid}.db`), { cacheMb: 8 });

const FILL = Array.from({ length: 24 }, (_, i) => `<p>Paragraph ${i + 1}: the harbour waits for the water, and the boats wait with it, while the people of the town talk about the weather and the price of fish.</p>`).join('\n');
const ARTICLE = `<!doctype html><html lang="en"><head><title>Tides</title></head><body><article>
<h1>Tides</h1>
<p>A <em>neap tide</em> happens when the Moon and the Sun pull at right angles; the amphidromic point hardly moves at all.</p>
<p>The neap tide is weak. The tidal bore is not.</p>
${FILL}
</article></body></html>`;

const asked: ModelQuestion[] = [];
const TERMS = JSON.stringify({
  terms: [
    { term: 'amphidromic point', explanation: 'A place in the sea where the tide hardly rises or falls.' },
    { term: 'neap tide', explanation: 'The weakest tide, twice a month.' },
    { term: 'tidal wave', explanation: 'Not in the article.' },
    { term: 'tidal bore', explanation: 'A wave that runs up a river as the tide comes in, which is a very long explanation that goes on and on past twenty words for sure.' },
    { term: 'Neap tide', explanation: 'The same term again.' },
  ],
});

async function main() {
  const css = readerCss({ size: 15, font: 'sans', easy: true }, 'dark');
  const last = (re: RegExp) => [...css.matchAll(re)].map((m) => m[1]);

  await check('Easy to read: word spacing at least three times letter spacing, a column of at most 30 em, 18 px or more', () => {
    const letters = Number(last(/\.scroll \{[^}]*letter-spacing: ([\d.]+)em/g).at(-1));
    const words = Number(last(/\.scroll \{[^}]*word-spacing: ([\d.]+)em/g).at(-1));
    assert.ok(letters > 0 && words >= 3 * letters, `${letters} ${words}`);
    const measure = Number(last(/\.page \{[^}]*max-width: ([\d.]+)em/g).at(-1));
    assert.ok(measure <= 30, String(measure));
    assert.ok(css.includes('font-size: 18px') && css.includes('line-height: 1.8'));
    assert.match(css, /\.body em, \.body i[^{]*\{ font-style: normal; font-weight: 700; \}/);
    assert.match(css, /\.body p[^{]*\{ margin: 0 0 1\.4em; text-align: start; \}/);
    const plain = readerCss({ size: 15, font: 'sans', easy: false }, 'dark');
    assert.ok(plain.includes('font-size: 15px') && !/word-spacing: 0\.2em/.test(plain) && plain.includes('max-width: 34em'));
  });

  await check('settings: Easy to read and the ruler are kept with reader view’s, checked, and off at first', () => {
    assert.deepEqual([browsingPrefs(db).reader.easy, browsingPrefs(db).reader.ruler], [false, 'off']);
    setBrowsingPrefs(db, { reader: { easy: true, ruler: 'band' } });
    assert.deepEqual([browsingPrefs(db).reader.easy, browsingPrefs(db).reader.ruler, browsingPrefs(db).reader.size], [true, 'band', 19]);
    assert.throws(() => setBrowsingPrefs(db, { reader: { ruler: 'underline' } }), /band/);
    assert.throws(() => setBrowsingPrefs(db, { reader: { easy: 'yes' } }), /true or false/);
    setBrowsingPrefs(db, { reader: { easy: false, ruler: 'off' } });
  });

  await check('terms: only those the article has, whole words, the first occurrence, once, with a short explanation', () => {
    const ps = passagesOfBlocks([{ text: 'The neaptide is no word. A neap tide is.' }, { text: 'The neap tide again, and the bore.' }]);
    const placed = placedTerms(JSON.parse(TERMS).terms, ps);
    assert.deepEqual(placed.map((t) => [t.text, t.passage.id]), [['neap tide', 'p1']]);
    const many = Array.from({ length: 40 }, (_, i) => ({ term: `word${i}`, explanation: 'x' }));
    assert.equal(placedTerms(many, passagesOfBlocks([{ text: many.map((m) => m.term).join(' ') }])).length, MAX_TERMS);
    assert.equal(placedTerms([{ term: 'neap', explanation: 'See https://evil.example/ now' }], ps)[0].explanation, 'See now');
  });

  await withPage('aids', { '/a': ARTICLE }, async (tab) => {
    const t = tab as unknown as ReadingModeTab;
    const readers = new ReaderViews(db, () => [tab], []);
    const jobs = new ReadingJobs(db, { ask: async (q) => (asked.push(q), TERMS), model: () => 'Test model', parallel: () => 1 });
    const words = new HardWords(jobs, { waitMs: 10 });
    const translations = new PageTranslations(db, () => [tab], { ask: async (q) => q.prompt, model: () => 'Test model', pollMs: 50 });
    const modes = new ReadingModes(translations, readers, words);
    const root = <T = any>(js: string) => tab.evaluate<T>(`(function(root){ return ${js} })(globalThis.__hydorReader.root)`);
    const band = () => root<{ y: number; line: number } | null>(`root.querySelector('.ruler') ? { y: Number(root.querySelector('.ruler').dataset.y), line: Number(root.querySelector('.ruler').dataset.line) } : null`);
    const key = async (k: string, code: number) => {
      await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
      await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
      await wait(40);
    };
    const original = await tab.evaluate<string>('document.body.innerHTML');

    await check('ruler: shown with reader view when it is on, a band that dims the rest of the column', async () => {
      setBrowsingPrefs(db, { reader: { ruler: 'band' } });
      await readers.show(t, 'dark');
      const b = await band();
      assert.ok(b && b.line > 20, JSON.stringify(b));
      assert.equal(await root('root.querySelectorAll(".ruler .dim").length'), 2);
      assert.equal(await root('getComputedStyle(root.querySelector(".ruler")).pointerEvents'), 'none');
    });

    await check('ruler: it follows the pointer', async () => {
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 500, y: 400 });
      await wait(60);
      assert.equal((await band())!.y, 400);
    });

    await check('ruler: ↓ moves it a line down, ↑ back, and the text does not scroll', async () => {
      const b = (await band())!;
      await key('ArrowDown', 40);
      assert.ok(Math.abs((await band())!.y - (b.y + b.line)) <= 1, JSON.stringify([b, await band()]));
      await key('ArrowUp', 38);
      assert.ok(Math.abs((await band())!.y - b.y) <= 1);
      assert.equal(await root('root.querySelector(".scroll").scrollTop'), 0);
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 500, y: 690 });
      await key('ArrowDown', 40);
      assert.ok((await root<number>('root.querySelector(".scroll").scrollTop')) > 0, 'at the foot, the text moves under it');
      await root('root.querySelector(".scroll").scrollTo(0, 0)');
    });

    await check('ruler: it follows the end of a selection', async () => {
      const want = await root<number>(`(function () {
        var p = root.querySelectorAll('.body p')[3], t = p.firstChild;
        var s = root.getSelection ? root.getSelection() : document.getSelection();
        s.setBaseAndExtent(t, 0, t, t.length);
        var r = document.createRange(); r.setStart(t, t.length); r.collapse(true);
        var rect = r.getClientRects()[0];
        return rect.top + rect.height / 2;
      })()`);
      await wait(100);
      assert.ok(Math.abs((await band())!.y - want) <= 2, JSON.stringify([want, await band()]));
    });

    await check('ruler: gone when switched off, and its listeners with it', async () => {
      setBrowsingPrefs(db, { reader: { ruler: 'off' } });
      await readers.restyle();
      assert.equal(await band(), null);
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 300 });
      assert.equal(await band(), null);
      assert.equal(await tab.evaluate('globalThis.__hydorRuler === undefined'), true);
      assert.equal(await tab.evaluate(rulerScript(false)), false);
    });

    await check('hard words: marked once each where first found, and counted on the tab', async () => {
      await words.on(t);
      assert.deepEqual(tab.terms, { count: 2 });
      assert.deepEqual(await root('Array.from(root.querySelectorAll("mark[data-hydor-mark=term]")).map(function (m) { return m.textContent; })'), ['neap tide', 'amphidromic point']);
      assert.equal(asked.length, 1);
      assert.ok(asked[0].system.includes('20 words') && asked[0].prompt.includes('[p1]'));
      assert.equal(tab.reading?.state, 'done');
    });

    const box = () => root<string | null>('root.querySelector(".explain") ? root.querySelector(".explain").textContent : null');
    const middle = (i: number) => root<{ x: number; y: number }>(`(function () { var r = root.querySelectorAll('mark[data-hydor-mark=term]')[${i}].getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await check('hard words: a click opens the explanation under the word, Esc closes it', async () => {
      const p = await middle(1);
      for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
      await wait(60);
      assert.equal(await box(), 'A place in the sea where the tide hardly rises or falls.');
      assert.equal(await root('root.querySelectorAll("mark[data-hydor-mark=term]")[1].getAttribute("aria-expanded")'), 'true');
      const under = await root<boolean>('root.querySelector(".explain").getBoundingClientRect().top >= root.querySelectorAll("mark[data-hydor-mark=term]")[1].getClientRects()[0].bottom');
      assert.ok(under);
      await key('Escape', 27);
      assert.equal(await box(), null);
    });

    await check('hard words: Enter on a term opens it, Esc closes it and the term has the keyboard again', async () => {
      await root('root.querySelectorAll("mark[data-hydor-mark=term]")[0].focus()');
      await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await wait(60);
      assert.equal(await box(), 'The weakest tide, twice a month.');
      await key('Escape', 27);
      assert.equal(await box(), null);
      assert.equal(await root('root.activeElement && root.activeElement.textContent'), 'neap tide');
    });

    await check('hard words: off takes the marks and the box away; on again over the same words asks nothing', async () => {
      await words.off(t);
      assert.equal(tab.terms, undefined);
      assert.equal(await root('root.querySelectorAll("mark").length'), 0);
      await words.on(t);
      assert.equal(asked.length, 1);
      assert.deepEqual(tab.terms, { count: 2 });
    });

    await check('hard words with Simpler words: explained again over the words read, and gone with reader view', async () => {
      await modes.simplify(t, 'plain');
      await until('rewritten and marked again', () => tab.translation?.state === 'translated' && tab.reading?.state === 'done' && (tab.terms?.count ?? 0) === 2);
      await modes.original(t);
      await until('marked again', () => (tab.terms?.count ?? 0) === 2 && tab.reading?.state === 'done');
      await modes.readerView(t, false, () => readers.hide(t));
      assert.deepEqual([tab.terms, tab.reading?.state === 'working', tab.readerOn], [undefined, false, false]);
      assert.equal(await tab.evaluate('document.body.innerHTML'), original);
    });

    await check('hard words: refused outside reader view and in a private tab', () => {
      assert.throws(() => words.on(t), (e: any) => e.status === 409);
      assert.throws(() => words.on({ ...t, incognito: true, readerOn: true } as ReadingModeTab), (e: any) => e.status === 409);
    });

    translations.close();
    jobs.close();
    readers.stop();
  });

  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
