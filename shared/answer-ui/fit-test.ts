// Script tests for how an answer card's data is put right (fit.ts): every UI's data type reads and its example fits as it
// is, nothing is changed while a right card streams in, cards that agents wrote another way (a list under another name,
// comparisons, tables, charts) come out as their UI takes them, what cannot be a card is shown raw, and the agent that
// wrote a wrong card hears of it once (server/answers/slips.ts). Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/answer-ui/fit-test.ts
//   DATA_DIR=/tmp/hydor-test-fit node dist/dev/fit-test.js
import assert from 'node:assert/strict';
import { answers } from '../../server/answers/index.ts';
import { cardNote, checkCards, slipText, takeCardNote } from '../../server/answers/slips.ts';
import type { Deps, TurnInfo } from '../../server/features/types.ts';
import { readPartial } from '../partial-json.ts';
import { cardSlips, drawnData, fitCard } from './fit.ts';
import { ANSWER_UIS, answerUi } from './index.ts';
import { readShape } from './shape.ts';
import type { AnswerUiSpec } from './types.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

type Data = Record<string, unknown>;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const ui = (id: string): AnswerUiSpec => {
  const spec = answerUi(id);
  assert.ok(spec, `there is a UI ${id}`);
  return spec;
};
const isObj = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);

/** The data comes out as `want`, as a card (not raw), with nothing left in it that does not fit. */
function becomes(spec: AnswerUiSpec, data: Data, want: unknown, what = JSON.stringify(data)): void {
  const r = fitCard(spec, data);
  assert.deepEqual(r.data, want, `${spec.id}: ${what}`);
  assert.equal(r.raw, false, `${spec.id}: not raw: ${what}`);
  assert.deepEqual(cardSlips(spec, r.data), [], `${spec.id}: nothing left that does not fit: ${what}`);
}

/** The data fits as it is: no slips, and the very same object. */
function stays(spec: Pick<AnswerUiSpec, 'id' | 'shape' | 'ref'>, data: Data, what = JSON.stringify(data)): void {
  assert.deepEqual(cardSlips(spec, data), [], `${spec.id}: fits: ${what}`);
  const r = fitCard(spec, data);
  assert.ok(r.data === data, `${spec.id}: left alone: ${what}`);
  assert.equal(r.raw, false, `${spec.id}: not raw: ${what}`);
}

/** Each case of one UI: what was written, and what it becomes. */
const each = (id: string, cases: [data: Data, want: unknown][]) => cases.forEach(([data, want]) => becomes(ui(id), data, want));

/** The same data without what a stray field held. */
const clean = (v: unknown): unknown => (Array.isArray(v) ? v.map(clean) : isObj(v) ? Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (k === 'theme' ? [] : [[k, clean(x)]]))) : v);
/** The same data with a stray field: in the card itself, or in each of its entries. */
const strayed = (v: unknown, where: 'card' | 'entries', top = true): unknown =>
  Array.isArray(v) ? v.map((x) => strayed(x, where, false)) : isObj(v) ? { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strayed(x, where, false)])), ...((where === 'card') === top ? { theme: 'x' } : {}) } : v;

// What a real session wrote, from the name alone.
const REASONING: Data = {
  items: [
    { name: 'High reasoning (kept)', pros: ['78.5% of windows usable', 'Its own labels agree'], cons: ['13,210 output tokens a window'], price: '$0.0075 a window' },
    { name: 'Medium reasoning (tried)', pros: ['Half the output tokens'], cons: ['71.9% of windows usable'], price: '$0.0043 a window' },
  ],
};

test('every UI’s data type reads: a form at least, with a field at least', () => {
  for (const s of ANSWER_UIS) {
    for (const [what, text] of Object.entries({ shape: s.shape, 'ref.shape': s.ref?.shape })) {
      if (text === undefined) continue;
      assert.doesNotThrow(() => readShape(text), `${s.id}: its ${what} reads`);
      assert.ok(readShape(text).forms.some((f) => Object.keys(f.fields).length >= 1), `${s.id}: its ${what} has a form with a field`);
    }
  }
});

test('every UI’s example fits and is left alone, the one that reads its numbers from a source too', () => {
  let refs = 0;
  for (const s of ANSWER_UIS) {
    stays(s, s.example, 'its example');
    if (!s.ref) continue;
    refs++;
    stays(s, s.ref.example, 'its ref example');
    // A card with `from` is not held to the UI's own type, so it is read by the reference's as well.
    stays({ id: `${s.id}:ref`, shape: s.ref.shape }, s.ref.example, 'its ref example by the ref shape');
  }
  assert.ok(refs > 0, 'there are UIs that read from a source');
});

test('nothing is changed while a right card streams in', () => {
  const STEPS = 150;
  for (const s of ANSWER_UIS) {
    const text = JSON.stringify(s.example);
    let seen = 0;
    for (let i = 1; i <= STEPS; i++) {
      const prefix = text.slice(0, Math.round((text.length * i) / STEPS));
      const value = readPartial(prefix).value;
      if (!isObj(value)) continue;
      seen++;
      assert.ok(fitCard(s, value, false).data === value, `${s.id}: left alone after ${prefix.length} of ${text.length} characters: …${prefix.slice(-60)}`);
    }
    assert.ok(seen > STEPS / 2, `${s.id}: ${seen} of its starts were read`);
  }
});

test('a right card with a field its UI has no place for stays as it is otherwise, and is not changed in place', () => {
  for (const s of ANSWER_UIS)
    for (const where of ['card', 'entries'] as const) {
      const data = strayed(s.example, where) as Data;
      const before = JSON.stringify(data);
      const r = fitCard(s, data);
      assert.deepEqual(clean(r.data), clean(s.example), `${s.id}: a stray field in the ${where}`);
      assert.equal(r.raw, false, `${s.id}: not raw`);
      assert.equal(JSON.stringify(data), before, `${s.id}: what the agent wrote is left as it is`);
    }
});

test('cards from real sessions come out as their UIs take them', () => {
  becomes(ui('comparison'), REASONING, {
    items: [{ name: 'High reasoning (kept)' }, { name: 'Medium reasoning (tried)' }],
    rows: [
      { label: 'Pros', values: [['78.5% of windows usable', 'Its own labels agree'], ['Half the output tokens']] },
      { label: 'Cons', values: [['13,210 output tokens a window'], ['71.9% of windows usable']] },
      { label: 'Price', values: ['$0.0075 a window', '$0.0043 a window'] },
    ],
  });
  becomes(ui('table'), { title: 'T', columns: ['Task', 'Full recall'], rows: [['cloud', '1.00'], ['fed', '0.19']] }, {
    title: 'T',
    columns: [{ key: 'Task', label: 'Task' }, { key: 'Full recall', label: 'Full recall' }],
    rows: [{ Task: 'cloud', 'Full recall': '1.00' }, { Task: 'fed', 'Full recall': '0.19' }],
  });
  becomes(ui('stats'), { items: [{ label: 'Input tokens', value: '2.9M', detail: '79% read from cache' }] }, { stats: [{ label: 'Input tokens', value: '2.9M', note: '79% read from cache' }] });
  becomes(ui('follow-ups'), { items: [{ label: 'Push', prompt: 'Push main' }] }, { items: [{ label: 'Push', ask: 'Push main' }] });
});

test('every UI’s example inside a wrapper comes back as the example', () => {
  for (const s of ANSWER_UIS) if (s.id !== 'json') becomes(s, { data: s.example }, s.example, 'its example in data');
});

// UIs whose example does not come back the same from under another name for its main list: only not raw is asked of them.
const LOOSE = new Set([
  'table', // its columns under "items" are not read as columns: they are made from the rows, without their labels, types, units and links
]);

test('every UI’s example with its main list under another name comes back as the example', () => {
  let renamed = 0;
  for (const s of ANSWER_UIS) {
    const main = Object.entries(readShape(s.shape).forms[0].fields).find(([k, f]) => !f.optional && f.type.k === 'list' && k in s.example)?.[0];
    if (!main) continue;
    renamed++;
    const name = 'items' in s.example ? 'entries' : 'items';
    const other = Object.fromEntries(Object.entries(s.example).map(([k, v]) => [k === main ? name : k, v]));
    if (LOOSE.has(s.id)) assert.equal(fitCard(s, other).raw, false, `${s.id}: ${main} as ${name} is not raw`);
    else becomes(s, other, s.example, `${main} as ${name}`);
  }
  assert.ok(renamed >= 100, `most UIs have a main list (${renamed})`);
});

test('comparisons however they are written: options by name, and a row for each thing they are compared by', () => {
  const items = [{ name: 'A' }, { name: 'B' }];
  const price = { label: 'Price', values: ['$1', '$2'] };
  const priced = [{ name: 'A', price: '$1' }, { name: 'B', price: '$2' }];
  const written: Data[] = [
    { columns: ['', 'A', 'B'], rows: [['Price', '$1', '$2']] },
    { columns: ['Feature', 'A', 'B'], rows: [['Price', '$1', '$2']] },
    { items: ['A', 'B'], rows: [['Price', '$1', '$2']] },
    { items: ['A', 'B'], rows: { Price: ['$1', '$2'] } },
    { options: ['A', 'B'], rows: [{ label: 'Price', values: { A: '$1', B: '$2' } }] },
    { items, rows: [{ feature: 'Price', a: '$1', b: '$2' }] },
    { items: [{ name: 'A', specs: { Price: '$1' } }, { name: 'B', specs: { Price: '$2' } }] },
    { items: priced },
    { items: { A: { price: '$1' }, B: { price: '$2' } } },
  ];
  for (const data of written) becomes(ui('comparison'), data, { items, rows: [price] });
  each('comparison', [
    // An option's own price comes before the rows, unless they have it already.
    [{ items: priced, rows: [{ label: 'Weight', values: [1, 2] }] }, { items, rows: [price, { label: 'Weight', values: [1, 2] }] }],
    [{ items: priced, rows: [{ label: 'Price', values: ['$3', '$4'] }] }, { items, rows: [{ label: 'Price', values: ['$3', '$4'] }] }],
    [{ items, rows: [price], winner: 'B' }, { items, rows: [price], winner: 1 }],
    [{ items: [{ name: 'A' }, { name: 'B', recommended: true }], rows: [price] }, { items, rows: [price], winner: 1 }],
  ]);
});

test('tables however they are written: columns of key and label, rows of objects', () => {
  stays(ui('table'), { columns: [{ key: 'n', label: 'Name' }], rows: [{ n: 'x' }, { n: 'y' }] });
  each('table', [
    [{ headers: ['A', 'B'], rows: [[1, 2]] }, { columns: [{ key: 'A', label: 'A' }, { key: 'B', label: 'B' }], rows: [{ A: 1, B: 2 }] }],
    [{ rows: [['A', 'B'], ['x', 'y']] }, { columns: [{ key: 'A', label: 'A' }, { key: 'B', label: 'B' }], rows: [{ A: 'x', B: 'y' }] }],
    [{ columns: [{ header: 'Name', accessor: 'n' }], data: [{ n: 'x' }] }, { columns: [{ key: 'n', label: 'Name' }], rows: [{ n: 'x' }] }],
    [{ columns: ['Full name'], rows: [{ full_name: 'x' }] }, { columns: [{ key: 'full_name', label: 'Full name' }], rows: [{ full_name: 'x' }] }],
    [{ columns: ['A'], rows: [['x', 1]] }, { columns: [{ key: 'c1', label: '' }, { key: 'A', label: 'A' }], rows: [{ c1: 'x', A: 1 }] }],
    [{ data: { Task: ['a', 'b'], Score: [1, 2] } }, { columns: [{ key: 'Task', label: 'Task' }, { key: 'Score', label: 'Score' }], rows: [{ Task: 'a', Score: 1 }, { Task: 'b', Score: 2 }] }],
    [{ title: 'T', data: { Task: ['a', 'b'], Score: [1, 2] } }, { title: 'T', columns: [{ key: 'Task', label: 'Task' }, { key: 'Score', label: 'Score' }], rows: [{ Task: 'a', Score: 1 }, { Task: 'b', Score: 2 }] }],
  ]);
});

test('charts however they are written: kind, x and series of name and values', () => {
  const x = ['Jan', 'Feb'];
  const sales = { name: 'Sales', values: [1, 2] };
  const datasets = [{ label: 'Sales', data: [1, 2] }];
  each('chart', [
    [{ type: 'bar', labels: x, datasets }, { kind: 'bar', x, series: [sales] }],
    [{ kind: 'bar', title: 'Sales', data: { Jan: 1, Feb: 2 } }, { kind: 'bar', title: 'Sales', x, series: [sales] }],
    [{ kind: 'line', x, series: { Sales: [1, 2] } }, { kind: 'line', x, series: [sales] }],
    [{ kind: 'line', x, series: [{ name: 'Sales', values: { Feb: 2, Jan: 1 } }] }, { kind: 'line', x, series: [sales] }],
    [{ type: 'bar', data: { labels: x, datasets } }, { kind: 'bar', x, series: [sales] }],
    [{ kind: 'line', data: [{ month: 'Jan', Sales: 1, Costs: 3 }, { month: 'Feb', Sales: 2, Costs: 4 }] }, { kind: 'line', x, series: [sales, { name: 'Costs', values: [3, 4] }] }],
  ]);
  // A scatter's points are left as they are, also when the rest is put right.
  const scatter = { kind: 'scatter', series: [{ name: 'S', values: [{ x: 1, y: 2 }] }] };
  stays(ui('chart'), scatter);
  becomes(ui('chart'), { type: 'scatter', datasets: [{ label: 'S', data: [{ x: 1, y: 2 }] }] }, scatter);
});

test('versus, decision matrix and results: sides, scores and values by the names they go with', () => {
  const left = { name: 'A' };
  const right = { name: 'B' };
  each('versus', [
    [{ items: [{ name: 'A', price: '$1' }, { name: 'B', price: '$2' }] }, { left, right, rows: [{ label: 'Price', left: '$1', right: '$2' }] }],
    [{ left, right, stats: [{ label: 'Price', left: 1, right: 2 }] }, { left, right, rows: [{ label: 'Price', left: 1, right: 2 }] }],
    [{ left, right, stats: [{ label: 'Price', left: 1, right: 2, winner: 'B' }] }, { left, right, rows: [{ label: 'Price', left: 1, right: 2, winner: 'right' }] }],
    [{ items: ['A', 'B'], rows: [{ label: 'Price', values: [1, 2], winner: 'B' }] }, { left, right, rows: [{ label: 'Price', left: 1, right: 2, winner: 'right' }] }],
  ]);
  each('decision-matrix', [
    [{ options: ['X', 'Y'], criteria: [{ name: 'Cost', weight: 3, scores: { X: 8, Y: 6 } }] }, { options: ['X', 'Y'], criteria: [{ name: 'Cost', weight: 3, scores: [8, 6] }] }],
  ]);
  each('results', [
    [{ metrics: ['MRR', 'F1'], rows: [{ name: 'M', values: { F1: 0.5, MRR: 0.4 } }] }, { metrics: ['MRR', 'F1'], rows: [{ name: 'M', values: [0.4, 0.5] }] }],
  ]);
});

test('any UI: fields by other words for them, words and names with values where entries are expected', () => {
  const cases: [id: string, data: Data, want: Data][] = [
    ['timeline', { items: [{ year: '1990', event: 'Opened', description: 'In May', location: 'Athens' }] }, { events: [{ date: '1990', title: 'Opened', text: 'In May · **Location:** Athens' }] }],
    ['faq', { items: { 'Why?': 'Because' } }, { items: [{ q: 'Why?', a: 'Because' }] }],
    ['stats', { stats: { Users: 120 } }, { stats: [{ label: 'Users', value: 120 }] }],
    ['checklist', { title: 'T', tasks: ['a', 'b'] }, { title: 'T', items: ['a', 'b'] }],
    ['steps', { steps: ['Mix', 'Bake'] }, { steps: [{ title: 'Mix' }, { title: 'Bake' }] }],
    ['fact-sheet', { title: 'T', facts: ['Weight: 2 kg'] }, { title: 'T', facts: [{ label: 'Weight', value: '2 kg' }] }],
    ['places', { places: [{ name: 'Café', latitude: 37.9, longitude: 23.7 }] }, { places: [{ name: 'Café', lat: 37.9, lng: 23.7 }] }],
    ['callout', { tone: 'tip', body: 'x' }, { tone: 'tip', text: 'x' }],
    ['glossary', { terms: { API: 'An interface' } }, { terms: [{ term: 'API', meaning: 'An interface' }] }],
    ['gallery', { images: ['https://a.b/c.jpg'] }, { images: [{ src: 'https://a.b/c.jpg' }] }],
    ['pros-cons', { items: [{ name: 'A', advantages: ['x'], disadvantages: ['y'] }] }, { options: [{ name: 'A', pros: ['x'], cons: ['y'] }] }],
    ['recommendation', { recommendation: { name: 'A', reason: 'Best' }, others: [{ name: 'B', reason: 'Comfy' }] }, { pick: { name: 'A', why: 'Best' }, alternatives: [{ name: 'B', why: 'Comfy' }] }],
    ['weather', { city: 'Athens', forecast: [{ day: '2026-12-01', max: 17, min: 9, condition: 'Sunny' }] }, { location: 'Athens', daily: [{ date: '2026-12-01', high: 17, low: 9, condition: 'Sunny' }] }],
    ['quiz', { questions: [{ question: 'Q?', choices: ['a', 'b'], correct: 'B', explanation: 'So' }] }, { questions: [{ q: 'Q?', options: ['a', 'b'], answer: 1, explain: 'So' }] }],
    ['calculator', { title: 'T', inputs: { a: 3 }, outputs: [{ label: 'y', formula: 'a*2' }] }, { title: 'T', inputs: [{ id: 'a', label: 'a', value: 3 }], outputs: [{ label: 'y', formula: 'a*2' }] }],
    // The card's only entry, written in the card itself.
    ['paper', { title: 'A paper', authors: ['X'], year: 2026 }, { papers: [{ title: 'A paper', authors: ['X'], year: 2026 }] }],
    ['event', { title: 'Talk', start: '2026-12-03T18:30', venue: 'Room 1' }, { events: [{ title: 'Talk', start: '2026-12-03T18:30', venue: 'Room 1' }] }],
    ['definition', { word: 'sanguine', meaning: 'Hopeful' }, { term: 'sanguine', senses: [{ meaning: 'Hopeful' }] }],
    // A figure goes where the card needs one, never into another figure's field: a price is no quantity.
    ['invoice', { from: { name: 'A' }, to: { name: 'B' }, items: [{ description: 'x', price: 3 }] }, { from: { name: 'A' }, to: { name: 'B' }, items: [{ description: 'x', unit_price: 3 }] }],
    ['ranking', { items: [{ name: 'A', score: 9.1 }] }, { items: [{ name: 'A', value: 9.1 }] }],
  ];
  for (const [id, data, want] of cases) becomes(ui(id), data, want);
});

test('what cannot be a card is shown raw, as it was written, once it is whole', () => {
  const raws: [string, Data][] = [['chart', { foo: 'bar' }], ['calendar', { events: ['Dentist'] }]];
  for (const [id, data] of raws) {
    assert.equal(fitCard(ui(id), data).raw, true, `${id}: raw`);
    assert.equal(fitCard(ui(id), data, false).raw, false, `${id}: not raw while it is being written`);
    assert.ok(drawnData(ui(id), data) === data, `${id}: drawn as it was written`);
  }
  // A card that only lacks a name, with a field it has no place for, is drawn.
  const flights = { to: 'Athens', flights: ui('flights').example.flights, season: 'Winter' };
  assert.equal(fitCard(ui('flights'), flights).raw, false, 'a name left out is no reason to show it raw');
  const bare = { title: 'T' };
  const r = fitCard(ui('timeline'), bare);
  assert.ok(r.data === bare && !r.raw, 'with only a field missing it is the same object, not raw');
  const put = { items: [{ label: 'Push', prompt: 'Push main' }] };
  assert.deepEqual(drawnData(ui('follow-ups'), put), { items: [{ label: 'Push', ask: 'Push main' }] }, 'what can be a card is drawn put right');
  for (const v of ['words', 3, null, undefined, [{ label: 'Push', prompt: 'Push main' }]]) assert.ok(drawnData(ui('follow-ups'), v) === v, `no object, left alone: ${JSON.stringify(v)}`);
  assert.ok(drawnData(undefined, put) === put, 'no spec, left alone');
});

/** A card as a reply writes it. */
const card = (id: string, data: unknown) => `\`\`\`ui ${id}\n${typeof data === 'string' ? data : JSON.stringify(data)}\n\`\`\``;
const COMPARISON_SLIPS = 'comparison: rows is missing; an entry of items has no fields pros, cons or price';
const typeOf = (id: string) => ui(id).shape.trim();

test('cardNote: what did not fit and the data the UI takes; nothing when each card fits', () => {
  for (const [what, reply] of Object.entries({
    'cards that fit': `Here:\n\n${card('comparison', ui('comparison').example)}\n\nand\n\n${card('timeline', ui('timeline').example)}`,
    'no cards': 'Just words.',
    'an unknown UI': card('no-such-ui', { foo: 'bar' }),
    'broken JSON': card('comparison', '{"items": [{"name": "A", "price"'),
  }))
    assert.equal(cardNote(reply), null, what);

  assert.equal(`comparison: ${slipText(cardSlips(ui('comparison'), REASONING))}`, COMPARISON_SLIPS);
  const note = cardNote(`They compare so:\n\n${card('comparison', REASONING)}\n\nHigh is kept.`) ?? '';
  assert.ok(note.includes(COMPARISON_SLIPS), note);
  assert.ok(note.includes(typeOf('comparison')), 'with the comparison’s shape');
  assert.ok(!note.includes('could not be drawn'), 'it was drawn');
  assert.match(cardNote(card('chart', { foo: 'bar' })) ?? '', /chart \(it could not be drawn/, 'a raw one says so');

  const twice = cardNote(`${card('comparison', REASONING)}\n\n${card('comparison', { items: [{ name: 'A', price: '$1' }] })}`) ?? '';
  assert.equal(twice.split('- comparison').length - 1, 1, 'the same UI wrong twice is told once');
  assert.equal(twice.split(typeOf('comparison')).length - 1, 1, 'and its shape given once');

  const ids = ['comparison', 'chart', 'calendar', 'timeline'];
  const four = cardNote([card('comparison', REASONING), card('chart', { foo: 'bar' }), card('calendar', { events: ['Dentist'] }), card('timeline', { items: [{ year: '1990', event: 'Opened' }] })].join('\n\n')) ?? '';
  assert.deepEqual(ids.map((id) => four.includes(typeOf(id))), [true, true, true, false], 'the types of three');
  assert.match(four.split('\n').at(-1) ?? '', /\btimeline\b.*\bfind_ui\b/, 'the fourth by name, with where to look it up');
});

test('checkCards: a wrong card is told once, with the session’s next message', async () => {
  const said = (n: number, text: string) => [
    { kind: 'user', id: `u${n}`, seq: 2 * n - 1, ts: 2 * n - 1, text: 'hi' },
    { kind: 'assistant', id: `a${n}`, seq: 2 * n, ts: 2 * n, text },
  ];
  const ended = (key: string, items: unknown[], over: Partial<TurnInfo> = {}) =>
    checkCards({ key, agent: 'claude', status: 'idle', startedAt: 1, endedAt: 2, external: false, ...over }, { sessions: { timeline: async () => ({ parser: { items } }) } } as unknown as Deps);
  const wrong = said(1, `Compared:\n\n${card('comparison', REASONING)}`);
  const right = said(2, `Compared:\n\n${card('comparison', ui('comparison').example)}`);

  await ended('claude:fit-1', wrong);
  assert.ok(takeCardNote('claude:fit-1')?.includes(COMPARISON_SLIPS), 'the note');
  assert.equal(takeCardNote('claude:fit-1'), null, 'once');

  assert.equal(answers.turnEnd, checkCards, 'asked of every turn that ends');
  await ended('claude:fit-4', wrong);
  assert.ok(answers.beforeMessage?.('claude:fit-4', {} as Deps)?.includes(COMPARISON_SLIPS), 'and goes with the next message');

  await ended('claude:fit-2', wrong, { external: true });
  assert.equal(takeCardNote('claude:fit-2'), null, 'a turn run elsewhere is not checked');

  await ended('claude:fit-3', wrong);
  await ended('claude:fit-3', [...wrong, ...right], { startedAt: 3, endedAt: 4 });
  assert.ok(takeCardNote('claude:fit-3')?.includes(COMPARISON_SLIPS), 'a later turn whose cards fit leaves an untold note in place');
  await ended('claude:fit-3', [...wrong, ...right], { startedAt: 3, endedAt: 4 });
  assert.equal(takeCardNote('claude:fit-3'), null, 'and leaves none of its own');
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
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
