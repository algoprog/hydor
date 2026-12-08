// Which Hydor the `hydor` command acts on, and which copies set themselves up as the service. On 2026-11-17 a test copy
// (its data in /tmp/hydor-repro-view, PORT 8797) was started by an agent from the git clone: it set itself up as the
// user's service, with its settings in ~/.config/hydor.env, and came back at every boot. The `hydor` command read that
// file, so every `hydor run` agents of the app in use made went to the test copy, whose Codex sessions then showed in the
// app's sidebar as sessions of another program.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/service-test.ts && DATA_DIR=/tmp/hydor-test-service node dist/dev/service-test.js
import assert from 'node:assert/strict';
import { cliEnv, trialCopy } from './service.ts';

const file = 'PORT=8797\nHOST=127.0.0.1\nDATA_DIR="/tmp/hydor-repro-view/data"\n# a note\n';
const run = (env: NodeJS.ProcessEnv, text: string | null = file) => {
  const e = { ...env };
  cliEnv(e, () => {
    if (text === null) throw new Error('ENOENT');
    return text;
  });
  return e;
};

// In your own shell: the service's settings, unless the shell says otherwise; no file, nothing.
assert.deepEqual(run({ HOME: '/home/u' }), { HOME: '/home/u', PORT: '8797', HOST: '127.0.0.1', DATA_DIR: '/tmp/hydor-repro-view/data' });
assert.equal(run({ PORT: '9000' }).PORT, '9000', 'the shell’s own PORT wins');
assert.deepEqual(run({ HOME: '/home/u' }, null), { HOME: '/home/u' });

// In an agent's session: the server that runs it, never the file (which named the test copy).
const session = { HYDOR_SERVER_PORT: '8790', HYDOR_DATA_DIR: '/home/u/.hydor', HYDOR_SESSION_RUN: 'abc' };
assert.deepEqual(run(session), { ...session, PORT: '8790', DATA_DIR: '/home/u/.hydor' });
// A command aimed at a copy on purpose (PORT=… DATA_DIR=… hydor …) still goes there.
assert.deepEqual(run({ ...session, PORT: '18792', DATA_DIR: '/tmp/x' }), { ...session, PORT: '18792', DATA_DIR: '/tmp/x' });
console.log('the server hydor acts on: ok');

// The copy you use, started by hand from a clone in your home: it sets itself up as the service.
assert.equal(trialCopy('/home/u/hydor', '/home/u/.hydor', {}, '/tmp'), false);
// Its data in a temporary folder (as the copy above), or its code there, or started by an agent: a copy being tried out.
assert.equal(trialCopy('/home/u/hydor', '/tmp/hydor-repro-view/data', {}, '/tmp'), true);
assert.equal(trialCopy('/tmp/wt/hydor', '/home/u/.hydor', {}, '/tmp'), true);
assert.equal(trialCopy('/home/u/hydor', '/var/folders/xy/T/hydor-x', {}, '/var/folders/xy/T'), true, "the system's own temporary folder");
assert.equal(trialCopy('/home/u/hydor', '/home/u/.hydor', { HYDOR_SESSION_RUN: 'abc' }, '/tmp'), true);
// A folder that only starts like one is not in it.
assert.equal(trialCopy('/home/u/hydor', '/tmpdata/hydor', {}, '/tmp'), false);
console.log('copies that set themselves up as the service: ok');
