// Script test for which failed calls of a turn are steps of its work and which show with the reply (failedCalls.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/session/failedCalls-test.ts && DATA_DIR=/tmp/hydor-test-failed-calls-web node dist/dev/failedCalls-test.js
import assert from 'node:assert/strict';
import { stepsOfWork, type PlacedCall } from './failedCalls';

let n = 0;
const call = (status: string, o: Partial<PlacedCall> = {}): PlacedCall => ({ id: `c${++n}`, kind: 'shots', status, hasFailedWords: true, ...o });
const steps = (calls: PlacedCall[], ended: boolean) => [...stepsOfWork(calls, ended)].sort();
const ids = (...c: PlacedCall[]) => c.map((x) => x.id).sort();

// Nothing failed: nothing is a step.
assert.deepEqual(steps([call('completed'), call('running')], true), []);
assert.deepEqual(steps([], true), []);

// While the turn goes on, a failed call is a step: the agent is about to call again.
{
  const a = call('error');
  assert.deepEqual(steps([a], false), ids(a));
}

// The turn ended with it failed: it shows with the reply.
{
  const a = call('error');
  assert.deepEqual(steps([a], true), []);
}

// A later call of its kind that went well makes it a step, even a call of another tool of the same group.
{
  const a = call('error', { kind: 'shots' });
  const b = call('completed', { kind: 'shots' });
  assert.deepEqual(steps([a, b], true), ids(a));
  const c = call('running');
  assert.deepEqual(steps([call('error'), c], true).length, 1);
}

// A later call of another kind does not.
{
  const a = call('error', { kind: 'show_html' });
  const b = call('completed', { kind: 'save_page' });
  assert.deepEqual(steps([a, b], true), []);
}

// A call before the failure that went well changes nothing.
{
  const a = call('completed');
  const b = call('error');
  assert.deepEqual(steps([a, b], true), []);
}

// Several failed ones, the turn over: the last shows, the earlier are steps.
{
  const a = call('error');
  const b = call('error');
  const c = call('error');
  assert.deepEqual(steps([a, b, c], true), ids(a, b));
}

// A later call that was declined or stopped came to nothing: the failure still shows.
{
  const a = call('error');
  const b = call('declined');
  const c = call('interrupted');
  assert.deepEqual(steps([a, b, c], true), []);
}

// Declined and interrupted calls are never steps by this rule.
{
  const a = call('declined');
  const b = call('interrupted');
  assert.deepEqual(steps([a, b], false), []);
  assert.deepEqual(steps([a, b], true), []);
}

// A misfit call is always a step, with or without words, ended or not, whatever its status.
{
  const a = call('error', { misfit: true });
  const b = call('completed', { misfit: true, hasFailedWords: false });
  const c = call('error', { misfit: true, hasFailedWords: false });
  assert.deepEqual(steps([a, b, c], true), ids(a, b, c));
  assert.deepEqual(steps([a, b, c], false), ids(a, b, c));
}

// A misfit call does not make an earlier failure good, and is not the failure that shows.
{
  const a = call('error');
  const b = call('completed', { misfit: true });
  const c = call('error', { misfit: true });
  assert.deepEqual(steps([a, b, c], true), ids(b, c));
}

// A failed call after a misfit one shows with the reply, as the last of its kind.
{
  const a = call('error', { misfit: true });
  const b = call('error');
  assert.deepEqual(steps([a, b], true), ids(a));
}

// A view without words for a failure draws its own: not a step, however it went.
{
  const a = call('error', { hasFailedWords: false });
  const b = call('error', { hasFailedWords: false });
  assert.deepEqual(steps([a, b], false), []);
  assert.deepEqual(steps([a, b], true), []);
}

// A failed call with words, then a later failed one without: the later one is not "good", but it is not "failed with words" either.
{
  const a = call('error');
  const b = call('error', { hasFailedWords: false });
  assert.deepEqual(steps([a, b], true), []);
}

// Kinds are kept apart.
{
  const a = call('error', { kind: 'one' });
  const b = call('error', { kind: 'two' });
  const c = call('completed', { kind: 'two' });
  assert.deepEqual(steps([a, b, c], true), ids(b));
}

console.log('failedCalls: ok');
