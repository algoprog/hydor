// Script tests for the marks of the reading features, in a real Chromium when there is one: marks of each kind placed in
// a page and in the reader view's article (its closed shadow root), a hard word as a whole word only, reader-script.ts
// reading the page without any of them, taking them away so the page is as it was, and the translation's code
// (translate-page.ts) with marks in its words: nothing read as new, segments kept in their own words, the reader view's
// article alone, and every byte back with Show original.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/marks-test.ts
//   DATA_DIR=/tmp/hydor-test-marks node dist/dev/marks-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Cdp } from '../cdp.ts';
import { findChromes, launchChrome } from '../chrome.ts';
import { applyScript, clearScript, removeScript } from '../highlights-page.ts';
import { readerCss, showScript } from '../reader-view.ts';
import { readerScript } from '../reader-script.ts';
import { keepScript, progressScript, putScript, restoreScript, startScript, takeScript } from '../translate-page.ts';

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

const FILL = Array.from({ length: 6 }, (_, i) => `<p>Paragraph ${i + 1} of the article goes on about the tides, the harbour and the boats that wait for water, at some length, so that there is an article to read here.</p>`).join('\n');
const PAGE = `<!doctype html><html lang="en"><head><title>Tides</title></head><body>
<nav><a href="#a">Home</a></nav>
<article>
<h1>Tides and boats</h1>
<p id="p1">The ebb carries boats out. A <a href="#x">neap tide</a> is weak, and the webbed anchor holds.</p>
<p id="p2">Harbour masters say the ebb is strongest at spring tide.</p>
${FILL}
</article></body></html>`;

const anchor = (text: string, prefix = '', suffix = '') => ({ text, prefix, suffix });

async function main() {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) {
    console.log('skip the page code in a real Chromium: none found');
    return;
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-marks-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: Record<string, unknown> = {}) => cdp.send(m, p, sessionId);
    await send('Page.enable');
    const run = async <T = any>(expression: string): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value as T;
    };
    const open = async () => {
      await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(PAGE)}` });
      for (let i = 0; i < 100; i++) {
        if (await run('document.readyState === "complete" && !!document.getElementById("p2")').catch(() => false)) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error('the page did not load');
    };
    const body = () => run<string>('document.body.innerHTML');
    // The reader view's article, as the app shows it.
    const showReader = async () => {
      const href = await run<string>('location.href');
      const art = await run<{ content: string; title: string }>(readerScript());
      const out = await run<string>(showScript({ href, css: readerCss({ size: 19, font: 'serif' }, 'dark'), html: art.content, title: art.title, site: '', byline: '', minutes: '', date: '', lang: 'en', dir: '' }));
      assert.equal(out, 'shown');
    };
    const reader = () => run<string>('globalThis.__hydorReader.root.querySelector(".body").innerHTML');
    const inReader = (js: string) => run(`(function(root){ return ${js} })(globalThis.__hydorReader.root)`);

    await open();
    const original = await body();

    await check('marks: each kind has its own look, a claim’s results differ in the line’s shape, a term is a button', async () => {
      const r = await run(
        applyScript([
          { id: 'c1', kind: 'claim-supported', ...anchor('The ebb carries boats out.') },
          { id: 'c2', kind: 'claim-disputed', ...anchor('Harbour masters say') },
          { id: 'c3', kind: 'claim-unclear', ...anchor('strongest at spring tide') },
          { id: 't1', kind: 'term', word: true, note: 'The weakest tide', ...anchor('neap') },
          { id: 'h1', ...anchor('webbed anchor') },
        ]),
      );
      assert.deepEqual(r, { ids: ['c1', 'c2', 'c3', 't1', 'h1'], missing: [], shown: false });
      const got = await run(`Array.from(document.querySelectorAll('[data-hydor-mark]')).map((m) => [m.dataset.hydorMark, m.className, m.style.textDecorationStyle, m.getAttribute('role'), m.dataset.hydorHl ?? null])`);
      assert.deepEqual(got, [
        ['claim-supported', 'hydor-mk', 'solid', null, null],
        ['term', 'hydor-mk', 'dotted', 'button', null],
        ['highlight', 'hydor-hl', '', null, 'h1'],
        ['claim-disputed', 'hydor-mk', 'wavy', null, null],
        ['claim-unclear', 'hydor-mk', 'dotted', null, null],
      ]);
    });

    await check('reader-script: what is read of the page has the words and none of the marks', async () => {
      const art = await run<{ content: string }>(readerScript());
      assert.ok(art.content.includes('The ebb carries boats out.') && art.content.includes('webbed anchor'));
      assert.ok(!/<mark|data-hydor/.test(art.content));
    });

    await check('marks: taken away by kind and by id, the page as it was byte for byte', async () => {
      assert.equal(await run(clearScript(['claim-supported', 'claim-disputed', 'claim-unclear', 'term'])), 4);
      assert.equal(await run('document.querySelectorAll("mark").length'), 1);
      assert.equal(await run(removeScript('h1')), 1);
      assert.equal(await body(), original);
      assert.equal(await run('document.getElementById("p1").childNodes.length'), 3);
    });

    await check('marks: a hard word is found as a whole word only', async () => {
      const r = await run(applyScript([{ id: 't2', kind: 'term', word: true, ...anchor('ebb') }, { id: 't3', kind: 'term', word: true, ...anchor('web') }]));
      assert.deepEqual([r.ids, r.missing], [['t2'], ['t3']]);
      assert.equal(await run('document.querySelector("[data-hydor-id=t2]").previousSibling.nodeValue'), 'The ');
      await run(removeScript('t2'));
      assert.equal(await body(), original);
    });

    await check('marks: in the reader view’s article the page is left alone, and they come away again', async () => {
      await showReader();
      const before = await reader();
      const r = await run(applyScript([{ id: 'c9', kind: 'claim-disputed', ...anchor('Harbour masters say') }, { id: 'h9', ...anchor('neap tide is weak') }], undefined, 'reader'));
      assert.deepEqual(r.ids, ['c9', 'h9']);
      assert.equal(await inReader('root.querySelectorAll("mark[data-hydor-mark]").length'), 3);
      assert.equal(await run('document.querySelectorAll("mark").length'), 0);
      assert.equal(await body(), original);
      await run(clearScript(['claim-disputed', 'highlight']));
      assert.equal(await reader(), before);
    });

    await check('translation: the reader view’s article alone is taken, kept segments stay, Show original gives it back', async () => {
      const before = await reader();
      assert.equal(await run(startScript('simple', 'reader')), true);
      const segs = await run<{ id: string; text: string }[]>(takeScript(100_000, 500));
      assert.ok(segs.length >= 8);
      assert.ok(segs.every((s) => !s.text.includes('Home') && s.text !== 'Tides'));
      const keep = segs.find((s) => s.text.includes('Harbour masters'))!;
      await run(keepScript([keep.id]));
      await run(putScript(segs.filter((s) => s !== keep).map((s) => ({ id: s.id, text: s.text.replace(/the/g, 'THE') }))));
      const p = await run<{ done: number; total: number }>(progressScript());
      assert.equal(p.done, p.total);
      assert.ok((await reader()).includes('THE') && (await reader()).includes('Harbour masters say the ebb'));
      assert.equal(await body(), original);
      // Hard words marked in the new words, and in a kept segment: nothing of it is new to the translation.
      const r = await run(applyScript([{ id: 'w1', kind: 'term', word: true, ...anchor('anchor') }, { id: 'w2', kind: 'term', word: true, ...anchor('spring') }, { id: 'w3', kind: 'term', word: true, ...anchor('Harbour') }], undefined, 'reader'));
      assert.deepEqual(r.ids, ['w1', 'w2', 'w3']);
      await new Promise((res) => setTimeout(res, 400));
      assert.deepEqual(await run(takeScript(100_000, 500)), []);
      await run(restoreScript());
      assert.equal(await reader(), before);
      await run('globalThis.__hydorReader.hide()');
      assert.equal(await body(), original);
    });

    await check('translation: marks put in and taken out of translated words leave them translated, and restore is byte for byte', async () => {
      await open();
      await run(startScript('de'));
      const segs = await run<{ id: string; text: string }[]>(takeScript(100_000, 500));
      await run(putScript(segs.map((s) => ({ id: s.id, text: s.text.replace(/tide/g, 'Gezeit') }))));
      const translated = await body();
      await run(applyScript([{ id: 'm1', kind: 'term', ...anchor('Gezeit is weak') }, { id: 'm2', ...anchor('strongest at spring') }]));
      await run(applyScript([{ id: 'm3', kind: 'claim-unclear', ...anchor('spring') }]));
      await new Promise((res) => setTimeout(res, 400));
      assert.deepEqual(await run(takeScript(100_000, 500)), []);
      await run(removeScript('m3'));
      await run(clearScript(['term', 'highlight']));
      assert.equal(await body(), translated);
      await new Promise((res) => setTimeout(res, 400));
      assert.deepEqual(await run(takeScript(100_000, 500)), []);
      await run(restoreScript());
      assert.equal(await body(), original);
    });

    await check('translation: Show original with marks still in gives every word back', async () => {
      await open();
      await run(startScript('de'));
      const segs = await run<{ id: string; text: string }[]>(takeScript(100_000, 500));
      await run(putScript(segs.map((s) => ({ id: s.id, text: s.text.replace(/tide/g, 'Gezeit') }))));
      await run(applyScript([{ id: 'n1', kind: 'term', ...anchor('Gezeit is weak') }, { id: 'n2', ...anchor('webbed anchor') }]));
      await run(applyScript([{ id: 'n3', kind: 'claim-unclear', ...anchor('webbed') }]));
      await run(restoreScript());
      assert.equal(await body(), original);
      assert.equal(await run('document.getElementById("p1").childNodes.length'), 3);
    });
  } finally {
    cdp.close();
    proc.kill('SIGKILL');
    await new Promise((r) => (proc.exitCode !== null || proc.signalCode ? r(null) : proc.once('exit', r)));
    // Chromium's other processes may still write there for a moment after it is gone.
    await new Promise((r) => setTimeout(r, 500));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      console.log(`left behind: ${userDataDir}`);
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
