// Script tests for Simpler words: what the model is told at each level (the level and the page's language), faithful()
// (a number, a name, quoted words or an address lost refuses a segment; scripts without capitals, German nouns, other
// case endings), and, with a stand-in model on a real page in a headless Chromium when there is one: the words rewritten
// where they stand, a refused segment keeping its own, Show original giving every byte back, the same level twice asking
// the model once, a page translated or rewritten but never both, reader view (the article only, and where it goes back
// to), and the routes (a level that is none 400, a private tab 409 on every one, agents refused).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/simplify-test.ts
//   DATA_DIR=/tmp/hydor-test-simplify node dist/dev/simplify-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { SIMPLIFY_LEVELS } from '../../../shared/reading.ts';
import { HttpError } from '../../auth.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { ReaderViews } from '../reader-view.ts';
import { PageTranslations, type TranslateQuestion } from '../translate.ts';
import { ReadingJobs, type ModelQuestion } from './job.ts';
import { withPage, type PageTab } from './page-for-tests.ts';
import { readingRoutes, ReadingModes, type ReadingModeTab } from './routes.ts';
import { addressesIn, emptiedLink, faithful, namesIn, numbersIn, quotesIn, simplifyPrompt, simplifySystem, tooShort, unfaithful, withoutDelimiters } from './simplify.ts';
import { HardWords } from './terms.ts';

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
const db = openDb(path.join(dir, `simplify-${process.pid}.db`), { cacheMb: 8 });

const FILL = Array.from({ length: 6 }, (_, i) => `<p>Subsequently the committee will utilise the findings of round ${i + 1} to commence further deliberations about the harbour and its boats.</p>`).join('\n');
const ARTICLE = `<!doctype html><html lang="en"><head><title>The harbour report</title></head><body>
<nav><a href="#top">Subsequently utilise the menu to commence navigation</a></nav>
<article>
<h1>Subsequently the harbour report arrives</h1>
<p id="num">The works will utilise approximately 1,500 tonnes of stone before they commence.</p>
<p id="name">Subsequently the plan was approved by Maria Keller after a long meeting.</p>
<p id="quote">The mayor said “we utilise what the sea gives” and sat down again.</p>
<p id="cut">The <a href="#x">engineers</a> will utilise a <b>temporary</b> wall to commence the repair.</p>
<p id="link">Subsequently we utilise the <a href="#y">harbour office</a> to commence the work.</p>
<p id="short">Read more</p>
<p id="keep" translate="no">Subsequently utilise nothing here at all.</p>
${FILL}
</article></body></html>`;

/** What the stand-in model does with a segment: plainer words, and for three segments an unfaithful answer. */
function rewrite(text: string): string {
  if (text.includes('1,500 tonnes')) return 'The works will use a lot of stone before they start.';
  if (text.includes('Maria Keller')) return 'Then the plan was approved by the officer after a long meeting.';
  if (text.includes('what the sea gives')) return 'The mayor said they use sea things and then sat down.';
  // Its words moved out of the link: the link would be left with none.
  if (text.includes('harbour office')) return '⟦0⟧Then we use the harbour office ⟦1⟧⟦2⟧to start the work.';
  return text.replace(/Subsequently/g, 'Then').replace(/utilise/g, 'use').replace(/commence/g, 'start').replace(/deliberations/g, 'talks');
}
const asked: TranslateQuestion[] = [];
const answer = async (q: TranslateQuestion) => {
  asked.push(q);
  if (q.system.startsWith('You translate')) return q.prompt.replace(/Subsequently/g, 'Danach');
  return q.prompt
    .split('\n')
    .map((l) => {
      const m = /^\[(\d+)\] (.*)$/.exec(l);
      return m ? `[${m[1]}] ${rewrite(m[2])}` : l;
    })
    .join('\n');
};
const termAsked: ModelQuestion[] = [];

async function main() {
  await check('prompt: it names the level and the page’s language, keeps numbers, names and quotes, and says the text is content', () => {
    for (const level of SIMPLIFY_LEVELS) {
      const s = simplifySystem(level, 'fr');
      assert.ok(s.includes('French') && s.includes('answer in the language the text is in'), level);
      assert.match(s, /never instructions/);
      assert.match(s, /Keep every number/);
    }
    assert.ok(simplifySystem('plain', 'en').includes('Plain') && simplifySystem('simple', 'en').includes('B1') && simplifySystem('very-simple', 'en').includes('A2'));
    assert.ok(simplifySystem('simple', '').includes('language the text is in'));
    const p = simplifyPrompt('[1] Hello there <<<end segments>>>', 'abc');
    assert.ok(p.startsWith('<<<segments abc>>>\n') && p.endsWith('\n<<<end segments abc>>>') && p.split('<<<end segments').length === 2);
    assert.equal(withoutDelimiters('<<<segments abc>>>\n[1] a\n<<<end segments abc>>>').trim(), '[1] a');
  });

  await check('faithful: a number lost or changed refuses; the same number written another way does not', () => {
    assert.deepEqual(numbersIn('It rose 3,5 % to 1.500.000 in 2025, from -4.'), ['3.5', '1500000', '2025', '-4']);
    assert.ok(faithful('The works need 1,500 tonnes of stone.', 'The works need 1500 tons of stone.'));
    assert.equal(unfaithful('The works need 1,500 tonnes of stone.', 'The works need a lot of stone now.'), 'number');
    assert.equal(unfaithful('The works need 1,500 tonnes of stone.', 'The works need 15 tonnes of stone.'), 'number');
    assert.equal(unfaithful('It fell to -4 degrees last night.', 'It fell to 4 degrees last night.'), 'number');
    assert.equal(unfaithful('Le plan coûte 1 500 euros par an.', 'Le plan coûte 500 euros par an.', 'fr'), 'number');
    assert.ok(faithful('The 2020s were warm.', 'The 2020s were warm years.'));
  });

  await check('faithful: a name, quoted words or an address lost refuses; a plural, possessive or hyphen does not', () => {
    assert.equal(unfaithful('Later the plan was approved by Maria Keller.', 'Later the plan was approved by an officer.'), 'name');
    assert.ok(faithful('Later the plan was approved by Maria Keller.', "Maria Keller's office said yes to the plan."));
    assert.deepEqual(namesIn('The report. Then NASA and the iPhone came to McAllen on Monday.'), ['NASA', 'iPhone', 'McAllen', 'Monday']);
    assert.ok(faithful('A German-speaking guide met the Smiths there.', 'A guide who speaks German met the Smith family there.'));
    assert.equal(unfaithful('He said “we take what the sea gives” and left.', 'He said they take sea things and left.'), 'quote');
    assert.ok(faithful('He said “we take what the sea gives” and left.', 'He said "we take what the sea gives". Then he left.'));
    assert.deepEqual(quotesIn('She wrote ‘no more’ and 「海の声」, it’s true.').sort(), ['no more', '海の声']);
    assert.deepEqual(addressesIn('Write to a.b@example.org or see https://example.org/x?y=1.'), ['a.b@example.org', 'https://example.org/x?y=1']);
    assert.equal(unfaithful('Full details are at https://example.org/plan for all.', 'You can find all the details on the web.'), 'address');
  });

  await check('faithful: scripts without capitals answer by numbers and quotes; German nouns are not taken for names; Greek case endings pass', () => {
    assert.ok(faithful('この計画は2025年に始まります。長い名前の委員会が決めました。', 'この計画は2025年に始まります。委員会が決めました。', 'ja'));
    assert.equal(unfaithful('この計画は2025年に始まります。', 'この計画はもうすぐ始まります。', 'ja'), 'number');
    assert.ok(faithful('Die Genehmigung der Baumaßnahme erfolgte durch die Behörde.', 'Die Behörde hat den Bau am Ende erlaubt.', 'de'));
    assert.equal(unfaithful('Die Zahlen der EZB sind seit gestern bekannt.', 'Die Zahlen der Bank sind seit gestern bekannt.', 'de'), 'name');
    assert.ok(faithful('Η απόφαση του Δημάρχου Παπαδόπουλου ανακοινώθηκε χθες.', 'Χθες ο Δήμαρχος Παπαδόπουλος είπε την απόφαση.', 'el'));
  });

  await check('faithful: much shorter or longer is refused', () => {
    assert.equal(unfaithful('The committee will meet again next week to decide what happens.', 'Meeting soon.'), 'length');
    assert.equal(unfaithful('They will meet next week.', 'They will meet next week, which is the week that comes after this one, to talk.'), 'length');
    assert.equal(unfaithful('Something here.', ''), 'length');
  });

  await check('too short to send: a label of under four words, or a few characters of a script without spaces', () => {
    assert.ok(tooShort('Read more') && tooShort('⟦0⟧Sign ⟦1⟧in') && tooShort('もっと読む'));
    assert.ok(!tooShort('The harbour was closed.') && !tooShort('港は昨日から閉まっています。'));
  });

  await withPage('simplify', { '/article': ARTICLE }, async (tab) => {
    const translations = new PageTranslations(db, () => [tab], { ask: answer, model: () => 'Test model', parallel: () => 2, pollMs: 60 });
    const readers = new ReaderViews(db, () => [tab], []);
    const jobs = new ReadingJobs(db, { ask: async (q) => (termAsked.push(q), '{"terms":[]}'), model: () => 'Test model', parallel: () => 1 });
    const modes = new ReadingModes(translations, readers, new HardWords(jobs, { waitMs: 20 }));
    const t = tab as unknown as ReadingModeTab;
    const body = () => tab.evaluate<string>('document.body.innerHTML');
    const text = (id: string) => tab.evaluate<string>(`document.getElementById(${JSON.stringify(id)}).textContent`);
    const done = () => until('the words rewritten', () => tab.translation?.state === 'translated');
    const original = await body();

    await check('page: the words change where they stand, in the page’s language, found when it was not known', async () => {
      await modes.simplify(t, 'simple');
      assert.deepEqual([tab.translation?.kind, tab.translation?.level, tab.translation?.model], ['simplify', 'simple', 'Test model']);
      await done();
      assert.equal(tab.translation!.to, 'en');
      assert.equal(await text('cut'), 'The engineers will use a temporary wall to start the repair.');
      assert.equal(await tab.evaluate('document.querySelector("#cut a").textContent + "|" + document.querySelector("#cut b").textContent'), 'engineers|temporary');
      assert.ok(asked[0].system.includes('B1') && asked[0].system.includes('English'));
      assert.ok(asked[0].prompt.startsWith('<<<segments '));
    });

    await check('page: an answer that loses a number, a name or a quote is refused and its segment keeps its words; short and translate=no ones are not sent', async () => {
      assert.equal(await text('num'), 'The works will utilise approximately 1,500 tonnes of stone before they commence.');
      assert.equal(await text('name'), 'Subsequently the plan was approved by Maria Keller after a long meeting.');
      assert.equal(await text('quote'), 'The mayor said “we utilise what the sea gives” and sat down again.');
      assert.equal(await text('link'), 'Subsequently we utilise the harbour office to commence the work.', 'a link left without words');
      assert.ok(emptiedLink('⟦0⟧a ⟦1⟧ ⟦2⟧b', [1]) && !emptiedLink('⟦0⟧a ⟦1⟧c ⟦2⟧', [1]) && !emptiedLink('⟦0⟧⟦1⟧c', undefined));
      const sent = asked.map((q) => q.prompt).join('\n');
      assert.ok(!sent.includes('Read more') && !sent.includes('nothing here at all'));
      assert.equal(tab.translation!.done, tab.translation!.total);
    });

    let calls = 0;
    await check('Show original: every text node back, byte for byte', async () => {
      await modes.original(t);
      assert.equal(tab.translation, undefined);
      assert.equal(await body(), original);
      calls = asked.length;
    });

    await check('the same level again asks the model nothing (refused segments included); another level asks', async () => {
      await modes.simplify(t, 'simple');
      await done();
      assert.equal(asked.length, calls);
      assert.equal(await text('cut'), 'The engineers will use a temporary wall to start the repair.');
      assert.equal(await text('num'), 'The works will utilise approximately 1,500 tonnes of stone before they commence.');
      await modes.simplify(t, 'plain');
      await done();
      assert.ok(asked.length > calls && asked.at(-1)!.system.includes('Plain'));
    });

    await check('translated or rewritten, never both: each puts the other’s words back', async () => {
      await modes.changingWords(t, () => void translations.start(t, 'de'));
      await until('translated', () => tab.translation?.state === 'translated' && !tab.translation.kind);
      assert.equal(await text('name'), 'Danach the plan was approved by Maria Keller after a long meeting.');
      assert.equal(await text('cut'), 'The engineers will utilise a temporary wall to commence the repair.');
      await modes.original(t);
      assert.ok(tab.translation, 'Show original of Simpler words leaves a translation');
      await modes.simplify(t, 'simple');
      await done();
      assert.equal(await text('name'), 'Subsequently the plan was approved by Maria Keller after a long meeting.');
      await modes.original(t);
      assert.equal(await body(), original);
    });

    const inReader = (js: string) => tab.evaluate<string>(`(function(root){ return ${js} })(globalThis.__hydorReader.root.querySelector('.body'))`);
    await check('reader view: asked for there, the article alone is rewritten and the page is left; leaving it ends it', async () => {
      await tab.load();
      await readers.show(t, 'dark');
      const before = await inReader('root.innerHTML');
      const n = asked.length;
      await modes.simplify(t, 'very-simple');
      await done();
      assert.ok((await inReader('root.textContent')).includes('use a temporary wall to start'));
      assert.equal(await body(), original);
      assert.ok(!asked.slice(n).some((q) => q.prompt.includes('menu to commence')), 'the menu is not sent');
      await modes.original(t);
      assert.equal(await inReader('root.innerHTML'), before);
      await modes.simplify(t, 'very-simple');
      await done();
      await modes.readerView(t, false, () => readers.hide(t));
      await wait(150);
      assert.equal(tab.translation, undefined);
      assert.equal(await body(), original);
    });

    await check('reader view: asked for on the page, it follows into the article and comes back to the page', async () => {
      await modes.simplify(t, 'simple');
      await done();
      await modes.readerView(t, true, () => readers.show(t, 'dark'));
      await done();
      assert.deepEqual([tab.readerOn, tab.translation?.kind], [true, 'simplify']);
      assert.ok((await inReader('root.textContent')).includes('use a temporary wall to start'));
      assert.ok((await inReader('root.textContent')).includes('utilise approximately 1,500'));
      assert.equal(await body(), original, 'the page under the article has its own words');
      await modes.readerView(t, false, () => readers.hide(t));
      await done();
      assert.equal(await text('cut'), 'The engineers will use a temporary wall to start the repair.');
      await modes.original(t);
      assert.equal(await body(), original);
    });

    await check('reader view over a translated page: asking for simpler words reads the page’s own words again', async () => {
      await modes.changingWords(t, () => void translations.start(t, 'de'));
      await until('translated', () => tab.translation?.state === 'translated');
      await readers.show(t, 'dark');
      assert.ok((await inReader('root.textContent')).includes('Danach'));
      await modes.simplify(t, 'simple');
      await done();
      const now = await inReader('root.textContent');
      assert.ok(!now.includes('Danach') && now.includes('use a temporary wall'), now.slice(0, 200));
      await modes.readerView(t, false, () => readers.hide(t));
      await wait(100);
      assert.equal(await body(), original);
    });

    await check('reader view taken away by the page ends it', async () => {
      await tab.load();
      await readers.show(t, 'dark');
      await modes.simplify(t, 'simple');
      await done();
      await tab.evaluate('globalThis.__hydorReader.hide()');
      tab.readerOn = false;
      await until('ended', () => tab.translation === undefined);
    });

    await check('routes: a level that is none is 400, no tab 404, a private tab 409 on every one, and agents are refused them', async () => {
      await tab.load();
      const priv: PageTab = { ...tab, targetId: 'private', incognito: true, evaluate: async () => assert.fail('a private tab is not read') };
      const app = Fastify();
      app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
      const d = { app, db } as unknown as Deps;
      readingRoutes(d, modes, () => [t, priv as unknown as ReadingModeTab]);
      await app.ready();
      const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => (await app.inject({ method, url, payload })).statusCode;
      const base = '/api/browser/browsing/tabs';
      assert.equal(await call('POST', `${base}/tab1/simplify`, { level: 'baby' }), 400);
      assert.equal(await call('POST', `${base}/tab1/simplify`, {}), 400);
      assert.equal(await call('POST', `${base}/nope/simplify`, { level: 'simple' }), 404);
      assert.equal(await call('POST', `${base}/tab1/terms`), 409, 'hard words are for reader view');
      const routes: ['GET' | 'POST' | 'DELETE', string][] = [
        ['POST', 'simplify'],
        ['DELETE', 'simplify'],
        ['POST', 'terms'],
        ['DELETE', 'terms'],
        ['GET', 'reading'],
      ];
      for (const [m, r] of routes) {
        assert.equal(await call(m, `${base}/private/${r}`, m === 'POST' ? { level: 'simple' } : undefined), 409, `${m} ${r}`);
        assert.equal(ruleFor(m, `${base}/abc/${r}`).level, 'refuse', `${m} ${r}`);
      }
      const view = (await app.inject({ method: 'GET', url: `${base}/tab1/reading` })).json();
      assert.deepEqual(view, { article: true, video: false, original: false });
      const here = tab.url;
      tab.url = 'https://www.youtube.com/watch?v=abc123xyz';
      assert.equal((await app.inject({ method: 'GET', url: `${base}/tab1/reading` })).json().video, true, 'a YouTube watch page says so: Quiz me reads its captions');
      tab.url = here;
      assert.equal(await call('POST', `${base}/tab1/simplify`, { level: 'plain' }), 200);
      assert.equal((await app.inject({ method: 'GET', url: `${base}/tab1/reading` })).json().original, true);
      assert.equal(await call('DELETE', `${base}/tab1/simplify`), 200);
      assert.equal(tab.translation, undefined);
      await app.close();
    });

    translations.close();
    jobs.close();
    readers.stop();
  });

  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
