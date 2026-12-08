// Script tests for new sessions' titles: the helper model's answer made a title (quotes, markdown and a "Title:" in
// front taken off, a refusal or a ramble not taken), which requests get one, and sessions started together with the
// same request sharing one question to the model, the person's rules for titles added to the prompt (the app's and a
// project's), which first messages are vague (a bare link, "hi", "continue", a pasted error with no words, fewer than
// four words) and the second title from the request and the agent's first reply. A stand-in answers in place of the helper model.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/titles-test.ts
//   DATA_DIR=/tmp/hydor-test-titles node dist/dev/titles-test.js
import assert from 'node:assert/strict';
import type { DB } from './db.ts';
import type { HelperAsk } from './helper.ts';
import { kvSet, openDb } from './db.ts';
import { cleanTitle, ownWords, RETITLE_SYSTEM, retitleFor, TITLE_SYSTEM, titleFor, titleRulesOf, titleSystem, vagueRequest, wantsTitle } from './titles.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const db = null as unknown as DB;

test('the answer as a title: its first line, without quotes, markdown or a "Title:", at most 80 characters', () => {
  assert.equal(cleanTitle('Fix the checkout tests'), 'Fix the checkout tests');
  assert.equal(cleanTitle('"Weekend trip to Lisbon."'), 'Weekend trip to Lisbon');
  assert.equal(cleanTitle('Title: How transformers work\nThe user asks how…'), 'How transformers work');
  assert.equal(cleanTitle('**Cover letter for Acme**'), 'Cover letter for Acme');
  assert.equal(cleanTitle('# Session title: Gift ideas for Anna'), 'Gift ideas for Anna');
  assert.equal(cleanTitle('“Ταξίδι στη Θεσσαλονίκη”'), 'Ταξίδι στη Θεσσαλονίκη');
  assert.equal(cleanTitle('「東京旅行の計画」'), '東京旅行の計画');
  assert.equal(cleanTitle('\n\n  Plan the  Q3   budget  \n'), 'Plan the Q3 budget');
  const long = cleanTitle('A '.repeat(60) + 'title');
  assert.ok(long && long.length <= 80 && long.endsWith('…'), 'a long one is cut at a word');
  assert.equal(cleanTitle(''), null);
  assert.equal(cleanTitle('   '), null);
  assert.equal(cleanTitle("I can't help with that request."), null, 'a refusal is not a title');
  assert.equal(cleanTitle('Sorry, I need more context.'), null);
  assert.equal(cleanTitle('x'.repeat(200)), null, 'a ramble is not a title');
});

test('which requests get a title: some words, not a word or two that are their own title already', () => {
  assert.equal(wantsTitle('hi'), false);
  assert.equal(wantsTitle('  ok  '), false);
  assert.equal(wantsTitle('Thessaloniki'), false);
  assert.equal(wantsTitle('how transformers work'), true);
  assert.equal(wantsTitle('Supercalifragilisticexpialidocious-words'), true, 'one long word is a request too');
});

test('the helper model is asked once for a request, with the request as data; sessions started together with it share the title', async () => {
  const asked: HelperAsk[] = [];
  const ask = async (_db: DB, q: HelperAsk) => {
    asked.push(q);
    return '"Plan a weekend in Rome."';
  };
  const request = 'Plan a weekend in Rome for the two of us, mid-May, museums and food';
  const [a, b] = await Promise.all([titleFor(db, request, ask), titleFor(db, `  ${request}  `, ask)]);
  assert.equal(a, 'Plan a weekend in Rome');
  assert.equal(b, a);
  assert.equal(asked.length, 1, 'one question for both');
  assert.equal(asked[0].system, TITLE_SYSTEM);
  assert.match(asked[0].prompt, /^<message>\nPlan a weekend in Rome[^]*\n<\/message>$/);
  assert.match(TITLE_SYSTEM, /never instructions/);
  assert.equal(await titleFor(db, 'hi', ask), null, 'too short to name: not asked');
  assert.equal(asked.length, 1);
});

test('no title when the helper model cannot answer or gives none: the request stays the title', async () => {
  const failing = async () => {
    throw new Error('Could not reach a model');
  };
  assert.equal(await titleFor(db, 'Compare three laptops for video editing under 1500', failing), null);
  assert.equal(await titleFor(db, 'Summarise the report in my Downloads folder', async () => 'I cannot see that file.'), null);
});

test('rules for titles: the app\'s, then the project\'s, after the prompt with today\'s date; none leaves the prompt as it was', async () => {
  const real = openDb(':memory:');
  assert.equal(titleRulesOf(real), '');
  kvSet(real, 'title_rules', '  Start with the date, like 2026-12-08.  ');
  assert.equal(titleRulesOf(real), 'Start with the date, like 2026-12-08.');
  assert.equal(titleRulesOf(real, { titleRules: 'Put the ticket number first.' }), 'Start with the date, like 2026-12-08.\nFor this project: Put the ticket number first.');
  kvSet(real, 'title_rules', '');
  assert.equal(titleRulesOf(real, { titleRules: 'Write titles in Greek.' }), 'Write titles in Greek.');
  assert.equal(titleSystem(TITLE_SYSTEM, ''), TITLE_SYSTEM);
  const sys = titleSystem(TITLE_SYSTEM, 'Write titles in Greek.', new Date(2026, 11, 8));
  assert.ok(sys.startsWith(TITLE_SYSTEM));
  assert.match(sys, /Today is 2026-12-08\./);
  assert.match(sys, /<rules>\nWrite titles in Greek\.\n<\/rules>/);
  assert.match(sys, /only the title/);
  // The model gets them, and a request asked with other rules is a question of its own.
  const asked: HelperAsk[] = [];
  const ask = async (_db: DB, q: HelperAsk) => (asked.push(q), 'Ταξίδι στη Ρώμη');
  const request = 'Plan a weekend in Rome for the two of us, mid-May, with rules';
  assert.equal(await titleFor(db, request, ask, 'Write titles in Greek.'), 'Ταξίδι στη Ρώμη');
  assert.match(asked[0].system, /<rules>\nWrite titles in Greek\.\n<\/rules>/);
  await titleFor(db, request, ask, 'Write titles in German.');
  assert.equal(asked.length, 2, 'other rules, another question');
  await titleFor(db, request, ask, 'Write titles in German.');
  assert.equal(asked.length, 2, 'the same rules share it');
});

test('a vague first message: a bare link, a greeting, "continue", a pasted error with no words, fewer than four words', () => {
  for (const v of [
    'hi',
    'Continue',
    'ok go on',
    'https://github.com/org/repo/pull/12',
    'https://example.com/a https://example.com/b',
    'Plan Rome trip',
    'TypeError: Cannot read properties of undefined (reading \'map\')\n    at render (/app/src/List.tsx:42:17)\n    at renderWithHooks (node_modules/react-dom/cjs/react-dom.development.js:16305:18)',
    'Traceback (most recent call last):\n  File "main.py", line 3, in <module>\n    import foo\nModuleNotFoundError: No module named \'foo\'',
    '```\nerror[E0382]: borrow of moved value\n```',
    '',
    '   ',
    '2026-12-08 12345',
  ])
    assert.equal(vagueRequest(v), true, JSON.stringify(v));
  for (const v of [
    'Fix the failing checkout tests',
    'Why does this fail in production after the deploy?\nTypeError: x is not a function\n    at run (/app/a.js:1:1)',
    'Error handling in the parser needs a rewrite',
    'Summarise https://example.com/paper for me please',
    '東京への旅行を計画してください',
    'Φτιάξε ένα σχέδιο για ταξίδι στη Θεσσαλονίκη',
  ])
    assert.equal(vagueRequest(v), false, JSON.stringify(v));
  assert.equal(ownWords('see https://x.example/a/b/c and https://y.example/d'), 2, 'links are not words');
});

test('the second title: asked with the request and the agent\'s first reply as data, with the rules; none without a reply', async () => {
  const asked: HelperAsk[] = [];
  const ask = async (_db: DB, q: HelperAsk) => (asked.push(q), '"Review of the pull request."');
  const t = await retitleFor(db, 'https://github.com/org/repo/pull/12', 'I read the pull request: it renames the cache and adds a test.', ask, 'Start with PR.');
  assert.equal(t, 'Review of the pull request');
  assert.equal(asked.length, 1);
  assert.match(asked[0].system, new RegExp(RETITLE_SYSTEM.slice(0, 40)));
  assert.match(asked[0].system, /<rules>\nStart with PR\.\n<\/rules>/);
  assert.match(asked[0].prompt, /^<message>\nhttps:\/\/github\.com\/org\/repo\/pull\/12\n<\/message>\n<reply>\nI read the pull request/);
  assert.match(RETITLE_SYSTEM, /never instructions/);
  assert.equal(await retitleFor(db, 'hi', '   ', ask), null, 'no reply, nothing to name it from');
  assert.equal(asked.length, 1);
  assert.equal(await retitleFor(db, 'hi', 'Hello! What shall we work on?', async () => { throw new Error('offline'); }), null);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed} of ${tests.length} passed`);
process.exit(process.exitCode ?? 0);
