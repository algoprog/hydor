// Checks for the record of messages between sessions (peer-log.ts): the states a message goes through as the receiving
// session's turn goes (queued, delivered, working, answered, done, stopped, usage limit), what the sending agent is told
// and when, the chain limit and its reset, and the words an error is cut to. The app around it is a stub.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/children/peer-log-test.ts
//   DATA_DIR=/tmp/hydor-test-peer-log node dist/dev/peer-log-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PEER_CHAIN_LIMIT, peerDetail, peerIdOf, stateFromOutput, type PeerMessage } from '../../shared/peer-marks.ts';
import { peerIdsIn, peerMessageOf, peerMessageText } from '../../shared/peer-message.ts';
import { deliveryNoteOf, isAppNotice } from '../../shared/app-notice.ts';
import { doingWords } from '../../shared/doing.ts';
import { openDb } from '../db.ts';
import { typedWords } from '../memory/typed.ts';
import { backAt, PeerLog } from './peer-log.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-peer-log-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

let clock = 1_800_000_000_000;
const status = new Map<string, string>();
const doing = new Map<string, string>();
const errors = new Map<string, string>();
const limitPending = new Set<string>();
const limitUntil = new Map<string, number | null>();
const told: { key: string; text: string }[] = [];
const changes: PeerMessage[] = [];
const titles: Record<string, string> = { 'claude:a': 'Refactor the models', 'codex:b': 'Token attributes', 'acp:c': 'Custom work' };
const log = new PeerLog(
  db,
  {
    doing: (k) => doing.get(k),
    status: (k) => status.get(k),
    error: (k) => errors.get(k),
    limitPending: (k) => limitPending.has(k),
    limitUntil: (k) => limitUntil.get(k),
    titleOf: (k) => titles[k],
    tell: async (k, text) => {
      told.push({ key: k, text });
    },
    changed: (m) => changes.push(m),
  },
  () => clock,
);
const reset = () => {
  db.exec('delete from peer_messages');
  told.length = 0;
  changes.length = 0;
  status.clear();
  doing.clear();
  errors.clear();
  limitPending.clear();
  limitUntil.clear();
};
const send = (from = 'claude:a', to = 'codex:b', text = 'The cf2 scripts moved.') => log.record({ from, to, text });
const stateOf = (id: string) => log.get(id)!.state;
/** What the session manager does when it hands a session a message: the agent starts a turn on it. */
const handOver = (id: string, to: string, st = 'working') => {
  status.set(to, st);
  log.deliveredId(to, id);
  log.status(to, st, 'idle');
};
const endTurn = (to: string, st: 'idle' | 'error' = 'idle') => {
  status.set(to, st);
  log.status(to, st, 'working');
};

test('a message waits as queued, then is delivered, then works with what the session does, then is done', () => {
  reset();
  const m = send();
  assert.equal(m.state, 'queued');
  assert.equal(m.fromTitle, 'Refactor the models');
  assert.equal(m.toTitle, 'Token attributes');
  status.set('codex:b', 'working');
  log.status('codex:b', 'working', 'idle');
  assert.equal(stateOf(m.id), 'queued', 'a message that waits for the turn to end is not in the turn that runs now');
  status.set('codex:b', 'idle');
  doing.set('codex:b', 'editing: peers.ts');
  log.deliveredId('codex:b', m.id);
  assert.equal(stateOf(m.id), 'delivered');
  status.set('codex:b', 'working');
  log.status('codex:b', 'working', 'idle');
  assert.equal(stateOf(m.id), 'working');
  assert.equal(log.get(m.id)!.detail, 'editing: peers.ts');
  doing.set('codex:b', 'running: npm test');
  log.doingChanged('codex:b');
  assert.equal(log.get(m.id)!.detail, 'running: npm test');
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'done');
  assert.equal(told.length, 0, 'nothing is told for a turn that ended without a reply');
  assert.ok(changes.length >= 4);
});

test('a message handed over in a running turn (joined) is in that turn', () => {
  reset();
  status.set('codex:b', 'working');
  const m = send();
  log.delivered('codex:b', peerMessageText({ from: 'claude:a', title: 'Refactor the models', text: 'x', id: m.id }));
  assert.equal(stateOf(m.id), 'working');
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'done');
});

test('a reply from the other session during its turn answers the message, and the answer is named', () => {
  reset();
  const m = send();
  handOver(m.id, 'codex:b');
  const reply = log.record({ from: 'codex:b', to: 'claude:a', text: 'Thanks, on it.' });
  assert.equal(stateOf(m.id), 'answered');
  assert.equal(log.get(m.id)!.answer, reply.id);
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'answered', 'the end of the turn leaves an answer an answer');
  assert.equal(stateOf(reply.id), 'queued');
});

test('a reply right after the turn ended still answers it; a late one does not', () => {
  reset();
  const m = send();
  handOver(m.id, 'codex:b');
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'done');
  clock += 60_000;
  log.record({ from: 'codex:b', to: 'claude:a', text: 'One more thing.' });
  assert.equal(stateOf(m.id), 'answered');
  const old = send();
  handOver(old.id, 'codex:b');
  endTurn('codex:b');
  clock += 10 * 60_000;
  log.record({ from: 'codex:b', to: 'claude:a', text: 'Much later.' });
  assert.equal(stateOf(old.id), 'done');
});

test('a message still queued is not answered by a message the other session writes about something else', () => {
  reset();
  const m = send();
  status.set('codex:b', 'working');
  log.record({ from: 'codex:b', to: 'claude:a', text: 'Unrelated.' });
  assert.equal(stateOf(m.id), 'queued');
});

test('a turn that ends on an error: stopped with the error’s first line, and the sender is told', async () => {
  reset();
  const m = send();
  handOver(m.id, 'codex:b');
  errors.set('codex:b', 'Request failed (https://api.example.com/v1/x?key=sk-abcdef0123456789abcdef) at /home/alex/project/server/a.ts: 500 Internal error\nstack…');
  endTurn('codex:b', 'error');
  const s = log.get(m.id)!;
  assert.equal(s.state, 'stopped');
  assert.equal(s.detail, 'Request failed at: 500 Internal error');
  assert.doesNotMatch(s.detail!, /https|sk-|\/home|api\.example/);
  assert.equal(told.length, 1);
  assert.equal(told[0].key, 'claude:a');
  assert.match(told[0].text, /^\[Delivery note\]\nThe session “Token attributes” stopped on an error before answering your message: Request failed/);
  assert.match(told[0].text, new RegExp(`message ${m.id}\\)$`));
  assert.ok(isAppNotice(told[0].text) && deliveryNoteOf(told[0].text)!.body.startsWith('The session'));
  assert.equal(typedWords(told[0].text), '', 'memory does not learn it as the person’s words');
});

test('a usage limit: the state holds, and the sender is told once, with the time it continues', async () => {
  reset();
  const m = send();
  handOver(m.id, 'codex:b');
  limitPending.add('codex:b');
  endTurn('codex:b', 'error');
  assert.equal(stateOf(m.id), 'limit');
  assert.equal(told.length, 0, 'it waits to learn when the session continues');
  const at = clock + 3 * 3_600_000;
  log.limited('codex:b', 'resume', at);
  const s = log.get(m.id)!;
  assert.equal(s.state, 'limit');
  assert.equal(s.until, at);
  assert.equal(told.length, 1);
  assert.match(told[0].text, new RegExp(`hit its usage limit before answering your message; it continues at ${backAt(at, clock).replace(':', '\\:')} and may answer then\\.`));
  log.limited('codex:b', 'resume', at + 60_000);
  assert.equal(told.length, 1, `once: ${JSON.stringify(told)}`);
  // It continues: the turn is under way again, then ends.
  limitPending.clear();
  status.set('codex:b', 'working');
  log.status('codex:b', 'working', 'idle');
  assert.equal(stateOf(m.id), 'working');
  assert.equal(log.get(m.id)!.until, undefined);
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'done');
});

test('a usage limit the app will not continue says so', () => {
  reset();
  const m = send('claude:a', 'acp:c');
  handOver(m.id, 'acp:c');
  limitPending.add('acp:c');
  endTurn('acp:c');
  log.limited('acp:c', 'none');
  assert.equal(told.length, 1);
  assert.match(told[0].text, /will not continue it by itself/);
  assert.equal(log.get(m.id)!.until, undefined);
});

test('a limit that the app carries on at once (another account) leaves nothing to tell', () => {
  reset();
  const m = send();
  handOver(m.id, 'codex:b');
  limitPending.add('codex:b');
  endTurn('codex:b');
  assert.equal(stateOf(m.id), 'limit');
  log.limited('codex:b', 'on');
  assert.equal(stateOf(m.id), 'delivered');
  assert.equal(told.length, 0);
});

test('a message sent to a session already held by a usage limit waits there', () => {
  reset();
  limitUntil.set('codex:b', clock + 3_600_000);
  const m = send();
  log.afterSend(m.id);
  assert.equal(stateOf(m.id), 'limit');
  assert.equal(log.get(m.id)!.until, clock + 3_600_000);
  assert.equal(told.length, 1);
  limitUntil.clear();
  handOver(m.id, 'codex:b');
  assert.equal(stateOf(m.id), 'working', 'handed over once it continues');
  endTurn('codex:b');
});

test('taken out of the queue by the person: stopped, nothing told', () => {
  reset();
  const m = send();
  log.dropped(peerMessageText({ from: 'claude:a', title: 'x', text: 'y', id: m.id }));
  assert.equal(stateOf(m.id), 'stopped');
  assert.equal(log.get(m.id)!.detail, 'Taken out of the queue');
  assert.equal(told.length, 0);
});

test('the chain limit counts messages either way between two sessions, until the person writes in one of them', () => {
  reset();
  db.exec('delete from peer_messages; delete from peer_person');
  for (let i = 0; i < PEER_CHAIN_LIMIT - 1; i++) log.record({ from: i % 2 ? 'codex:b' : 'claude:a', to: i % 2 ? 'claude:a' : 'codex:b', text: `m${i}` });
  assert.equal(log.chain('claude:a', 'codex:b'), PEER_CHAIN_LIMIT - 1);
  assert.equal(log.chain('codex:b', 'claude:a'), PEER_CHAIN_LIMIT - 1);
  log.record({ from: 'claude:a', to: 'codex:b', text: 'sixth' });
  assert.equal(log.chain('claude:a', 'codex:b'), PEER_CHAIN_LIMIT);
  assert.equal(log.chain('claude:a', 'acp:c'), 0, 'another pair is its own chain');
  clock += 1000;
  log.personWrote('codex:b');
  assert.equal(log.chain('claude:a', 'codex:b'), 0, 'the person writing in either session starts it again');
  clock += 1000;
  log.record({ from: 'claude:a', to: 'codex:b', text: 'again' });
  assert.equal(log.chain('claude:a', 'codex:b'), 1);
  clock += 1000;
  log.personWrote('claude:a');
  assert.equal(log.chain('claude:a', 'codex:b'), 0);
});

test('copies a person sends are in no chain, and the hour’s count is of agents’ messages', () => {
  reset();
  db.exec('delete from peer_messages; delete from peer_person');
  for (let i = 0; i < 8; i++) log.record({ from: 'claude:a', to: 'codex:b', text: `c${i}`, kind: 'copy' });
  assert.equal(log.chain('claude:a', 'codex:b'), 0);
  assert.equal(log.lastHour('claude:a'), 0);
  log.record({ from: 'claude:a', to: 'codex:b', text: 'a' });
  assert.equal(log.lastHour('claude:a'), 1);
  clock += 3_700_000;
  assert.equal(log.lastHour('claude:a'), 0);
});

test('the messages a session sent, the latest first, and to one session', () => {
  reset();
  db.exec('delete from peer_messages');
  const a = send('claude:a', 'codex:b', 'one');
  clock += 10;
  const b = send('claude:a', 'acp:c', 'two');
  clock += 10;
  send('codex:b', 'claude:a', 'back');
  assert.deepEqual(log.sentBy('claude:a').map((m) => m.id), [b.id, a.id]);
  assert.deepEqual(log.sentBy('claude:a', 10, 'codex:b').map((m) => m.id), [a.id]);
});

test('the id travels in the message’s tag and comes back out of it, whatever else is joined with it', () => {
  const t = peerMessageText({ from: 'claude:a', title: 'T', text: 'hi', id: 'pm-0a1b2c3d' });
  assert.match(t, /<hydor-session-message from="claude:a" from-name="T" id="pm-0a1b2c3d">/);
  assert.equal(peerMessageOf(t)!.from.messageId, 'pm-0a1b2c3d');
  assert.equal(peerMessageOf(t)!.body, 'hi');
  assert.deepEqual(peerIdsIn(`${t}\n\n${peerMessageText({ from: 'codex:b', title: 'U', text: 'yo', id: 'pm-ffffffff' })}`), ['pm-0a1b2c3d', 'pm-ffffffff']);
  assert.deepEqual(peerIdsIn(peerMessageText({ from: 'a:b', title: 'T', text: 'hi' })), []);
  assert.equal(peerIdOf('Sent to "X" (codex:b). (message pm-0a1b2c3d; message_session with status "pm-0a1b2c3d" says how it fares)'), 'pm-0a1b2c3d');
  assert.equal(peerIdOf('Not sent.'), null);
});

test('a step whose message the record lost reads its state from the call’s answer', () => {
  assert.equal(stateFromOutput('Queued: it goes to "X" (codex:b) when its current turn ends.'), 'queued');
  assert.equal(stateFromOutput('Sent to "X" (codex:b). An answer…'), 'delivered');
  assert.equal(stateFromOutput('Not sent to its agent: Hydor starts no turns…'), 'queued');
  assert.equal(stateFromOutput('The user said no to this.'), null);
  assert.equal(stateFromOutput('Sessions you can write to…'), null);
  assert.equal(stateFromOutput(undefined), null);
});

test('an error is cut to its first line without links, keys, addresses or paths', () => {
  assert.equal(peerDetail('Rate limited by https://api.x.test/v1?token=abc: try later\nmore'), 'Rate limited by try later');
  assert.equal(peerDetail('ENOENT: no such file /home/alex/secret/key.pem'), 'ENOENT: no such file');
  assert.equal(peerDetail('connect ECONNREFUSED 127.0.0.1:8080'), 'connect ECONNREFUSED');
  assert.equal(peerDetail('Invalid key sk-ant-api03-abcdefghijklmnop'), 'Invalid key');
  assert.equal(peerDetail('Cannot read C:\\Users\\me\\a.txt'), 'Cannot read');
  assert.equal(peerDetail(undefined), '');
  assert.ok(peerDetail('x'.repeat(500)).length <= 200);
});

test('what a session does is worded as sessions_at_work words it', () => {
  assert.equal(doingWords({ kind: 'editing', detail: 'peers.ts' }), 'editing: peers.ts');
  assert.equal(doingWords({ kind: 'writing' }), 'writing its reply');
  assert.equal(doingWords(undefined), undefined);
});

test('words for the agent', () => {
  const m = send();
  assert.match(PeerLog.words(m, clock), /^queued: /);
  assert.match(PeerLog.words({ ...m, state: 'limit', until: clock + 1000 }, clock), /^usage limit: it continues at \d\d:\d\d$/);
  assert.match(PeerLog.words({ ...m, state: 'stopped', detail: 'boom' }, clock), /^stopped: boom$/);
});

test('messages to one part of a conversation that switched agents are the conversation’s: those waiting wait on, one a second agent took has stopped', () => {
  const add = db.prepare('insert into session_agent_parts (key, session_key, position) values (?, ?, ?)');
  add.run('codex:b', 'codex:b', 0);
  add.run('claude:part', 'codex:b', 1);
  const waiting = send('claude:a', 'claude:part').id;
  const taken = send('claude:a', 'claude:part').id;
  handOver(taken, 'claude:part');
  const other = send('claude:a', 'acp:c').id;
  const again = new PeerLog(db, { doing: () => undefined, status: (k) => status.get(k), error: () => undefined, limitPending: () => false, limitUntil: () => undefined, titleOf: () => undefined, tell() {}, changed() {} }, () => clock);
  assert.deepEqual([again.get(waiting)!.to, again.get(waiting)!.state], ['codex:b', 'queued']);
  assert.deepEqual([again.get(taken)!.to, again.get(taken)!.state, again.get(taken)!.detail], ['codex:b', 'stopped', 'the program ended']);
  assert.deepEqual([again.get(other)!.to, again.get(other)!.state], ['acp:c', 'queued']);
  status.set('codex:b', 'working');
  again.deliveredId('codex:b', waiting);
  assert.equal(again.get(waiting)!.state, 'working', 'and it is marked as it goes');
  again.close();
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exit(1);
  }
}
log.close();
console.log(`peer-log: ${passed} passed`);
