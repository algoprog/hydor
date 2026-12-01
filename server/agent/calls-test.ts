// Script test for a call's arguments read by the tool's own schema (calls.ts: fitCall, wrongIn, takes, misfitNote) and for
// the notes taken off a failed call's answer for people (shared/tool-notes.ts). The real calls that failed on this computer
// are run against the schemas of the tools they were meant for (copied in short form), then each rule: what it does and what it
// must leave alone, and a sweep over the schemas of the agent's own tools (the server's MCP tools need its database and a
// registry to be listed: not imported here). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agent/calls-test.ts && DATA_DIR=/tmp/hydor-test-calls node dist/dev/calls-test.js
import assert from 'node:assert/strict';
import { forPeople, MISFIT, misfitted } from '../../shared/tool-notes.ts';
import { PROC_TOOLS } from './procs.ts';
import { TOOLS } from './tools.ts';
import { fitCall, misfitNote, takes, wrongIn } from './calls.ts';
import { checkArgs } from './repair.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const same = (a: unknown, b: unknown, msg?: string) => assert.deepEqual(a, b, msg);

// ---- the real tools' schemas, in short form ----------------------------------------------------------------

const PRESENT = { type: 'object', properties: { files: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'object', properties: { path: { type: 'string' }, caption: { type: 'string' } }, required: ['path'] } } }, required: ['files'] };
const READ_SESSION = { type: 'object', properties: { key: { type: 'string' }, last: { type: 'number' } }, required: ['key'] };
const REMEMBER = {
  type: 'object',
  properties: { text: { type: 'string' }, scope: { type: 'string', enum: ['global', 'repo', 'session'] }, basis: { type: 'string', enum: ['user', 'checked', 'inferred'] }, until: { type: 'string' }, replaces: { type: 'number' } },
  required: ['text'],
};
const SWARM_POST = { type: 'object', properties: { text: { type: 'string' }, kind: { type: 'string', enum: ['progress', 'finding', 'question', 'note'] }, to: { type: 'string' } }, required: ['text'] };
const WIKI_READ = { type: 'object', properties: { path: { type: 'string' }, section: { type: 'string' }, lines: { type: 'string' }, wiki: { type: 'string' }, project: { type: 'string' } }, required: ['path'] };
const GOAL_REPORT = { type: 'object', properties: { did: { type: 'string' }, remains: { type: 'string' }, blocked: { type: 'string' } }, required: ['did'] };
const GOAL_ASK = {
  type: 'object',
  properties: {
    question: { type: 'string' },
    context: { type: 'string' },
    ways: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, why: { type: 'string' }, expects: { type: 'string' }, cost: { type: 'string' } }, required: ['name'] } },
    pick: { type: 'number' },
    why: { type: 'string' },
  },
  required: ['question', 'ways', 'pick'],
};
const SHOW_SHOTS = {
  type: 'object',
  properties: {
    shots: {
      type: 'array',
      minItems: 1,
      maxItems: 120,
      items: {
        type: 'object',
        properties: {
          file: { type: 'string' },
          label: { type: 'string' },
          group: { type: 'string' },
          viewport: { type: 'string', enum: ['desktop', 'phone'] },
          theme: { type: 'string', enum: ['dark', 'light'] },
          before: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['file', 'label'],
      },
    },
  },
  required: ['shots'],
};
const UI_SHOT = {
  type: 'object',
  properties: {
    url: { type: 'string' },
    phase: { type: 'string', enum: ['before', 'after', 'check'] },
    label: { type: 'string' },
    viewport: { type: 'string', enum: ['desktop', 'phone', 'both'] },
    full_page: { type: 'boolean' },
    wait_ms: { type: 'number' },
    theme: { type: 'string', enum: ['dark', 'light'] },
  },
  required: ['url', 'phase', 'label'],
};
const START_CHILD = {
  type: 'object',
  properties: {
    brief: { type: 'string' },
    agent: { type: 'string' },
    model: { type: 'string' },
    cwd: { type: 'string' },
    worktree: { type: 'boolean' },
    title: { type: 'string' },
    tier: { type: 'string', enum: ['quick', 'standard', 'best', 'max'] },
  },
  required: ['brief'],
};

// ---- the calls that failed ---------------------------------------------------------------------------------

test('real call: present_files with the paths as JSON text (13 times)', () => {
  same(fitCall({ paths: '["/a/pairs.json","/a/shots.mjs"]' }, PRESENT), { files: [{ path: '/a/pairs.json' }, { path: '/a/shots.mjs' }] });
  same(fitCall({ files: '["/a/x.pdf"]' }, PRESENT), { files: [{ path: '/a/x.pdf' }] });
  same(fitCall({ files: ['/a/x.pdf', { path: '/b.md', caption: 'c' }] }, PRESENT), { files: [{ path: '/a/x.pdf' }, { path: '/b.md', caption: 'c' }] });
  same(fitCall({ files: '[{"path":"/a/x.pdf","caption":"The report"}]' }, PRESENT), { files: [{ path: '/a/x.pdf', caption: 'The report' }] });
  same(fitCall({ path: '/a/report.pdf' }, PRESENT), { files: [{ path: '/a/report.pdf' }] }, 'one file under path');
  same(fitCall({ file_path: '/a/report.pdf', caption: 'it' }, PRESENT), { files: [{ path: '/a/report.pdf' }], caption: 'it' }, 'unknown caption kept, file_path taken');
});

test('real call: read_session under session, id, session_id; extra keys kept', () => {
  same(fitCall({ session: 'claude:d9' }, READ_SESSION), { key: 'claude:d9' });
  same(fitCall({ id: 'claude:05', tail: '12' }, READ_SESSION), { key: 'claude:05', tail: '12' }, 'tail is unknown: kept as it is');
  same(fitCall({ session_id: 'claude:d0' }, READ_SESSION), { key: 'claude:d0' });
  same(fitCall({ session: 'claude:a2', query: 'what was decided about backups' }, READ_SESSION), { key: 'claude:a2', query: 'what was decided about backups' });
  same(fitCall({ query: 'page taxonomy judgement' }, READ_SESSION), { query: 'page taxonomy judgement' }, 'a query is no key');
  assert.deepEqual(wrongIn(fitCall({ query: 'page taxonomy judgement' }, READ_SESSION), READ_SESSION), ['key is missing', 'it has no query']);
  same(fitCall({ last: '30', session: 'claude:x1' }, READ_SESSION), { key: 'claude:x1', last: 30 });
});

test('real call: remember, swarm_post, wiki_read, goal_report', () => {
  same(fitCall({ content: 'Shell pitfall: x', scope: 'repo' }, REMEMBER), { text: 'Shell pitfall: x', scope: 'repo' });
  same(fitCall({ kind: 'finding', message: 'A2 findings so far' }, SWARM_POST), { kind: 'finding', text: 'A2 findings so far' });
  same(fitCall({ file_path: 'wiki/x.md' }, WIKI_READ), { path: 'wiki/x.md' });
  same(fitCall({ filePath: 'wiki/x.md', section: 'Methods' }, WIKI_READ), { path: 'wiki/x.md', section: 'Methods' });
  same(fitCall({ done: 'Rewrote slugify' }, GOAL_REPORT), { did: 'Rewrote slugify' });
});

test('real call: goal_ask with its options as JSON text', () => {
  const r = fitCall({ options: '[{"label":"Add a cache","why":"faster"},{"label":"Rewrite","why":"cleaner"}]', question: 'Which way?' }, GOAL_ASK);
  same(r, { question: 'Which way?', ways: [{ name: 'Add a cache', why: 'faster' }, { name: 'Rewrite', why: 'cleaner' }] });
  same(wrongIn(r, GOAL_ASK), ['pick is missing'], 'what the schema cannot supply is said');
});

test('real call: show_screenshots with an empty list is not fitted, and wrongIn says why', () => {
  const r = fitCall({ title: 'Subagents, before and after', shots: [] }, SHOW_SHOTS);
  same(r, { title: 'Subagents, before and after', shots: [] });
  same(wrongIn(r, SHOW_SHOTS), ['shots is empty: it needs at least one']);
});

// ---- what a call that fits must keep ------------------------------------------------------------------------

test('a call that fits comes out deep-equal: several schemas, unknown keys, null, empty text, false, 0', () => {
  const fits: [unknown, object][] = [
    [{ files: [{ path: '/a', caption: 'c' }] }, PRESENT],
    [{ files: [{ path: '/a', extra: { deep: [1, '2'] } }], other: 1 }, PRESENT],
    [{ key: 'k', last: 0 }, READ_SESSION],
    [{ key: 'k', last: null }, READ_SESSION],
    [{ text: '', scope: 'repo', replaces: 0 }, REMEMBER],
    [{ url: 'http://x', phase: 'after', label: '', full_page: false, wait_ms: 0 }, UI_SHOT],
    [{ brief: 'do it', worktree: false, title: '' }, START_CHILD],
    [{ shots: [{ file: 'a.png', label: 'A', viewport: 'phone', mystery: [] }], more: { a: null } }, SHOW_SHOTS],
    [{}, { type: 'object', properties: {} }],
    [{ anything: 1, goes: ['x'] }, { type: 'object' }],
    [{ a: '5', b: 'yes' }, { type: 'object', properties: { a: { type: ['string', 'null'] }, b: { type: 'string' } } }],
  ];
  for (const [call, schema] of fits) {
    const copy = structuredClone(call);
    same(fitCall(call, schema), call);
    same(call, copy, 'the given arguments are not changed');
  }
  const o = { files: [{ path: '/a' }] };
  assert.notEqual(fitCall(o, PRESENT), o, 'a copy');
});

test('never throws: odd schemas and odd calls', () => {
  for (const schema of [undefined, null, 5, 'x', [], {}, { type: 'object', properties: null }, { properties: { a: null } }, { type: 'object', properties: { a: { type: 'array', items: null } }, required: 'a' }])
    for (const call of [undefined, null, 5, [], [1], '', 'not json', '{"a":', '{"a": [1]}', { a: 1 }, { a: [[1]] }]) {
      const r = fitCall(call, schema);
      assert.ok(r && typeof r === 'object' && !Array.isArray(r));
      assert.ok(Array.isArray(wrongIn(r, schema)));
      assert.equal(typeof takes(schema), 'string');
    }
  const cyclic: any = { type: 'object', properties: { a: { type: 'object', properties: {} } }, required: ['a'] };
  cyclic.properties.a.properties.a = cyclic.properties.a;
  assert.ok(fitCall({ a: { a: { a: '{}' } } }, cyclic));
});

test('R0: the call as JSON text, a wrapper, not an object', () => {
  same(fitCall('{"paths": ["/a"]}', PRESENT), { files: [{ path: '/a' }] });
  same(fitCall("{'key': 'k',}", READ_SESSION), { key: 'k' }, 'almost JSON');
  same(fitCall('', READ_SESSION), {});
  same(fitCall('[1,2]', READ_SESSION), {});
  same(fitCall(null, READ_SESSION), {});
  same(fitCall(['a'], READ_SESSION), {});
  same(fitCall({ arguments: { key: 'k', last: '5' } }, READ_SESSION), { key: 'k', last: 5 }, 'a wrapper');
  same(fitCall({ arguments: { session: 'k' } }, READ_SESSION), { arguments: { session: 'k' } }, 'nothing of the schema inside: not a wrapper');
  same(fitCall({ input: '{"key":"k","last":"5"}' }, READ_SESSION), { key: 'k', last: 5 }, 'a wrapper holding JSON text');
  same(fitCall({ params: { query: 'x' } }, READ_SESSION), { params: { query: 'x' } }, 'nothing of the schema inside: not a wrapper');
  same(fitCall({ arguments: { key: 'k' }, last: 1 }, READ_SESSION), { arguments: { key: 'k' }, last: 1 }, 'more than the wrapper: not one');
  const own = { type: 'object', properties: { input: { type: 'object', properties: { key: { type: 'string' } } } }, required: ['input'] };
  same(fitCall({ input: { key: 'k' } }, own), { input: { key: 'k' } }, 'a property of that name is no wrapper');
});

test('R1: spelling and number', () => {
  same(fitCall({ filePath: 'a' }, WIKI_READ), { path: 'a' });
  same(fitCall({ 'file-path': 'a' }, { type: 'object', properties: { file_path: { type: 'string' } }, required: ['file_path'] }), { file_path: 'a' });
  same(fitCall({ 'Full Page': 'true', URL: 'u', Phase: 'check', label: 'l' }, UI_SHOT), { full_page: true, url: 'u', phase: 'check', label: 'l' });
  const names = { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } }, queries: { type: 'array', items: { type: 'string' } } } };
  same(fitCall({ name: ['a'], query: 'q' }, names), { names: ['a'], queries: ['q'] });
  same(fitCall({ query: ['a'] }, { type: 'object', properties: { query: { type: 'array', items: { type: 'string' } }, queries: { type: 'array', items: { type: 'string' } } } }), { query: ['a'] }, 'the exact name wins');
  same(fitCall({ path: 'a', file_path: 'b' }, WIKI_READ), { path: 'a', file_path: 'b' }, 'never over a property that is given');
  same(fitCall({ Path: 'a', path: 'b' }, WIKI_READ), { path: 'b', Path: 'a' }, 'a given property is not replaced');
});

test('R3: other names in the table order; never an optional property; a name that is a property is never taken', () => {
  same(fitCall({ message: 'm', content: 'c' }, { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }), { text: 'c', message: 'm' }, 'content comes before message');
  same(fitCall({ content: 'c', message: 'm' }, { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }), { text: 'c', message: 'm' });
  const optional = { type: 'object', properties: { key: { type: 'string' }, last: { type: 'number' }, text: { type: 'string' } }, required: ['key'] };
  same(fitCall({ key: 'k', content: 'c' }, optional), { key: 'k', content: 'c' }, 'text is optional: not filled from content');
  same(fitCall({ session: 'k', content: 'c' }, optional), { key: 'k', content: 'c' });
  // content is a property here: it is not taken for text
  const both = { type: 'object', properties: { text: { type: 'string' }, content: { type: 'string' } }, required: ['text'] };
  same(fitCall({ content: 'c', note: 'n' }, both), { content: 'c', text: 'n' }, 'a listed name that is a property is skipped; note is another name for text');
  same(fitCall({ page_id: 'p1' }, { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }), { id: 'p1' });
  same(fitCall({ thing_id: 'p1' }, { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }), { id: 'p1' }, '<x>_id for id');
  same(fitCall({ cmd: 'ls' }, { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] }), { command: 'ls' });
  same(fitCall({ url: 'https://a.b/c' }, { type: 'object', properties: { urls: { type: 'array', items: { type: 'string' } } }, required: ['urls'] }), { urls: ['https://a.b/c'] }, 'url for urls (R1 would make it a plural too)');
});

test('R3 by elimination: one missing, one unknown, the same kind of thing; otherwise left alone', () => {
  const text = { type: 'object', properties: { text: { type: 'string' }, scope: { type: 'string' } }, required: ['text'] };
  same(fitCall({ the_note: 'hello there' }, text), { text: 'hello there' });
  same(fitCall({ a: 'x', b: 'y' }, text), { a: 'x', b: 'y' }, 'two unknown keys: ambiguous');
  same(fitCall({ a: 5 }, text), { a: 5 }, 'a number is no text');
  same(fitCall({ a: ['x'] }, text), { a: ['x'] }, 'a list is no text');
  same(fitCall({ a: { x: 1 } }, text), { a: { x: 1 } });
  const two = { type: 'object', properties: { text: { type: 'string' }, title: { type: 'string' } }, required: ['text', 'title'] };
  same(fitCall({ a: 'x' }, two), { a: 'x' }, 'two missing');
  same(fitCall({ title: 'T', a: 'x' }, two), { title: 'T', text: 'x' }, 'one missing, one unknown');
  const id = { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] };
  same(fitCall({ thing: 'some words here' }, id), { thing: 'some words here' }, 'an id has no spaces');
  same(fitCall({ thing: 'abc:123' }, id), { key: 'abc:123' });
  const url = { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] };
  same(fitCall({ site: 'example text' }, url), { site: 'example text' }, 'a url is an address');
  same(fitCall({ site: 'https://example.com/a' }, url), { url: 'https://example.com/a' });
  const num = { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] };
  same(fitCall({ count: '12' }, num), { n: 12 });
  same(fitCall({ count: 'twelve' }, num), { count: 'twelve' });
  const bool = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };
  same(fitCall({ fine: 'yes' }, bool), { ok: true });
  same(fitCall({ fine: 'maybe' }, bool), { fine: 'maybe' });
  const obj = { type: 'object', properties: { data: { type: 'object' } }, required: ['data'] };
  same(fitCall({ stuff: '{"a":1}' }, obj), { data: { a: 1 } });
  same(fitCall({ stuff: 'plain' }, obj), { stuff: 'plain' });
  const en = { type: 'object', properties: { phase: { type: 'string', enum: ['before', 'after'] } }, required: ['phase'] };
  same(fitCall({ when: 'After' }, en), { phase: 'after' });
  same(fitCall({ when: 'sometime' }, en), { when: 'sometime' });
});

test('R3 by elimination for lists: JSON text of a list, or a path or address for a list of objects with a path', () => {
  same(fitCall({ stuff: '["/a/b.png"]' }, PRESENT), { files: [{ path: '/a/b.png' }] });
  same(fitCall({ stuff: '/a/b.png' }, PRESENT), { files: [{ path: '/a/b.png' }] });
  same(fitCall({ stuff: 'report.pdf' }, PRESENT), { files: [{ path: 'report.pdf' }] });
  same(fitCall({ stuff: 'a report on the files' }, PRESENT), { stuff: 'a report on the files' }, 'prose is no path');
  const strings = { type: 'object', properties: { tags: { type: 'array', items: { type: 'string' } } }, required: ['tags'] };
  same(fitCall({ stuff: 'a, b' }, strings), { stuff: 'a, b' }, 'text for a list of text is not taken by elimination');
  same(fitCall({ stuff: '["a","b"]' }, strings), { tags: ['a', 'b'] });
});

test('R2: numbers, booleans, lists, objects, text, enums, at any depth', () => {
  same(fitCall({ url: 'u', phase: 'after', label: 'l', wait_ms: '500', full_page: 'false' }, UI_SHOT), { url: 'u', phase: 'after', label: 'l', wait_ms: 500, full_page: false });
  same(fitCall({ url: 'u', phase: 'AFTER', label: 'l', viewport: 'Both' }, UI_SHOT), { url: 'u', phase: 'after', label: 'l', viewport: 'both' });
  same(fitCall({ url: 'u', phase: 'check', label: 'l', wait_ms: 'soon', full_page: 'maybe' }, UI_SHOT), { url: 'u', phase: 'check', label: 'l', wait_ms: 'soon', full_page: 'maybe' }, 'what is no number or boolean stays');
  const int = { type: 'object', properties: { n: { type: 'integer' } } };
  same(fitCall({ n: '3' }, int), { n: 3 });
  same(fitCall({ n: '3.5' }, int), { n: '3.5' }, 'integer: whole ones only');
  const t = { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' }, d: { type: 'string' }, e: { type: 'string' } } };
  same(fitCall({ a: 5, b: true, c: ['x'], d: ['x', 'y'], e: { k: 1 } }, t), { a: '5', b: 'true', c: 'x', d: ['x', 'y'], e: { k: 1 } });
  same(fitCall({ a: '{"k":1}', b: '["x"]' }, t), { a: '{"k":1}', b: '["x"]' }, 'JSON text in a string property stays text');
  const lists = { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } }, any: { type: 'array' }, nums: { type: 'array', items: { type: 'number' } } } };
  same(fitCall({ names: 'one', any: 'x', nums: '[1,"2"]' }, lists), { names: ['one'], any: ['x'], nums: [1, 2] });
  same(fitCall({ names: '["a","b"]' }, lists), { names: ['a', 'b'] });
  same(fitCall({ names: '' }, lists), { names: '' }, 'empty text is not a list of one');
  same(fitCall({ names: '[WIP]' }, lists), { names: ['WIP'] }, 'one word in brackets is a list written without quotes');
  same(fitCall({ names: '[WIP] fix it' }, lists), { names: '[WIP] fix it' }, 'with more words it stays text for the tool to read');
  same(fitCall({ nums: 'one' }, lists), { nums: 'one' }, 'text for a list of numbers: left');
  same(fitCall({ files: { path: '/a' } }, PRESENT), { files: [{ path: '/a' }] }, 'one object for a list of objects');
  same(fitCall({ files: '{"path":"/a"}' }, PRESENT), { files: [{ path: '/a' }] }, 'JSON text of one object');
  same(fitCall({ files: '/a/b.md' }, PRESENT), { files: [{ path: '/a/b.md' }] }, 'text for a list of objects with a main property');
  same(fitCall({ files: ['{"path":"/a","caption":"c"}', '/b'] }, PRESENT), { files: [{ path: '/a', caption: 'c' }, { path: '/b' }] }, 'elements: JSON text and plain text');
  const o = { type: 'object', properties: { opts: { type: 'object', properties: { depth: { type: 'integer' }, tags: { type: 'array', items: { type: 'string' } } } } } };
  same(fitCall({ opts: '{"depth":"2","tags":"x"}' }, o), { opts: { depth: 2, tags: ['x'] } }, 'an object as text, then fitted by its own schema');
  same(fitCall({ opts: { depth: '2' } }, o), { opts: { depth: 2 } });
  same(fitCall({ opts: 'plain' }, o), { opts: 'plain' });
});

// What tools read as plain text themselves where their schema says a list.
const RUN_WITH_SECRETS = { type: 'object', properties: { command: { type: 'string' }, secrets: { type: 'array', items: { type: 'string' } }, description: { type: 'string' }, timeout: { type: 'number' }, max_chars: { type: 'number' } }, required: ['command'] };
const EXPERIMENT_WAIT = { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, group: { type: 'string' }, tag: { type: 'string' }, hours: { type: 'number' } } };
const OEIS = { type: 'object', properties: { terms: { type: 'array', items: { type: ['integer', 'string'] } }, query: { type: 'string' } } };
const FIND_UI = { type: 'object', properties: { query: { type: 'string' }, queries: { type: 'array', items: { type: 'string' } }, k: { type: 'number' }, names: { type: 'array', items: { type: 'string' } } } };
const HTTP_REQUEST = { type: 'object', properties: { method: { type: 'string', enum: ['GET', 'POST'] }, url: { type: 'string' }, headers: { type: 'object', additionalProperties: { type: 'string' } }, body: { description: 'a string, or JSON' } }, required: ['url'] };
const APP_API = { type: 'object', properties: { method: { type: 'string', enum: ['GET', 'POST'] }, path: { type: 'string' }, body: { type: 'object' } }, required: ['method', 'path'] };

test('plain text for a list of text is a list of one only as one word; the tool reads the rest itself', () => {
  same(fitCall({ names: 'comparison' }, FIND_UI), { names: ['comparison'] });
  same(fitCall({ names: '["comparison","versus"]' }, FIND_UI), { names: ['comparison', 'versus'] });
  same(fitCall({ queries: 'day by day itinerary' }, FIND_UI), { queries: 'day by day itinerary' });
  same(fitCall({ queries: 'itinerary' }, FIND_UI), { queries: ['itinerary'] });
  same(fitCall({ names: 'comparison, versus' }, FIND_UI), { names: 'comparison, versus' });
  same(fitCall({ names: 'a;b' }, FIND_UI), { names: 'a;b' });
  same(fitCall({ command: 'x', secrets: 'A_KEY' }, RUN_WITH_SECRETS), { command: 'x', secrets: ['A_KEY'] });
  same(fitCall({ command: 'x', secrets: 'A_KEY, B_KEY' }, RUN_WITH_SECRETS), { command: 'x', secrets: 'A_KEY, B_KEY' });
  same(fitCall({ command: 'x', secrets: 'A_KEY B_KEY' }, RUN_WITH_SECRETS), { command: 'x', secrets: 'A_KEY B_KEY' });
  same(fitCall({ command: 'x', secrets: 'A_KEY,B_KEY' }, RUN_WITH_SECRETS), { command: 'x', secrets: 'A_KEY,B_KEY' });
  same(fitCall({ command: 'x', secrets: '["A_KEY","B_KEY"]' }, RUN_WITH_SECRETS), { command: 'x', secrets: ['A_KEY', 'B_KEY'] });
  same(fitCall({ ids: 'run_1\nrun_2' }, EXPERIMENT_WAIT), { ids: 'run_1\nrun_2' });
  same(fitCall({ ids: 'r1 r2', hours: '2' }, EXPERIMENT_WAIT), { ids: 'r1 r2', hours: 2 });
  same(fitCall({ ids: 'r1' }, EXPERIMENT_WAIT), { ids: ['r1'] });
  same(fitCall({ terms: '1, 2, 3' }, OEIS), { terms: '1, 2, 3' });
  same(fitCall({ terms: '1 1 2 5 14' }, OEIS), { terms: '1 1 2 5 14' });
  same(fitCall({ terms: '[1,1,2,5,14]' }, OEIS), { terms: [1, 1, 2, 5, 14] });
  same(fitCall({ terms: '5' }, OEIS), { terms: '5' }, 'items of two types: text stays');
  const numbers = { type: 'object', properties: { nums: { type: 'array', items: { type: 'number' } }, flags: { type: 'array', items: { type: 'boolean' } } } };
  same(fitCall({ nums: '5', flags: 'true' }, numbers), { nums: '5', flags: 'true' }, 'text for a list of numbers or booleans stays');
  same(fitCall({ nums: '[5,"6"]' }, numbers), { nums: [5, 6] });
});

test('plain text for a list of objects: {main: text} for one line; a text with a new line stays', () => {
  same(fitCall({ files: '/a/b.md' }, PRESENT), { files: [{ path: '/a/b.md' }] });
  same(fitCall({ files: 'my report.pdf' }, PRESENT), { files: [{ path: 'my report.pdf' }] });
  same(fitCall({ files: '/a/b.md\n/a/c.md' }, PRESENT), { files: '/a/b.md\n/a/c.md' });
  same(fitCall({ shots: 'a.png\r\nb.png' }, SHOW_SHOTS), { shots: 'a.png\r\nb.png' });
  same(fitCall({ files: ['/a/b.md\n/a/c.md'] }, PRESENT), { files: [{ path: '/a/b.md\n/a/c.md' }] }, 'an element is one thing');
  same(fitCall({ stuff: '/a/b.md\n/a/c.md' }, PRESENT), { stuff: '/a/b.md\n/a/c.md' }, 'and not taken by elimination either');
});

test('a list given as a list of one text, or a value the schema leaves to anyOf or gives no type, stays as it is', () => {
  for (const [call, schema] of [
    [{ names: ['comparison'] }, FIND_UI],
    [{ queries: ['day by day itinerary'] }, FIND_UI],
    [{ command: 'x', secrets: ['A_KEY, B_KEY'] }, RUN_WITH_SECRETS],
    [{ ids: ['a b'] }, EXPERIMENT_WAIT],
    [{ terms: ['5', 6] }, OEIS],
  ] as [object, object][]) same(fitCall(call, schema), call);
  for (const body of ['{"a":1}', '[1,2]', '5', 'true', 'null', 'a, b\nc', '', { a: '1' }, ['x'], 5, true, null]) {
    same(fitCall({ url: 'https://x.y', method: 'POST', body }, HTTP_REQUEST), { url: 'https://x.y', method: 'POST', body }, `http_request body ${JSON.stringify(body)}`);
    same(fitCall({ url: 'https://x.y', body }, { type: 'object', properties: { url: { type: 'string' }, body: { anyOf: [{ type: 'string' }, { type: 'object' }] } } }), { url: 'https://x.y', body });
  }
  same(fitCall({ method: 'POST', path: '/api/x', body: '{"a":1}' }, APP_API), { method: 'POST', path: '/api/x', body: { a: 1 } }, 'app_api’s body says object: JSON text is read as one');
  same(fitCall({ method: 'POST', path: '/api/x', body: 'plain' }, APP_API), { method: 'POST', path: '/api/x', body: 'plain' });
});

test('R1 renames only when the value can be what the property takes', () => {
  const q = { type: 'object', properties: { queries: { type: 'array', items: { type: 'string' } }, k: { type: 'number' } } };
  same(fitCall({ query: 'itinerary' }, q), { queries: ['itinerary'] });
  same(fitCall({ query: 'day by day itinerary' }, q), { query: 'day by day itinerary' }, 'a sentence: the tool does not take it as a list of one');
  same(fitCall({ query: ['a b', 'c'] }, q), { queries: ['a b', 'c'] });
  same(fitCall({ query: 5 }, q), { query: 5 });
  same(fitCall({ file: 'a\nb' }, PRESENT), { file: 'a\nb' });
  same(fitCall({ file: '/a/b.png' }, PRESENT), { files: [{ path: '/a/b.png' }] });
  const fp = { type: 'object', properties: { file_path: { type: 'string' }, lines: { type: 'number' } }, required: ['file_path'] };
  same(fitCall({ filePath: 'a', Lines: '3' }, fp), { file_path: 'a', lines: 3 });
  same(fitCall({ filePath: ['a', 'b'] }, fp), { filePath: ['a', 'b'] }, 'spelling too: a list is no text');
  same(fitCall({ filePath: { a: 1 } }, fp), { filePath: { a: 1 } });
  same(fitCall({ Lines: 'many', filePath: 'a' }, fp), { file_path: 'a', Lines: 'many' }, 'not a number');
  same(fitCall({ Phase: 'x', url: 'u', label: 'l' }, UI_SHOT), { Phase: 'x', url: 'u', label: 'l' }, 'not one of the enum');
});

test('nested items: {src, title} → {file, label}; "a.png" → {file: "a.png"}; main property rules', () => {
  same(fitCall({ shots: [{ src: 'a.png', title: 'A', theme: 'Dark' }, 'b.png'] }, SHOW_SHOTS), { shots: [{ file: 'a.png', label: 'A', theme: 'dark' }, { file: 'b.png' }] });
  same(fitCall({ screenshots: '[{"image":"a.png","name":"A"}]' }, SHOW_SHOTS), { shots: [{ file: 'a.png', label: 'A' }] });
  same(fitCall({ images: ['a.png', 'b.png'] }, SHOW_SHOTS), { shots: [{ file: 'a.png' }, { file: 'b.png' }] });
  same(fitCall({ shots: 'a.png' }, SHOW_SHOTS), { shots: [{ file: 'a.png' }] });
  same(fitCall({ shots: [{ file: 'a.png', label: 'A', note: 5 }] }, SHOW_SHOTS), { shots: [{ file: 'a.png', label: 'A', note: '5' }] });
  const noMain = { type: 'object', properties: { rows: { type: 'array', items: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } } } } };
  same(fitCall({ rows: 'x' }, noMain), { rows: 'x' }, 'no text property to hold it: left');
  const only = { type: 'object', properties: { rows: { type: 'array', items: { type: 'object', properties: { a: { type: 'number' }, who: { type: 'string' } } } } } };
  same(fitCall({ rows: ['x'] }, only), { rows: [{ who: 'x' }] }, 'its only text property');
  const req = { type: 'object', properties: { rows: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, text: { type: 'string' } }, required: ['text'] } } } };
  same(fitCall({ rows: ['x'] }, req), { rows: [{ text: 'x' }] }, 'the first required text');
});

test('anyOf, oneOf, allOf, $ref and no type: left alone', () => {
  const any = {
    type: 'object',
    properties: { a: { anyOf: [{ type: 'number' }, { type: 'string' }] }, b: { oneOf: [{ type: 'array' }] }, c: { allOf: [{ type: 'number' }] }, d: { $ref: '#/x' }, e: {}, f: { type: ['number', 'string'] } },
  };
  const call = { a: '5', b: '[1]', c: '5', d: '5', e: '[1]', f: '5' };
  same(fitCall(call, any), call);
  const items = { type: 'object', properties: { l: { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'number' }] } } } };
  same(fitCall({ l: 'x' }, items), { l: 'x' }, 'text for a list of anyOf: left');
  same(fitCall({ l: ['5', 6] }, items), { l: ['5', 6] });
  same(wrongIn({ a: [], b: 'x', c: {}, d: 1, e: 1, f: [] }, any), [], 'nothing of these is checked');
  const req = { type: 'object', properties: { a: { anyOf: [{ type: 'string' }] } }, required: ['a'] };
  same(fitCall({ b: 'x' }, req), { b: 'x' }, 'a required property of no kind is not filled by elimination');
});

test('a type that is a list: string or null', () => {
  const s = { type: 'object', properties: { sha: { type: ['string', 'null'] }, n: { type: ['number', 'null'] }, path: { type: 'string' } }, required: ['path', 'sha'] };
  same(fitCall({ path: 'p', sha: null }, s), { path: 'p', sha: null });
  same(fitCall({ path: 'p', sha: 'abc', n: '4' }, s), { path: 'p', sha: 'abc', n: 4 });
  same(wrongIn({ path: 'p', sha: null }, s), []);
  same(wrongIn({ path: 'p' }, s), ['sha is missing']);
  assert.equal(takes(s), '{ sha: string | null, n?: number | null, path: string }');
});

// ---- wrongIn and takes ---------------------------------------------------------------------------------------

test('wrongIn on real schemas', () => {
  same(wrongIn({ files: [{ path: '/a' }] }, PRESENT), []);
  same(wrongIn({}, PRESENT), ['files is missing']);
  same(wrongIn({ paths: ['a'] }, PRESENT), ['files is missing', 'it has no paths']);
  same(wrongIn({ files: [] }, PRESENT), ['files is empty: it needs at least one']);
  same(wrongIn({ files: 'a' }, PRESENT), ['files must be a list, not text']);
  same(wrongIn({ files: [{}] }, PRESENT), ['files[0].path is missing']);
  same(wrongIn({ files: ['a'] }, PRESENT), ['files[0] must be an object, not text']);
  same(wrongIn({ files: [{ path: '  ' }] }, PRESENT), ['files[0].path is empty']);
  same(wrongIn({ files: [{ path: 'a', caption: 5 }] }, PRESENT), ['files[0].caption must be text, not 5']);
  same(wrongIn({ shots: [{ file: 'a', label: 'b', theme: 'x' }] }, SHOW_SHOTS), ['shots[0].theme must be one of "dark", "light", not "x"']);
  same(wrongIn({ url: 'u', phase: 'x', label: 'l' }, UI_SHOT), ['phase must be one of "before", "after", "check", not "x"']);
  same(wrongIn({ url: 'u', phase: 'after', label: 'l', wait_ms: 'abc' }, UI_SHOT), ['wait_ms must be a number, not "abc"']);
  same(wrongIn({ url: 'u', phase: 'after', label: 'l', full_page: 'true' }, UI_SHOT), ['full_page must be true or false, not "true"']);
  same(wrongIn({ url: 'u', phase: 'after', label: 'l', wait_ms: null, theme: null }, UI_SHOT), [], 'null for an optional one is as if it were not given');
  same(wrongIn({ brief: '' }, START_CHILD), ['brief is empty']);
  same(wrongIn({ brief: 'x', tier: 'huge' }, START_CHILD), ['tier must be one of "quick", "standard", "best", "max", not "huge"']);
  same(wrongIn({ text: '' }, REMEMBER), ['text is empty']);
  same(wrongIn({ key: 'k', last: 1.5 }, { type: 'object', properties: { key: { type: 'string' }, last: { type: 'integer' } } }), ['last must be a whole number, not 1.5']);
  same(wrongIn({ first: 1 }, { type: 'object', properties: { x: { type: 'string' } }, required: ['x'] }), ['x is missing', 'it has no first']);
  same(wrongIn({ x: 1, y: 2 }, { type: 'object', properties: { x: { type: 'string' } } }), ['x must be text, not 1'], 'unknown keys alone are no problem');
  same(wrongIn({ list: [1, 2] }, { type: 'object', properties: { list: { type: 'array', minItems: 3, items: { type: 'number' } } } }), ['list has 2: it needs at least 3']);
  same(wrongIn({ list: [] }, { type: 'object', properties: { list: { type: 'array', minItems: 2 } } }), ['list is empty: it needs at least 2']);
});

test('wrongIn: at most 5, 20 elements, values cut to 60 characters on one line', () => {
  const wide = { type: 'object', properties: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`n${i}`, { type: 'number' }])) };
  const w = wrongIn(Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`n${i}`, 'x'])), wide);
  assert.equal(w.length, 5);
  const bad = wrongIn({ files: Array.from({ length: 40 }, () => ({})) }, PRESENT);
  assert.equal(bad.length, 5);
  assert.ok(bad.every((l) => /^files\[\d+\]\.path is missing$/.test(l)));
  const idx = wrongIn({ files: [...Array.from({ length: 20 }, () => ({ path: 'a' })), {}] }, PRESENT);
  same(idx, [], 'only the first 20 are looked at');
  const long = wrongIn({ n: `${'a'.repeat(100)}\nb` }, { type: 'object', properties: { n: { type: 'number' } } })[0];
  assert.ok(!long.includes('\n') && long.length < 100, long);
  const miss = wrongIn({ a: 1, b: 1, c: 1, d: 1, e: 1, extra: 1 }, { type: 'object', properties: Object.fromEntries('abcde'.split('').map((k) => [k, { type: 'string' }])).constructor === Object ? { ...Object.fromEntries('abcde'.split('').map((k) => [k, { type: 'string' }])), q: { type: 'string' } } : {}, required: ['q'] });
  assert.equal(miss.length, 5);
  assert.equal(miss.at(-1), 'it has no extra', 'the line that names unknown keys is kept');
});

test('takes on real schemas', () => {
  assert.equal(takes(PRESENT), '{ files: [{ path: string, caption?: string }] }');
  assert.equal(takes(UI_SHOT), '{ url: string, phase: "before" | "after" | "check", label: string, viewport?: "desktop" | "phone" | "both", full_page?: boolean, wait_ms?: number, theme?: "dark" | "light" }');
  assert.equal(takes(SHOW_SHOTS), '{ shots: [{ file: string, label: string, group?: string, viewport?: "desktop" | "phone", theme?: "dark" | "light", before?: string, note?: string }] }');
  assert.equal(takes(READ_SESSION), '{ key: string, last?: number }');
  assert.equal(takes(START_CHILD), '{ brief: string, agent?: string, model?: string, cwd?: string, worktree?: boolean, title?: string, tier?: "quick" | "standard" | "best" | "max" }');
  assert.equal(takes({ type: 'object', properties: {} }), '{}');
  assert.equal(takes({ type: 'object', properties: { a: { type: 'object' }, b: { type: 'array', items: { type: 'string' } }, c: { type: 'array' }, d: { anyOf: [] }, e: { type: 'integer' }, f: { type: 'array', items: { type: 'object' } } } }), '{ a?: object, b?: string[], c?: any[], d?: any, e?: number, f?: object[] }');
  assert.equal(takes({ type: 'object', properties: { e: { type: 'string', enum: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] }, l: { type: 'array', items: { type: 'string', enum: ['a', 'b'] } } } }), '{ e?: "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | …, l?: ("a" | "b")[] }');
  assert.equal(takes({ type: 'object', properties: { o: { type: 'object', properties: { x: { type: 'string' } }, required: ['x'] } } }), '{ o?: { x: string } }', 'objects below the first level are shown in full when it fits');
  assert.equal(takes({ type: 'string' }), 'string');
  assert.equal(takes(undefined), 'any');
});

test('takes: over 1,200 characters it collapses, then keeps the first level, then cuts', () => {
  const inner = (n: number) => ({ type: 'object', properties: Object.fromEntries(Array.from({ length: n }, (_, i) => [`field_number_${i}`, { type: 'string', description: 'ignored' }])) });
  const mid = takes({ type: 'object', properties: { a: inner(30), b: { type: 'array', items: inner(30) }, c: { type: 'string' } }, required: ['a'] });
  assert.equal(mid, '{ a: object, b?: [object], c?: string }');
  const first = { type: 'object', properties: Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`property_${i}`, { type: 'array', items: { type: 'object', properties: { x: { type: 'string' } } } }])) };
  const t = takes(first);
  assert.ok(t.length <= 1200 && t.endsWith('…'), `${t.length}`);
  assert.ok(t.startsWith('{ property_0?: list'), t.slice(0, 60));
  const mild = { type: 'object', properties: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`property_${i}`, { type: 'array', items: { type: 'object', properties: { x: { type: 'string' } } } }])) };
  const m = takes(mild);
  assert.ok(m.length <= 1200 && !m.endsWith('…') && m.includes('[object]'), m);
});

test('misfitNote and checkArgs say what the tool takes', () => {
  const note = misfitNote('show_screenshots', SHOW_SHOTS, ['shots is empty: it needs at least one']);
  assert.equal(note, `${MISFIT} show_screenshots takes: shots is empty: it needs at least one. It takes ${takes(SHOW_SHOTS)}. Call it again that way.`);
  assert.ok(note.startsWith(MISFIT) && misfitted(note));
  assert.ok(!misfitted('No such file.'));
  const said = checkArgs({ name: 'present_files', parameters: PRESENT }, { files: 'x' }, takes)!;
  assert.equal(said, `present_files did not run: files must be a list. It takes { files: [{ path: string, caption?: string }] }. Call it again that way.`);
  assert.ok(!said.includes('"files":[]'), 'no example with an empty list');
  assert.equal(checkArgs({ name: 'present_files', parameters: PRESENT }, { files: [] }, takes), null);
  const miss = checkArgs({ name: 'read_session', parameters: READ_SESSION }, {}, takes)!;
  assert.ok(miss.startsWith('read_session did not run: key is missing (string)') && miss.endsWith('It takes { key: string, last?: number }. Call it again that way.'), miss);
});

// ---- the notes taken off for people -------------------------------------------------------------------------------

const SCHEMA = '{"type":"object","properties":{"shots":{"type":"array"}},"required":["shots"]}';
const NOTE_A = `\n\nThis tool's input schema was not in your prompt when you called it. The input schema is: ${SCHEMA}\nIf your input does not match this schema, correct it and call the tool again. If it matches, the error above has another cause. If the corrected call fails the same way, call ToolSearch with query "select:mcp__hydor__show_screenshots" to load the tool, then call it again.`;
const NOTE_A2 = `\n\nThis tool's input schema was not in your prompt when you called it. If the error above is about the input, call ToolSearch with query "select:mcp__hydor__show_screenshots" to load the tool, then call it again.`;
const NOTE_B = (ref: boolean) =>
  `\n\nThis tool's schema was not sent to the API — it was not in the discovered-tool set derived from message history. Without the schema in your prompt, typed parameters (arrays, numbers, booleans) get emitted as strings and the client-side parser rejects them. Load the tool first: call ToolSearch with query "select:Monitor", then retry this call.${ref ? ` For reference, this tool's input schema is: ${SCHEMA}` : ''}`;
const APP = misfitNote('show_screenshots', SHOW_SHOTS, ['shots is empty: it needs at least one']);
const ERR = 'shots is empty.';

test('forPeople takes off each of Claude Code’s notes and the app’s own', () => {
  for (const [name, note] of [['A', NOTE_A], ['A2', NOTE_A2], ['B', NOTE_B(true)], ['B without reference', NOTE_B(false)]] as const) {
    assert.equal(forPeople(ERR + note), ERR, name);
    assert.equal(forPeople(`<tool_use_error>${ERR}${note}</tool_use_error>`), ERR, `${name} wrapped`);
    assert.equal(forPeople(`${ERR}${note}\n`), ERR, `${name} then a newline`);
  }
  assert.equal(forPeople(`<tool_use_error>${ERR}${NOTE_B(true)}</tool_use_error>`), ERR);
  assert.equal(forPeople(APP), '');
  assert.equal(forPeople(`${ERR}\n\n${APP}`), ERR);
  assert.equal(forPeople(`${ERR}\n\n${APP}${NOTE_A}`), ERR, 'the app’s note, then Claude Code’s');
  assert.equal(forPeople(`${ERR}\n\n${APP}${NOTE_A2}${NOTE_B(true)}`), ERR, 'both of Claude Code’s');
  assert.equal(forPeople(`<tool_use_error>${APP}${NOTE_B(true)}</tool_use_error>`), '', 'nothing left');
  assert.equal(forPeople(`${ERR}${NOTE_A}`.trimEnd() + '   \n'), ERR);
  assert.equal(forPeople(NOTE_A.trimStart()), '', 'a note alone');
  assert.equal(forPeople('<tool_use_error>No such tool</tool_use_error>'), 'No such tool');
});

test('forPeople leaves alone what only quotes a note, and texts with none (the same string)', () => {
  const quoted = [
    `Found in the transcript:${NOTE_A}\nand then the model went on to do something else.`,
    `${ERR}${NOTE_B(true)} and more after it`,
    `${ERR}${NOTE_A2}x`,
    `${ERR}${NOTE_A2.replace('then call it again.', 'then call it later.')}`,
    `${ERR}${NOTE_A.replace('If it matches', 'If it fits')}`,
    `${ERR}${NOTE_B(true).replace('Load the tool first', 'Load it')}`,
    `${ERR}\n\n${APP}\nand the rest`,
    `grep says: "${MISFIT} x takes: y. It takes {}. Call it again that way." in a file`,
    `${ERR}\n\nThis tool's input schema was not in your prompt when you called it.`,
    `a <tool_use_error>x</tool_use_error> b`,
    '',
    'plain',
  ];
  for (const t of quoted) {
    const out = forPeople(t);
    assert.ok(out === t, `unchanged: ${t.slice(0, 80)}`);
  }
  const note = `${ERR}${NOTE_A2}`;
  assert.equal(forPeople(`before ${NOTE_A2.trim()} in the middle\n\n${note}`), `before ${NOTE_A2.trim()} in the middle\n\n${ERR}`, 'a quoted one in the middle stays; the one at the end goes');
  assert.ok(!misfitted(`${ERR}${NOTE_A2}`));
  assert.ok(misfitted(`${ERR}\n\n${APP}${NOTE_A2}`));
});

test('forPeople on 300 KB of text in under 50 ms', () => {
  const big = 'a line of output that goes on and on\n'.repeat(8500);
  assert.ok(big.length > 300_000);
  const cases = [big, big + NOTE_A2, `<tool_use_error>${big}${NOTE_B(true)}</tool_use_error>`, big + NOTE_A2.repeat(40), `${big}\n\n${APP}${NOTE_A}`, (NOTE_A2 + big).repeat(1), big.replace(/\n/g, ' ')];
  for (const c of cases) {
    const t0 = performance.now();
    const out = forPeople(c);
    const ms = performance.now() - t0;
    assert.ok(ms < 50, `${ms.toFixed(1)} ms`);
    if (c.includes(NOTE_A2) || c.includes('<tool_use_error>') || c.includes(APP)) assert.ok(out.length <= c.length);
  }
  assert.equal(forPeople(big + NOTE_A2), big.trimEnd());
  const t0 = performance.now();
  misfitted(big + NOTE_A2);
  assert.ok(performance.now() - t0 < 50);
});

// ---- a sweep over the tools' own schemas ---------------------------------------------------------------------------

/** A call that fits a schema, by its shape. */
function sample(s: any, depth = 0): unknown {
  if (s.enum?.length) return s.enum[0];
  const types = (Array.isArray(s.type) ? s.type : [s.type]).filter((x: string) => x && x !== 'null');
  const t = (types.length === 1 ? types[0] : undefined) as string | undefined;
  if (t === 'string') return 'x1';
  if (t === 'number' || t === 'integer') return 3;
  if (t === 'boolean') return true;
  if (t === 'array') return depth > 3 || sample(s.items ?? {}, depth + 1) === undefined ? [] : Array.from({ length: Math.max(1, s.minItems ?? 1) }, () => sample(s.items, depth + 1));
  if (t === 'object') return Object.fromEntries(Object.entries(s.properties ?? {}).filter(([k]) => depth < 3 || (s.required ?? []).includes(k)).map(([k, v]) => [k, sample(v, depth + 1)]).filter(([, v]) => v !== undefined));
  return undefined;
}

/** The same call as a model unsure of the schema sends it: lists and objects as JSON text, numbers and booleans as text. */
function spoil(v: unknown, s: any): unknown {
  const types = (Array.isArray(s?.type) ? s.type : [s?.type]).filter((x: string) => x && x !== 'null');
  const t = types.length === 1 ? types[0] : undefined;
  if (s?.anyOf || s?.oneOf || s?.allOf || s?.$ref) return v;
  if (t === 'array' || t === 'object') return JSON.stringify(v);
  if (t === 'number' || t === 'integer' || t === 'boolean') return String(v);
  return v;
}

function toolsOf(): [string, any][] {
  const lists: { name: string; inputSchema?: unknown; parameters?: unknown }[][] = [TOOLS, PROC_TOOLS];
  return lists.flatMap((l) => l.map((t): [string, any] => [t.name, t.inputSchema ?? t.parameters]));
}

test('sweep: every static tool schema — its sample call fits, a spoiled one is put right, and takes says it', async () => {
  const tools = toolsOf();
  assert.ok(tools.length >= 10, `only ${tools.length} tools found`);
  let spoiled = 0;
  for (const [name, schema] of tools) {
    if (!schema || typeof schema !== 'object') continue;
    const call = sample(schema) as Record<string, unknown>;
    same(fitCall(call, schema), call, `${name}: a call that fits is left as it is`);
    assert.deepEqual(wrongIn(call, schema), [], `${name}: nothing wrong with its sample`);
    const t = takes(schema);
    assert.ok(t.length > 0 && t.length <= 1200, `${name}: takes is ${t.length} long`);
    const props = schema.properties ?? {};
    const bad = Object.fromEntries(Object.entries(call).map(([k, v]) => [k, spoil(v, props[k])]));
    if (JSON.stringify(bad) !== JSON.stringify(call)) spoiled++;
    same(fitCall(bad, schema), call, `${name}: ${JSON.stringify(bad).slice(0, 120)}`);
    // A property under another spelling.
    const keys = Object.keys(call);
    if (keys.length === 1 && /^[a-z]+$/.test(keys[0])) same(fitCall({ [keys[0].toUpperCase()]: call[keys[0]] }, schema), call, `${name}: upper case`);
  }
  console.log(`  (sweep: ${tools.length} tools, ${spoiled} with something to put right)`);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
