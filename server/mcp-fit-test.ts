// Script test for the app's tools as Antigravity CLI is offered them (server/mcp-fit.ts): which tools are offered when they do not
// all fit in what its model is shown (the ones that matter most first, then the smallest, never over the budget with the call_tool
// that calls the rest counted), and call_tool itself: its description, what it says of a tool with no arguments, the arguments it
// takes (JSON in a string, "{}", an object), the names a tool may be called by, and its errors.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/mcp-fit-test.ts && DATA_DIR=/tmp/hydor-test-mcp-fit node dist/dev/mcp-fit-test.js
import assert from 'node:assert/strict';
import { argumentsOf, callTool, CALL_TOOL, FIRST, fitTools, OFFERED_CHARS, type FitTool } from './mcp-fit.ts';

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

type T = FitTool<unknown>;
/** A tool of about `size` characters as the model is shown it (name, description and schema). */
const tool = (name: string, size = 100): T => {
  const t: T = { name, description: '', inputSchema: { type: 'object', properties: {} }, run: async (a) => ({ ran: name, a }) };
  const pad = size - JSON.stringify({ name, description: '', parameters: t.inputSchema }).length;
  t.description = 'x'.repeat(Math.max(0, pad));
  return t;
};
/** What the model is shown of a tool: the same figure the module counts. */
const size = (t: Pick<T, 'name' | 'description' | 'inputSchema'>) => JSON.stringify({ name: t.name, description: t.description, parameters: t.inputSchema }).length;
const shown = (offered: T[], left: T[]) => offered.reduce((n, t) => n + size(t), 0) + (left.length ? size(callTool(left)) : 0);
const names = (ts: T[]) => ts.map((t) => t.name);

/** A list's invariants: every tool once in the list's order, offered or left, and what is shown within the budget. */
function check(tools: T[], max: number, label: string) {
  const { offered, left } = fitTools(tools, max);
  assert.equal(offered.length + left.length, tools.length, `${label}: every tool once`);
  assert.deepEqual(names(tools.filter((t) => offered.includes(t) || left.includes(t))), names(tools), label);
  assert.deepEqual(names(offered), names(tools.filter((t) => offered.includes(t))), `${label}: offered in the list's order`);
  assert.deepEqual(names(left), names(tools.filter((t) => left.includes(t))), `${label}: left in the list's order`);
  for (const t of offered) assert.ok(!left.includes(t), `${label}: ${t.name} is in both`);
  return { offered, left };
}

test('all that fit are offered, none left, the list as it is', () => {
  const tools = [tool('a', 500), tool('b', 1500), tool('c', 800)];
  const r = fitTools(tools);
  assert.deepEqual(names(r.offered), ['a', 'b', 'c']);
  assert.deepEqual(r.left, []);
  // Exactly the budget still fits; one more character does not.
  const total = tools.reduce((n, t) => n + size(t), 0);
  assert.deepEqual(fitTools(tools, total).left, []);
  assert.ok(fitTools(tools, total - 1).left.length > 0);
  assert.deepEqual(fitTools([], 10), { offered: [], left: [] });
  assert.equal(OFFERED_CHARS, 32_000);
});

test('too many: the tools that matter most first, in their own order, then the smallest', () => {
  // Every tool 3,000 characters, room for about nine: the FIRST ones are offered whatever order the list has them in.
  const first = ['web_search', 'start_child_session', 'show_screenshots', 'child_sessions', 'recall', 'read_page'];
  const filler = Array.from({ length: 20 }, (_, i) => tool(`other_${i}`, 3000));
  const tools = [...filler.slice(0, 10), ...first.map((n) => tool(n, 3000)), ...filler.slice(10)];
  const { offered, left } = check(tools, OFFERED_CHARS, 'big');
  for (const n of first) assert.ok(names(offered).includes(n), `${n} is offered`);
  assert.ok(offered.length >= 9 && offered.length <= 10, `${offered.length} offered`);
  assert.equal(offered.length + left.length, 26);
  // Room for three: the first three by rank, not by position (start_child_session, then web_search, then read_page).
  const three = fitTools(first.map((n) => tool(n, 10_000)).reverse(), 32_000);
  assert.deepEqual(names(three.offered).sort(), ['start_child_session', 'web_search', 'child_sessions'].sort(), 'by rank: start_child_session (0), child_sessions (1), web_search (5)');
  // After those the smallest, whatever their order: the others are tried smallest first.
  const rest = [tool('big_one', 9000), tool('small_one', 200), tool('mid_one', 2000), tool('start_child_session', 12_000), tool('web_search', 12_000)];
  const r = fitTools(rest, 28_000);
  assert.deepEqual(names(r.offered), ['small_one', 'mid_one', 'start_child_session', 'web_search'].filter((n) => names(r.offered).includes(n)));
  assert.ok(names(r.offered).includes('start_child_session') && names(r.offered).includes('web_search'), 'the ones that matter most');
  assert.ok(names(r.offered).includes('small_one') && names(r.offered).includes('mid_one'));
  assert.deepEqual(names(r.left), ['big_one'], 'the largest of the rest is left');
});

test('what is offered with call_tool is never over the budget: many small, a few huge, names only', () => {
  const many = Array.from({ length: 400 }, (_, i) => tool(`small_tool_${i}`, 120 + (i % 7) * 10));
  const m = check(many, OFFERED_CHARS, 'many small');
  assert.ok(m.left.length > 0 && m.offered.length > 100);
  assert.ok(shown(m.offered, m.left) <= OFFERED_CHARS, `${shown(m.offered, m.left)} shown`);
  // The smallest are the ones offered.
  assert.ok(Math.max(...m.offered.map(size)) <= Math.min(...m.left.map(size)) + 0, 'every one offered is no larger than any left');

  const huge = Array.from({ length: 6 }, (_, i) => tool(`huge_${i}`, 19_000));
  const h = check(huge, OFFERED_CHARS, 'few huge');
  assert.equal(h.offered.length, 1, 'one fits');
  assert.ok(shown(h.offered, h.left) <= OFFERED_CHARS);

  // Names only: no description, no schema; the call_tool that lists them all has to fit too.
  const bare = Array.from({ length: 1500 }, (_, i): T => ({ name: `tool_${i}`, description: '', inputSchema: {}, run: async () => 'x' }));
  const b = check(bare, OFFERED_CHARS, 'names only');
  assert.ok(b.left.length > 0 && b.offered.length > 0);
  assert.ok(shown(b.offered, b.left) <= OFFERED_CHARS, `${shown(b.offered, b.left)} shown`);
  // A budget of a few thousand: the same.
  for (const max of [8000, 20_000]) {
    const r = check(many, max, `max ${max}`);
    assert.ok(shown(r.offered, r.left) <= max, `max ${max}: ${shown(r.offered, r.left)}`);
  }
  // Where call_tool alone, naming all 400, is more than the budget, nothing else is offered (it cannot be kept to the budget).
  const tiny = fitTools(many, 3000);
  assert.deepEqual(tiny.offered, []);
  assert.equal(tiny.left.length, 400);
});

test('the browser’s and computer use’s tools come right after the web’s, before answer cards, memory and the wiki', () => {
  const steps = ['browser_open', 'browser_act', 'browser_read', 'browser_tabs', 'browser_ask_user', 'browser_upload', 'computer_screenshot', 'computer_act'];
  for (const n of steps) {
    assert.ok(FIRST.indexOf(n) > FIRST.indexOf('read_page'), `${n} after read_page`);
    assert.ok(FIRST.indexOf(n) < FIRST.indexOf('find_ui'), `${n} before find_ui`);
  }
  // The sizes the app's tools had in a desktop session with the browser and computer use on (2026-12-01), and 110 others.
  const sizes: Record<string, number> = {
    start_child_session: 4351, child_sessions: 379, message_child: 419, step_up_child: 583, web_search: 3714, read_page: 757,
    browser_open: 890, browser_act: 2591, browser_read: 1171, browser_tabs: 340, browser_ask_user: 613, browser_upload: 594,
    computer_screenshot: 431, computer_act: 4311, find_ui: 1831, find_media: 1796, present_files: 1178, show_screenshots: 1821,
    read_document: 948, recall: 491, remember: 2133, memory_search: 1137, wiki_search: 2359, wiki_read: 1573, app_guide: 1054,
    find_apps: 1107, list_connections: 334, run_with_secrets: 1183, read_session: 393,
  };
  const tools = [...Object.entries(sizes).map(([n, s]) => tool(n, s)), ...Array.from({ length: 110 }, (_, i) => tool(`other_${i}`, 1000 + ((i * 37) % 4000)))];
  const desk = check(tools, OFFERED_CHARS, 'desktop');
  for (const n of [...steps, 'start_child_session', 'child_sessions', 'web_search', 'read_page']) assert.ok(names(desk.offered).includes(n), `${n} is offered`);
  assert.ok(shown(desk.offered, desk.left) <= OFFERED_CHARS);
  // They take the room of tools ranked after them, which call_tool still reaches; without them those are offered again.
  assert.ok(names(desk.left).includes('remember'));
  const plain = check(tools.filter((t) => !steps.includes(t.name)), OFFERED_CHARS, 'no browser or computer use');
  assert.ok(names(plain.offered).includes('remember'));
});

test('a tool that matters most but is too large is passed over, and the next is tried', () => {
  const tools = [tool('start_child_session', 40_000), tool('child_sessions', 500), tool('web_search', 31_900), tool('read_page', 700), tool('plain', 300)];
  const { offered, left } = check(tools, OFFERED_CHARS, 'passed over');
  assert.ok(!names(offered).includes('start_child_session'), 'too large for the room');
  assert.ok(names(left).includes('start_child_session'));
  assert.ok(names(offered).includes('child_sessions'), 'the next of them');
  assert.ok(shown(offered, left) <= OFFERED_CHARS);
  // One that fits only when the others were not taken first is offered first: rank decides.
  const two = fitTools([tool('web_search', 20_000), tool('start_child_session', 20_000)], OFFERED_CHARS);
  assert.deepEqual(names(two.offered), ['start_child_session']);
  assert.deepEqual(names(two.left), ['web_search']);
});

test('the lists are the same tools as were given, in their order, and nothing is changed', () => {
  const tools = Array.from({ length: 150 }, (_, i) => tool(i % 9 === 0 ? 'recall' + i : `t${i}`, 400 + (i % 5) * 120));
  for (const t of tools) {
    Object.freeze(t.inputSchema);
    Object.freeze(t);
  }
  Object.freeze(tools);
  const before = tools.map((t) => [t.name, t.description.length]);
  const r = fitTools(tools);
  assert.deepEqual(tools.map((t) => [t.name, t.description.length]), before);
  assert.ok(r.left.length > 0);
  for (const t of [...r.offered, ...r.left]) assert.ok(tools.includes(t), 'the very tool given');
  assert.deepEqual(names([...r.offered, ...r.left].sort((a, b) => tools.indexOf(a) - tools.indexOf(b))), names(tools));
  // call_tool does not touch what is left either.
  const left = Object.freeze([...r.left]) as T[];
  callTool(left);
  assert.equal(left.length, r.left.length);
});

test('property: random lists keep to the budget, hold every tool once, and leave only tools that no longer fit', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const FIRSTISH = ['start_child_session', 'web_search', 'read_page', 'recall', 'show_screenshots', 'goal_report'];
  for (let k = 0; k < 150; k++) {
    const n = 1 + Math.floor(rnd() * 120);
    const tools: T[] = [];
    for (let i = 0; i < n; i++) {
      const nm = rnd() < 0.08 ? FIRSTISH[Math.floor(rnd() * FIRSTISH.length)] + (tools.some((t) => t.name === FIRSTISH[0]) ? '' : '') : `tool_${i}`;
      if (tools.some((t) => t.name === nm)) continue;
      tools.push(tool(nm, 60 + Math.floor(rnd() ** 3 * 14_000)));
    }
    const max = 2000 + Math.floor(rnd() * 40_000);
    const { offered, left } = check(tools, max, `list ${k}`);
    if (!left.length) {
      assert.ok(tools.reduce((s, t) => s + size(t), 0) <= max, `list ${k}: all offered only when they fit`);
      continue;
    }
    const floor = size(callTool(tools));
    if (floor > max) continue; // call_tool alone, with every name, does not fit: nothing can
    assert.ok(shown(offered, left) <= max, `list ${k}: ${shown(offered, left)} shown of ${max}`);
    // Every one left would not have fitted beside the rest.
    const room = max - shown(offered, left);
    for (const t of left) assert.ok(size(t) - (t.name.length + 2) > room, `list ${k}: ${t.name} (${size(t)}) would fit in ${room}`);
  }
});

test('call_tool: its description names each tool left, in order of name; its schema asks for the tool', () => {
  const left = [tool('zeta'), tool('alpha'), tool('mid_tool')];
  const t = callTool(left);
  assert.equal(t.name, CALL_TOOL);
  assert.equal(CALL_TOOL, 'call_tool');
  for (const n of ['zeta', 'alpha', 'mid_tool']) assert.ok(t.description.includes(n), n);
  assert.match(t.description, /They are: alpha, mid_tool, zeta\.$/);
  assert.deepEqual(names(left), ['zeta', 'alpha', 'mid_tool'], 'the list is not sorted in place');
  assert.deepEqual((t.inputSchema as any).required, ['tool']);
  assert.deepEqual(Object.keys((t.inputSchema as any).properties), ['tool', 'arguments']);
  assert.equal((t.inputSchema as any).properties.arguments.type, 'string');
  assert.equal('annotations' in t, false);
});

test('call_tool with no arguments says what the tool does and takes, and runs nothing', async () => {
  const calls: unknown[] = [];
  const schema = { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] };
  const show: T = { name: 'show_html', description: 'Shows a page.', inputSchema: schema, run: async (a) => (calls.push(a), 'shown') };
  const t = callTool([show, tool('other')]);
  for (const a of [{ tool: 'show_html' }, { tool: 'show_html', arguments: undefined }, { tool: 'show_html', arguments: null }, { tool: 'show_html', arguments: '' }]) {
    const said = await t.run(a);
    assert.equal(said, `show_html: Shows a page.\n\nIt takes (JSON schema): ${JSON.stringify(schema)}`, JSON.stringify(a));
  }
  assert.equal(calls.length, 0);
  // "{}" is a call, with nothing in it.
  assert.equal(await t.run({ tool: 'show_html', arguments: '{}' }), 'shown');
  assert.deepEqual(calls, [{}]);
});

test('call_tool with arguments: a JSON string, "{}" or a plain object calls the tool with them, and returns what it returns, an error and images as they are', async () => {
  const calls: Record<string, any>[] = [];
  const image = { type: 'image', data: 'AAAA', mimeType: 'image/png' };
  const withImages = { text: 'a screenshot', images: [image] };
  const boom = new Error('the page failed');
  const tools: T[] = [
    { name: 'show_html', description: 'd', inputSchema: {}, run: async (a) => (calls.push(a), `shown ${a.title ?? ''}`) },
    { name: 'shot', description: 'd', inputSchema: {}, run: async () => withImages },
    { name: 'fails', description: 'd', inputSchema: {}, run: async () => Promise.reject(boom) },
    { name: 'none', description: 'd', inputSchema: {}, run: async (a) => (calls.push(a), 'ok') },
  ];
  const t = callTool(tools);
  assert.equal(await t.run({ tool: 'show_html', arguments: '{"title":"T","n":[1,2]}' }), 'shown T');
  assert.deepEqual(calls.at(-1), { title: 'T', n: [1, 2] });
  assert.equal(await t.run({ tool: 'show_html', arguments: { title: 'U' } }), 'shown U');
  assert.deepEqual(calls.at(-1), { title: 'U' });
  assert.equal(await t.run({ tool: 'none', arguments: '{}' }), 'ok');
  assert.deepEqual(calls.at(-1), {});
  assert.equal(await t.run({ tool: 'none', arguments: {} }), 'ok');
  assert.equal(await t.run({ tool: '  show_html ', arguments: '{"title":"V"}' }), 'shown V', 'a name with spaces round it');
  // Whatever the tool returns, a result with images, or its error, comes through itself.
  assert.equal(await t.run({ tool: 'shot', arguments: '{}' }), withImages);
  await assert.rejects(t.run({ tool: 'fails', arguments: '{}' }), (e) => e === boom);
});

test('call_tool takes the tool by the name the agent sees it under: mcp_hydor_x and hydor__x too', async () => {
  const calls: string[] = [];
  const x: T = { name: 'show_html', description: 'd', inputSchema: {}, run: async () => (calls.push('show_html'), 'ok') };
  const t = callTool([x]);
  for (const name of ['show_html', 'mcp_hydor_show_html', 'hydor__show_html', 'hydor_show_html']) assert.equal(await t.run({ tool: name, arguments: '{}' }), 'ok', name);
  assert.equal(calls.length, 4);
  // The name is only a prefix away: a tool whose own name holds "hydor" is not cut.
  const own: T = { name: 'my_hydor_tool', description: 'd', inputSchema: {}, run: async () => 'mine' };
  assert.equal(await callTool([own]).run({ tool: 'my_hydor_tool', arguments: '{}' }), 'mine');
  assert.equal(await callTool([own]).run({ tool: 'mcp_hydor_my_hydor_tool', arguments: '{}' }), 'mine');
  // With no arguments by those names too.
  assert.match(String(await t.run({ tool: 'mcp_hydor_show_html' })), /^show_html: d/);
});

test('call_tool says what is wrong: an unknown tool, arguments that are no JSON, arguments that are no object', async () => {
  const calls: unknown[] = [];
  const t = callTool([
    { name: 'web_search', description: 'd', inputSchema: {}, run: async (a) => (calls.push(a), 'ok') },
    { name: 'read_page', description: 'd', inputSchema: {}, run: async (a) => (calls.push(a), 'ok') },
  ]);
  const unknown = 'There is no tool “nope” to call this way. They are: read_page, web_search.';
  await assert.rejects(t.run({ tool: 'nope', arguments: '{}' }), { message: unknown });
  await assert.rejects(t.run({ tool: 'nope' }), { message: unknown });
  await assert.rejects(t.run({ tool: 'mcp_hydor_nope' }), { message: unknown }, 'named without its prefix');
  await assert.rejects(t.run({}), { message: 'There is no tool “” to call this way. They are: read_page, web_search.' });
  await assert.rejects(t.run({ tool: 'start_child_session' }), /There is no tool “start_child_session”/, 'one that is offered itself is not this one’s');
  // Not JSON.
  for (const bad of ['{"q": }', 'query', "{'q':1}", '{"q":1']) {
    await assert.rejects(t.run({ tool: 'web_search', arguments: bad }), (e: Error) => /^The arguments of web_search are not JSON \(.+\): give them as one JSON object in a string\.$/.test(e.message), bad);
  }
  // JSON, but no object: an array (in a string or as it is), a number, a string, null.
  const notObject = 'The arguments of web_search must be one JSON object.';
  for (const bad of ['[1,2]', '[]', '5', '"text"', 'null', 'true', [1, 2], [], 5, true]) {
    await assert.rejects(t.run({ tool: 'web_search', arguments: bad }), { message: notObject }, JSON.stringify(bad));
  }
  assert.equal(calls.length, 0, 'the tool was never run');
  assert.deepEqual(argumentsOf('{"a":1}'), { a: 1 });
  assert.deepEqual(argumentsOf({ a: 1 }), { a: 1 });
  assert.throws(() => argumentsOf('[1]'), { message: 'The arguments of the tool must be one JSON object.' });
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack ?? e}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
