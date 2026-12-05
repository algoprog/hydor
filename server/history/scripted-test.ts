// Script tests for one-off scripted runs: a transcript whose first prompt came from a program (`claude -p "…"` in a
// script or an agent's command, turnOrigin "sdk") is marked scripted and left out of the session list; one a person or
// Hydor typed into (turnOrigin "human") is not, nor one from before Claude Code wrote turnOrigin.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/history/scripted-test.ts && node dist/dev/scripted-test.js
import assert from 'node:assert/strict';
import { ClaudeParser } from './claude.ts';

const opts = { retain: false, collectChunks: false };
const read = (xs: object[]) => {
  const p = new ClaudeParser(opts);
  for (const x of xs) p.feed(JSON.stringify(x));
  p.finish();
  return p.summary.scripted;
};
const user = (uuid: string, content: string, extra: object = {}) => ({ type: 'user', uuid, timestamp: '2026-12-05T07:21:16.000Z', entrypoint: 'sdk-cli', message: { role: 'user', content }, ...extra });

assert.equal(read([user('u1', 'Translate this', { turnOrigin: 'sdk', promptSource: 'sdk' })]), true, 'claude -p "…": scripted');
assert.equal(read([user('u1', 'Fix the outage', { turnOrigin: 'human', promptSource: 'sdk' })]), false, "Hydor's own session (stream-json input): not scripted");
assert.equal(read([user('u1', 'Hi'), user('u2', 'Again', { turnOrigin: 'sdk' })]), false, 'an older transcript without turnOrigin on its first prompt: not scripted');
assert.equal(
  read([user('m0', 'caveat', { isMeta: true, turnOrigin: 'sdk' }), user('u1', 'Go', { turnOrigin: 'human' }), user('u2', 'More', { turnOrigin: 'sdk' })]),
  false,
  'the first real prompt decides; meta lines and later prompts do not',
);
console.log('scripted-test: ok');
