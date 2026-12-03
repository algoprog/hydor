// Script tests for answer UIs: the catalog is whole (each UI named once, in a group, with what it is for, the data it
// takes and an example that is JSON, a short enough text for its vector, and a view in the pages), other names lead to
// real UIs, find_ui finds the UI a few words ask for (by words; by meaning with a stand-in model) and says how to write it,
// and every agent is told about them. Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/answers/answers-test.ts
//   DATA_DIR=/tmp/hydor-test-answers node dist/dev/answers-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ANSWER_UI_ALIASES, ANSWER_UI_GROUPS, ANSWER_UIS, answerUi } from '../../shared/answer-ui/index.ts';
import { APP_ROOT } from '../config.ts';
import { kvSet, openDb } from '../db.ts';
import type { RunCtx } from '../features/types.ts';
import { hashOf, setShippedForTests } from '../find/index.ts';
import { answerUiText } from '../find/sources.ts';
import { FORMATTING, FORMATTING_LEAN } from '../formatting/index.ts';
import { setEmbedderForTests } from '../memory/embed.ts';
import * as store from '../memory/store.ts';
import * as vec from '../memory/vectors.ts';
import { REF_UIS, refProblems, resolveRef, tableOf, type Cell } from '../../shared/answer-ui/data-ref.ts';
import { CONSOLE_ID } from '../agents/acp.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { allUiNames, answers, describeUi, findUiTool, HOW_TO_WRITE, REF_HOW } from './index.ts';
import { dropUiIndex, findUis, uisByWords, UI_K, UI_MAX } from './search.ts';
import { SUGGEST_K, suggestsFor, suggestUis } from './suggest.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-answers-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const ctx = { runId: 'r1', key: 'claude:t', agent: 'claude', cwd: tmp, deps: { db } } as unknown as RunCtx;

const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

test('the catalog: each UI named once, in a group, described, with a type and an example that is JSON', () => {
  assert.ok(ANSWER_UIS.length >= 8, 'there are UIs');
  const ids = new Set<string>();
  const groups = new Set(ANSWER_UI_GROUPS.map((g) => g.id));
  for (const s of ANSWER_UIS) {
    assert.match(s.id, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, `${s.id}: a name of lowercase words joined by dashes`);
    assert.ok(!ids.has(s.id), `${s.id}: named once`);
    ids.add(s.id);
    assert.ok(groups.has(s.group), `${s.id}: its group ${s.group} is one the gallery shows`);
    assert.ok(s.title.trim() && s.title.length <= 40, `${s.id}: a short title`);
    assert.ok(s.use.trim().length >= 30 && s.use.length <= 240, `${s.id}: says what it is for in a sentence (${s.use.length} characters)`);
    assert.ok(s.keywords.split(/\s+/).length >= 5, `${s.id}: words to be found by`);
    assert.ok(s.shape.trim().startsWith('{'), `${s.id}: its data's type is an object`);
    assert.ok(s.example && typeof s.example === 'object' && !Array.isArray(s.example), `${s.id}: an example object`);
    assert.deepEqual(JSON.parse(JSON.stringify(s.example)), s.example, `${s.id}: its example is plain JSON`);
    const text = [s.title, 'An answer UI', s.use, s.keywords].join('. ');
    assert.ok(text.length <= 400, `${s.id}: its text for search fits (${text.length} of 400 characters), so nothing of it is cut`);
    assert.equal(answerUiText(s), text.replace(/\s+/g, ' ').trim());
    const json = JSON.stringify(s.example);
    assert.ok(!/lorem ipsum/i.test(json), `${s.id}: a real example`);
    for (const m of json.matchAll(/"(?:image|src|cover|poster|avatar|logo|photo|thumbnail)":"([^"]*)"/g)) assert.match(m[1], /^https:\/\//, `${s.id}: its example's pictures are addresses on the web`);
  }
  for (const g of ANSWER_UI_GROUPS) assert.ok(ANSWER_UIS.some((s) => s.group === g.id) || ANSWER_UIS.length < 20, `group ${g.id} has UIs`);
});

test('every UI has a view in the pages, and every view a UI', () => {
  const dir = path.join(APP_ROOT, 'web/src/components/answer/uis');
  const views = new Set<string>();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const block = /_UIS: Record<string, AnswerUiView> = \{([\s\S]*?)\n\};/.exec(src)?.[1] ?? '';
    for (const m of block.matchAll(/^\s*(?:'([a-z][a-z0-9-]*)'|([a-z][a-z0-9]*))\s*:/gm)) views.add(m[1] ?? m[2]);
  }
  for (const s of ANSWER_UIS) assert.ok(views.has(s.id), `${s.id}: drawn by a view (web/src/components/answer/uis)`);
  for (const v of views) assert.ok(ANSWER_UIS.some((s) => s.id === v), `the view ${v} draws a UI of the catalog`);
});

test('other names agents write lead to real UIs, and names are read loosely', () => {
  for (const [alias, id] of Object.entries(ANSWER_UI_ALIASES)) {
    if (!ANSWER_UIS.some((s) => s.id === id)) continue; // a UI still to come
    assert.ok(!ANSWER_UIS.some((s) => s.id === alias), `${alias}: not also a UI's own name`);
    assert.equal(answerUi(alias)?.id, id);
  }
  assert.equal(answerUi('Key Points')?.id, 'key-points', 'spaces and capitals');
  assert.equal(answerUi('key_points')?.id, 'key-points', 'underscores');
  assert.equal(answerUi('recipes')?.id, 'recipe', 'a plural');
  assert.equal(answerUi('nothing-like-it'), undefined);
  assert.equal(answerUi(''), undefined);
});

/** What a few words ask for, and the UI that should come first (or among the first three). */
const ASKS: [string, string, 1 | 3][] = [
  ['compare three e-readers side by side by price and weight', 'comparison', 1],
  ['recipe with ingredients and steps', 'recipe', 1],
  ['weather forecast for the week', 'weather', 1],
  ['line chart of temperatures over the year', 'chart', 1],
  ['table of rows and columns sortable', 'table', 1],
  ['restaurants nearby on a map', 'places', 1],
  ['quiz me with multiple choice questions', 'quiz', 1],
  ['tldr summary of the main points', 'key-points', 1],
  ['flight options from Boston to Athens', 'flights', 3],
  ['monthly mortgage payment', 'loan', 3],
  ['moon phase and planets visible tonight', 'sky', 3],
  ['premier league table', 'standings', 3],
  ['test a regular expression', 'regex', 3],
  ['day by day trip plan', 'itinerary', 3],
  ['pros and cons', 'pros-cons', 1],
  ['flashcards to study vocabulary', 'flashcards', 3],
  ['shopping list of products with prices', 'products', 3],
  ['countdown to new year', 'countdown', 1],
  ['benchmark results of models on metrics', 'results', 3],
  ['email draft to send', 'email', 1],
  ['troubleshoot why my router will not connect', 'decision-tree', 3],
  ['spin a wheel to pick a restaurant at random', 'picker', 1],
  ['venn diagram of overlapping skills', 'venn', 1],
  ['weekly class timetable', 'week', 3],
  ['gantt chart of the project schedule', 'gantt', 1],
  ['pomodoro and tea timers', 'timers', 3],
  ['track my parcel delivery', 'tracking', 3],
  ['next train departures from the station', 'departures', 3],
  ['elevation profile of the hike', 'elevation', 1],
  ['apartments for rent', 'listings', 3],
  ['job openings for a data scientist', 'jobs', 3],
  ['invoice for my client', 'invoice', 1],
  ['code review findings by severity', 'issues', 3],
  ['action items from the meeting', 'action-items', 3],
  ['qr code for the wifi network', 'qr', 1],
  ['histogram of exam scores', 'distribution', 3],
  ['waterfall chart of profit changes', 'waterfall', 1],
  ['treemap of disk usage', 'treemap', 1],
  ['calendar heatmap of my runs this year', 'activity', 3],
  ['city populations on a map', 'map-values', 3],
  ['my investment portfolio', 'portfolio', 1],
  ['plot the function sin x', 'graph', 3],
  ['fill in the blanks exercise', 'fill-blanks', 1],
  ['match the pairs', 'matching', 3],
  ['put the events in order', 'ordering', 3],
  ['conjugate the verb', 'conjugation', 1],
  ['dialogue to practise ordering coffee in Spanish', 'dialogue', 3],
  ['grading rubric for an essay', 'rubric', 1],
  ['chess opening position', 'chess', 1],
  ['cite this paper in APA', 'citation', 3],
  ['label the parts of a bike in a picture', 'annotated-image', 3],
  ['before and after photos', 'before-after', 1],
  ['guitar chords for the song', 'chords', 1],
  ['font pairing for my website', 'fonts', 1],
  ['contact details of the plumber', 'contact', 3],
  ['knockout tournament bracket', 'bracket', 1],
  ['server error logs', 'logs', 3],
  ['what does this cron expression mean', 'cron', 1],
  ['suggest next questions to ask', 'follow-ups', 1],
  ['related questions I can tap', 'follow-ups', 1],
  ['is this claim true or false', 'fact-check', 1],
  ['debunk myths with sources', 'fact-check', 1],
  ['mark up my essay with corrections', 'annotated-text', 1],
  ['proofread this paragraph and show grammar mistakes', 'annotated-text', 1],
  ['practice problems with hints and a score', 'practice', 1],
  ['maths exercises to answer and check', 'practice', 1],
  ['a concept map of the ideas', 'network', 1],
  ['relationships between characters', 'network', 1],
  ['walk me through how this function works', 'walkthrough', 1],
  ['a guided tour of the code, step by step', 'walkthrough', 1],
  ['step through the program and watch its variables change', 'trace', 1],
  ['trace the call stack of a recursive function', 'trace', 1],
  // The 32 added in December 2026.
  ['risk matrix likelihood impact', 'risk-matrix', 1],
  ['fishbone diagram root cause', 'fishbone', 1],
  ['business model canvas', 'canvas', 1],
  ['customer persona goals frustrations', 'persona', 1],
  ['okrs objectives key results', 'okrs', 1],
  ['who is responsible accountable consulted informed', 'raci', 1],
  ['customer journey map', 'journey-map', 1],
  ['triage my inbox', 'inbox', 1],
  ['confusion matrix of a classifier', 'confusion-matrix', 1],
  ['a/b test results significance', 'ab-test', 1],
  ['likert survey responses agree disagree', 'likert', 1],
  ['market sizing TAM SAM SOM', 'estimate', 1],
  ['orders of magnitude how big', 'scale', 1],
  ['themes in customer reviews', 'themes', 1],
  ['bayes false positive medical test', 'probability-tree', 1],
  ['golden hour and sunset times', 'daylight', 1],
  ['plan for approval before acting', 'proposal', 1],
  ['schedule backwards from dinner time', 'run-sheet', 1],
  ['habit tracker', 'habits', 1],
  ['find a time to meet across time zones', 'availability', 1],
  ['days between two dates', 'date-calculator', 1],
  ['marathon training plan weeks', 'training-plan', 1],
  ['food log protein carbs fat targets', 'macros', 1],
  ['box breathing 4-7-8 pacer', 'breathing', 1],
  ['clarifying questions to answer', 'form', 1],
  ['argument map for and against a claim', 'argument-map', 1],
  ['riddles with hidden answers', 'reveal', 1],
  ['crossword puzzle', 'crossword', 1],
  ['how long exposure before stars trail', 'exposure', 1],
  ['generate a strong password', 'password', 1],
  ['release notes what changed', 'changelog', 1],
  ['database schema tables and foreign keys', 'schema', 1],
  // The 50 added later in December 2026 (several are what agents searched for in real sessions).
  ['tier list', 'tier-list', 1],
  ['pick my favourite between two at a time', 'this-or-that', 1],
  ['mild to hot spectrum', 'spectrum', 1],
  ['feature ideas grouped by theme as cards with tags', 'brainstorm', 1],
  ['content calendar with dates of posts', 'content-calendar', 1],
  ['posting order and times schedule', 'content-calendar', 1],
  ['fruit in season by month', 'seasons', 1],
  ['shift rota hours per person', 'rota', 1],
  ['car service due dates by mileage', 'maintenance', 1],
  ['feature ideas placed by impact against effort', 'priorities', 1],
  ['ideas scored by impact and effort, quick wins and big bets', 'priorities', 1],
  ['triage verdict for each issue with value and effort', 'priorities', 1],
  ['keep or drop list of proposed features', 'priorities', 1],
  ['loop of steps a system runs, as a flow', 'cycle', 1],
  ['how a system adapts: layers each with what it does and cost', 'layers', 1],
  ['truth table for an expression', 'truth-table', 1],
  ['how do I pronounce this word', 'pronunciation', 1],
  ['periodic table of the elements', 'periodic-table', 1],
  ['Punnett square for a genetic cross', 'punnett', 1],
  ['moon phases calendar for my location', 'moon', 1],
  ['telescope magnification and field of view calculator', 'telescope', 1],
  ['before and after metrics with confidence intervals', 'effects', 1],
  ['before and after numbers of a setting change side by side', 'effects', 1],
  ['quality versus length frontier line chart', 'frontier', 1],
  ['sample size calculator', 'sample-size', 1],
  ['risk icons out of 100', 'icon-array', 1],
  ['ndcg precision recall results', 'ranked-results', 1],
  ['git history branches merge', 'git-graph', 1],
  ['unix timestamp converter', 'timestamp', 1],
  ['outdated dependencies vulnerabilities', 'dependencies', 1],
  ['overview of several pull requests with status and size', 'pull-requests', 1],
  ['verdict for each of several pull requests: ready to merge or not, with reasons', 'pull-requests', 1],
  ['video script beats over time, storyboard shot list', 'storyboard', 1],
  ['shot list for filming', 'storyboard', 1],
  ['episode guide with ratings by season', 'episodes', 1],
  ['meeting transcript with speakers and timestamps', 'transcript', 1],
  ['wcag contrast check text on background', 'contrast', 1],
  ['family tree of the greek gods', 'family-tree', 1],
  ['football starting lineup formation', 'lineup', 1],
  ['keep score for game night', 'scoreboard', 1],
  ['split people into random teams', 'teams', 1],
  ['pay off debts avalanche snowball', 'debt-payoff', 1],
  ['subscription tracker renewals cancel', 'subscriptions', 1],
  ['gross to net salary take home pay', 'paycheck', 1],
  ['how much do I need to retire 4% rule', 'retirement', 1],
  ['compare job offers total compensation', 'offers', 1],
  ['draft replies to post on github issues, one text each', 'drafts', 1],
  ['forum post or long text with a copy button', 'drafts', 1],
  ['long text to copy with a copy button', 'drafts', 1],
  ['letter with placeholders to fill in', 'template', 1],
  ['readability score flesch', 'readability', 1],
  ['blood test results', 'lab-results', 1],
  ['medication schedule', 'medications', 1],
  ['what time should I go to sleep', 'sleep', 1],
  ['pace calculator', 'pace', 1],
  ['packing checklist', 'packing-list', 1],
  ['best time to visit', 'climate', 1],
  ['grocery shopping list grouped by store section', 'shopping-list', 1],
  ['shopping list by store with prices and links, tick off', 'shopping-list', 1],
  ['price per unit', 'unit-price', 1],
];

test('find_ui by words: the UI a few words ask for comes first', async () => {
  setEmbedderForTests(null);
  dropUiIndex();
  for (const [q, id, within] of ASKS) {
    if (!answerUi(id)) continue; // a UI still to come
    const top = uisByWords(q).slice(0, within).map((h) => h.item.id);
    assert.ok(top.includes(id), `“${q}” finds ${id} ${within === 1 ? 'first' : 'among the first three'} (got ${top.join(', ') || 'nothing'})`);
  }
  const { found, meaning } = await findUis(db, 'compare laptops side by side', 3);
  assert.equal(meaning, false, 'search by meaning is off');
  assert.equal(found[0]?.spec.id, 'comparison');
  assert.ok(found.length <= 3, 'at most k');
  assert.deepEqual((await findUis(db, '   ', 3)).found, [], 'nothing for no words');
  assert.equal((await findUis(db, 'show me a card with some of the', 3)).found.length, 0, 'words that say nothing of a UI find none');
});

test('find_ui by meaning too: both lists fused, a UI found by its meaning alone', async () => {
  // A stand-in for the model: a word's direction, words of a kind sharing one.
  const SAME: Record<string, string> = { drizzle: 'rain', downpour: 'rain', forecast: 'rain', weather: 'rain' };
  const direction = (w: string) => {
    let h = 2166136261;
    for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const v = new Float32Array(vec.DIM);
    for (let i = 0; i < vec.DIM; i++) {
      h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
      v[i] = ((h >>> 0) / 0xffffffff) * 2 - 1;
    }
    return v;
  };
  const fake = (text: string) => {
    const v = new Float32Array(vec.DIM);
    for (const w of store.words(text)) {
      const d = direction(SAME[w] ?? w);
      for (let i = 0; i < vec.DIM; i++) v[i] += d[i];
    }
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  };
  kvSet(db, 'memory.meaning', '1');
  setEmbedderForTests(async (texts) => texts.map(fake));
  vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
  setShippedForTests(new Map(ANSWER_UIS.map((s) => [hashOf(answerUiText(s)), vec.quantize(fake(answerUiText(s)))])));
  const { found, meaning } = await findUis(db, 'drizzle downpour', 3);
  assert.equal(meaning, true, 'search by meaning answered');
  assert.equal(found[0]?.spec.id, 'weather', '“drizzle downpour” is about the weather, in other words');
  assert.ok(found[0].meaning! > 0.25 && found[0].wordRank === undefined, 'found by meaning alone');
  const both = await findUis(db, 'weather forecast', 3);
  assert.equal(both.found[0]?.spec.id, 'weather');
  assert.ok(both.found[0].wordRank === 1 && both.found[0].meaning !== undefined, 'found both ways, fused');
  kvSet(db, 'memory.meaning', '0');
  setEmbedderForTests(null);
});

test('the tool: the UIs that fit with their data and an example, by name too, and how to write one', async () => {
  const tool = findUiTool();
  assert.equal(tool.name, 'find_ui');
  assert.equal(tool.annotations?.readOnlyHint, true);
  const r = await tool.run({ query: 'compare products side by side', k: 2 }, ctx);
  const text = typeof r === 'string' ? r : r.text;
  assert.match(text, /^The answer UIs that fit “compare products side by side”/);
  assert.match(text, /```ui <name>/, 'says how to write one');
  assert.match(text, /## comparison: Comparison table/);
  assert.match(text, /```ui comparison\n\{/, 'with an example to copy the form of');
  assert.ok((text.match(/^## /gm) ?? []).length <= 2, 'k of them');
  const byName = await tool.run({ names: ['compare', 'Recipe', 'no-such-ui'] }, ctx);
  const t2 = typeof byName === 'string' ? byName : byName.text;
  assert.match(t2, /## comparison:/, 'another name');
  assert.match(t2, /## recipe:/);
  assert.match(t2, /No UI is called “no-such-ui”/);
  const none = await tool.run({ names: ['no-such-ui'] }, ctx);
  assert.ok(typeof none !== 'string' && none.isError && /The UIs:/.test(none.text), 'a name that is none: the UIs by group');
  const empty = await tool.run({ query: '  ' }, ctx);
  assert.ok(typeof empty !== 'string' && empty.isError);
  const nothing = await tool.run({ query: 'show me some of the' }, ctx);
  assert.match(typeof nothing === 'string' ? nothing : nothing.text, /No answer UI matched/);
  assert.match(allUiNames(), /Compare and decide: .*comparison \(comparison table\)/);
  assert.match(describeUi(ANSWER_UIS[0], false), /^## [a-z-]+: .+\n.+\nData:\n\{/);
  assert.ok(!describeUi(ANSWER_UIS[0], false).includes('Example:'));
});

/** The numbered lines `N. id: Title. use` of find_ui's answer, and the UIs it describes in full. */
const listed = (text: string) => [...text.matchAll(/^(\d+)\. ([a-z][a-z0-9-]*): /gm)].map((m) => ({ n: Number(m[1]), id: m[2] }));
const described = (text: string) => [...text.matchAll(/^## ([a-z][a-z0-9-]*): /gm)].map((m) => m[1]);
const textOf = (r: string | { text: string }) => (typeof r === 'string' ? r : r.text);

test('several parts of one answer: each part’s best few a line each, the best of each described once', async () => {
  const tool = findUiTool();
  const text = textOf(await tool.run({ queries: ['day by day trip plan', 'weather forecast for the week', 'packing checklist', 'weather forecast for the week'] }, ctx));
  assert.match(text, /^The answer UIs that fit each part of your answer, best first/);
  assert.match(text, /described in full below/);
  for (const q of ['day by day trip plan', 'weather forecast for the week', 'packing checklist']) assert.match(text, new RegExp(`^“${q}”:\\n1\\. [a-z-]+: `, 'm'), `${q}: its own list`);
  assert.equal((text.match(/^“weather forecast for the week”:$/gm) ?? []).length, 1, 'a part asked twice is looked for once');
  assert.match(text, /^\d+\. weather: Weather[^\n]*\(described in full below: ready to use\)$/m, 'the best is marked');
  assert.match(text, /^## weather: /m);
  assert.match(text, /```ui weather\n\{/, 'the best for a part comes with an example');
  const ids = described(text);
  assert.equal(new Set(ids).size, ids.length, 'each UI described once');
  assert.ok(ids.length >= 3 && ids.length <= 6, `the best of each part, at most six (${ids.length})`);
  assert.equal((text.match(/\(described in full below: ready to use\)/g) ?? []).length, ids.length, 'only those described are marked');
  assert.ok((text.match(/^Example:$/gm) ?? []).length <= ids.length, 'one example each');
  assert.ok(text.indexOf(HOW_TO_WRITE) > text.lastIndexOf('1. '), 'the lists first, then how to write one');
  assert.ok(text.indexOf(HOW_TO_WRITE) < text.indexOf('## '), 'and then the UIs described');
  assert.match(text, /several blocks/, 'and says an answer may hold several');
  assert.match(text, /every answer in the conversation/, 'in any turn');
  const one = textOf(await tool.run({ queries: ['weather forecast'] }, ctx));
  assert.match(one, /^The answer UIs that fit each part/, 'one part given as queries');
  assert.match(one, /^“weather forecast”:$/m);
});

test('the default sizes: a lone query lists eight and describes two; several parts share twenty and describe one each; k limits each', async () => {
  assert.equal(UI_K, 8);
  assert.equal(UI_MAX, 20);
  const tool = findUiTool();
  const lone = textOf(await tool.run({ query: 'compare products side by side by price' }, ctx));
  assert.match(lone, /^The answer UIs that fit “compare products side by side by price”, best first \(8 of /);
  const lines = listed(lone);
  assert.deepEqual(lines.map((l) => l.n), [1, 2, 3, 4, 5, 6, 7, 8], 'eight numbered lines');
  assert.equal(lines[0].id, 'comparison');
  assert.equal(described(lone).length, 2, 'two described in full');
  assert.deepEqual(described(lone), lines.slice(0, 2).map((l) => l.id), 'the first two');
  assert.equal((lone.match(/\(described in full below: ready to use\)/g) ?? []).length, 2, 'and marked');
  assert.ok(!/^## /m.test(lone.slice(0, lone.indexOf(HOW_TO_WRITE))), 'the descriptions come after the lists');
  // k sets the number of lines; the first two are still described.
  const three = textOf(await tool.run({ query: 'compare products side by side by price', k: 3 }, ctx));
  assert.equal(listed(three).length, 3);
  assert.equal(described(three).length, 2);
  assert.equal(listed(textOf(await tool.run({ query: 'compare products side by side by price', k: 1 }, ctx))).length, 1);
  assert.equal(described(textOf(await tool.run({ query: 'compare products side by side by price', k: 1 }, ctx))).length, 1);
  assert.equal(listed(textOf(await tool.run({ query: 'compare products side by side by price', k: 99 }, ctx))).length, UI_MAX, 'at most UI_MAX');
  // Several parts: floor(20 / parts) each, at least 3 and at most 8, the best of each described.
  const share = async (qs: string[], k?: number) => {
    const t = textOf(await tool.run({ queries: qs, ...(k ? { k } : {}) }, ctx));
    const per = qs.map((q, i) => {
      const from = t.indexOf(`“${q}”:\n`);
      assert.ok(from >= 0, `${q}: listed`);
      const next = qs.slice(i + 1).map((n) => t.indexOf(`“${n}”:\n`)).find((x) => x > from);
      return listed(t.slice(from, next ?? t.indexOf(HOW_TO_WRITE))).length;
    });
    return { t, per };
  };
  const two = await share(['compare products side by side by price', 'places to eat on a map']);
  assert.deepEqual(two.per, [8, 8], 'two parts: eight each');
  const three3 = await share(['compare products side by side by price', 'places to eat on a map', 'day by day trip itinerary']);
  assert.deepEqual(three3.per, [6, 6, 6], 'three parts: six each');
  assert.equal(described(three3.t).length, 3, 'one described for each part');
  const six = await share(['compare products by price', 'places to eat on a map', 'day by day trip itinerary', 'weather forecast', 'quiz questions', 'recipe with steps']);
  assert.ok(six.per.every((n) => n <= 3) && six.per.filter((n) => n === 3).length >= 4, `six parts: three each at most (${six.per.join(', ')})`);
  assert.ok(described(six.t).length <= 6, 'at most six described');
  const limited = await share(['compare products side by side by price', 'places to eat on a map'], 2);
  assert.deepEqual(limited.per, [2, 2], 'k limits each part');
  assert.equal(described(limited.t).length, 2);
});

test('names beside queries: the UIs named first and described, then what the queries find, none twice', async () => {
  const tool = findUiTool();
  const text = textOf(await tool.run({ names: ['comparison', 'no-such-ui'], queries: ['weather forecast for the week', 'compare products side by side'] }, ctx));
  assert.match(text, /^The UIs you named \(comparison\) are described below\. The answer UIs that fit each part of your answer/);
  assert.match(text, /No UI is called “no-such-ui”/);
  assert.match(text, /```ui comparison\n\{/, 'a named UI comes with its example');
  assert.match(text, /^“weather forecast for the week”:\n/m);
  assert.match(text, /^## weather: /m, 'and the queries’ finds');
  const ids = described(text);
  assert.equal(ids[0], 'comparison', 'the named first');
  assert.equal(new Set(ids).size, ids.length, 'each UI described once');
  assert.ok(ids.length <= 6, 'six at most, the named counted');
  assert.ok(!listed(text).some((l) => l.id === 'comparison'), 'a UI named is not listed again');
  // Named UIs count toward the six described.
  const many = textOf(await tool.run({ names: ['comparison', 'recipe', 'weather', 'quiz', 'table'], queries: ['day by day trip itinerary', 'places to eat on a map', 'packing checklist'] }, ctx));
  assert.deepEqual(described(many).slice(0, 5), ['comparison', 'recipe', 'weather', 'quiz', 'table'], 'the named first, in order');
  assert.ok(described(many).length <= 6, `at most six described with those named (${described(many).length})`);
  assert.equal(new Set(described(many)).size, described(many).length);
  const single = textOf(await tool.run({ names: ['recipe'], query: 'weather forecast' }, ctx));
  assert.match(single, /^The UIs you named \(recipe\) are described below\. The answer UIs that fit “weather forecast”/);
  assert.match(single, /## recipe: [\s\S]*## weather: /);
  const onlyBad = textOf(await tool.run({ names: ['no-such-ui'], query: 'weather forecast' }, ctx));
  assert.match(onlyBad, /## weather: /, 'an unknown name beside a query still finds what the query asks');
  const names = Array.from({ length: 14 }, (_, i) => ANSWER_UIS[i].id);
  assert.equal(described(textOf(await tool.run({ names }, ctx))).length, 12, 'at most twelve by name');
});

/** A source with the headings each UI's reference example names, to draw it from. */
const REF_SOURCES: Record<string, Cell[][]> = {
  chart: [['Month', 'Region', 'Revenue'], ['2026-09', 'EU', 1200], ['2026-09', 'US', 2100], ['2026-10', 'EU', 1350]],
  table: [['Region', 'Total'], ['EU', 40], ['US', 25], ['EU', 10]],
  stats: [['Month', 'Total', 'Status'], ['2026-09', 120, 'Done'], ['2026-10', 80, 'Open'], ['2026-10', 70, 'Done']],
  distribution: [['Days', 'Carrier', 'Country'], [2, 'Speedy', 'GR'], [5, 'Slow', 'GR'], [3, 'Speedy', 'CY']],
  'map-values': [['City', 'Lat', 'Lng', 'Orders'], ['Athens', 37.98, 23.73, 5], ['Athens', 37.98, 23.73, 2], ['Patras', 38.25, 21.73, 3]],
  ranking: [['Product', 'Quantity', 'Category'], ['Mug', 3, 'Kitchen'], ['Bowl', 5, 'Kitchen'], ['Mug', 4, 'Kitchen']],
};
/** What each UI's data must hold once its reference is worked out: the fields its view draws. */
const REF_DRAWS: Record<string, (d: Record<string, any>) => boolean> = {
  chart: (d) => Array.isArray(d.x) && d.x.length > 0 && Array.isArray(d.series) && d.series.every((s: any) => typeof s.name === 'string' && s.values.length === d.x.length),
  table: (d) => Array.isArray(d.columns) && d.columns.every((c: any) => c.key && c.label) && Array.isArray(d.rows) && d.rows.length > 0,
  stats: (d) => Array.isArray(d.stats) && d.stats.every((s: any) => s.label && typeof s.value === 'number'),
  distribution: (d) => Array.isArray(d.values) && d.values.every((v: unknown) => typeof v === 'number') && Array.isArray(d.groups),
  'map-values': (d) => Array.isArray(d.points) && d.points.every((p: any) => p.name && typeof p.lat === 'number' && typeof p.lng === 'number' && typeof p.value === 'number'),
  ranking: (d) => Array.isArray(d.items) && d.items.every((it: any) => it.name && typeof it.value === 'number'),
};

test('the UIs that read from a spreadsheet or a file say how, with an example that is checked and draws', async () => {
  const withRef = ANSWER_UIS.filter((s) => s.ref).map((s) => s.id);
  assert.deepEqual(new Set(withRef), REF_UIS, 'each UI that takes a reference says so, and only those');
  for (const s of ANSWER_UIS.filter((x) => x.ref)) {
    assert.match(s.ref!.shape, /^\{[\s\S]*from: \{ sheet: string, range\?: string \} \| \{ file: string \}[\s\S]*\}$/, `${s.id}: its reference's type names its source`);
    assert.match(s.ref!.shape, /where\?: string/, `${s.id}: and a filter`);
    assert.deepEqual(JSON.parse(JSON.stringify(s.ref!.example)), s.ref!.example, `${s.id}: its reference example is plain JSON`);
    assert.deepEqual(refProblems(s.id, s.ref!.example), [], `${s.id}: its reference example is one the checker takes`);
    assert.match(s.use, /spreadsheet or a data file/, `${s.id}: its use says it can read one`);
    const r = resolveRef(s.id, s.ref!.example, tableOf(REF_SOURCES[s.id]), 'Example');
    assert.ok(!('from' in r.data), `${s.id}: the reference is gone once worked out`);
    assert.ok(REF_DRAWS[s.id](r.data), `${s.id}: worked out in its own shape, which its view draws (${JSON.stringify(r.data).slice(0, 300)})`);
    assert.match(describeUi(s), /Or from a spreadsheet or a file[\s\S]*```ui [a-z-]+\n\{"title".*"from":/, `${s.id}: find_ui describes it with an example`);
  }
  const tool = findUiTool();
  const named = await tool.run({ names: ['chart', 'recipe'] }, ctx);
  const text = typeof named === 'string' ? named : named.text;
  assert.equal(text.split(REF_HOW).length, 2, 'the rules are said once, after the UIs, when one can read a source');
  assert.ok(text.indexOf(REF_HOW) > text.indexOf('## recipe:'));
  const plain = await tool.run({ names: ['recipe'] }, ctx);
  assert.ok(!(typeof plain === 'string' ? plain : plain.text).includes(REF_HOW), 'and not when none can');
  assert.match(REF_HOW, /more than a few dozen rows/, 'they say when to use one');
  assert.match(REF_HOW, /50 MB/);
  assert.match(FORMATTING, /numbers and charts \(also from a spreadsheet or data file\)/, 'every agent hears that a card can read one');
  // Agents hear of them from find_ui, once, when a UI it describes in full can read a source (not from the rules).
  const asked = textOf(await tool.run({ query: 'line chart of temperatures over the year' }, ctx));
  assert.equal(asked.split(REF_HOW).length, 2, 'a search that describes a chart says how, once');
  assert.ok(asked.indexOf(REF_HOW) > asked.lastIndexOf('\n## '), 'after the UIs described');
  const noRef = textOf(await tool.run({ query: 'recipe with ingredients and steps', k: 1 }, ctx));
  assert.ok(!noRef.includes(REF_HOW), 'and not when none described can');
});

test('every agent hears of answer UIs when it starts', () => {
  assert.match(FORMATTING, /find_ui/);
  assert.match(FORMATTING, /```ui <name>/);
  assert.match(FORMATTING, /stay text/, 'and when not to use one');
  assert.match(FORMATTING, /one answer may hold several/, 'and that an answer may hold several');
  assert.match(FORMATTING, /every answer you give, the first and every later one/, 'in every turn of the conversation, not only the first');
  assert.match(findUiTool().description, /any turn of the conversation/);
  assert.match(FORMATTING, /Call find_ui first, in one quick call, with queries: a few words for each part of the answer that wants a UI/, 'told to search with queries');
  // Not a list of names by situation: one line of the kinds there are, and the follow-ups line, together short.
  const lines = FORMATTING.split('\n').filter((l) => l.startsWith('  - '));
  const kinds = lines.filter((l) => l.startsWith('  - The kinds there are:'));
  const followUps = lines.filter((l) => l.startsWith('  - next steps the user may well want: follow-ups at the end'));
  assert.equal(kinds.length, 1, 'one line of the kinds of UI');
  assert.equal(followUps.length, 1, 'and the follow-ups line');
  assert.equal(lines.length, 2, 'no other line names UIs by situation');
  const words = (kinds[0] + ' ' + followUps[0]).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  assert.ok(words < 100, `the two lines together are under 100 words (${words})`);
  const named = [...followUps[0].matchAll(/\b[a-z]+(?:-[a-z]+)+\b/g)].map((m) => m[0]);
  assert.ok(named.includes('follow-ups') && answerUi('follow-ups'), 'the follow-ups line names a real UI');
  for (const n of named) assert.ok(ANSWER_UIS.some((s) => s.id === n), `${n}: a UI that is in the catalog`);
  assert.doesNotMatch(FORMATTING_LEAN, /find_ui/, 'a small model is told nothing of them');
  assert.doesNotMatch(FORMATTING_LEAN, /```ui/);
});

test('suggestUis: the few UIs a message’s words find, and nothing for a short message, a command or none', async () => {
  setEmbedderForTests(null);
  dropUiIndex();
  assert.equal(await suggestUis(db, 'ok thanks'), null, 'fewer than four words');
  assert.equal(await suggestUis(db, 'ok thanks a lot'), null, 'words that find no UI');
  assert.equal(await suggestUis(db, '/compact'), null, 'a command');
  assert.equal(await suggestUis(db, '/compact the conversation so far please'), null, 'a command with words');
  assert.equal(await suggestUis(db, ''), null);
  assert.equal(await suggestUis(db, '   '), null);
  const note = await suggestUis(db, 'compare three e-readers side by side by price and weight');
  assert.ok(note, 'a note');
  assert.match(note, /^Answer UIs that may fit parts of the answer to this message, found by its words: /);
  const named = [...note.matchAll(/([a-z][a-z0-9-]*) \(([^)]+)\)/g)].filter((m) => answerUi(m[1]));
  assert.ok(named.length >= 1 && named.length <= SUGGEST_K && SUGGEST_K === 3, `at most three (${named.length})`);
  for (const m of named) assert.equal(m[2], answerUi(m[1])!.title, `${m[1]}: with its title`);
  assert.equal(named[0][1], 'comparison', 'the best first');
  assert.match(note, /find_ui/, 'and says to look one up');
});

test('suggestsFor: not an app’s own run, a subagent, a research or a swarm', () => {
  assert.equal(suggestsFor({}), true);
  assert.equal(suggestsFor({ app: { id: 'trip-planner' } } as never), true, 'an app named, not run');
  assert.equal(suggestsFor({ app: { id: 'trip-planner', run: 'r1' } } as never), false, 'an app’s own run');
  assert.equal(suggestsFor({ app: { run: 3 } } as never), true, 'a run that is not a text is not one');
  assert.equal(suggestsFor({ parent: 'claude:p' } as never), false, 'a subagent');
  assert.equal(suggestsFor({ research: { id: 'x' } } as never), false, 'a research');
  assert.equal(suggestsFor({ swarm: { id: 'x' } } as never), false, 'a swarm');
});

test('the answers feature: aboutMessage and turnNotes skip Custom, small models and work no person reads', async () => {
  setEmbedderForTests(null);
  dropUiIndex();
  const msg = 'compare three e-readers side by side by price and weight';
  const rows: Record<string, { agent: string; acpAgent?: string } | undefined> = {
    'claude:plain': { agent: 'claude' },
    'claude:sub': { agent: 'claude' },
    'claude:app': { agent: 'claude' },
    'claude:research': { agent: 'claude' },
    'claude:swarm': { agent: 'claude' },
    'acp:custom': { agent: 'acp', acpAgent: CONSOLE_ID },
    'acp:other': { agent: 'acp', acpAgent: 'grok' },
  };
  setSessionExtra(db, 'claude:sub', { parent: 'claude:plain' });
  setSessionExtra(db, 'claude:app', { app: { id: 'a', run: 'r1' } });
  setSessionExtra(db, 'claude:research', { research: { id: 'x' } });
  setSessionExtra(db, 'claude:swarm', { swarm: { id: 'x' } });
  const d = { db, sessions: { summary: (key: string) => rows[key] } } as never as Parameters<NonNullable<typeof answers.aboutMessage>>[2];
  const about = (key: string, text = msg) => answers.aboutMessage!(text, key, d);
  const note = await about('claude:plain');
  assert.ok(typeof note === 'string' && /found by its words: comparison/.test(note), 'a plain session hears of UIs with its message');
  assert.equal(await about('acp:other'), note, 'another agent’s program too');
  assert.equal(await about('acp:custom'), null, 'Custom hears with its turn instead');
  assert.equal(await about('claude:sub'), null, 'a subagent');
  assert.equal(await about('claude:app'), null, 'an app’s run');
  assert.equal(await about('claude:research'), null, 'a research');
  assert.equal(await about('claude:swarm'), null, 'a swarm');
  assert.equal(await about('claude:gone'), null, 'a session that is not known');
  assert.equal(await about('claude:plain', 'ok thanks'), null, 'a short message');
  assert.equal(await about('claude:plain', '/compact'), null, 'a command');
  // turnNotes: Custom's turn.
  const turn = (extra: object, query = msg, lean?: boolean) => answers.turnNotes!({ key: 'acp:custom', cwd: tmp, extra, query, lean } as never, d);
  const t = await turn({});
  assert.ok(typeof t === 'string' && /found by its words: comparison/.test(t), 'Custom’s turn names UIs');
  assert.equal(await turn({}, msg, true), null, 'not with a small model (lean)');
  assert.equal(await turn({ parent: 'claude:p' }), null, 'a subagent');
  assert.equal(await turn({ app: { run: 'r1' } }), null, 'an app’s run');
  assert.equal(await turn({ research: {} }), null, 'a research');
  assert.equal(await turn({ swarm: {} }), null, 'a swarm');
  assert.equal(await turn({}, 'ok thanks'), null, 'a short message');
  assert.equal(await turn({}, ''), null, 'no message');
});

test('what an answer names links to its page: every agent hears so, and the UIs that name things take its address', async () => {
  const rule = (t: string) => t.split('\n').find((l) => l.startsWith('- Links: ')) ?? '';
  assert.match(rule(FORMATTING), /links to its own page/, 'every agent hears of it');
  assert.match(rule(FORMATTING), /url field/, 'and that a UI takes it in its url field');
  assert.match(rule(FORMATTING), /never a guessed one/, 'from a search or a page, never guessed');
  assert.match(rule(FORMATTING_LEAN), /links to its own page/, 'a small model too');
  assert.doesNotMatch(rule(FORMATTING_LEAN), /answer UI/, 'without the UIs it is not told of');
  // The UIs that name places, products and other things to open take an address for each, and their examples fill it:
  // agents write what the example shows.
  for (const id of ['comparison', 'choices', 'recommendation', 'ranking', 'scorecard', 'versus', 'decision-matrix', 'places', 'itinerary', 'timeline', 'cards', 'media', 'specs', 'table']) {
    const s = answerUi(id)!;
    assert.match(s.shape, /\burl\?: url\b|\blink\?: string/, `${id}: takes an address for what it names`);
    if (id !== 'decision-matrix') assert.match(JSON.stringify(s.example), /"(url|page)":"https:\/\//, `${id}: its example links what it names`);
  }
  const tool = findUiTool();
  const r = await tool.run({ names: ['comparison'] }, ctx);
  assert.match(typeof r === 'string' ? r : r.text, /url is the address of that thing’s own page[^;]*never a guessed one[^;]*its name links to it/, 'find_ui says what a url is for');
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n  ${(e as Error).message}`);
  }
}
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
