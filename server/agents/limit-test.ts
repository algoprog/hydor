// Script tests for how a Claude session remembers that the plan's usage limit stopped it (ClaudeLive.limitStopped),
// which decides whether it continues by itself after the reset:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/limit-test.ts && node dist/dev/limit-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ClaudeLive } from './claude.ts';
import { CodexLive } from './codex.ts';

const make = () => {
  const runner = new EventEmitter() as any;
  runner.writeLine = () => {};
  const a = new ClaudeLive(runner, { sessionId: 's' } as any);
  let hits = 0;
  let outs = 0;
  let subscriptionRefusals = 0;
  a.on('limithit', () => hits++);
  a.on('signedout', () => outs++);
  a.on('subscriptionrefused', () => subscriptionRefusals++);
  const line = (m: object, replay = false) => runner.emit('line', JSON.stringify(m), replay);
  return { a, line, hits: () => hits, outs: () => outs, subscriptionRefusals: () => subscriptionRefusals };
};

/** A Codex thread fed its app-server's notifications. */
const makeCodex = () => {
  const runner = new EventEmitter() as any;
  runner.writeLine = () => {};
  const a = new CodexLive(runner, { cwd: '/test', threadId: 't' } as any);
  let hits = 0;
  let outs = 0;
  a.on('limithit', () => hits++);
  a.on('signedout', () => outs++);
  const note = (method: string, params: object, replay = false) => runner.emit('line', JSON.stringify({ method, params }), replay);
  return { a, note, hits: () => hits, outs: () => outs };
};
const codexFailed = (error: object) => ({ turn: { id: 'u1', status: 'failed', error } });
const limitError = { type: 'assistant', error: 'rate_limit', message: { content: [{ type: 'text', text: "You've hit your weekly limit" }] } };
const failed = { type: 'result', is_error: true, subtype: 'success', result: "You've hit your weekly limit · resets Nov 5" };

const notLoggedIn = { type: 'result', is_error: true, subtype: 'success', result: 'Not logged in · Please run /login', usage: { output_tokens: 0 } };
const rejectedToken = { type: 'result', is_error: true, subtype: 'success', result: 'Failed to authenticate. API Error: 401 OAuth access token is invalid.', api_error_status: 401 };
const subscriptionMessage = "Claude Code can't use your Claude subscription, usually because a payment is past due · Pay or renew at https://claude.ai/settings/billing";
const subscriptionRefusal = {
  type: 'assistant',
  parent_tool_use_id: null,
  error: 'oauth_org_not_allowed',
  api_error_code: 'oauth_not_allowed_for_organization',
  api_error_status: 403,
  is_api_error_message: true,
  message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text: subscriptionMessage }] },
};
const refusedResult = { type: 'result', subtype: 'success', is_error: true, result: subscriptionMessage, usage: { output_tokens: 0 } };

// As Claude Code 2.1.357 wrote them on 23 December 2026.
const pausedMessage = 'API Error: 403 model: "claude-opus-5-6" is suspended for this organization until 2026-12-23T22:54:25Z. The suspension is temporary.';
const pausedError = {
  type: 'assistant',
  parent_tool_use_id: null,
  error: 'authentication_failed',
  api_error: 'request_forbidden',
  api_error_status: 403,
  is_api_error_message: true,
  message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text: pausedMessage }] },
};
const pausedResult = { type: 'result', subtype: 'success', is_error: true, terminal_reason: 'api_error', api_error_status: 403, api_error_code: 'model_access_suspended', api_error: 'request_forbidden', result: pausedMessage, usage: { output_tokens: 0 } };
const PAUSE = { model: 'claude-opus-5-6', until: Date.parse('2026-12-23T22:54:25Z') };

const hitSummary = (name: string) =>
  `Agent "${name}" failed: Agent terminated early due to an API error: You've hit your 5-hour limit · resets 4:20am (UTC) (error type rate_limit, HTTP 429, request id req_1, model sent to the API: claude-sonnet-5-5)`;
const started = (id: string, description: string) => ({ type: 'system', subtype: 'task_started', task_id: id, description, task_type: 'local_agent', tool_use_id: `tu_${id}` });
const notice = (id: string, status: string, summary: string) => ({ type: 'system', subtype: 'task_notification', task_id: id, status, summary });

const tests: [string, () => void][] = [
  [
    'a model Anthropic paused for the account stops the turn with its own event: no usage limit, no sign-out',
    () => {
      const t = make();
      let pauses = 0;
      t.a.on('modelpaused', () => pauses++);
      t.line(pausedError);
      assert.equal(pauses, 0, 'the turn has not ended yet');
      t.line(pausedResult);
      assert.equal(pauses, 1);
      assert.deepEqual(t.a.modelPaused, PAUSE);
      assert.equal(t.a.limitStopped, true, 'it counts as stopped by its account');
      assert.equal(t.a.state.status, 'error');
      assert.equal(t.a.state.error, pausedMessage);
      assert.equal(t.hits(), 0, 'a limit hit would move it to another account');
      assert.equal(t.outs(), 0);
      assert.equal(t.subscriptionRefusals(), 0);
      assert.ok(!t.a.signedOut);
    },
  ],
  [
    'a paused model replayed after a restart is known and emits nothing',
    () => {
      const t = make();
      t.a.on('modelpaused', () => assert.fail('a replay starts nothing'));
      t.line(pausedError, true);
      t.line(pausedResult, true);
      assert.deepEqual(t.a.modelPaused, PAUSE);
      assert.equal(t.a.limitStopped, true);
      assert.equal(t.hits(), 0);
    },
  ],
  [
    'a paused model is told by the words of a 403 without the code; not by a generic 403, nor by a reply that quotes it',
    () => {
      const words = make();
      const { api_error_code: _, ...uncoded } = pausedResult;
      words.line(uncoded);
      assert.deepEqual(words.a.modelPaused, PAUSE);
      const noEnd = make();
      noEnd.line({ ...pausedResult, result: 'API Error: 403 model: "claude-opus-5-6" is suspended for this organization.' });
      assert.deepEqual(noEnd.a.modelPaused, { model: 'claude-opus-5-6' }, 'no end given');
      const generic = make();
      generic.line({ ...uncoded, result: 'API Error: 403 Your API key does not have permission to use the specified resource.' });
      assert.equal(generic.a.modelPaused, undefined);
      assert.equal(generic.a.limitStopped, false);
      const quoted = make();
      quoted.line({ type: 'result', subtype: 'success', is_error: false, result: pausedMessage, usage: { output_tokens: 50 } });
      assert.equal(quoted.a.modelPaused, undefined);
    },
  ],
  [
    'after a pause: another error is no limit hit, a quiet turn keeps the pause, an answer or another model ends it',
    () => {
      const t = make();
      t.line(pausedResult);
      t.line({ type: 'result', is_error: false, subtype: 'success', result: '', usage: { output_tokens: 0 } });
      assert.deepEqual(t.a.modelPaused, PAUSE, 'a quiet turn asked the model nothing');
      t.line({ type: 'result', is_error: true, subtype: 'success', api_error_status: 529, result: 'API Error: 529 Overloaded', usage: { output_tokens: 0 } });
      assert.equal(t.hits(), 0, 'an overload after a pause is not a usage limit');
      assert.equal(t.a.limitStopped, false);
      assert.equal(t.a.modelPaused, undefined);

      const real = make();
      real.line(pausedResult);
      real.line(limitError);
      real.line(failed);
      assert.ok(real.hits() > 0, 'a real limit after a pause still counts');
      assert.equal(real.a.modelPaused, undefined);

      const back = make();
      back.line(pausedResult);
      back.line({ type: 'result', subtype: 'success', is_error: false, result: 'Done', usage: { output_tokens: 120 } });
      assert.equal(back.a.modelPaused, undefined);
      assert.equal(back.a.limitStopped, false);
    },
  ],
  [
    'a subscription refusal fails the turn with the provider message and emits a distinct recovery event',
    () => {
      const t = make();
      t.line(subscriptionRefusal);
      assert.equal(t.subscriptionRefusals(), 0, 'the turn has not ended yet');
      t.line(refusedResult);
      assert.equal(t.a.state.status, 'error');
      assert.equal(t.a.state.error, subscriptionMessage);
      assert.equal(t.subscriptionRefusals(), 1);
      assert.equal(t.hits(), 0);
      assert.equal(t.outs(), 0);

      t.line({ type: 'user', message: { role: 'user', content: 'Try again' } });
      t.line({ type: 'result', subtype: 'success', is_error: false, result: 'Done', usage: { output_tokens: 120 } });
      assert.equal(t.a.state.status, 'idle');
      assert.equal(t.a.state.error, undefined);
      assert.equal(t.subscriptionRefusals(), 1);
    },
  ],
  [
    'replaying a subscription refusal does not start recovery',
    () => {
      const t = make();
      t.line(subscriptionRefusal, true);
      t.line(refusedResult, true);
      assert.equal(t.subscriptionRefusals(), 0);
      assert.equal(t.hits(), 0);
      assert.equal(t.outs(), 0);
    },
  ],
  [
    'a refused subscription stops the session as a limit does (limitStopped) but emits subscriptionrefused, not limithit',
    () => {
      const t = make();
      assert.ok(!t.a.limitStopped);
      t.line(subscriptionRefusal);
      t.line(refusedResult);
      assert.equal(t.a.limitStopped, true);
      assert.equal(t.subscriptionRefusals(), 1);
      assert.equal(t.hits(), 0, 'no limit hit');
      assert.equal(t.a.state.status, 'error');
      assert.ok(!t.a.signedOut);
    },
  ],
  [
    'a refused subscription replayed sets limitStopped and emits nothing',
    () => {
      const t = make();
      t.line(subscriptionRefusal, true);
      t.line(refusedResult, true);
      assert.equal(t.a.limitStopped, true, 'after a restart the session still counts as stopped');
      assert.equal(t.subscriptionRefusals(), 0);
      assert.equal(t.hits(), 0);
      assert.equal(t.outs(), 0);
    },
  ],
  [
    'a turn with output tokens after a refused subscription clears limitStopped; a quiet turn does not',
    () => {
      const t = make();
      t.line(subscriptionRefusal);
      t.line(refusedResult);
      assert.equal(t.a.limitStopped, true);
      // A turn the CLI starts itself that asks the model nothing keeps the session stopped.
      t.line({ type: 'result', is_error: false, subtype: 'success', result: '', usage: { output_tokens: 0 } });
      assert.equal(t.a.limitStopped, true);
      assert.equal(t.hits(), 0);
      t.line({ type: 'user', message: { role: 'user', content: 'Try again' } });
      t.line({ type: 'result', subtype: 'success', is_error: false, result: 'Done', usage: { output_tokens: 120 } });
      assert.equal(t.a.limitStopped, false);
      assert.equal(t.a.state.status, 'idle');
      assert.equal(t.hits(), 0);
    },
  ],
  [
    'a refusal that follows a usage limit hit keeps limithit for the limit alone',
    () => {
      const t = make();
      t.line(limitError);
      t.line(failed);
      assert.equal(t.hits(), 2);
      t.line(subscriptionRefusal);
      t.line(refusedResult);
      assert.equal(t.a.limitStopped, true);
      assert.equal(t.hits(), 2, 'the refusal adds no limit hit');
      assert.equal(t.subscriptionRefusals(), 1);
    },
  ],
  [
    'an unrelated 403 does not trigger subscription recovery',
    () => {
      const t = make();
      const text = 'API Error: 403 Access denied to this resource';
      t.line({ ...subscriptionRefusal, error: 'permission_error', api_error_code: 'access_denied', message: { ...subscriptionRefusal.message, content: [{ type: 'text', text }] } });
      t.line({ ...refusedResult, result: text });
      assert.equal(t.subscriptionRefusals(), 0);
    },
  ],
  [
    'a signed-out result flags the turn and says so, and is no limit hit',
    () => {
      const t = make();
      t.line(notLoggedIn);
      assert.equal(t.a.signedOut, true);
      assert.equal(t.outs(), 1);
      assert.equal(t.hits(), 0);
      assert.ok(!t.a.limitStopped);
    },
  ],
  [
    'a rejected or expired token (401) flags it too, by its status or by its words',
    () => {
      const t = make();
      t.line(rejectedToken);
      assert.equal(t.a.signedOut, true);
      t.line({ type: 'result', is_error: true, subtype: 'success', result: 'Failed to authenticate', api_error_status: 401 });
      t.line({ type: 'result', is_error: true, subtype: 'success', result: 'Something went wrong', api_error_status: 401 });
      assert.equal(t.a.signedOut, true);
      assert.equal(t.outs(), 3);
    },
  ],
  [
    'a usage limit result does not flag a sign-out',
    () => {
      const t = make();
      t.line(limitError);
      t.line(failed);
      assert.equal(t.a.limitStopped, true);
      assert.ok(!t.a.signedOut);
      assert.equal(t.outs(), 0);
    },
  ],
  [
    'a turn that got through, or fails for another reason, clears the flag',
    () => {
      const t = make();
      t.line(notLoggedIn);
      t.line({ type: 'result', is_error: false, subtype: 'success', result: 'Done', usage: { output_tokens: 120 } });
      assert.equal(t.a.signedOut, false);
      t.line(notLoggedIn);
      t.line({ type: 'result', is_error: true, subtype: 'success', result: 'Request was aborted' });
      assert.equal(t.a.signedOut, false);
      assert.equal(t.outs(), 2);
    },
  ],
  [
    'a signed-out result in a transcript read back flags the turn but says nothing',
    () => {
      const runner = new EventEmitter() as any;
      runner.writeLine = () => {};
      const a = new ClaudeLive(runner, { sessionId: 's' } as any);
      let outs = 0;
      a.on('signedout', () => outs++);
      runner.emit('line', JSON.stringify(notLoggedIn), true);
      assert.equal(a.signedOut, true);
      assert.equal(outs, 0);
    },
  ],
  [
    'Codex: a failed turn whose error is unauthorized flags it, by its codexErrorInfo or by its words',
    () => {
      const t = makeCodex();
      t.note('turn/completed', codexFailed({ message: 'unexpected status 401 Unauthorized: Missing bearer or basic authentication in header', codexErrorInfo: 'unauthorized' }));
      assert.equal(t.a.signedOut, true);
      assert.equal(t.outs(), 1);
      t.note('turn/completed', codexFailed({ message: 'unexpected status 401 Unauthorized: Missing bearer' }));
      assert.equal(t.a.signedOut, true);
      t.note('turn/completed', codexFailed({ message: 'boom', codexErrorInfo: { httpConnectionFailed: { httpStatusCode: 401 } } }));
      assert.equal(t.outs(), 2, 'a 401 in the error info without the words is not enough');
      assert.equal(t.hits(), 0);
    },
  ],
  [
    'Codex: a usage limit or another failure, or a turn that completed, is no sign-out; the next turn clears it',
    () => {
      const t = makeCodex();
      t.note('turn/completed', codexFailed({ message: 'You hit your usage limit', codexErrorInfo: 'usageLimitExceeded' }));
      assert.ok(!t.a.signedOut);
      assert.equal(t.hits(), 1);
      t.note('turn/completed', codexFailed({ message: 'stream disconnected', codexErrorInfo: 'other' }));
      assert.ok(!t.a.signedOut);
      t.note('turn/completed', codexFailed({ message: 'Unauthorized', codexErrorInfo: 'unauthorized' }));
      assert.equal(t.a.signedOut, true);
      t.note('turn/completed', { turn: { id: 'u2', status: 'completed' } });
      assert.equal(t.a.signedOut, false);
      assert.equal(t.outs(), 1);
    },
  ],
  [
    'Codex: an error notice that is final says so; one that will retry, or one read back, does not',
    () => {
      const t = makeCodex();
      t.note('error', { error: { message: '401 Unauthorized', codexErrorInfo: 'unauthorized' }, willRetry: true });
      assert.equal(t.outs(), 0);
      t.note('error', { error: { message: '401 Unauthorized', codexErrorInfo: 'unauthorized' }, willRetry: false }, true);
      assert.equal(t.outs(), 0);
      t.note('error', { error: { message: '401 Unauthorized', codexErrorInfo: 'unauthorized' }, willRetry: false });
      assert.equal(t.outs(), 1);
    },
  ],
  [
    'a turn stopped by the limit stays stopped through a turn the CLI starts itself without reaching the model',
    () => {
      const t = make();
      t.line(limitError);
      t.line(failed);
      assert.equal(t.a.limitStopped, true);
      // A background task's notice: the CLI runs a turn that asks the model nothing.
      t.line({ type: 'user', message: { role: 'user', content: '<task-notification>failed</task-notification>' } });
      t.line({ type: 'result', is_error: false, subtype: 'success', result: '', usage: { output_tokens: 0 } });
      assert.equal(t.a.limitStopped, true);
      assert.equal(t.hits(), 2, 'no new limit hit for the quiet turn');
    },
  ],
  [
    'a turn that got through clears it',
    () => {
      const t = make();
      t.line(limitError);
      t.line(failed);
      t.line({ type: 'result', is_error: false, subtype: 'success', result: 'Done', usage: { output_tokens: 120 } });
      assert.equal(t.a.limitStopped, false);
    },
  ],
  [
    'the notice turn hitting the limit again keeps it stopped',
    () => {
      const t = make();
      t.line(failed);
      t.line(limitError);
      t.line(failed);
      assert.equal(t.a.limitStopped, true);
    },
  ],
  [
    'a subagent the usage limit stopped is kept, with what it was doing',
    () => {
      const t = make();
      t.line(started('t1', 'Check the logs'));
      t.line(notice('t1', 'failed', hitSummary('Check the logs')));
      assert.deepEqual([...t.a.limitTasks], [['t1', 'Check the logs']]);
    },
  ],
  [
    'a subagent that failed for another reason is not kept',
    () => {
      const t = make();
      t.line(started('t1', 'Check the logs'));
      t.line(notice('t1', 'failed', 'Agent "Check the logs" failed: Request was aborted'));
      assert.equal(t.a.limitTasks.size, 0);
    },
  ],
  [
    'a later notice of another kind for it removes it',
    () => {
      const t = make();
      t.line(started('t1', 'Check the logs'));
      t.line(notice('t1', 'failed', hitSummary('Check the logs')));
      assert.equal(t.a.limitTasks.size, 1);
      t.line(notice('t1', 'completed', 'Agent "Check the logs" completed'));
      assert.equal(t.a.limitTasks.size, 0);
    },
  ],
  [
    'a task that runs again (a task_updated to running, or a new task_started) removes it',
    () => {
      const t = make();
      t.line(started('t1', 'Check the logs'));
      t.line(started('t2', 'Read the docs'));
      t.line(notice('t1', 'failed', hitSummary('Check the logs')));
      t.line(notice('t2', 'failed', hitSummary('Read the docs')));
      assert.equal(t.a.limitTasks.size, 2);
      t.line({ type: 'system', subtype: 'task_updated', task_id: 't1', patch: { status: 'running' } });
      assert.deepEqual([...t.a.limitTasks.keys()], ['t2']);
      t.line(started('t2', 'Read the docs'));
      assert.equal(t.a.limitTasks.size, 0);
    },
  ],
  [
    'a task_updated that is not to running leaves it',
    () => {
      const t = make();
      t.line(started('t1', 'Check the logs'));
      t.line(notice('t1', 'failed', hitSummary('Check the logs')));
      t.line({ type: 'system', subtype: 'task_updated', task_id: 't1', patch: { description: 'Other' } });
      assert.equal(t.a.limitTasks.size, 1);
    },
  ],
  [
    'a notice with no task_started uses the quoted name, else the id',
    () => {
      const t = make();
      t.line(notice('t1', 'failed', hitSummary('Review the diff')));
      t.line(notice('t2', 'failed', "Agent terminated early: You've hit your weekly limit"));
      assert.equal(t.a.limitTasks.get('t1'), 'Review the diff');
      assert.equal(t.a.limitTasks.get('t2'), 't2');
    },
  ],
  [
    'replayed lines fill it too',
    () => {
      const runner = new EventEmitter() as any;
      runner.writeLine = () => {};
      const a = new ClaudeLive(runner, { sessionId: 's' } as any);
      runner.emit('line', JSON.stringify(started('t1', 'Check the logs')), true);
      runner.emit('line', JSON.stringify(notice('t1', 'failed', hitSummary('Check the logs'))), true);
      assert.deepEqual([...a.limitTasks], [['t1', 'Check the logs']]);
    },
  ],
  [
    'a refusal for a model the plan does not include says so at the line’s time, live and replayed, and is still a limit hit only live',
    () => {
      const at = '2026-11-25T20:32:52.848Z';
      const refusal = {
        type: 'assistant',
        message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text: 'Fable 5.2 requires usage credits. Turn on extra usage or pick another model.' }] },
        parent_tool_use_id: null,
        timestamp: at,
        error: 'rate_limit',
        is_api_error_message: true,
        api_error_status: 429,
        api_error: 'model_requires_usage_credits',
        api_error_code: 'credits_required',
      };
      const run = (text: string, replay: boolean) => {
        const runner = new EventEmitter() as any;
        runner.writeLine = () => {};
        const a = new ClaudeLive(runner, { sessionId: 's' } as any);
        const refused: number[] = [];
        let hits = 0;
        a.on('modelrefused', (when: number) => refused.push(when));
        a.on('limithit', () => hits++);
        runner.emit('line', text, replay);
        return { a, refused, hits };
      };
      const live = run(JSON.stringify(refusal), false);
      assert.deepEqual(live.refused, [Date.parse(at)]);
      assert.equal(live.a.limitStopped, true);
      assert.equal(live.hits, 1);
      const replayed = run(JSON.stringify(refusal), true);
      assert.deepEqual(replayed.refused, [Date.parse(at)], 'read again after a restart, at the time it was said');
      assert.equal(replayed.a.limitStopped, true);
      assert.equal(replayed.hits, 0);
      // Either marker is enough, and a line with no time is now.
      const { api_error: _a, timestamp: _t, ...codeOnly } = refusal;
      const before = Date.now();
      const bare = run(JSON.stringify(codeOnly), false);
      assert.equal(bare.refused.length, 1);
      assert.ok(bare.refused[0] >= before && bare.refused[0] <= Date.now());
    },
  ],
  [
    'a plain rate limit line, or one from a subagent, says nothing of a model the plan does not include',
    () => {
      const runner = new EventEmitter() as any;
      runner.writeLine = () => {};
      const a = new ClaudeLive(runner, { sessionId: 's' } as any);
      let refused = 0;
      a.on('modelrefused', () => refused++);
      runner.emit('line', JSON.stringify({ ...limitError, timestamp: '2026-11-25T20:32:52.848Z', api_error_status: 429 }), false);
      assert.equal(a.limitStopped, true);
      runner.emit('line', JSON.stringify({ ...limitError, api_error: 'model_requires_usage_credits', parent_tool_use_id: 'tu_1' }), false);
      assert.equal(refused, 0);
    },
  ],
  [
    'out of extra usage and reached-limit results also set limitStopped and emit limithit',
    () => {
      for (const result of [
        "You've reached your 5-hour limit · resets 4:20am (UTC)",
        "You're out of extra usage · resets 4pm (UTC)",
        'Usage limit reached',
      ]) {
        const t = make();
        t.line({ type: 'result', is_error: true, subtype: 'success', result });
        assert.equal(t.a.limitStopped, true, result);
        assert.equal(t.hits(), 1, result);
        assert.ok(!t.a.signedOut, result);
      }
    },
  ],
  [
    'a sign-out result after a limit-stopped turn clears limitStopped instead of keeping it stuck',
    () => {
      const t = make();
      t.line(limitError);
      t.line(failed);
      assert.equal(t.a.limitStopped, true);
      const hitsBefore = t.hits();
      t.line(notLoggedIn);
      assert.equal(t.a.signedOut, true);
      assert.equal(t.a.limitStopped, false);
      assert.equal(t.outs(), 1);
      assert.equal(t.hits(), hitsBefore, 'no spurious limit hit on sign-out');
    },
  ],
];

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).message}`);
    process.exitCode = 1;
  }
}
console.log(`${passed} of ${tests.length} passed`);
