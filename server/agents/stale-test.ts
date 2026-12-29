// Script tests for what a Claude session shows after its transcript (ClaudeLive's live items): a message that is not in the
// transcript, because the app restarted while it was written or Claude Code took it back, never stays there as the last one:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/stale-test.ts && node dist/dev/stale-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ClaudeLive } from './claude.ts';

const make = () => {
  const runner = new EventEmitter() as any;
  runner.writeLine = () => {};
  const a = new ClaudeLive(runner, { sessionId: 's' } as any);
  /** The entries the transcript has, and what the person wrote in it. */
  const saved = new Set<string>();
  const prompts: string[] = [];
  let replay = false;
  const line = (m: object) => runner.emit('line', JSON.stringify(m), replay);
  const event = (event: object, parent?: string) => line({ type: 'stream_event', event, session_id: 's', parent_tool_use_id: parent ?? null });
  const read = () => a.prune((id) => saved.has(id), () => prompts);
  return {
    adapter: a,
    line,
    /** What the app reads again when it starts: the lines the agent wrote before. */
    replaying: (on: boolean) => (replay = on),
    begin: (id: string, parent?: string) => event({ type: 'message_start', message: { id, model: 'claude-opus-5-6', role: 'assistant', content: [] } }, parent),
    text: (index: number, text: string) => {
      event({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
      event({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } });
    },
    tool: (index: number, id: string) => event({ type: 'content_block_start', index, content_block: { type: 'tool_use', id, name: 'Bash' } }),
    close: (index: number) => event({ type: 'content_block_stop', index }),
    end: () => event({ type: 'message_stop' }),
    /** The transcript got these. */
    save: (...ids: string[]) => {
      for (const id of ids) saved.add(id);
      read();
    },
    prompted: (text: string) => {
      prompts.push(text);
      read();
    },
    said: () => a.overlay().items.flatMap((i) => (i.kind === 'assistant' ? [i.text] : [])),
    ids: () => a.overlay().items.map((i) => i.id),
  };
};

const tests: [string, () => void | Promise<void>][] = [
  [
    'the app restarts while a message is written: what is written of it after that leaves when the transcript has it',
    () => {
      const t = make();
      t.replaying(true);
      t.begin('msg_0');
      t.end();
      t.begin('msg_1');
      t.replaying(false);
      t.text(1, 'I’ll let the robot try again.');
      assert.deepEqual(t.ids(), ['msg_1:1'], 'under the id the transcript gives it');
      t.close(1);
      t.end();
      t.save('msg_1:1');
      assert.deepEqual(t.said(), []);
    },
  ],
  [
    'the message a subagent was writing at the restart is not taken for the session’s own',
    () => {
      const t = make();
      t.replaying(true);
      t.begin('msg_1');
      t.begin('msg_sub', 'toolu_agent');
      t.replaying(false);
      t.text(1, 'Going on.');
      assert.deepEqual(t.ids(), ['msg_1:1']);
    },
  ],
  [
    'a text whose message is not known is left to the transcript: no entry for it could ever be matched',
    () => {
      const t = make();
      t.text(1, 'Half a word');
      t.close(1);
      assert.deepEqual(t.ids(), []);
    },
  ],
  [
    'a message cut off and asked for again: the first try leaves as the next begins',
    () => {
      const t = make();
      t.begin('msg_1');
      t.text(0, 'The caterpillar crawls, so a single click can miss it.');
      t.close(0);
      t.tool(1, 'toolu_cut');
      assert.equal(t.ids().length, 2);
      t.begin('msg_2');
      assert.deepEqual(t.ids(), []);
      t.text(0, 'The caterpillar moves.');
      assert.deepEqual(t.said(), ['The caterpillar moves.']);
    },
  ],
  [
    'a message cut off and answered whole, without streaming: the first try leaves too',
    () => {
      const t = make();
      t.begin('msg_1');
      t.text(0, 'The caterpillar');
      t.line({ type: 'assistant', message: { id: 'msg_1', model: 'claude-opus-5-6', content: [{ type: 'text', text: 'x' }] }, parent_tool_use_id: null });
      assert.equal(t.said().length, 1, 'its own parts do not end it');
      t.line({ type: 'assistant', message: { id: 'msg_sub', model: 'claude-opus-5-6', content: [] }, parent_tool_use_id: 'toolu_agent' });
      assert.equal(t.said().length, 1, 'nor a subagent’s message');
      t.line({ type: 'assistant', message: { id: 'msg_2', model: 'claude-opus-5-6', content: [{ type: 'text', text: 'Whole.' }] }, parent_tool_use_id: null });
      assert.deepEqual(t.said(), []);
    },
  ],
  [
    'a whole message Claude Code took back: it leaves once the transcript has something written after it',
    () => {
      const t = make();
      t.begin('msg_1');
      t.text(0, 'Taken back.');
      t.close(0);
      t.tool(1, 'toolu_back');
      t.close(1);
      t.end();
      t.begin('msg_2');
      t.text(0, 'Again.');
      t.close(0);
      t.save();
      assert.deepEqual(t.said(), ['Taken back.', 'Again.'], 'the transcript may only be behind');
      t.save('msg_2:0');
      assert.deepEqual(t.ids(), []);
    },
  ],
  [
    'what the transcript does not have yet stays: the steps after the last one it has, and a message waiting to be taken in',
    async () => {
      const t = make();
      t.begin('msg_1');
      t.text(0, 'First.');
      t.close(0);
      await t.adapter.sendMessage('And the sound too', []);
      t.tool(1, 'toolu_1');
      t.close(1);
      t.text(2, 'Second.');
      t.save('msg_1:0', 'toolu_1');
      const left = t.adapter.overlay().items;
      assert.deepEqual(left.map((i) => i.kind), ['user', 'assistant']);
      assert.deepEqual(t.said(), ['Second.']);
    },
  ],
  [
    'stopped halfway, then a new message: the half-written text does not show under it',
    async () => {
      const t = make();
      await t.adapter.sendMessage('Play the party', []);
      t.prompted('Play the party');
      t.begin('msg_1');
      t.text(0, 'The caterpillar cra');
      t.line({ type: 'result', subtype: 'error_during_execution', is_error: true, terminal_reason: 'aborted_streaming' });
      assert.deepEqual(t.said(), ['The caterpillar cra'], 'it stays while nothing follows it');
      await t.adapter.sendMessage('Try the album', []);
      assert.deepEqual(t.said(), []);
      assert.deepEqual(t.adapter.overlay().items.map((i) => i.kind), ['user']);
    },
  ],
  [
    'a message sent while the agent writes leaves what it is writing in place',
    async () => {
      const t = make();
      t.begin('msg_1');
      t.text(0, 'Still writing');
      await t.adapter.sendMessage('Also the sound', []);
      assert.deepEqual(t.said(), ['Still writing']);
    },
  ],
];

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL ${name}\n     ${(e as Error).message.split('\n').slice(0, 12).join('\n     ')}`);
  }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
