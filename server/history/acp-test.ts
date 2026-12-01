// Script tests for how an ACP agent's updates read back as a timeline (server/history/acp.ts), for what Hermes Agent and Pi
// (through pi-acp) send: a terminal the agent runs itself reports its output in the update's _meta, and Hermes puts blank lines
// before what it says after a tool call. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/history/acp-test.ts && node dist/dev/acp-test.js
import assert from 'node:assert/strict';
import { AcpParser } from './acp.ts';

const p = new AcpParser({ retain: true, collectChunks: false });
const t0 = Date.parse('2026-11-10T10:00:00.000Z');
const update = (u: object, n: number) => ({ t: 'update', ts: t0 + n * 100, u });
for (const l of [
  { t: 'meta', ts: t0, agent: 'pi', name: 'Pi', cwd: '/tmp' },
  { t: 'prompt', ts: t0 + 100, id: 'p1', text: 'List it' },
  // Pi: a terminal the agent runs itself; the content names it, the output comes in _meta, in pieces and at the end.
  update({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'ls -la', kind: 'execute', status: 'pending', content: [{ type: 'terminal', terminalId: 'c1' }], _meta: { terminal_info: { terminal_id: 'c1' } } }, 2),
  update({ sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'in_progress', _meta: { terminal_output: { terminal_id: 'c1', data: 'one\n' } } }, 3),
  update({ sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'completed', _meta: { terminal_output: { terminal_id: 'c1', data: 'two\n' }, terminal_exit: { terminal_id: 'c1', exit_code: 0, signal: null } } }, 4),
  // Hermes: blank lines before the words after a tool call; a chunk of nothing but blank lines opens nothing.
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '\n\n' } }, 5),
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '\n\nDone' } }, 6),
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: ' and dusted.\n\nBye' } }, 7),
  { t: 'end', ts: t0 + 800, stopReason: 'end_turn' },
].map((x) => JSON.stringify(x)))
  p.feed(l);

const tool = p.items.find((i) => i.kind === 'tool') as any;
assert.equal(tool.tool.output, 'one\ntwo\n', 'the terminal’s output, not a note that there is a terminal');
assert.equal(tool.tool.status, 'ok');
const said = p.items.filter((i) => i.kind === 'assistant') as any[];
assert.equal(said.length, 1);
assert.equal(said[0].text, 'Done and dusted.\n\nBye', 'a message starts at its first word, and keeps its own blank lines');

// A Hydor subagent's news that joined the running turn (a prompt line with joined: true) is part of that turn.
{
  const NEWS = '[Reply from the Hydor subagent "Count words" (claude:abc, Claude Code · sonnet)]\n42 words.';
  const read = (lines: object[]) => {
    const q = new AcpParser({ retain: true, collectChunks: false });
    for (const l of lines) q.feed(JSON.stringify(l));
    return q;
  };
  const users = (q: AcpParser) => q.items.filter((i) => i.kind === 'user') as any[];
  const turns = (q: AcpParser) => q.items.filter((i) => i.kind === 'turn') as any[];
  const step = (n: number) => update({ sessionUpdate: 'tool_call', toolCallId: `s${n}`, title: 'ls', kind: 'execute', status: 'completed' }, n);

  // In an open turn: the turn goes on, keeps its start, and the news is a line of it.
  const open = read([
    { t: 'meta', ts: t0, agent: 'console', name: 'Custom', cwd: '/tmp' },
    { t: 'prompt', ts: t0 + 1000, id: 'p1', text: 'Count the words' },
    update({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'wc', kind: 'execute', status: 'completed' }, 20),
    { t: 'prompt', ts: t0 + 5000, id: 'n1', text: NEWS, joined: true },
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Thanks, 42 it is.' } }, 70),
    { t: 'end', ts: t0 + 9000, stopReason: 'end_turn' },
  ]);
  const [first, news] = users(open);
  assert.equal(first.text, 'Count the words');
  assert.equal(first.meta, undefined);
  assert.equal(news.text, NEWS);
  assert.equal(news.meta, 'queued', 'a line of the turn, not its beginning');
  assert.equal(news.turn, 'n1', 'Custom cuts its conversation from here under the news’ id');
  assert.equal(turns(open).length, 1, 'one turn');
  assert.equal(turns(open)[0].durationMs, 8000, 'counted from the first prompt');
  assert.equal(turns(open)[0].status, 'completed');
  assert.equal(open.stats.userMessages, 1, 'the news is no message of the person’s');
  assert.equal(open.stats.turns, 1);
  // The reply is the text after it, in the same turn.
  const reply = open.items.find((i) => i.kind === 'assistant') as any;
  assert.equal(reply.text, 'Thanks, 42 it is.');
  assert.equal(reply.turn, 'n1', 'what follows the news goes by its id, where Custom can cut');
  assert.equal(turns(open)[0].id, 'turn:n1');
  assert.deepEqual(open.items.filter((i) => i.kind === 'tool').map((i) => i.turn), ['p1'], 'what came before it keeps the prompt’s');
  const order = open.items.map((i) => i.kind);
  assert.ok(order.indexOf('user') < order.indexOf('tool') && order.lastIndexOf('user') > order.indexOf('tool'), 'in order');

  // With no turn open it begins one, as any prompt.
  const alone = read([
    { t: 'meta', ts: t0, agent: 'console', name: 'Custom', cwd: '/tmp' },
    { t: 'prompt', ts: t0 + 1000, id: 'n1', text: NEWS, joined: true },
    step(20),
    { t: 'end', ts: t0 + 4000, stopReason: 'end_turn' },
  ]);
  const [only] = users(alone);
  assert.equal(only.meta, undefined, 'it begins the turn');
  assert.equal(only.turn, 'n1');
  assert.equal(turns(alone).length, 1);
  assert.equal(turns(alone)[0].durationMs, 3000);
  assert.equal(alone.stats.userMessages, 1);

  // After a turn that ended: a new turn, not the end of the one before.
  const after = read([
    { t: 'meta', ts: t0, agent: 'console', name: 'Custom', cwd: '/tmp' },
    { t: 'prompt', ts: t0 + 1000, id: 'p1', text: 'Count the words' },
    { t: 'end', ts: t0 + 3000, stopReason: 'end_turn' },
    { t: 'prompt', ts: t0 + 6000, id: 'n1', text: NEWS, joined: true },
    { t: 'end', ts: t0 + 9000, stopReason: 'end_turn' },
  ]);
  assert.deepEqual(users(after).map((u) => u.meta), [undefined, undefined]);
  assert.deepEqual(turns(after).map((x) => x.durationMs), [2000, 3000]);
}

// What a turn used, as its agent said when it ended (Grok Build, Antigravity CLI: `used` on the end line): it adds to the session's
// totals, and the turn has its own tokens and cost.
{
  const read = (lines: object[]) => {
    const q = new AcpParser({ retain: true, collectChunks: false });
    for (const l of lines) q.feed(JSON.stringify(l));
    return q;
  };
  const turns = (q: AcpParser) => q.items.filter((i) => i.kind === 'turn') as any[];
  const base = [
    { t: 'meta', ts: t0, agent: 'antigravity', name: 'Antigravity CLI', cwd: '/tmp', acpSession: 's1' },
    { t: 'prompt', ts: t0 + 1000, id: 'p1', text: 'one' },
    { t: 'end', ts: t0 + 2000, stopReason: 'end_turn', used: { in: 2124, out: 2, cached: 12319 } },
  ];
  const one = read(base);
  assert.equal(one.stats.tokensIn, 2124);
  assert.equal(one.stats.tokensOut, 2);
  assert.equal(one.stats.tokensCached, 12319);
  assert.equal(one.stats.costUsd, undefined, 'no price said, none shown');
  assert.equal(one.stats.turns, 1);
  assert.deepEqual(turns(one)[0].tokens, { input: 2124, output: 2, cacheRead: 12319 });
  assert.equal(turns(one)[0].costUsd, undefined);

  // Two turns add up; each turn item has its own part, and the dollars of the one that said them.
  const two = read([
    ...base,
    { t: 'prompt', ts: t0 + 3000, id: 'p2', text: 'two' },
    { t: 'end', ts: t0 + 4000, stopReason: 'end_turn', used: { in: 21000, out: 640, cached: 12000, usd: 0.0312 } },
  ]);
  assert.equal(two.stats.tokensIn, 23124);
  assert.equal(two.stats.tokensOut, 642);
  assert.equal(two.stats.tokensCached, 24319);
  assert.ok(Math.abs((two.stats.costUsd ?? 0) - 0.0312) < 1e-9, `cost ${two.stats.costUsd}`);
  assert.equal(two.stats.turns, 2);
  const [a, b] = turns(two);
  assert.deepEqual(a.tokens, { input: 2124, output: 2, cacheRead: 12319 });
  assert.equal(a.costUsd, undefined);
  assert.deepEqual(b.tokens, { input: 21000, output: 640, cacheRead: 12000 });
  assert.ok(Math.abs(b.costUsd - 0.0312) < 1e-9, `turn cost ${b.costUsd}`);

  // Dollars of both add up too.
  const priced = read([
    { t: 'meta', ts: t0, agent: 'grok', name: 'Grok Build', cwd: '/tmp', acpSession: 's1' },
    { t: 'prompt', ts: t0 + 1000, id: 'p1', text: 'one' },
    { t: 'end', ts: t0 + 2000, stopReason: 'end_turn', used: { in: 10, out: 5, cached: 0, usd: 0.01 } },
    { t: 'prompt', ts: t0 + 3000, id: 'p2', text: 'two' },
    { t: 'end', ts: t0 + 4000, stopReason: 'end_turn', used: { in: 10, out: 5, cached: 0, usd: 0.02 } },
  ]);
  assert.ok(Math.abs((priced.stats.costUsd ?? 0) - 0.03) < 1e-9);
  assert.deepEqual(turns(priced).map((x) => Math.round(x.costUsd * 1e6) / 1e6), [0.01, 0.02]);

  // A transcript with no `used` reads as before: no totals, no tokens on the turn; rubbish in `used` counts for nothing.
  const none = read([
    { t: 'meta', ts: t0, agent: 'antigravity', name: 'Antigravity CLI', cwd: '/tmp' },
    { t: 'prompt', ts: t0 + 1000, id: 'p1', text: 'one' },
    { t: 'end', ts: t0 + 2000, stopReason: 'end_turn' },
    { t: 'prompt', ts: t0 + 3000, id: 'p2', text: 'two' },
    { t: 'end', ts: t0 + 4000, stopReason: 'end_turn', used: { in: 'many', out: -3, cached: null } },
  ]);
  assert.equal(none.stats.tokensIn ?? 0, 0);
  assert.equal(none.stats.tokensOut ?? 0, 0);
  assert.equal(none.stats.costUsd, undefined);
  assert.equal(none.stats.turns, 2);
  assert.deepEqual(turns(none).map((x) => x.tokens), [undefined, undefined]);
  assert.deepEqual(turns(none).map((x) => x.costUsd), [undefined, undefined]);
}

console.log('acp history tests passed');
