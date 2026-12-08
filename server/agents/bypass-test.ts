// Script tests for how ClaudeLive answers permission requests in Bypass mode: allowed at once (questions and plans still
// asked), a request read back after a restart answered only if still open once the replay is read, a subagent's result
// settling its approval, and the person's rules (server/rules) on the steps Claude Code asks about:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/bypass-test.ts && node dist/dev/bypass-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ClaudeLive } from './claude.ts';

const make = (mode?: string) => {
  const written: any[] = [];
  const runner = new EventEmitter() as any;
  runner.writeLine = (o: any) => {
    written.push(o);
    if (o?.type === 'control_request' && o.request?.subtype === 'set_permission_mode') {
      queueMicrotask(() =>
        runner.emit(
          'line',
          JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: o.request_id, response: {} } }),
          false,
        ),
      );
    }
  };
  const a = new ClaudeLive(runner, { sessionId: 's', mode } as any);
  const line = (m: object, replay = false) => runner.emit('line', JSON.stringify(m), replay);
  const tick = () => new Promise((r) => setImmediate(r));
  return { written, a, line, tick };
};

const req = (id: string, toolUseId: string, extra: object = {}) => ({
  type: 'control_request',
  request_id: id,
  request: {
    subtype: 'can_use_tool',
    tool_name: 'Bash',
    input: { command: 'rm -rf "$D"/*' },
    tool_use_id: toolUseId,
    decision_reason: 'Dangerous rm operation on statically-unresolvable target: /work/*',
    suppress_always_allow_rule: true,
    permission_suggestions: [],
    ...extra,
  },
});

const answered = (id: string) => ({
  type: 'control_response',
  response: { subtype: 'success', request_id: id, response: { behavior: 'allow', updatedInput: { command: 'rm -rf "$D"/*' } } },
});

const init = { type: 'system', subtype: 'init', session_id: 's', model: 'm', permissionMode: 'bypassPermissions' };
const mainResult = (toolUseId: string) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content: 'ok' }] } });
const subResult = (toolUseId: string) => ({ ...mainResult(toolUseId), parent_tool_use_id: 'toolu_task' });

const ruleRef = (action: string, words: string) => ({ id: `r-${action}`, words, layer: 'everyone', action });
const BY_COMMAND: Record<string, any> = {
  'git push origin main': { action: 'block', rule: ruleRef('block', 'never push to main') },
  'npm publish': { action: 'ask', rule: ruleRef('ask', 'ask before npm publish') },
  'npm test': { action: 'allow', rule: ruleRef('allow', 'npm test is fine') },
};
/** The rules' stand-in: a verdict by the command, and what it was asked with. */
const rulesBy = (asked: any[] = []) => ({
  check: (calls: any[], o: any) => {
    asked.push({ calls, ...o });
    return BY_COMMAND[calls[0]?.command] ?? { action: null };
  },
});
const bash = (id: string, command: string) => req(id, `toolu_${id}`, { input: { command } });

const tests: [string, () => void | Promise<void>][] = [
  [
    'Rules: a Block refuses at once, an Ask is a card naming its rule, an Allow goes ahead; a mode switch to Bypass leaves the Ask',
    async () => {
      const { written, a, line } = make('default');
      const asked: any[] = [];
      a.rules = rulesBy(asked);
      line(bash('r1', 'git push origin main'));
      assert.equal(written.length, 1);
      assert.equal(written[0].response.response.behavior, 'deny');
      assert.match(written[0].response.response.message, /never push to main/);
      assert.deepEqual(asked[0].calls, [{ kind: 'command', command: 'git push origin main', cwd: undefined }]);
      assert.equal(asked[0].via, 'Claude Code');
      line(bash('r2', 'npm publish'));
      assert.equal(written.length, 1, 'nothing answered for the Ask');
      const card = a.approvals.get('r2')!;
      assert.equal(card.rule?.words, 'ask before npm publish');
      assert.equal(card.calls?.[0].kind, 'command');
      line(bash('r3', 'npm test'));
      assert.deepEqual(written.at(-1), { type: 'control_response', response: { subtype: 'success', request_id: 'r3', response: { behavior: 'allow', updatedInput: { command: 'npm test' } } } });
      await a.configure({ mode: 'bypassPermissions' });
      assert.ok(a.approvals.has('r2'), 'the rule’s card waits for the person in every mode');
      assert.equal(a.state.status, 'waiting');
    },
  ],
  [
    'Rules in Bypass and Plan: Bypass does not answer a rule’s Ask; Plan never takes an Allow',
    () => {
      const by = make('bypassPermissions');
      by.a.rules = rulesBy();
      by.line(bash('r1', 'npm publish'));
      assert.deepEqual(by.written, []);
      assert.equal(by.a.approvals.get('r1')!.rule?.words, 'ask before npm publish');
      by.line(bash('r2', 'ls'));
      assert.equal(by.written.length, 1, 'a step no rule speaks of: Bypass as before');
      const plan = make('plan');
      plan.a.rules = rulesBy();
      plan.line(bash('r1', 'npm test'));
      assert.deepEqual(plan.written, []);
      assert.ok(plan.a.approvals.has('r1'));
      assert.equal(plan.a.approvals.get('r1')!.rule, undefined, 'an Allow does not mark the card');
    },
  ],
  [
    'Rules: a request read back after a restart is checked quietly (no second line) and never answered by the rule',
    () => {
      const { written, a, line } = make('default');
      const asked: any[] = [];
      a.rules = rulesBy(asked);
      line(bash('r1', 'git push origin main'), true);
      assert.deepEqual(written, []);
      assert.equal(asked[0].quiet, true);
      assert.equal(a.approvals.get('r1')!.rule?.words, 'never push to main');
    },
  ],
  [
    'Bypass: a live command is allowed at once, with no approval card',
    () => {
      const { written, a, line } = make('bypassPermissions');
      line(req('r1', 'toolu_1'));
      assert.deepEqual(written, [answered('r1')]);
      assert.equal(a.approvals.size, 0);
      assert.notEqual(a.state.status, 'waiting');
    },
  ],
  [
    'Bypass: a question for the user and a plan to approve are still asked, and nothing is answered for them',
    () => {
      const { written, a, line } = make('bypassPermissions');
      line(
        req('r1', 'toolu_1', {
          tool_name: 'AskUserQuestion',
          input: { questions: [{ question: 'Which?', header: 'Pick', options: [{ label: 'A', description: '' }, { label: 'B', description: '' }], multiSelect: false }] },
        }),
      );
      assert.deepEqual(written, []);
      assert.equal(a.approvals.get('r1')!.kind, 'question');
      assert.equal(a.state.status, 'waiting');
      line(req('r2', 'toolu_2', { tool_name: 'ExitPlanMode', input: { plan: 'Do X' } }));
      assert.equal(a.approvals.get('r2')!.kind, 'plan');
      assert.deepEqual(written, []);
    },
  ],
  [
    'Default mode: a live command waits for the user',
    () => {
      const { written, a, line } = make('default');
      line(req('r1', 'toolu_1'));
      assert.deepEqual(written, []);
      assert.equal(a.approvals.get('r1')!.kind, 'command');
      assert.equal(a.state.status, 'waiting');
    },
  ],
  [
    'mode from the init line: a live command is allowed at once; after a status line switches to default, the next is not',
    () => {
      const { written, a, line } = make(undefined);
      line(init);
      line(req('r1', 'toolu_1'));
      assert.deepEqual(written, [answered('r1')]);
      line({ type: 'system', subtype: 'status', status: null, permissionMode: 'default' });
      line(req('r2', 'toolu_2'));
      assert.deepEqual(written, [answered('r1')], 'r2 is not answered');
      assert.ok(a.approvals.has('r2'));
    },
  ],
  [
    'replay in Bypass: only the request still open after the replay is answered, on the next tick',
    async () => {
      const { written, a, line, tick } = make(undefined);
      line(init, true);
      line(req('r1', 'toolu_1'), true);
      line(mainResult('toolu_1'), true);
      line(req('r2', 'toolu_2', { agent_id: 'a1' }), true);
      line(subResult('toolu_2'), true);
      line(req('r3', 'toolu_3'), true);
      assert.deepEqual(written, [], 'nothing answered synchronously');
      await tick();
      await tick();
      assert.deepEqual(written, [answered('r3')]);
      assert.equal(a.approvals.size, 0);
    },
  ],
  [
    'replay where the mode is switched to default later in the replay: the open request is left for the user',
    async () => {
      const { written, a, line, tick } = make(undefined);
      line(init, true);
      line({ type: 'system', subtype: 'status', status: null, permissionMode: 'default' }, true);
      line(req('r1', 'toolu_1'), true);
      await tick();
      await tick();
      assert.deepEqual(written, []);
      assert.equal(a.approvals.get('r1')!.kind, 'command');
    },
  ],
  [
    'replay where the turn ended: the request is settled by the result, and nothing is answered',
    async () => {
      const { written, a, line, tick } = make(undefined);
      line(init, true);
      line(req('r1', 'toolu_1'), true);
      line({ type: 'result', subtype: 'success', is_error: false, result: 'Done' }, true);
      await tick();
      await tick();
      assert.deepEqual(written, []);
      assert.equal(a.approvals.size, 0);
    },
  ],
  [
    'Default: a subagent’s result settles the approval its step asked for',
    () => {
      const { written, a, line } = make('default');
      line(req('r1', 'toolu_1', { agent_id: 'a1' }));
      assert.equal(a.approvals.size, 1);
      line(subResult('toolu_1'));
      assert.equal(a.approvals.size, 0);
      assert.deepEqual(written, []);
    },
  ],
  [
    'configure(default -> bypassPermissions): settles open command/file/subagent approvals, leaves AskUserQuestion and ExitPlanMode waiting',
    async () => {
      const { written, a, line } = make('default');
      line(req('r_cmd', 'toolu_1'));
      line(req('r_file', 'toolu_2', { tool_name: 'Edit', input: { file_path: '/tmp/a.ts' } }));
      line(req('r_sub', 'toolu_3', { agent_id: 'sub1' }));
      line(
        req('r_q', 'toolu_4', {
          tool_name: 'AskUserQuestion',
          input: { questions: [{ question: 'Which?', header: 'Pick', options: [{ label: 'A', description: '' }], multiSelect: false }] },
        }),
      );
      line(req('r_plan', 'toolu_5', { tool_name: 'ExitPlanMode', input: { plan: 'Do X' } }));
      assert.equal(a.approvals.size, 5);
      assert.equal(a.state.status, 'waiting');

      await a.configure({ mode: 'bypassPermissions' });

      assert.equal(a.state.mode, 'bypassPermissions');
      const allowedIds = written.filter((w) => w.type === 'control_response').map((w) => w.response.request_id);
      assert.deepEqual(allowedIds, ['r_cmd', 'r_file', 'r_sub']);
      assert.equal(a.approvals.size, 2);
      assert.ok(a.approvals.has('r_q'));
      assert.ok(a.approvals.has('r_plan'));
      assert.equal(a.state.status, 'waiting');

      // Also verify when only command/file/subagent were open, status switches from waiting to working
      const { written: w2, a: a2, line: l2 } = make('default');
      l2(req('r1', 'toolu_10'));
      assert.equal(a2.state.status, 'waiting');
      await a2.configure({ mode: 'bypassPermissions' });
      assert.equal(a2.approvals.size, 0);
      assert.equal(a2.state.status, 'working');
      assert.ok(w2.some((w) => w.type === 'control_response' && w.response.request_id === 'r1' && w.response.response.behavior === 'allow'));
    },
  ],
  [
    'configure(default -> acceptEdits): settles open Edit with setMode acceptEdits suggestion, leaves Bash waiting',
    async () => {
      const { written, a, line } = make('default');
      line(
        req('r_edit', 'toolu_1', {
          tool_name: 'Edit',
          input: { file_path: '/tmp/a.ts' },
          permission_suggestions: [{ type: 'setMode', mode: 'acceptEdits' }],
        }),
      );
      line(req('r_bash', 'toolu_2'));
      assert.equal(a.approvals.size, 2);
      assert.equal(a.state.status, 'waiting');

      await a.configure({ mode: 'acceptEdits' });

      assert.equal(a.state.mode, 'acceptEdits');
      const allowedIds = written.filter((w) => w.type === 'control_response').map((w) => w.response.request_id);
      assert.deepEqual(allowedIds, ['r_edit']);
      assert.equal(a.approvals.size, 1);
      assert.ok(a.approvals.has('r_bash'));
      assert.equal(a.state.status, 'waiting');
    },
  ],
  [
    'answer ExitPlanMode with allow_accept_edits updates state.mode to acceptEdits immediately',
    async () => {
      const { written, a, line } = make('plan');
      line(req('r_plan', 'toolu_1', { tool_name: 'ExitPlanMode', input: { plan: 'Do X' } }));
      assert.equal(a.approvals.size, 1);
      await a.answer('r_plan', { decision: 'allow_accept_edits' });
      assert.equal(a.state.mode, 'acceptEdits');
      assert.equal(a.approvals.size, 0);
      assert.equal(a.state.status, 'working');
      assert.equal(written.length, 1);
      assert.equal(written[0].type, 'control_response');
      assert.equal(written[0].response.request_id, 'r_plan');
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
