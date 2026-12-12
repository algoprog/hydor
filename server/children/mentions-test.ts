// Checks for addressing other sessions with & (mentions.ts, shared/mentions.ts): the words of a chip and where & is plain text
// (inside code), which sessions and agents the picker offers and in what order, what a message may name (at most five, each one the
// person may write to), the copy each named session gets as the person's own message and how it is recorded (in no chain limit),
// the agent that keeps one conversation taking it in its inbox, and the answer coming back when the named session's turn ends.
// Sessions are a stub. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/children/mentions-test.ts
//   DATA_DIR=/tmp/hydor-test-mentions node dist/dev/mentions-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { alsoSentText, inCode, MENTION_MAX, mentionsIn, openMention, splitAlsoSent, tokenOf, withoutMention } from '../../shared/mentions.ts';
import { PEER_CHAIN_LIMIT } from '../../shared/peer-marks.ts';
import { peerIdsIn, peerItem, peerMessageOf, peerMessageText } from '../../shared/peer-message.ts';
import type { Agent, PeerFrom, SessionSummary, TimelineItem } from '../../shared/types.ts';
import { saveAssistant } from '../assistants/store.ts';
import { kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { typedWords } from '../memory/typed.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { setSessionOwner } from '../users/store.ts';
import { mentionable, planCopies, sendAnswersBack } from './mentions.ts';
import { peerLogOf } from './peers.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-mentions-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

type Fake = Partial<SessionSummary> & { agent: Agent; title: string; status?: 'idle' | 'working' };
const all = new Map<string, Fake>();
const delivered: { key: string; text: string; person?: boolean }[] = [];
const items = new Map<string, TimelineItem[]>();
const agy = new Set<string>();
const checkout = fs.mkdtempSync(path.join(tmp, 'repo-'));
fs.mkdirSync(path.join(checkout, '.git'));
const elsewhere = fs.mkdtempSync(path.join(tmp, 'else-'));

const summary = (key: string): SessionSummary | null => {
  const f = all.get(key);
  if (!f) return null;
  return { id: key, stats: {} as never, cwd: checkout, updatedAt: Date.now(), ...f, key, live: f.status ? ({ status: f.status } as never) : null } as SessionSummary;
};
const sessions = {
  peerLog: undefined as unknown,
  programStatus: (key: string) => all.get(key)?.status,
  limitPending: () => false,
  limitUntil: () => undefined,
  summary,
  list: () => ({ sessions: [...all.keys()].map((k) => summary(k)!), total: all.size }),
  async deliverOrQueue(key: string, text: string, o: { person?: boolean } = {}) {
    delivered.push({ key, text, person: o.person });
  },
  acpAccountAgentOf: (key: string) => (agy.has(key) ? 'antigravity' : null),
  async timeline(key: string) {
    return { parser: { items: items.get(key) ?? [] }, readMore: async () => {} };
  },
};
const pushed: { key: string; e: unknown }[] = [];
const deps = { app: {}, db, sessions, broadcast: () => {}, publicBase: () => 'https://naget.test', toSubscribers: (key: string, e: unknown) => pushed.push({ key, e }) } as unknown as Deps;
const add = (key: string, f: Fake) => {
  all.set(key, f);
  db.prepare('insert or ignore into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(key, f.agent, Date.now(), Date.now());
};

add('claude:me', { agent: 'claude', title: 'Address other sessions' });
add('codex:work', { agent: 'codex', title: 'Pinned messages', status: 'working' });
add('codex:idle', { agent: 'codex', title: 'Pinned notes of the week', updatedAt: Date.now() - 3 * 86_400_000 });
add('claude:far', { agent: 'claude', title: 'Pinned thesis chapter', cwd: elsewhere, updatedAt: Date.now() - 86_400_000 });
add('acp:custom', { agent: 'acp', acpAgent: 'console', acpName: 'Custom', title: 'Send later and repeat', status: 'working' });
add('acp:agy', { agent: 'acp', acpAgent: 'antigravity', acpName: 'Antigravity CLI', title: 'Gemini work' });
add('claude:old', { agent: 'claude', title: 'Archived one', archived: true });
add('claude:prog', { agent: 'claude', title: 'A program subagent', subagentOf: 'codex:work' });
add('claude:kid', { agent: 'claude', title: 'My subagent' });
setSessionExtra(db, 'claude:kid', { parent: 'claude:me' });
add('claude:vscode', { agent: 'claude', title: 'In VS Code', external: { client: 'VS Code', status: 'idle' } as never });
add('claude:guest', { agent: 'claude', title: 'A guest’s' });
setSessionOwner(db, 'claude:guest', 'maria');
add('claude:secret', { agent: 'claude', title: 'Secret work' });
setSessionExtra(db, 'claude:secret', { confidential: true } as never);
agy.add('acp:agy');
peerLogOf(deps);

test('a chip’s words: the title’s words joined, cut short, never the same twice', () => {
  assert.equal(tokenOf('Pinned messages'), 'Pinned-messages');
  assert.equal(tokenOf('  Fix: the “queue” & the `box`! '), 'Fix:-the-queue-the-box');
  assert.equal(tokenOf('A very long title that goes on and on and on'), 'A-very-long-title-that');
  assert.equal(tokenOf('Q3 report summary for the board'), 'Q3-report-summary-for', 'cut at a word’s end');
  assert.equal(tokenOf('Supercalifragilisticexpialidocious title'), 'Supercalifragilisticexpi', 'one long word is cut where it stands');
  assert.equal(tokenOf('Pinned messages', ['pinned-messages']), 'Pinned-messages-2');
  assert.equal(tokenOf('Pinned messages', ['Pinned-messages', 'Pinned-messages-2']), 'Pinned-messages-3');
  assert.equal(tokenOf('???'), 'session');
});

test('& is plain text inside code, and opens the picker only as a word of its own', () => {
  assert.deepEqual(openMention('look at &'), { start: 8, query: '' });
  assert.deepEqual(openMention('&Pin'), { start: 0, query: 'Pin' });
  assert.deepEqual(openMention('ask &pin'), { start: 4, query: 'pin' });
  assert.equal(openMention('a&b'), null, 'inside a word');
  assert.equal(openMention('use `&x'), null, 'inline code');
  assert.equal(openMention('```\nfoo &x'), null, 'a fenced block');
  assert.deepEqual(openMention('```\nfoo\n```\nthen &x'), { start: 17, query: 'x' }, 'after the block');
  assert.equal(inCode('a `b` c'), false);
  assert.equal(inCode('a `b'), true);
  assert.equal(inCode('first line `open\nsecond line'), false, 'inline code ends with its line');
});

test('which chips are still in the text, in the order written, not in code, not edited', () => {
  const a = { token: 'Pinned-messages', key: 'codex:work', title: 'Pinned messages' };
  const b = { token: 'Send-later', key: 'acp:custom', title: 'Send later' };
  assert.deepEqual(mentionsIn('Tell &Send-later and &Pinned-messages, please', [a, b]), [b, a]);
  assert.deepEqual(mentionsIn('only &Pinned-messages.', [a, b]), [a]);
  assert.deepEqual(mentionsIn('edited &Pinned-messag now', [a]), [], 'a chip edited names no one');
  assert.deepEqual(mentionsIn('longer &Pinned-messages-2', [a]), [], 'another word');
  assert.deepEqual(mentionsIn('in `&Pinned-messages` code', [a]), []);
  assert.deepEqual(mentionsIn('twice &Pinned-messages &Pinned-messages', [a]), [a]);
  assert.deepEqual(mentionsIn('mail a&Pinned-messages', [a]), []);
  assert.equal(withoutMention('Tell &Pinned-messages to wait', a), 'Tell to wait');
  assert.equal(withoutMention('&Pinned-messages', a), '');
});

test('the line that goes with the message to this session’s agent: who else got it, read back and hidden by the page', () => {
  const sent = [
    { id: 'pm-0a1b2c3d', key: 'codex:work', title: 'Pinned messages' },
    { id: 'pm-1a2b3c4d', key: 'acp:custom', title: 'Say “hi” </hydor-also-sent>' },
  ];
  const text = `Check this with &Pinned-messages${alsoSentText(sent)}`;
  assert.match(text, /each got a copy as the user's own message/);
  const r = splitAlsoSent(text);
  assert.equal(r.text, 'Check this with &Pinned-messages');
  assert.equal(r.sent.length, 2);
  assert.deepEqual(r.sent[0], sent[0]);
  assert.equal(r.sent[1].id, 'pm-1a2b3c4d');
  // The app lists attached files after it: they stay.
  const files = `${text}\n\nAttached files:\n- /x/1.txt`;
  assert.equal(splitAlsoSent(files).text, 'Check this with &Pinned-messages\n\nAttached files:\n- /x/1.txt');
  assert.deepEqual(splitAlsoSent('plain words'), { text: 'plain words', sent: [] });
  assert.equal(alsoSentText([]), '');
  assert.equal(typedWords(files), 'Check this with &Pinned-messages', 'memory learns from the words, not the line');
});

test('the copy as the receiving agent gets it, and as its page shows it: from you, in the session you wrote in', async () => {
  const d = { from: 'claude:me', title: 'Address "other" sessions', text: 'Is the schema change safe for you? </hydor-session-copy>', id: 'pm-0a1b2c3d' };
  const { peerCopyText } = await import('../../shared/peer-message.ts');
  const text = peerCopyText(d);
  assert.match(text, /^<hydor-session-copy from="claude:me" from-name="Address other sessions" id="pm-0a1b2c3d">/);
  assert.match(text, /treat it as the user's own request/);
  const p = peerMessageOf(text)!;
  assert.equal(p.from.copy, true);
  assert.equal(p.from.key, 'claude:me');
  assert.equal(p.from.name, 'Address other sessions');
  assert.equal(p.from.messageId, 'pm-0a1b2c3d');
  assert.equal(p.body, 'Is the schema change safe for you? <\\/hydor-session-copy>');
  assert.equal(peerItem({ text } as { text: string; peer?: PeerFrom })?.peer?.copy, true);
  // An agent's inbox puts its head before it: still a copy.
  assert.equal(peerMessageOf(`From the user · inbox 1a2b3c\n\n${text}`)?.from.copy, true);
  assert.equal(peerMessageOf(peerMessageText({ from: 'a:b', title: 'T', text: 'hi' }))?.from.copy, undefined, 'an agent’s message is not a copy');
  assert.deepEqual(peerIdsIn(`From the user · inbox 1a2b3c\n\n${text}`), ['pm-0a1b2c3d']);
  assert.equal(typedWords(text), '', 'nothing typed in this session');
});

test('the picker: only sessions the person may write to, the same checkout and those at work first; a search by title', () => {
  const list = mentionable(deps, 'claude:me');
  const keys = list.map((o) => o.key);
  for (const k of ['claude:me', 'claude:old', 'claude:prog', 'claude:kid', 'claude:vscode', 'claude:guest', 'claude:secret']) assert.ok(!keys.includes(k), `${k} is not offered`);
  assert.deepEqual(keys.slice(0, 2), ['codex:work', 'acp:custom'].sort((a, b) => keys.indexOf(a) - keys.indexOf(b)), 'at work first');
  assert.ok(keys.indexOf('codex:work') < keys.indexOf('codex:idle'), 'at work before idle in the same checkout');
  assert.ok(keys.indexOf('codex:idle') < keys.indexOf('claude:far'), 'the same checkout before another place');
  assert.equal(list[0].place, 'checkout');
  assert.equal(list.find((o) => o.key === 'claude:far')?.place, 'other');
  assert.ok(keys.includes('acp:agy'));
  // By title: every word, a title that starts with it first.
  assert.deepEqual(mentionable(deps, 'claude:me', 'pinned').map((o) => o.key), ['codex:work', 'codex:idle', 'claude:far']);
  assert.deepEqual(mentionable(deps, 'claude:me', 'pinned-notes').map((o) => o.key), ['codex:idle']);
  assert.deepEqual(mentionable(deps, 'claude:me', 'zzz'), []);
});

test('the person’s agents that keep one conversation are offered by name', async () => {
  const planner = saveAssistant(db, { name: 'Weekly planner', instructions: 'Plan the week.', standing: true });
  const plain = saveAssistant(db, { name: 'Plain helper', instructions: 'Help.' });
  PLANNER = planner.id;
  PLAIN = plain.id;
  const list = mentionable(deps, 'claude:me');
  const a = list.find((o) => o.key === `agent:${PLANNER}`)!;
  assert.equal(a.agent, true);
  assert.equal(a.title, 'Weekly planner');
  assert.ok(!list.some((o) => o.key === `agent:${PLAIN}`), 'an agent without its own conversation is not offered');
  assert.deepEqual(mentionable(deps, 'claude:me', 'planner').map((o) => o.key), [`agent:${PLANNER}`]);
});

test('what a message may name: at most five, each one the person may write to, with words to send', async () => {
  const bad = (named: unknown, re: RegExp, text = 'hello') => assert.rejects(planCopies(deps, 'claude:me', named, text), re);
  assert.equal(await planCopies(deps, 'claude:me', undefined, 'hi'), null);
  assert.equal(await planCopies(deps, 'claude:me', [], 'hi'), null);
  await bad(['codex:work', 'codex:idle', 'claude:far', 'acp:custom', 'acp:agy', 'claude:other'], /at most 5 sessions/);
  await bad('codex:work', /a list of session keys/);
  await bad(['claude:me'], /That is this session/);
  await bad(['claude:old'], /archived/);
  await bad(['claude:kid'], /Hydor subagents/);
  await bad(['claude:prog'], /inside the session codex:work/);
  await bad(['claude:vscode'], /open in another program/);
  await bad(['claude:guest'], /not one of this person’s/);
  await bad(['claude:secret'], /confidential/);
  await bad(['codex:nobody'], /No session with that key/);
  await bad([`agent:${PLAIN}`], /does not keep a conversation of its own/);
  await bad(['codex:work'], /nothing to send/, '   ');
  assert.equal(delivered.length, 0, 'nothing went for what was refused');
  // The same one twice is one.
  const plan = (await planCopies(deps, 'claude:me', ['codex:work', 'codex:work'], 'hi'))!;
  assert.equal(plan.sent.length, 1);
  assert.equal(MENTION_MAX, 5);
});

test('a copy goes to each named session as the person’s own message, recorded with marks, and counts in no chain limit', async () => {
  db.exec('delete from peer_messages; delete from peer_person');
  delivered.length = 0;
  const log = peerLogOf(deps);
  const plan = (await planCopies(deps, 'claude:me', ['codex:work', 'acp:agy'], 'Can you check the schema change?'))!;
  assert.deepEqual(plan.sent.map((c) => c.key), ['codex:work', 'acp:agy']);
  assert.equal(plan.sent[0].title, 'Pinned messages');
  assert.ok(plan.sent.every((c) => /^pm-[0-9a-f]{8}$/.test(c.id)));
  assert.equal(log.get(plan.sent[0].id), undefined, 'nothing is recorded before the message went');
  await plan.go();
  assert.equal(delivered.length, 2);
  const to = (k: string) => delivered.find((d) => d.key === k)!;
  const p = peerMessageOf(to('codex:work').text)!;
  assert.equal(p.from.copy, true);
  assert.equal(p.from.key, 'claude:me');
  assert.equal(p.body, 'Can you check the schema change?');
  assert.equal(p.from.messageId, plan.sent[0].id);
  assert.equal(to('codex:work').person, false);
  assert.equal(to('acp:agy').person, true, 'Antigravity CLI takes what the person addressed to it');
  // One mark row per named session: recorded as messages from this session, of the copy kind.
  const m = log.get(plan.sent[0].id)!;
  assert.equal(m.kind, 'copy');
  assert.equal(m.from, 'claude:me');
  assert.equal(m.to, 'codex:work');
  assert.equal(m.state, 'queued');
  assert.deepEqual(log.sentBy('claude:me').map((x) => x.to).sort(), ['acp:agy', 'codex:work']);
  // Delivered when it went into the other agent's turn, as for any message.
  log.delivered('codex:work', to('codex:work').text);
  assert.equal(log.get(plan.sent[0].id)!.state, 'working', 'delivered into a session at work: its turn is under way');
  // No chain: the person wrote it.
  assert.equal(log.chain('claude:me', 'codex:work'), 0);
  assert.equal(log.lastHour('claude:me'), 0);
  assert.equal(PEER_CHAIN_LIMIT, 6);
});

test('a copy that cannot be handed over shows as stopped under the message, and the rest still go', async () => {
  db.exec('delete from peer_messages');
  delivered.length = 0;
  const log = peerLogOf(deps);
  const real = sessions.deliverOrQueue;
  sessions.deliverOrQueue = async (key: string, text: string) => {
    if (key === 'codex:idle') throw new Error('The program would not start (see https://x.test/log)');
    return real(key, text);
  };
  try {
    const plan = (await planCopies(deps, 'claude:me', ['codex:idle', 'codex:work'], 'ping'))!;
    await plan.go();
    const [a, b] = plan.sent.map((c) => log.get(c.id)!);
    assert.equal(a.state, 'stopped');
    assert.equal(a.detail, 'The program would not start (see');
    assert.equal(b.state, 'queued');
    assert.deepEqual(delivered.map((d) => d.key), ['codex:work']);
  } finally {
    sessions.deliverOrQueue = real;
  }
});

test('an agent that keeps one conversation gets the copy in its inbox, from the person', async () => {
  db.exec('delete from peer_messages');
  delivered.length = 0;
  add('claude:planner', { agent: 'claude', title: 'Weekly planner' });
  kvSet(db, `assistants.standing.${PLANNER}`, 'claude:planner');
  const log = peerLogOf(deps);
  const plan = (await planCopies(deps, 'claude:me', [`agent:${PLANNER}`], 'Move the review to Friday'))!;
  assert.equal(plan.sent[0].key, 'claude:planner', 'its conversation, not the agent’s id');
  await plan.go();
  await new Promise((r) => setTimeout(r, 50));
  const d = delivered.find((x) => x.key === 'claude:planner')!;
  assert.match(d.text, /^From the user · inbox [0-9a-f]{6}\n\n<hydor-session-copy /);
  assert.equal(peerMessageOf(d.text)?.from.copy, true);
  log.delivered('claude:planner', d.text);
  assert.equal(log.get(plan.sent[0].id)!.state, 'delivered');
  assert.equal(log.get(plan.sent[0].id)!.to, 'claude:planner');
});

let PLANNER = '';
let PLAIN = '';
const turnItems = (reply: string, at = Date.now() - 1000): TimelineItem[] => [
  { kind: 'user', id: 'u1', seq: 1, ts: at, text: 'whatever began the turn' } as TimelineItem,
  { kind: 'assistant', id: 'a1', seq: 2, ts: at + 1, text: reply } as TimelineItem,
  { kind: 'turn', id: 't1', seq: 3, ts: at + 2, status: 'completed' } as unknown as TimelineItem,
];

test('when the named session’s turn ends, its last reply comes back here as a message from it, and the copy is answered', async () => {
  db.exec('delete from peer_messages');
  delivered.length = 0;
  const log = peerLogOf(deps);
  const plan = (await planCopies(deps, 'claude:me', ['codex:work'], 'Can you check the schema change?'))!;
  await plan.go();
  const id = plan.sent[0].id;
  log.deliveredId('codex:work', id);
  delivered.length = 0;
  items.set('codex:work', turnItems('Checked: the schema change is safe.\n\nOne caveat on the index.'));
  const endedAt = Date.now() + 5;
  log.status('codex:work', 'idle', 'working');
  await sendAnswersBack(deps, { key: 'codex:work', status: 'idle', startedAt: endedAt - 5000, endedAt, external: false });
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].key, 'claude:me', 'back to the session the person wrote in');
  const back = peerMessageOf(delivered[0].text)!;
  assert.equal(back.from.key, 'codex:work');
  assert.equal(back.from.name, 'Pinned messages');
  assert.ok(!back.from.copy, 'a message from that session, as peer messages show');
  assert.equal(back.body, 'Checked: the schema change is safe.\n\nOne caveat on the index.');
  assert.match(delivered[0].text, /message_session with key "codex:work"/);
  const answer = log.get(back.from.messageId!)!;
  assert.equal(answer.kind, 'copy', 'the answer counts in no chain limit either');
  assert.equal(answer.from, 'codex:work');
  assert.equal(answer.to, 'claude:me');
  const m = log.get(id)!;
  assert.equal(m.state, 'answered');
  assert.equal(m.answer, answer.id);
  assert.equal(log.chain('claude:me', 'codex:work'), 0);
  // Once: a second turn end does not send it again.
  delivered.length = 0;
  await sendAnswersBack(deps, { key: 'codex:work', status: 'idle', startedAt: endedAt, endedAt: endedAt + 10, external: false });
  assert.equal(delivered.length, 0);
});

test('nothing comes back for a turn that stopped, was cut short, had no reply, or began after the copy went in', async () => {
  db.exec('delete from peer_messages');
  const log = peerLogOf(deps);
  const go = async (to: string) => {
    const plan = (await planCopies(deps, 'claude:me', [to], 'question'))!;
    await plan.go();
    return plan.sent[0].id;
  };
  const end = (key: string, o: { status?: 'idle' | 'error'; at?: number } = {}) => {
    const endedAt = o.at ?? Date.now() + 5;
    return sendAnswersBack(deps, { key, status: o.status ?? 'idle', startedAt: endedAt - 1000, endedAt, external: false });
  };
  // Still waiting in the queue: the turn that ended before it went in is not its turn.
  delivered.length = 0;
  const queued = await go('codex:idle');
  items.set('codex:idle', turnItems('an older answer'));
  delivered.length = 0;
  await end('codex:idle');
  assert.equal(delivered.length, 0);
  assert.equal(log.get(queued)!.state, 'queued');
  // Went in, but its turn ended on an error: the mark says Stopped, no reply to bring back.
  log.deliveredId('codex:idle', queued);
  delivered.length = 0;
  await end('codex:idle', { status: 'error' });
  assert.equal(delivered.length, 0);
  // Went in, but the turn wrote nothing at its end.
  items.set('codex:idle', [{ kind: 'user', id: 'u1', seq: 1, ts: Date.now() - 100, text: 'q' } as TimelineItem]);
  await end('codex:idle');
  assert.equal(delivered.length, 0);
  assert.equal(log.relayable('codex:idle', Date.now() + 1000).length, 0, 'not tried again');
  // The agent answered the copy itself with message_session: that is the answer.
  const own = await go('codex:work');
  log.deliveredId('codex:work', own);
  items.set('codex:work', turnItems('a reply'));
  log.record({ from: 'codex:work', to: 'claude:me', text: 'Yes, it is safe.' });
  assert.equal(log.get(own)!.state, 'answered');
  delivered.length = 0;
  await end('codex:work');
  assert.equal(delivered.length, 0, 'not answered twice');
});

test('the record of an older database gains the columns the copies need', () => {
  const old = openDb(path.join(tmp, 'old.db'));
  old.exec(`create table peer_messages (id text primary key, from_key text not null, to_key text not null, from_title text, to_title text, text text not null,
    kind text not null default 'agent', sent_at integer not null, state text not null, state_at integer not null, detail text, until integer, answer text, noted integer not null default 0);`);
  const cols = () => (old.prepare('pragma table_info(peer_messages)').all() as { name: string }[]).map((c) => c.name);
  assert.ok(!cols().includes('relayed'));
  peerLogOfOld(old);
  assert.ok(cols().includes('relayed') && cols().includes('delivered_at'));
});

import { PeerLog } from './peer-log.ts';
function peerLogOfOld(d: ReturnType<typeof openDb>) {
  return new PeerLog(d, { doing: () => undefined, status: () => undefined, error: () => undefined, limitPending: () => false, limitUntil: () => undefined, titleOf: () => undefined, tell: () => {}, changed: () => {} });
}

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exit(1);
  }
}
console.log(`mentions: ${passed} passed`);
