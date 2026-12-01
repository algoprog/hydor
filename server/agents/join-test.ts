// Script test for a message that joins the agent's running turn (LiveAdapter.canJoin, join, unjoin, adopt, took, and the
// events 'joined' and 'unjoined'), for each program that takes one in: Claude Code (which says what becomes of a message it
// is sent), Codex (turn/steer) and Custom (_hydor/message); another ACP agent never does. Driven through each adapter's
// own line handler with a stand-in for its runner, as stream-test.ts, codex-commands-test.ts and acp-limit-test.ts do.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/join-test.ts && DATA_DIR=/tmp/hydor-test-join node dist/dev/join-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AcpAgentDef } from '../../shared/types.ts';
import { AcpLive, CONSOLE_ID } from './acp.ts';
import { ClaudeLive } from './claude.ts';
import { CodexLive } from './codex.ts';
import type { LiveAdapter } from './live.ts';

type Json = Record<string, any>;

/** Runs `fn` with the timers it starts left unreferenced (a turn's end sweeps its items 15 to 20 seconds later). */
function quiet<T>(fn: () => T): T {
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((...a: Parameters<typeof setTimeout>) => {
    const t = real(...a);
    t.unref?.();
    return t;
  }) as typeof setTimeout;
  try {
    return fn();
  } finally {
    globalThis.setTimeout = real;
  }
}

/** The stand-in processes of the case that runs: they end with it, and nothing waits on for an answer of theirs (a timer). */
const running: LiveAdapter[] = [];
const endAll = () => {
  for (const a of running.splice(0)) if (!a.exited) a.runner.emit('exit', { code: 0 });
};

/** What an adapter says of the messages handed to it, in order. */
function heard(a: LiveAdapter) {
  running.push(a);
  const events: string[] = [];
  a.on('joined', (id: string) => events.push(`joined ${id}`));
  a.on('unjoined', (id: string) => events.push(`unjoined ${id}`));
  return events;
}

// ---- Claude Code ------------------------------------------------------------------------------------------------

const claude = () => {
  const runner = new EventEmitter() as any;
  const sent: Json[] = [];
  runner.writeLine = (m: Json) => sent.push(m);
  const a = new ClaudeLive(runner, { sessionId: 's' } as any);
  const line = (m: object, replay = false) => runner.emit('line', JSON.stringify(m), replay);
  const lifecycle = (id: string, state: string, replay = false) => line({ type: 'command_lifecycle', command_uuid: id, state }, replay);
  /** The person's prompt: the turn is under way. */
  const working = () => line({ type: 'user', message: { role: 'user', content: 'Check the build' } });
  /** The CLI's answer to the control request written last (or the nth). */
  const answer = (request: Json, response: Json) => line({ type: 'control_response', response: { subtype: 'success', request_id: request.request_id, response } });
  /** The turn is over. */
  const finished = () => quiet(() => line({ type: 'result', subtype: 'success', is_error: false, result: 'Done.', usage: { output_tokens: 5 } }));
  const requests = (subtype: string) => sent.filter((m) => m.type === 'control_request' && m.request?.subtype === subtype);
  return { runner, a, sent, line, lifecycle, working, answer, finished, requests, events: heard(a) };
};

const tests: [string, () => void | Promise<void>][] = [
  [
    'Claude Code: a message cannot join before its process has said what becomes of one, nor while it is idle',
    async () => {
      const t = claude();
      t.working();
      assert.equal(t.a.state.status, 'working');
      assert.equal(t.a.canJoin(), false, 'at work, but no command_lifecycle line yet');
      assert.equal(await t.a.join('j1', 'news'), false);
      assert.equal(t.sent.length, 0, 'nothing was written');
      t.lifecycle('c0', 'cancelled');
      assert.equal(t.a.canJoin(), true, 'at work, and it tells what becomes of a message');
      t.finished();
      assert.equal(t.a.state.status, 'idle');
      assert.equal(t.a.canJoin(), false, 'idle: a message begins a turn of its own');
      assert.equal(await t.a.join('j2', 'news'), false);
      assert.equal(t.sent.length, 0);
      assert.equal(t.a.joining.size, 0, 'nothing is left joining');
      // At work again, it has told already.
      t.working();
      assert.equal(t.a.canJoin(), true);
    },
  ],
  [
    'Claude Code: waiting on a person still lets it join, an ended process does not',
    () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      t.a.state.status = 'waiting';
      assert.equal(t.a.canJoin(), true);
      t.runner.emit('exit', { code: 0 });
      assert.equal(t.a.canJoin(), false);
    },
  ],
  [
    'Claude Code: join writes one user line under the id it was given, with the text',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      assert.equal(await t.a.join('j1', '[Reply from the Hydor subagent "T" (claude:x, Claude Code)]\nDone.'), true);
      assert.equal(t.sent.length, 1);
      assert.equal(t.sent[0].type, 'user');
      assert.equal(t.sent[0].uuid, 'j1');
      assert.deepEqual(t.sent[0].message.content, [{ type: 'text', text: '[Reply from the Hydor subagent "T" (claude:x, Claude Code)]\nDone.' }]);
      assert.deepEqual([...t.a.joining], [['j1', '[Reply from the Hydor subagent "T" (claude:x, Claude Code)]\nDone.']]);
      assert.equal(t.a.took('j1'), false, 'handed over is not taken in');
      assert.deepEqual(t.events, []);
    },
  ],
  [
    'Claude Code: queued, then started: it is taken in (one "joined", nothing joining any more)',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      t.lifecycle('j1', 'queued');
      assert.deepEqual(t.events, [], 'held, not taken in yet');
      assert.equal(t.a.joining.has('j1'), true);
      assert.equal(t.a.took('j1'), false);
      t.lifecycle('j1', 'started');
      assert.deepEqual(t.events, ['joined j1']);
      assert.equal(t.a.took('j1'), true);
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code: its "completed" after "started" tells nothing more (each message ends with one event)',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      t.lifecycle('j1', 'queued');
      t.lifecycle('j1', 'started');
      t.lifecycle('j1', 'completed');
      assert.deepEqual(t.events, ['joined j1'], 'told once');
    },
  ],
  [
    'Claude Code: cancelled before it was taken in: "unjoined"',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      t.lifecycle('j1', 'queued');
      t.lifecycle('j1', 'cancelled');
      assert.deepEqual(t.events, ['unjoined j1']);
      assert.equal(t.a.joining.size, 0);
      assert.equal(t.a.took('j1'), false);
    },
  ],
  [
    'Claude Code: unjoin asks the process to cancel it, and is true when it did (one "unjoined")',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      const done = t.a.unjoin('j1');
      const [req] = t.requests('cancel_async_message');
      assert.ok(req, 'the cancel went out');
      assert.equal(req.request.message_uuid, 'j1');
      t.answer(req, { cancelled: true });
      assert.equal(await done, true);
      assert.deepEqual(t.events, ['unjoined j1']);
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code: taken back, its own line says "cancelled" too, before its answer or after it: one "unjoined" all the same',
    async () => {
      for (const order of ['line first', 'answer first']) {
        const t = claude();
        t.working();
        t.lifecycle('c0', 'cancelled');
        await t.a.join('j1', 'news');
        t.lifecycle('j1', 'queued');
        const done = t.a.unjoin('j1');
        const [req] = t.requests('cancel_async_message');
        if (order === 'line first') t.lifecycle('j1', 'cancelled');
        t.answer(req, { cancelled: true });
        if (order === 'answer first') t.lifecycle('j1', 'cancelled');
        assert.equal(await done, true, order);
        assert.deepEqual(t.events, ['unjoined j1'], order);
      }
    },
  ],
  [
    'Claude Code: one it had taken in is cancelled with the turn it was in: it stays taken in, and nothing more is told',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      t.lifecycle('j1', 'queued');
      t.lifecycle('j1', 'started');
      t.lifecycle('j1', 'cancelled');
      assert.deepEqual(t.events, ['joined j1']);
      assert.equal(t.a.took('j1'), true);
      t.a.adopt('j1', 'news');
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code: unjoin is false when it was too late (nothing is told, it stays joining), and for one that is not joining',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      const done = t.a.unjoin('j1');
      t.answer(t.requests('cancel_async_message')[0], { cancelled: false });
      assert.equal(await done, false);
      assert.deepEqual(t.events, []);
      assert.equal(t.a.joining.has('j1'), true, 'it is still to be taken in');
      const before = t.sent.length;
      assert.equal(await t.a.unjoin('never-handed'), false);
      assert.equal(t.sent.length, before, 'nothing is asked for a message it was not handed');
    },
  ],
  [
    'Claude Code: an interrupt writes the cancels before the interrupt, without waiting for their answers',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'one');
      await t.a.join('j2', 'two');
      t.sent.length = 0;
      const stopped = t.a.interrupt();
      const kinds = t.sent.filter((m) => m.type === 'control_request').map((m) => `${m.request.subtype}${m.request.message_uuid ? ` ${m.request.message_uuid}` : ''}`);
      assert.deepEqual(kinds, ['cancel_async_message j1', 'cancel_async_message j2', 'interrupt'], 'all three are written at once, in this order');
      // The answers come later (here, the cancels were too late for one).
      const [c1, c2] = t.requests('cancel_async_message');
      t.answer(c1, { cancelled: true });
      t.answer(c2, { cancelled: false });
      t.answer(t.requests('interrupt')[0], {});
      await stopped;
      assert.deepEqual(t.events, ['unjoined j1']);
      assert.deepEqual([...t.a.joining.keys()], ['j2']);
    },
  ],
  [
    'Claude Code: when the process ends, what it had not taken in is "unjoined"',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'one');
      await t.a.join('j2', 'two');
      t.lifecycle('j1', 'started');
      t.runner.emit('exit', { code: 1 });
      assert.deepEqual(t.events, ['joined j1', 'unjoined j2']);
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code: the process ends before it answers a take-back: one "unjoined", and the take-back does not wait on',
    async () => {
      const t = claude();
      t.working();
      t.lifecycle('c0', 'cancelled');
      await t.a.join('j1', 'news');
      const done = t.a.unjoin('j1');
      t.runner.emit('exit', { code: 0 });
      await done;
      assert.deepEqual(t.events, ['unjoined j1']);
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code, after a restart of the app: what its lines told before counts, so a message can join at work without a new one',
    async () => {
      const t = claude();
      t.lifecycle('c0', 'queued', true);
      t.lifecycle('c0', 'started', true);
      t.working();
      assert.equal(t.a.canJoin(), true);
      assert.equal(await t.a.join('j1', 'news'), true);
      assert.deepEqual([...t.a.joining.keys()], ['j1']);
    },
  ],
  [
    'Claude Code, after a restart of the app: a message its process still holds is adopted, joining again',
    () => {
      const t = claude();
      t.lifecycle('j1', 'queued', true);
      t.a.adopt('j1', 'news');
      assert.deepEqual([...t.a.joining], [['j1', 'news']]);
      assert.equal(t.a.took('j1'), false);
      // It is taken in after all: told as it happens.
      t.lifecycle('j1', 'started');
      assert.deepEqual(t.events, ['joined j1']);
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code, after a restart of the app: one it had taken in (queued, started) is known as taken, and adopt leaves it out',
    () => {
      const t = claude();
      t.lifecycle('j1', 'queued', true);
      t.lifecycle('j1', 'started', true);
      assert.equal(t.a.took('j1'), true);
      t.a.adopt('j1', 'news');
      assert.equal(t.a.joining.size, 0);
    },
  ],
  [
    'Claude Code, after a restart of the app: an id it never heard of, or one cancelled, is left out',
    () => {
      const t = claude();
      t.lifecycle('j2', 'queued', true);
      t.lifecycle('j2', 'cancelled', true);
      t.a.adopt('nobody', 'news');
      t.a.adopt('j2', 'news');
      assert.equal(t.a.joining.size, 0);
      assert.equal(t.a.took('nobody'), false);
    },
  ],

  // ---- Codex ----------------------------------------------------------------------------------------------------

  ...(() => {
    const codex = (steer: 'ok' | 'refuse' = 'ok') => {
      const runner = new EventEmitter() as any;
      runner.meta = { runId: 'r1' };
      runner.stop = () => {};
      const sent: Json[] = [];
      runner.writeLine = (m: Json) => {
        sent.push(m);
        if (m.method !== 'turn/steer') return;
        before.steer?.();
        const reply = steer === 'ok' ? { id: m.id, result: { turnId: 't1' } } : { id: m.id, error: { code: -32600, message: 'no active turn to steer' } };
        runner.emit('line', JSON.stringify({ jsonrpc: '2.0', ...reply }), false);
      };
      /** Before the answer to a turn/steer (a test has Codex say something first). */
      const before: { steer?: () => void } = {};
      const a = new CodexLive(runner, { cwd: '/test', threadId: 'thread-1' });
      const line = (method: string, params: Json, replay = false) => runner.emit('line', JSON.stringify({ method, params: { threadId: 'thread-1', ...params } }), replay);
      const item = (phase: 'started' | 'completed', it: Json, replay = false) => line(`item/${phase}`, { turnId: 't1', item: it }, replay);
      const command = (id: string, status = 'inProgress') => ({ type: 'commandExecution', id, status, source: 'agent', command: ['/bin/bash', '-lc', 'sleep 80'], cwd: '/test' });
      const said = (id: string, type: 'agentMessage' | 'reasoning', text = '') => ({ type, id, text, ...(type === 'reasoning' ? { summary: [], content: [] } : {}) });
      const userMessage = (id: string, text: string, clientId?: string) => ({ type: 'userMessage', id, ...(clientId ? { clientId } : {}), content: [{ type: 'text', text }] });
      const begin = (replay = false) => line('turn/started', { turn: { id: 't1' } }, replay);
      const end = () => quiet(() => line('turn/completed', { turn: { id: 't1', status: 'completed' } }));
      const overlayUser = (id: string) => a.overlay().items.find((i) => i.id === id);
      return { runner, a, sent, before, line, item, command, said, userMessage, begin, end, overlayUser, events: heard(a) };
    };
    const NEWS = '[Reply from the Hydor subagent "Count words" (claude:abc, Claude Code · sonnet)]\n42 words.';
    return [
      [
        'Codex: a message cannot join with no turn, with no step running, or when the step has ended',
        async () => {
          const t = codex();
          assert.equal(t.a.canJoin(), false, 'no turn');
          t.begin();
          assert.equal(t.a.state.status, 'working');
          assert.equal(t.a.canJoin(), false, 'a turn, but no step running');
          assert.equal(await t.a.join('j1', 'news'), false);
          t.item('started', t.command('c1'));
          assert.equal(t.a.canJoin(), true);
          t.item('completed', t.command('c1', 'completed'));
          assert.equal(t.a.canJoin(), false, 'its only step ended');
          assert.equal(t.sent.filter((m) => m.method === 'turn/steer').length, 0, 'nothing was steered in');
          t.end();
          assert.equal(t.a.canJoin(), false, 'the turn ended');
        },
      ],
      [
        'Codex: not while a message or its reasoning is being written, but while a command runs',
        () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          assert.equal(t.a.canJoin(), true, 'a command runs');
          t.item('started', t.said('m1', 'agentMessage'));
          assert.equal(t.a.canJoin(), false, 'a message is being written');
          t.item('completed', t.said('m1', 'agentMessage', 'Done so far.'));
          assert.equal(t.a.canJoin(), true, 'written, and the command still runs');
          t.item('started', t.said('r1', 'reasoning'));
          assert.equal(t.a.canJoin(), false, 'reasoning is being written');
          t.item('completed', t.said('r1', 'reasoning'));
          assert.equal(t.a.canJoin(), true);
        },
      ],
      [
        'Codex: a step that starts after a text that never completed lets it join again',
        () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          t.item('started', t.said('m1', 'agentMessage'));
          assert.equal(t.a.canJoin(), false);
          // Codex dropped the text and went on with a new step.
          t.item('started', t.command('c2'));
          assert.equal(t.a.canJoin(), true);
        },
      ],
      [
        'Codex: an edit and a tool are steps as a command is; a plan being written is a text',
        () => {
          const t = codex();
          t.begin();
          const steps: Json[] = [
            { type: 'fileChange', id: 'f1', status: 'inProgress', changes: [] },
            { type: 'mcpToolCall', id: 'x1', status: 'inProgress', server: 'hydor', tool: 'web_search', arguments: {} },
          ];
          for (const it of steps) {
            t.item('started', it);
            assert.equal(t.a.canJoin(), true, it.type);
            t.item('completed', { ...it, status: 'completed' });
            assert.equal(t.a.canJoin(), false, it.type);
          }
          t.item('started', t.command('c1'));
          t.item('started', { type: 'plan', id: 'p1', text: '' });
          assert.equal(t.a.canJoin(), false, 'a plan is being written');
          t.item('completed', { type: 'plan', id: 'p1', text: 'First, …' });
          assert.equal(t.a.canJoin(), true);
        },
      ],
      [
        'Codex: a step left over from the turn before is none of the new one’s',
        () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          t.end();
          t.begin();
          assert.equal(t.a.canJoin(), false);
          t.item('started', t.command('c2'));
          assert.equal(t.a.canJoin(), true);
        },
      ],
      [
        'Codex: join steers the turn with its id and the id as the message’s own, and the message’s item says it was taken in',
        async () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          assert.equal(await t.a.join('j1', NEWS), true);
          const steer = t.sent.find((m) => m.method === 'turn/steer')!;
          assert.equal(steer.params.threadId, 'thread-1');
          assert.equal(steer.params.expectedTurnId, 't1');
          assert.equal(steer.params.clientUserMessageId, 'j1');
          assert.equal(steer.params.input[0].type, 'text');
          assert.equal(steer.params.input[0].text, NEWS);
          assert.deepEqual([...t.a.joining.keys()], ['j1'], 'handed over, not taken in yet');
          assert.deepEqual(t.events, []);
          t.item('started', t.userMessage('u1', NEWS, 'j1'));
          assert.deepEqual(t.events, ['joined j1']);
          assert.equal(t.a.took('j1'), true);
          assert.equal(t.a.joining.size, 0);
          t.item('completed', t.userMessage('u1', NEWS, 'j1'));
          assert.deepEqual(t.events, ['joined j1'], 'its completion says it again: told once');
        },
      ],
      [
        'Codex: a Codex that gives no client id back: the same words say it was taken in',
        async () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          await t.a.join('j1', NEWS);
          t.item('started', t.userMessage('u1', 'something else'));
          assert.deepEqual(t.events, [], 'other words are not it');
          t.item('started', t.userMessage('u2', NEWS));
          assert.deepEqual(t.events, ['joined j1']);
          assert.equal(t.a.took('j1'), true);
          // Its completion says it again: told once.
          t.item('completed', t.userMessage('u2', NEWS));
          assert.deepEqual(t.events, ['joined j1']);
        },
      ],
      [
        'Codex: a refused turn/steer gives false and leaves nothing joining',
        async () => {
          const t = codex('refuse');
          t.begin();
          t.item('started', t.command('c1'));
          assert.equal(await t.a.join('j1', NEWS), false);
          assert.equal(t.a.joining.size, 0);
          assert.deepEqual(t.events, [], 'it never was handed over: nothing to tell');
          assert.equal(t.a.took('j1'), false);
        },
      ],
      [
        'Codex: a turn/steer it answers with an error after it took the message in is true: it has it',
        async () => {
          const t = codex('refuse');
          t.begin();
          t.item('started', t.command('c1'));
          t.before.steer = () => t.item('completed', t.userMessage('u1', NEWS, 'j1'));
          assert.equal(await t.a.join('j1', NEWS), true);
          assert.deepEqual(t.events, ['joined j1']);
          assert.equal(t.a.took('j1'), true);
          assert.equal(t.a.joining.size, 0);
        },
      ],
      [
        'Codex: the turn ends while it is being asked: "unjoined" once, and false when it then refuses',
        async () => {
          const t = codex('refuse');
          t.begin();
          t.item('started', t.command('c1'));
          t.before.steer = () => t.end();
          assert.equal(await t.a.join('j1', NEWS), false);
          assert.deepEqual(t.events, ['unjoined j1']);
          assert.equal(t.a.joining.size, 0);
        },
      ],
      [
        'Codex: the turn ends with one not taken in: "unjoined"; one taken in stays taken',
        async () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          await t.a.join('j1', 'one');
          await t.a.join('j2', 'two');
          t.item('completed', t.userMessage('u1', 'one', 'j1'));
          t.end();
          assert.deepEqual(t.events, ['joined j1', 'unjoined j2']);
          assert.equal(t.a.joining.size, 0);
          assert.equal(t.a.took('j1'), true);
          assert.equal(t.a.took('j2'), false);
        },
      ],
      [
        'Codex: when the process ends, what it had not taken in is "unjoined"',
        async () => {
          const t = codex();
          t.begin();
          t.item('started', t.command('c1'));
          await t.a.join('j1', NEWS);
          t.runner.emit('exit', { code: 0 });
          assert.deepEqual(t.events, ['unjoined j1']);
          assert.equal(t.a.joining.size, 0);
          assert.equal(t.a.canJoin(), false);
        },
      ],
      [
        'Codex, after a restart of the app: its lines read again say what it took in and what runs; what it has not is adopted',
        () => {
          const t = codex();
          t.begin(true);
          t.item('started', t.command('c1'), true);
          t.item('completed', t.userMessage('u1', 'one', 'j1'), true);
          assert.equal(t.a.took('j1'), true);
          assert.equal(t.a.canJoin(), true, 'its command still runs');
          t.a.adopt('j1', 'one');
          t.a.adopt('j2', 'two');
          assert.deepEqual([...t.a.joining.keys()], ['j2']);
          t.item('completed', t.userMessage('u2', 'two', 'j2'));
          assert.equal(t.events.at(-1), 'joined j2');
          assert.equal(t.a.joining.size, 0);
        },
      ],
      [
        'Codex, after a restart of the app: adopt joins again while a turn is under way, and leaves out one it took',
        () => {
          const t = codex();
          t.a.adopt('j0', 'no turn');
          assert.equal(t.a.joining.size, 0, 'no turn under way: nothing to join');
          t.begin();
          t.item('started', t.command('c1'));
          t.item('completed', t.userMessage('u1', 'one', 'j1'));
          t.a.adopt('j1', 'one');
          assert.equal(t.a.joining.size, 0, 'taken in already');
          t.a.adopt('j2', 'two');
          assert.deepEqual([...t.a.joining.keys()], ['j2']);
        },
      ],
      [
        'Codex: a subagent’s news that comes in mid-turn is a line of the turn’s work (meta queued); the one that begins a turn is not',
        () => {
          const t = codex();
          t.begin();
          t.item('started', t.userMessage('u0', NEWS));
          t.item('completed', t.userMessage('u0', NEWS));
          assert.equal(t.overlayUser('u0')?.kind, 'user');
          assert.equal((t.overlayUser('u0') as any).meta, undefined, 'it began the turn');
          t.item('started', t.command('c1'));
          t.item('completed', t.userMessage('u1', NEWS, 'j1'));
          assert.equal((t.overlayUser('u1') as any).meta, 'queued', 'it came after a step');
          t.item('completed', t.userMessage('u2', 'a person’s second message'));
          assert.equal((t.overlayUser('u2') as any).meta, undefined, 'a person’s message is not news');
        },
      ],
      [
        'Codex: a text that came before the news counts as the turn being under way too',
        () => {
          const t = codex();
          t.begin();
          t.item('completed', t.userMessage('u0', 'a person’s request'));
          t.item('completed', t.said('m1', 'agentMessage', 'Looking.'));
          t.item('completed', t.userMessage('u1', NEWS));
          assert.equal((t.overlayUser('u1') as any).meta, 'queued');
          // A new turn begins afresh: the news that begins it is not one of its steps.
          t.end();
          t.begin();
          t.item('completed', t.userMessage('u3', NEWS));
          assert.equal((t.overlayUser('u3') as any).meta, undefined);
        },
      ],
    ] as [string, () => void | Promise<void>][];
  })(),
];

// ---- Custom ---------------------------------------------------------------------------------------------------------

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-join-'));
const consoleDef: AcpAgentDef = { id: CONSOLE_ID, name: 'Custom', command: 'custom', args: [] };
const otherDef: AcpAgentDef = { id: 'gemini', name: 'Gemini CLI', command: 'gemini', args: [] };

/**
 * A fake agent whose prompt stays open until `finish()`; what it answers `_hydor/message` with is `onMessage`'s (null: nothing).
 */
function acpAgent(def: AcpAgentDef, id: string, onMessage: (params: Json) => { result?: Json; error?: { code: number; message: string } } | null) {
  const runner: any = new EventEmitter();
  runner.meta = { runId: 'run1' };
  runner.stop = () => {};
  let promptId: string | number | null = null;
  const messages: Json[] = [];
  const send = (m: Json) => setImmediate(() => runner.emit('line', JSON.stringify({ jsonrpc: '2.0', ...m }), false));
  runner.writeLine = (m: Json) => {
    if (m.id == null) return;
    switch (m.method) {
      case 'initialize':
        return send({ id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } });
      case 'session/new':
        return send({ id: m.id, result: { sessionId: 's1' } });
      case 'session/prompt':
        promptId = m.id;
        return;
      case '_hydor/message': {
        messages.push(m.params);
        const said = onMessage(m.params);
        return said ? send({ id: m.id, ...said }) : undefined;
      }
      default:
        return send({ id: m.id, error: { code: -32601, message: 'no' } });
    }
  };
  const transcript = path.join(dir, `${id}.jsonl`);
  const live = new AcpLive(runner, { cwd: dir, id, def, transcript });
  const lines = () =>
    fs.existsSync(transcript)
      ? fs
          .readFileSync(transcript, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l) as Json)
      : [];
  /** Starts a turn and waits until the agent has the prompt. */
  const prompt = async () => {
    await live.boot(false);
    await live.sendMessage('go', []);
    for (let i = 0; i < 100 && promptId == null; i++) await new Promise((r) => setTimeout(r, 5));
    assert.notEqual(promptId, null, 'the agent has the prompt');
  };
  /** The turn ends. */
  const finish = async () => {
    send({ id: promptId!, result: { stopReason: 'end_turn' } });
    for (let i = 0; i < 100 && live.state.status === 'working'; i++) await new Promise((r) => setTimeout(r, 5));
  };
  return { runner, live, prompt, finish, messages, lines, events: heard(live) };
}

tests.push(
  [
    'Custom: a message accepted while it prompts is taken in at once ("joined"), and the transcript has it as a prompt that joined',
    async () => {
      const t = acpAgent(consoleDef, 'accepted', () => ({ result: { accepted: true } }));
      assert.equal(t.live.canJoin(), false, 'no turn yet');
      await t.prompt();
      assert.equal(t.live.canJoin(), true);
      assert.equal(await t.live.join('j1', 'news'), true);
      assert.equal(t.messages.length, 1);
      assert.equal(t.messages[0].promptId, 'j1');
      assert.deepEqual(t.messages[0].prompt, [{ type: 'text', text: 'news' }]);
      assert.deepEqual(t.events, ['joined j1']);
      assert.equal(t.live.took('j1'), true);
      assert.equal(t.live.joining.size, 0);
      const joined = t.lines().filter((l) => l.t === 'prompt' && l.id === 'j1');
      assert.equal(joined.length, 1);
      assert.equal(joined[0].text, 'news');
      assert.equal(joined[0].joined, true);
      await t.finish();
      assert.equal(t.live.canJoin(), false, 'the turn ended');
      assert.equal(await t.live.join('j2', 'late'), false);
    },
  ],
  [
    'Custom: a message it does not accept gives false, leaves nothing joining and nothing in the transcript',
    async () => {
      const t = acpAgent(consoleDef, 'refused', () => ({ result: { accepted: false } }));
      await t.prompt();
      assert.equal(await t.live.join('j1', 'news'), false);
      assert.equal(t.live.joining.size, 0);
      assert.deepEqual(t.events, []);
      assert.equal(t.live.took('j1'), false);
      assert.equal(t.lines().some((l) => l.id === 'j1'), false);
      assert.equal(t.live.canJoin(), true, 'it may be tried again');
      await t.finish();
    },
  ],
  [
    'Custom: a process from before its update (-32601) gives false, and cannot join from then on',
    async () => {
      const t = acpAgent(consoleDef, 'old', () => ({ error: { code: -32601, message: 'Method not found: _hydor/message' } }));
      await t.prompt();
      assert.equal(await t.live.join('j1', 'news'), false);
      assert.equal(t.live.joining.size, 0);
      assert.equal(t.live.canJoin(), false);
      assert.equal(await t.live.join('j2', 'again'), false);
      assert.equal(t.messages.length, 1, 'not asked again');
      await t.finish();
    },
  ],
  [
    'Custom: another error gives false, but it may be tried again',
    async () => {
      const t = acpAgent(consoleDef, 'broken', () => ({ error: { code: -32603, message: 'Internal error' } }));
      await t.prompt();
      assert.equal(await t.live.join('j1', 'news'), false);
      assert.equal(t.live.joining.size, 0);
      assert.equal(t.live.canJoin(), true);
      await t.finish();
    },
  ],
  [
    'Custom: its process ends before it answers: false, one "unjoined", and nothing in the transcript',
    async () => {
      const t = acpAgent(consoleDef, 'ended', () => null);
      await t.prompt();
      const joined = t.live.join('j1', 'news');
      assert.deepEqual([...t.live.joining.keys()], ['j1'], 'it is on its way');
      t.runner.emit('exit', { code: 1 });
      assert.equal(await joined, false);
      assert.deepEqual(t.events, ['unjoined j1']);
      assert.equal(t.live.joining.size, 0);
      assert.equal(t.live.canJoin(), false);
      assert.equal(t.lines().some((l) => l.id === 'j1'), false);
    },
  ],
  [
    'another ACP agent never takes a message into a running turn',
    async () => {
      const t = acpAgent(otherDef, 'other', () => ({ result: { accepted: true } }));
      await t.prompt();
      assert.equal(t.live.state.status, 'working');
      assert.equal(t.live.canJoin(), false);
      assert.equal(await t.live.join('j1', 'news'), false);
      assert.equal(t.messages.length, 0);
      await t.finish();
    },
  ],
);

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  } finally {
    quiet(endAll);
  }
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
