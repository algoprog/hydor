// Script tests for CodexLive permission mode switching (codex.ts):
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/codex-mode-test.ts && DATA_DIR=/tmp/hydor-test-perm node dist/dev/codex-mode-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { CodexLive } from './codex.ts';

const make = (mode = 'auto') => {
  const written: any[] = [];
  const runner = new EventEmitter() as any;
  runner.writeLine = (o: any) => written.push(o);
  const a = new CodexLive(runner, { sessionId: 's', mode } as any);
  a.state.status = 'working';
  const emit = (m: object) => runner.emit('line', JSON.stringify({ jsonrpc: '2.0', ...m }), false);
  return { written, a, emit };
};

const tests: [string, () => void | Promise<void>][] = [
  [
    'switching from auto/read-only to full immediately settles command, file, permissions, and empty-form MCP approvals',
    async () => {
      const { written, a, emit } = make('read-only');
      emit({ id: 1, method: 'item/commandExecution/requestApproval', params: { itemId: 'c1', command: 'ls' } });
      emit({ id: 2, method: 'item/fileChange/requestApproval', params: { itemId: 'f1', changes: [{ path: '/tmp/a.ts', kind: 'update' }] } });
      emit({ id: 3, method: 'item/permissions/requestApproval', params: { itemId: 'p1', permissions: { network: true } } });
      emit({
        id: 4,
        method: 'mcpServer/elicitation/request',
        params: {
          serverName: 'srv',
          message: 'Allow tool?',
          mode: 'form',
          requestedSchema: { type: 'object', properties: {} },
          _meta: { codex_approval_kind: 'mcp_tool_call' },
        },
      });
      assert.equal(a.approvals.size, 4);
      assert.equal(a.state.status, 'waiting');
      assert.equal(written.length, 0);

      await a.configure({ mode: 'full' });

      assert.equal(a.state.mode, 'full');
      assert.equal(a.approvals.size, 0);
      assert.equal(a.state.status, 'working');
      assert.deepEqual(written, [
        { jsonrpc: '2.0', id: 1, result: { decision: 'accept' } },
        { jsonrpc: '2.0', id: 2, result: { decision: 'accept' } },
        { jsonrpc: '2.0', id: 3, result: { permissions: { network: true }, scope: 'turn' } },
        { jsonrpc: '2.0', id: 4, result: { action: 'accept', content: {}, _meta: null } },
      ]);
    },
  ],
  [
    'leaves requestUserInput and non-empty-form or URL mcpServer/elicitation/request open even in full',
    async () => {
      const { written, a, emit } = make('auto');
      emit({
        id: 10,
        method: 'item/tool/requestUserInput',
        params: { questions: [{ id: 'q1', header: 'Q', question: 'Pick?', options: [{ label: 'A', description: '' }] }] },
      });
      emit({
        id: 11,
        method: 'mcpServer/elicitation/request',
        params: {
          serverName: 'srv',
          message: 'Fill form',
          mode: 'form',
          requestedSchema: { type: 'object', properties: { token: { type: 'string' } } },
          _meta: { codex_approval_kind: 'mcp_tool_call' },
        },
      });
      emit({
        id: 12,
        method: 'mcpServer/elicitation/request',
        params: {
          serverName: 'srv',
          message: 'Open URL',
          mode: 'url',
          url: 'https://example.com',
          _meta: { codex_approval_kind: 'mcp_tool_call' },
        },
      });
      assert.equal(a.approvals.size, 3);
      assert.equal(a.state.status, 'waiting');

      await a.configure({ mode: 'full' });

      assert.equal(a.state.mode, 'full');
      assert.equal(a.approvals.size, 3);
      assert.equal(a.state.status, 'waiting');
      assert.equal(written.length, 0);
    },
  ],
  [
    'mid-turn requests in full auto-approve with no card; switching back to read-only shows a card again',
    async () => {
      const { written, a, emit } = make('full');
      emit({ id: 20, method: 'item/commandExecution/requestApproval', params: { itemId: 'c1', command: 'pwd' } });
      assert.equal(a.approvals.size, 0);
      assert.equal(a.state.status, 'working');
      assert.deepEqual(written, [{ jsonrpc: '2.0', id: 20, result: { decision: 'accept' } }]);

      await a.configure({ mode: 'read-only' });
      assert.equal(a.state.mode, 'read-only');

      emit({ id: 21, method: 'item/commandExecution/requestApproval', params: { itemId: 'c2', command: 'ls' } });
      assert.equal(a.approvals.size, 1);
      assert.equal(a.state.status, 'waiting');
      assert.equal(written.length, 1);
    },
  ],
  [
    'thread/settings/updated emitted while next.approvalPolicy is staged does not clobber state.mode',
    async () => {
      const { a, emit } = make('read-only');
      await a.configure({ mode: 'full' });
      assert.equal(a.state.mode, 'full');

      emit({
        method: 'thread/settings/updated',
        params: { threadSettings: { approvalPolicy: 'on-request', sandboxPolicy: { type: 'readOnly' } } },
      });

      assert.equal(a.state.mode, 'full');
    },
  ],
];

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
