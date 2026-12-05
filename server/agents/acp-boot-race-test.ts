// Script test for a message sent to an ACP agent while it is still starting (a stopped session woken by a message): the
// session is open but its model is still being set. The message waits for that, and the turn it opens shows as working
// until it ends, not idle as soon as the start finishes. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/acp-boot-race-test.ts && DATA_DIR=/tmp/hydor-test-acp-boot-race node dist/dev/acp-boot-race-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AcpAgentDef } from '../../shared/types.ts';
import { AcpLive } from './acp.ts';

type Json = Record<string, any>;

const runner: any = new EventEmitter();
runner.meta = { runId: 'run1' };
runner.stop = () => {};
const order: string[] = [];
let endTurn: (() => void) | null = null;
const send = (m: Json) => setImmediate(() => runner.emit('line', JSON.stringify({ jsonrpc: '2.0', ...m }), false));
runner.writeLine = (m: Json) => {
  if (m.id == null) return;
  order.push(m.method);
  const ok = (result: unknown) => send({ id: m.id, result });
  switch (m.method) {
    case 'initialize':
      return ok({ protocolVersion: 1, agentCapabilities: {} });
    case 'session/new':
      return ok({ sessionId: 's1', models: { currentModelId: 'a', availableModels: [{ modelId: 'a', name: 'A' }, { modelId: 'b', name: 'B' }] } });
    case 'session/set_model':
      // Slow: the message is sent meanwhile.
      return void setTimeout(() => ok({}), 150);
    case 'session/prompt':
      endTurn = () => ok({ stopReason: 'end_turn' });
      return;
    default:
      return send({ id: m.id, error: { code: -32601, message: 'no' } });
  }
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-acp-boot-race-'));
const def: AcpAgentDef = { id: 'custom-x', name: 'X', command: 'x', args: [] };
const live = new AcpLive(runner, { cwd: dir, id: 'r1', def, transcript: path.join(dir, 'r1.jsonl'), model: 'b' });
const booting = live.boot(false);
// Wait until the session is open (session/new answered), then send while the model is still being set.
while (!order.includes('session/set_model')) await new Promise((r) => setTimeout(r, 5));
const sending = live.sendMessage('hello', []);
await booting;
await sending;
assert.deepEqual(order.slice(-2), ['session/set_model', 'session/prompt'], 'the prompt goes after the model is set');
assert.equal(live.state.status, 'working', 'the turn opened during the start shows as working');
await new Promise((r) => setTimeout(r, 50));
assert.equal(live.state.status, 'working');
endTurn!();
await new Promise((r) => setTimeout(r, 50));
assert.equal(live.state.status, 'idle', 'idle once the turn ends');
fs.rmSync(dir, { recursive: true, force: true });
console.log('acp boot race: ok');
