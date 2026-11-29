// Script tests for the machines that use this one and are connected to it (server/machine-clients.ts): what a connecting
// machine is called and whether it takes projects, calls and their replies, an error reply keeping its status and words, a
// call that is not answered in time, calls ending when their socket closes, a machine that connects again replacing its old
// socket (the old one closing later takes nothing away), and frames from a socket that is not the registered one or that do
// not parse being ignored; the lend flag a machine announces; and the streams a machine that lets this one open it is asked for
// (expectStream and pair: only the socket with the access token that machine is connected with pairs, once, in time, and not
// after the machine has gone). Sockets are stand-ins. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/machine-clients-test.ts
//   node dist/dev/machine-clients-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import WebSocket, { WebSocketServer } from 'ws';
import { LIVE } from './machine-back.ts';
import { MachineClients } from './machine-clients.ts';
import { RemoteError, Unreachable } from './spaces/transfer/endpoints.ts';

/** A socket as the registry uses it: it sends, it says what it hears, and it closes. */
class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: any[] = [];
  send(s: string) {
    this.sent.push(JSON.parse(s));
  }
  hear(frame: unknown) {
    this.emit('message', typeof frame === 'string' ? frame : JSON.stringify(frame));
  }
  close() {
    this.readyState = 3;
    this.emit('close');
  }
  get ws() {
    return this as unknown as WebSocket;
  }
}

const ID = 'a1b2c3d4e5f60718';
const hello = { tokenId: 't1', tokenName: 'My laptop', id: ID, host: 'laptop.local', version: '0.121.0', can: ['send'] };
const tick = () => new Promise((r) => setTimeout(r, 5));

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

test('list and get: the ref, the name, whether it takes projects', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  assert.deepEqual(c.list().map((x) => ({ ref: x.ref, name: x.name, host: x.host, version: x.version, takes: x.takes })), [{ ref: `c:${ID}`, name: 'My laptop', host: 'laptop.local', version: '0.121.0', takes: true }]);
  assert.equal(c.get(`c:${ID}`)?.name, 'My laptop');
  assert.equal(c.get('c:nothing'), undefined);
  // An older Hydor says nothing about itself: it is known by its token, and takes nothing.
  const old = new FakeSocket();
  c.add(old.ws, { tokenId: 't2', tokenName: 'Old Mac' });
  assert.deepEqual(c.get('c:token-t2'), { ref: 'c:token-t2', name: 'Old Mac', takes: false, since: c.get('c:token-t2')!.since });
  // An id that is not an id is none; a machine without 'send' takes none; long words are cut.
  c.add(new FakeSocket().ws, { tokenId: 't3', tokenName: 'X', id: '../../etc', can: ['send'] });
  assert.equal(c.get('c:token-t3')?.takes, false);
  c.add(new FakeSocket().ws, { tokenId: 't4', tokenName: 'Y', id: 'ffffffff', host: 'h'.repeat(200), version: 'v'.repeat(50), can: [] });
  const y = c.get('c:ffffffff')!;
  assert.equal(y.takes, false);
  assert.equal(y.host!.length, 80);
  assert.equal(y.version!.length, 20);
});

test('events: changed and back on add, changed and gone on close', async () => {
  const c = new MachineClients();
  const seen: string[] = [];
  for (const e of ['changed', 'back', 'gone']) c.on(e, (ref?: string) => seen.push(ref ? `${e}:${ref}` : e));
  const a = new FakeSocket();
  c.add(a.ws, hello);
  a.close();
  assert.deepEqual(seen, ['changed', `back:c:${ID}`, 'changed', `gone:c:${ID}`]);
  assert.deepEqual(c.list(), []);
});

test('call and reply: the value comes back, ids do not mix', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const p1 = c.call(`c:${ID}`, 'info', {}, 1000);
  const p2 = c.call(`c:${ID}`, 'place', { name: 'x' }, 1000);
  assert.equal(a.sent.length, 2);
  assert.deepEqual(a.sent[0], { t: 'call', id: a.sent[0].id, op: 'info', args: {} });
  assert.deepEqual(a.sent[1].args, { name: 'x' });
  assert.notEqual(a.sent[0].id, a.sent[1].id);
  a.hear({ t: 'reply', id: a.sent[1].id, ok: true, value: { folder: '/home/x/y' } });
  a.hear({ t: 'reply', id: a.sent[0].id, ok: true, value: { host: 'laptop' } });
  assert.deepEqual(await p2, { folder: '/home/x/y' });
  assert.deepEqual(await p1, { host: 'laptop' });
});

test('an error reply is a RemoteError with its status and words', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const p = c.call(`c:${ID}`, 'send', {}, 1000);
  a.hear({ t: 'reply', id: a.sent[0].id, ok: false, status: 409, error: 'There are files at /home/x already' });
  await assert.rejects(p, (e: unknown) => e instanceof RemoteError && e.status === 409 && e.message === 'There are files at /home/x already');
});

test('a call that is not answered in time says so, and a late reply is ignored', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const p = c.call(`c:${ID}`, 'info', {}, 20);
  await assert.rejects(p, (e: unknown) => e instanceof Unreachable && e.message === 'My laptop did not answer in time');
  a.hear({ t: 'reply', id: a.sent[0].id, ok: true, value: 1 });
});

test('a call to a machine that is not connected is refused at once', async () => {
  const c = new MachineClients();
  await assert.rejects(c.call('c:nobody', 'info', {}, 1000), (e: unknown) => e instanceof Unreachable && /not connected/.test((e as Error).message));
});

test('closing ends the pending calls, naming the machine', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const p = c.call(`c:${ID}`, 'info', {}, 5000);
  a.close();
  await assert.rejects(p, (e: unknown) => e instanceof Unreachable && e.message === 'My laptop is not connected now');
});

test('the same machine connecting again replaces the old socket; the old one closing later changes nothing', async () => {
  const c = new MachineClients();
  const gone: string[] = [];
  c.on('gone', (ref: string) => gone.push(ref));
  const oldSock = new FakeSocket();
  c.add(oldSock.ws, hello);
  const pending = c.call(`c:${ID}`, 'info', {}, 5000);
  const fresh = new FakeSocket();
  c.add(fresh.ws, hello);
  assert.equal(c.list().length, 1);
  // Calls now go to the new socket.
  const p = c.call(`c:${ID}`, 'info', {}, 1000);
  assert.equal(fresh.sent.length, 1);
  assert.equal(oldSock.sent.length, 1);
  // The old socket closes: its own pending call ends, the machine stays listed, nothing says it is gone.
  oldSock.close();
  await assert.rejects(pending, Unreachable);
  assert.equal(c.list().length, 1);
  assert.deepEqual(gone, []);
  fresh.hear({ t: 'reply', id: fresh.sent[0].id, ok: true, value: 'fine' });
  assert.equal(await p, 'fine');
  fresh.close();
  assert.deepEqual(gone, [`c:${ID}`]);
  assert.deepEqual(c.list(), []);
});

test('transfer frames are passed on, from the registered socket only, and only when they have the shape', async () => {
  const c = new MachineClients();
  const got: any[] = [];
  c.on('transfer', (ref: string, handoff: string, t: any) => got.push([ref, handoff, t.id, t.state]));
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const t = { id: 'abc', state: 'sending', done: { files: 1, bytes: 10 }, total: { files: 2, bytes: 20 } };
  a.hear({ t: 'transfer', handoff: 'h1', transfer: t });
  // Not parseable, not an object, a wrong shape, no handoff id: nothing.
  a.hear('not json');
  a.hear('[1,2]');
  a.hear('null');
  a.hear({ t: 'transfer', handoff: 'h2', transfer: { id: 'abc', state: 'weird', done: t.done, total: t.total } });
  a.hear({ t: 'transfer', handoff: 'h3', transfer: { id: 'abc', state: 'done' } });
  a.hear({ t: 'transfer', transfer: t });
  a.hear({ t: 'reply', id: 'x', ok: true });
  a.hear({ t: 'sub', key: 'whatever' });
  assert.deepEqual(got, [[`c:${ID}`, 'h1', 'abc', 'sending']]);
  // An old socket that was replaced is not the registered one any more.
  const fresh = new FakeSocket();
  c.add(fresh.ws, hello);
  a.hear({ t: 'transfer', handoff: 'h4', transfer: t });
  assert.equal(got.length, 1);
  fresh.hear({ t: 'transfer', handoff: 'h5', transfer: t });
  assert.equal(got.length, 2);
  // A socket that was never added says nothing to anyone (a browser's does not reach the registry at all).
  const stranger = new FakeSocket();
  stranger.hear({ t: 'transfer', handoff: 'h6', transfer: t });
  assert.equal(got.length, 2);
});

test('a reply from another machine’s socket does not answer a call', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  const b = new FakeSocket();
  c.add(a.ws, hello);
  c.add(b.ws, { tokenId: 't9', tokenName: 'Other', id: 'deadbeef' });
  const p = c.call(`c:${ID}`, 'info', {}, 40);
  b.hear({ t: 'reply', id: a.sent[0].id, ok: true, value: 'forged' });
  await assert.rejects(p, /did not answer in time/);
});

test('lend: a machine that lets this one open it says so; the back event carries it', async () => {
  const c = new MachineClients();
  const seen: [string, boolean][] = [];
  c.on('back', (ref: string, lend: boolean) => seen.push([ref, lend]));
  c.add(new FakeSocket().ws, { ...hello, lend: true });
  c.add(new FakeSocket().ws, { tokenId: 't2', tokenName: 'Other', id: 'deadbeef' });
  // One without an id of its own cannot lend (nothing to name it by).
  c.add(new FakeSocket().ws, { tokenId: 't3', tokenName: 'Old', lend: true });
  assert.deepEqual(seen, [[`c:${ID}`, true], ['c:deadbeef', false], ['c:token-t3', false]]);
  assert.equal(c.get(`c:${ID}`)?.lends, true);
  assert.equal(c.get('c:deadbeef')?.lends, undefined);
  assert.equal(c.tokenOf(`c:${ID}`), 't1');
  assert.equal(c.tokenOf('c:nothing'), undefined);
});

/** A stand-in for the socket a machine opens for a stream. */
const stream = () => ({ ws: new FakeSocket().ws, id: 'f'.repeat(32) });
const want = (c: MachineClients, ref: string, id: string, ms?: number) => {
  const r: { paired: unknown[]; failed: string[]; cancel: (() => void) | null } = { paired: [], failed: [], cancel: null };
  r.cancel = c.expectStream(ref, id, { paired: (ws) => r.paired.push(ws), failed: (e) => r.failed.push(e.message) }, ms);
  return r;
};

test('streams: the socket with the machine’s own access token pairs, once', async () => {
  const c = new MachineClients();
  c.add(new FakeSocket().ws, hello);
  const s = stream();
  const r = want(c, `c:${ID}`, s.id);
  assert.ok(r.cancel);
  assert.equal(c.pair(s.id, s.ws, 't1'), true);
  assert.deepEqual(r.paired, [s.ws]);
  // Used: the same stream does not pair again, with the right token or any.
  assert.equal(c.pair(s.id, stream().ws, 't1'), false);
  assert.equal(r.paired.length, 1);
  assert.deepEqual(r.failed, []);
});

test('streams: a wrong token, an unknown stream and one already used are refused', async () => {
  const c = new MachineClients();
  c.add(new FakeSocket().ws, hello);
  c.add(new FakeSocket().ws, { tokenId: 't2', tokenName: 'Other', id: 'deadbeef' });
  const s = stream();
  const r = want(c, `c:${ID}`, s.id);
  // Another machine's token (a machine that is connected, with its own token) cannot take the stream, nor a token that is not one.
  assert.equal(c.pair(s.id, s.ws, 't2'), false);
  assert.equal(c.pair(s.id, s.ws, 'nope'), false);
  assert.equal(c.pair(s.id, s.ws, ''), false);
  assert.deepEqual(r.paired, []);
  // An unknown stream, whoever asks.
  assert.equal(c.pair('0'.repeat(32), s.ws, 't1'), false);
  // The right one still pairs after the refusals, and then it is used.
  assert.equal(c.pair(s.id, s.ws, 't1'), true);
  assert.equal(c.pair(s.id, s.ws, 't1'), false);
  assert.equal(r.paired.length, 1);
  // The same stream id cannot be asked for twice at once; a machine that is not connected is not asked for one.
  const s2 = want(c, `c:${ID}`, 'a'.repeat(32));
  assert.equal(want(c, `c:${ID}`, 'a'.repeat(32)).cancel, null);
  s2.cancel!();
  assert.equal(want(c, 'c:ffffffff', 'b'.repeat(32)).cancel, null);
});

test('streams: not paired in time, it fails and cannot pair later', async () => {
  const c = new MachineClients();
  c.add(new FakeSocket().ws, hello);
  const s = stream();
  const r = want(c, `c:${ID}`, s.id, 30);
  await new Promise((x) => setTimeout(x, 80));
  assert.deepEqual(r.failed, ['My laptop did not open the connection in time']);
  assert.equal(c.pair(s.id, s.ws, 't1'), false);
  assert.deepEqual(r.paired, []);
});

test('streams: the default wait is 15 seconds', async () => {
  const { PAIR_TIMEOUT } = await import('./machine-clients.ts');
  assert.equal(PAIR_TIMEOUT, 15_000);
});

test('streams: cancelled, or the machine going away, fails them and a stream of a replaced token does not pair', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  const s1 = stream();
  const r1 = want(c, `c:${ID}`, s1.id);
  r1.cancel!();
  assert.deepEqual(r1.failed, ['Cancelled']);
  assert.equal(c.pair(s1.id, s1.ws, 't1'), false);
  // It goes: what it was asked to open fails at once.
  const r2 = want(c, `c:${ID}`, 'c'.repeat(32));
  a.close();
  assert.deepEqual(r2.failed, ['My laptop is not connected now']);
  assert.equal(c.pair('c'.repeat(32), s1.ws, 't1'), false);
  // It comes back with another access token: a stream asked for the old one is not for the new.
  const b = new FakeSocket();
  c.add(b.ws, hello);
  const r3 = want(c, `c:${ID}`, 'd'.repeat(32));
  c.add(new FakeSocket().ws, { ...hello, tokenId: 't7' });
  assert.equal(c.pair('d'.repeat(32), s1.ws, 't1'), false);
  assert.equal(c.pair('d'.repeat(32), s1.ws, 't7'), false);
  assert.deepEqual(r3.paired, []);
});

test('a socket that stops answering ping is ended with the usual close: gone, pending calls rejected; one that answers stays', async () => {
  const saved = { ...LIVE };
  Object.assign(LIVE, { every: 30, controlDead: 150 });
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const url = `ws://127.0.0.1:${(wss.address() as { port: number }).port}`;
  const c = new MachineClients();
  wss.on('connection', (ws, req) => {
    const t = req.url!.slice(1);
    c.add(ws as unknown as WebSocket, { tokenId: t, tokenName: t, id: t === 'quiet' ? 'aaaaaaaa' : 'bbbbbbbb' });
  });
  try {
    const seen: string[] = [];
    c.on('gone', (ref: string) => seen.push(ref));
    // One that answers pings (a normal client does, by itself) and one that does not (it slept).
    const live = new WebSocket(`${url}/live`);
    const quiet = new WebSocket(`${url}/quiet`, { autoPong: false });
    await Promise.all([live, quiet].map((w) => new Promise<void>((r) => w.once('open', () => r()))));
    // Calls are not answered by either: one is pending on the quiet one when it is ended.
    const pending = c.call('c:aaaaaaaa', 'info', {}, 5000);
    const rejected = assert.rejects(pending, /My laptop|quiet is not connected now/);
    await rejected;
    assert.deepEqual(seen, ['c:aaaaaaaa']);
    assert.equal(c.get('c:aaaaaaaa'), undefined);
    await new Promise((r) => setTimeout(r, 400));
    // The one that answers was never touched.
    assert.ok(c.get('c:bbbbbbbb'));
    assert.deepEqual(seen, ['c:aaaaaaaa']);
    assert.equal(live.readyState, WebSocket.OPEN);
    quiet.terminate();
    live.terminate();
  } finally {
    Object.assign(LIVE, saved);
    wss.close();
  }
});

test('two sockets of one machine: when the newest closes first the older one that is still open takes over (no gone), and its frames and calls still work', async () => {
  const c = new MachineClients();
  const seen: string[] = [];
  for (const e of ['gone', 'back']) c.on(e, (ref?: string) => seen.push(`${e}:${ref}`));
  const old = new FakeSocket();
  const mid = new FakeSocket();
  const fresh = new FakeSocket();
  c.add(old.ws, hello);
  c.add(mid.ws, hello);
  c.add(fresh.ws, hello);
  seen.length = 0;
  // The newest is the one asked and told.
  assert.equal(c.tell(`c:${ID}`, { n: 1 }), true);
  assert.deepEqual([old.sent.length, mid.sent.length, fresh.sent.length], [0, 0, 1]);
  fresh.close();
  assert.ok(c.get(`c:${ID}`), 'still listed');
  assert.deepEqual(seen, [], 'not gone');
  assert.equal(c.tell(`c:${ID}`, { n: 2 }), true);
  assert.deepEqual(mid.sent, [{ n: 2 }], 'the next newest took over');
  // A frame from the one that took over is heard as the registered socket's (a transfer notice).
  const got: string[] = [];
  c.on('transfer', (ref: string, handoff: string) => got.push(`${ref}:${handoff}`));
  mid.hear({ t: 'transfer', handoff: 'h1', transfer: { id: 't', state: 'sending', done: { bytes: 1, files: 1 }, total: { bytes: 2, files: 2 } } });
  assert.deepEqual(got, [`c:${ID}:h1`]);
  // One that closed already is not taken over by: the last closes, the machine is gone.
  old.close();
  assert.ok(c.get(`c:${ID}`));
  mid.close();
  assert.equal(c.get(`c:${ID}`), undefined);
  assert.deepEqual(seen, [`gone:c:${ID}`]);
  // An old socket closing after a newer one replaced it, when it is not open any more, takes nothing away (the usual case).
  const o2 = new FakeSocket();
  const n2 = new FakeSocket();
  c.add(o2.ws, hello);
  o2.close();
  c.add(n2.ws, hello);
  assert.equal(c.tell(`c:${ID}`, { n: 3 }), true);
  assert.equal(n2.sent.length, 1);
  n2.close();
  assert.equal(c.get(`c:${ID}`), undefined);
});

test('tell: a frame goes up the socket of the machine, with nothing asked; false when it is not connected or its socket is not open', async () => {
  const c = new MachineClients();
  const a = new FakeSocket();
  c.add(a.ws, hello);
  assert.equal(c.tell(`c:${ID}`, { t: 'sync-changed', link: 'l1' }), true);
  assert.deepEqual(a.sent, [{ t: 'sync-changed', link: 'l1' }]);
  assert.equal(c.tell('c:ffffffff', { t: 'sync-changed', link: 'l1' }), false);
  // A socket that is closing takes nothing; one that throws is false, not an error.
  a.readyState = 2;
  assert.equal(c.tell(`c:${ID}`, { t: 'sync-changed', link: 'l2' }), false);
  assert.equal(a.sent.length, 1);
  a.readyState = 1;
  a.send = () => {
    throw new Error('broken pipe');
  };
  assert.equal(c.tell(`c:${ID}`, { t: 'x' }), false);
  a.close();
  assert.equal(c.tell(`c:${ID}`, { t: 'sync-changed', link: 'l3' }), false);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    await tick();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exit(1);
  }
}
console.log(`${passed}/${tests.length} machine-clients tests passed`);
process.exit(0);
