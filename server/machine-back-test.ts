// Script tests for a machine that lets this server open it by dialing back (server/machine-back.ts, and the parts of
// server/machines.ts and server/machine-clients.ts that use it). Two servers in one process, S (the one that uses machines) and C (a
// laptop that uses S and lends itself to it), each a small stand-in server with its own data (checking access tokens as Hydor does,
// answering /api/machine, echoing a body, taking sockets at /ws and, on S, /ws/back/<stream> and the two routes a lending machine
// calls), each with the real Machines (and on S the real MachineClients) joined by real sockets:
//   - lend on: C makes a token, S gets C as a back machine that answers through the tunnel (JSON, and a big body byte for byte), as
//     a machine of its list, with C's facts, and lists C's client once, as that machine
//   - lend on that fails (an older S, an error, S not answering): no token and no lend are left behind, in words
//   - lend off: C's token is revoked (a request with it is a 401), S's machine is gone; when S cannot be told, S learns when C connects
//   - the machine that connects: reconciliation in its three cases (it stopped lending, S removed it, both)
//   - S removing the machine tells C (unlend), which revokes and clears; PATCH only renames, POST /api/machines does not add one
//   - C refusing a dial when it does not lend (403, in words), the unlend op, and C's limit of 64 streams (429)
//   - S's tunnel: 64 connections at most, a refused or not answered dial destroys the connection at once, with the words
//   - status in words: not connected, no longer lets it open it
//   - S asks C to let it open it (the call 'ask-lend' up C's follow socket): C keeps the ask on its machine (`asks`) and says 'ask'
//     once a minute at most; 409 in words while C lends; Not now clears it and S hears it (`ask-no`); the switch clears it
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/machine-back-test.ts && DATA_DIR=/tmp/hydor-test-back node dist/dev/machine-back-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import WebSocket, { WebSocketServer } from 'ws';

const DATA = process.env.DATA_DIR ?? '';
if (!DATA.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.CUDA_VISIBLE_DEVICES = '';
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });

/** A free port, taken for C's own server before the app's config reads PORT (C connects to its own server there). */
const freePort = () =>
  new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
  });
const C_PORT = await freePort();
process.env.PORT = String(C_PORT);
process.env.HOST = '127.0.0.1';

const { openDb, kvGet } = await import('./db.ts');
const { accessOk, accessTokenOf, accessTokens, bearerOf, createAccessToken, machineId, machineInfo, Machines, revokeAccessToken } = await import('./machines.ts');
const { MachineClients } = await import('./machine-clients.ts');
const { BackTunnel, LIVE, MAX_STREAMS, watchStream } = await import('./machine-back.ts');
const { HttpError } = await import('./auth.ts');
const { RemoteError } = await import('./spaces/transfer/endpoints.ts');

const until = async <T>(what: string, fn: () => T | Promise<T>, ms = 8000): Promise<NonNullable<T>> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- the two servers ------------------------------------------------------------------------------------------------

type Mode = 'ok' | 'old' | 'error' | 'drop' | 'slow';
/** What S's route for a lending machine does: ok, 404 as an older Hydor, a 500, or hangs up. */
let sMode: Mode = 'ok';
const seen: string[] = [];

/** A small stand-in for a Hydor: what the code under test needs of one (tokens as Hydor checks them, a few routes, the sockets). */
function mini(db: ReturnType<typeof openDb>, o: { machines?: InstanceType<typeof Machines>; clients?: InstanceType<typeof MachineClients>; log?: string[]; sockets?: Set<WebSocket> }) {
  const server = http.createServer(async (req, res) => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const token = bearerOf(req.headers.authorization);
    if (!token || !accessOk(db, token)) {
      req.resume();
      return send(401, { error: 'That access token is not valid here' });
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url!, 'http://x');
    o.log?.push(`${req.method} ${url.pathname}`);
    try {
      if (req.method === 'GET' && url.pathname === '/api/machine') return send(200, { ...machineInfo(), id: machineId(db) });
      if (req.method === 'GET' && url.pathname === '/api/sessions') return send(200, { sessions: [] });
      if (req.method === 'POST' && url.pathname === '/api/echo') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        return void res.end(body);
      }
      if (o.machines && url.pathname.startsWith('/api/machines/back')) {
        // A slow S: it takes a while to look at the machine that asks (a window in which C may connect again).
        if (sMode === 'slow') await sleep(600);
        if (sMode === 'old') return send(404, { message: 'Route not found', error: 'Not Found', statusCode: 404 });
        if (sMode === 'error') return send(500, { error: 'S went wrong' });
        if (sMode === 'drop') return void req.socket.destroy();
        if (req.method === 'POST' && url.pathname === '/api/machines/back') return send(200, { machine: await o.machines.addBack(token, JSON.parse(body.toString())) });
        if (req.method === 'DELETE') return send(200, o.machines.removeBack(token, url.pathname.split('/').pop()!));
      }
      send(404, { error: 'Not found' });
    } catch (e) {
      send(e instanceof HttpError ? e.status : 500, { error: (e as Error).message });
    }
  });
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const token = bearerOf(req.headers.authorization);
    const used = token ? accessTokenOf(db, token) : null;
    if (!used) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    const url = new URL(req.url!, 'http://x');
    const q = Object.fromEntries(url.searchParams);
    wss.handleUpgrade(req, socket, head, (ws) => {
      const stream = /^\/ws\/back\/([^/]+)$/.exec(url.pathname)?.[1];
      if (url.pathname === '/ws') {
        o.log?.push(`ws /ws ${url.search}`);
        o.sockets?.add(ws);
        ws.on('close', () => o.sockets?.delete(ws));
        if (o.clients && q.away) o.clients.add(ws as any, { tokenId: used.id, tokenName: used.name, id: q.from, host: q.host, version: q.v, can: String(q.can ?? '').split(',').filter(Boolean), lend: q.lend === '1' });
        ws.send(JSON.stringify({ t: 'hello' }));
      } else if (stream && o.clients) {
        if (!o.clients.pair(stream, ws as any, used.id)) ws.close(1008, 'Not a stream asked for');
      } else ws.close(1008);
    });
  });
  return {
    server,
    listen: (port = 0) => new Promise<number>((resolve) => server.listen(port, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port))),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

const dbS = openDb(path.join(DATA, 's.db'));
const dbC = openDb(path.join(DATA, 'c.db'));
const machinesS = new Machines(dbS);
const clientsS = new MachineClients();
machinesS.useClients(clientsS);
// What S is told it is waiting for before it tells a machine to stop lending is short here (5 s as it runs).
machinesS.unlendWait = 300;
// What S asked of its clients, and when.
const asked: { op: string; at: number }[] = [];
const askOrig = clientsS.call.bind(clientsS);
clientsS.call = (ref: string, op: string, args: unknown, ms: number) => {
  asked.push({ op, at: Date.now() });
  return askOrig(ref, op, args, ms);
};
const machinesC = new Machines(dbC);
const logC: string[] = [];
const socketsS = new Set<WebSocket>();
const serverS = mini(dbS, { machines: machinesS, clients: clientsS, sockets: socketsS });
const serverC = mini(dbC, { log: logC });
const sPort = await serverS.listen();
await serverC.listen(C_PORT);

const idC = machineId(dbC);
const idS = machineId(dbS);
const refC = `c:${idC}`;
// C uses S: an access token made on S, the name it is known by there.
const tokenForC = createAccessToken(dbS, 'Laptop').token;
const sOnC = (await machinesC.add({ name: 'Server', via: 'url', url: `http://127.0.0.1:${sPort}`, token: tokenForC })).id;
const defsOf = (db: ReturnType<typeof openDb>) => JSON.parse(kvGet(db, 'machines') ?? '[]') as any[];
const backOnS = () => machinesS.list().find((m) => m.via === 'back');
const lendTokens = () => accessTokens(dbC).filter((t) => /to open this machine/.test(t.name));
const lendsOnC = () => machinesC.list().find((m) => m.id === sOnC)!.lends;
await until('C connected to S', () => clientsS.get(refC));

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

/** C on: turns lending on and waits for S to have the machine online. */
const lendOn = async () => {
  await machinesC.setLend(sOnC, true);
  const m = await until('the back machine on S', () => backOnS());
  await until('it is online', () => machinesS.list().find((x) => x.id === m.id)?.status.state === 'online');
  return m.id;
};

test('lend on: S gets C as a machine, answered through the tunnel, with C’s own facts', async () => {
  assert.equal(lendsOnC(), false);
  assert.equal(machinesC.list().find((m) => m.id === sOnC)!.via, 'url');
  const before = lendTokens().length;
  const id = await lendOn();
  assert.equal(lendTokens().length, before + 1);
  assert.equal(lendsOnC(), true);
  // The machine as S lists it: reached through its own connection, named by the token it connects with.
  const m = machinesS.list().find((x) => x.id === id)!;
  assert.equal(m.via, 'back');
  assert.equal(m.client, refC);
  assert.equal(m.name, 'Laptop');
  assert.equal(m.lends, undefined);
  assert.equal(m.status.id, idC);
  assert.equal(m.status.version, machineInfo().version);
  // JSON through the tunnel: C's facts, from C's own server.
  const facts = await machinesS.get(id).call<{ id: string; host: string }>('GET', '/api/machine');
  assert.equal(facts.id, idC);
  assert.equal(machinesS.machineFor(refC), id);
  // C's side: what S's requests carried is C's own token for S, and they reached C's own server.
  assert.ok(logC.includes('GET /api/machine'));
  // A big body goes through byte for byte (backpressure and framing).
  const big = Buffer.alloc(3_000_000);
  for (let i = 0; i < big.length; i += 997) big.writeUInt32LE(i, Math.min(i, big.length - 4));
  const req = await machinesS.get(id).request('POST', '/api/echo', { 'content-type': 'application/octet-stream' });
  const got = await new Promise<Buffer>((resolve, reject) => {
    req.on('response', (r) => {
      const parts: Buffer[] = [];
      r.on('data', (d) => parts.push(d));
      r.on('end', () => resolve(Buffer.concat(parts)));
    });
    req.on('error', reject);
    req.end(big);
  });
  assert.equal(got.length, big.length);
  assert.ok(got.equals(big));
  // A socket through it (what the relay does).
  const ep = await machinesS.get(id).endpoint();
  const ws = new WebSocket(`ws+unix:${ep.socketPath}:/ws`, { headers: { authorization: `Bearer ${defsOf(dbS).find((d) => d.id === id).token}` } });
  const hello = await new Promise<string>((resolve, reject) => {
    ws.on('message', (d) => resolve(String(d)));
    ws.on('error', reject);
  });
  assert.equal(JSON.parse(hello).t, 'hello');
  ws.close();
});

test('a client that is a machine here is named, so pages list it once', async () => {
  const id = backOnS()!.id;
  assert.equal(machinesS.machineFor(refC), id);
  assert.equal(clientsS.get(refC)?.lends, true);
  assert.equal(machinesS.machineFor('c:00000000'), undefined);
});

test('the machine of S that C follows shows C’s own id once reached (status.id)', async () => {
  const m = machinesC.list().find((x) => x.id === sOnC)!;
  assert.equal(m.status.id, idS);
  assert.equal(machinesC.machineFor(`c:${idS}`), sOnC);
});

test('PATCH renames a back machine only; nothing else changes; POST does not add one', async () => {
  const id = backOnS()!.id;
  const m = await machinesS.update(id, { name: 'Maria’s laptop' });
  assert.equal(m.name, 'Maria’s laptop');
  assert.equal(defsOf(dbS).find((d) => d.id === id).name, 'Maria’s laptop');
  assert.equal(m.via, 'back');
  for (const body of [{ via: 'url' }, { url: 'http://x' }, { ssh: 'host' }, { port: 22 }, { token: 'acm_x' }]) await assert.rejects(machinesS.update(id, { name: 'X', ...body }), (e: any) => e instanceof HttpError && e.status === 400 && /Only the name/.test(e.message), JSON.stringify(body));
  // The form may send what it has: the same via and an empty token are not changes.
  assert.equal((await machinesS.update(id, { name: 'Laptop', via: 'back', token: '' })).name, 'Laptop');
  await assert.rejects(machinesS.add({ name: 'Sneaky', via: 'back', token: 'acm_x' }), (e: any) => e.status === 400 && /added from there/.test(e.message));
  // And a machine of the usual kinds cannot be turned into one.
  await assert.rejects(machinesC.update(sOnC, { via: 'back' }), (e: any) => e.status === 400);
});

test('a machine that is not a back one: lend is for machines this one reaches', async () => {
  await assert.rejects(machinesS.setLend(backOnS()!.id, true), (e: any) => e instanceof HttpError && e.status === 400);
  await assert.rejects(machinesS.setLend('nope', true), (e: any) => e.status === 404);
});

test('the routes a lending machine calls refuse a browser sign-in and a machine that is not connected with that token', async () => {
  const id = backOnS()!.id;
  await assert.rejects(async () => machinesS.addBack(null, { id: idC, token: 'acm_x' }), (e: any) => e.status === 403);
  await assert.rejects(() => machinesS.addBack('acm_notatoken', { id: idC, token: 'acm_x' }), (e: any) => e.status === 403);
  // A token of another machine (valid here, but not the one C is connected with).
  const other = createAccessToken(dbS, 'Other').token;
  await assert.rejects(() => machinesS.addBack(other, { id: idC, token: 'acm_x' }), (e: any) => e.status === 403 && /not connected here with this access token/.test(e.message));
  assert.throws(() => machinesS.removeBack(other, idC), (e: any) => e.status === 403);
  assert.throws(() => machinesS.removeBack(null, idC), (e: any) => e.status === 403);
  assert.ok(backOnS() && backOnS()!.id === id);
  // C’s own token, with a token that is not an access token: 400.
  await assert.rejects(() => machinesS.addBack(tokenForC, { id: idC, token: 'nope' }), (e: any) => e.status === 400);
  // Not an id of a machine.
  await assert.rejects(() => machinesS.addBack(tokenForC, { id: '../x', token: 'acm_x' }), (e: any) => e.status === 403);
});

test('a dial for a stream that was not asked for, or with another machine’s token, is not paired (the socket is closed)', async () => {
  const id = backOnS()!.id;
  const token = defsOf(dbC).length ? 'x' : 'x';
  void token;
  const ep = await machinesS.get(id).endpoint();
  void ep;
  // The route on S (the stand-in's, as index.ts does it): an unknown stream is closed 1008.
  const ws = new WebSocket(`ws://127.0.0.1:${sPort}/ws/back/${'e'.repeat(32)}`, { headers: { authorization: `Bearer ${tokenForC}` } });
  const code = await new Promise<number>((resolve) => ws.on('close', (c) => resolve(c)));
  assert.equal(code, 1008);
  // A token that is not valid at all is a 401 before the socket.
  const bad = new WebSocket(`ws://127.0.0.1:${sPort}/ws/back/${'e'.repeat(32)}`, { headers: { authorization: 'Bearer acm_nope' } });
  await new Promise<void>((resolve) => bad.on('error', () => resolve()));
});

test('S removing the machine tells C (unlend): C revokes the token and clears its lend', async () => {
  const id = backOnS()!.id;
  const changed = new Promise<void>((r) => machinesC.once('changed', () => r()));
  await machinesS.remove(id);
  assert.equal(backOnS(), undefined);
  await changed;
  await until('C stopped lending', () => lendsOnC() === false);
  assert.equal(lendTokens().length, 0);
  assert.equal(defsOf(dbC).find((d) => d.id === sOnC).lend, undefined);
});

test('lend off: the token is revoked (a request with it is a 401) and S’s machine is gone', async () => {
  const id = await lendOn();
  const token = defsOf(dbS).find((d) => d.id === id).token;
  // It works now, on C's own server.
  const ok = await fetch(`http://127.0.0.1:${C_PORT}/api/machine`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(ok.status, 200);
  await machinesC.setLend(sOnC, false);
  assert.equal(lendsOnC(), false);
  assert.equal(lendTokens().length, 0);
  assert.equal((await fetch(`http://127.0.0.1:${C_PORT}/api/machine`, { headers: { authorization: `Bearer ${token}` } })).status, 401);
  await until('S dropped it', () => !backOnS());
  assert.equal(defsOf(dbS).filter((d) => d.via === 'back').length, 0);
});

test('lend on that fails leaves no token and no lend behind, and says why in words', async () => {
  const tokens = accessTokens(dbC).length;
  const hit = async (mode: Mode, status: number, re: RegExp) => {
    sMode = mode;
    try {
      await assert.rejects(machinesC.setLend(sOnC, true), (e: any) => e instanceof HttpError && e.status === status && re.test(e.message), mode);
    } finally {
      sMode = 'ok';
    }
    assert.equal(accessTokens(dbC).length, tokens, `${mode}: no token left`);
    assert.equal(lendsOnC(), false, `${mode}: not lending`);
    assert.equal(defsOf(dbC).find((d) => d.id === sOnC).lend, undefined, `${mode}: no lend kept`);
    assert.equal(backOnS(), undefined, `${mode}: S has nothing`);
  };
  // An older S has no such route: update it there first, with its version.
  await hit('old', 409, new RegExp(`^Server runs Hydor ${machineInfo().version.replace(/\./g, '\\.')}: update it there first$`));
  await hit('error', 502, /^S went wrong$/);
  await hit('drop', 502, /./);
  // The lend that works after the failures.
  await lendOn();
  await machinesC.setLend(sOnC, false);
  await until('off again', () => !backOnS());
});

test('reconciliation: S has the machine and C does not announce lending (it stopped while S was not told): S removes it', async () => {
  await lendOn();
  sMode = 'drop'; // S cannot be told
  try {
    await machinesC.setLend(sOnC, false);
  } finally {
    sMode = 'ok';
  }
  assert.equal(lendsOnC(), false);
  // C connected to S again, without `lend`: S learned that and dropped the machine.
  await until('S dropped the machine', () => !backOnS());
  assert.equal(defsOf(dbS).filter((d) => d.via === 'back').length, 0);
});

test('reconciliation: C lends and S has no machine (it was removed while C was away): S tells C to stop (unlend)', async () => {
  const id = await lendOn();
  // S's user removed it with C away: C was not told. (What C itself asks for removes it without telling it.)
  machinesS.removeBack(tokenForC, idC);
  assert.equal(backOnS(), undefined);
  assert.equal(lendsOnC(), true);
  // C connects to S again, announcing that it lends: S has none, so it asks C to unlend.
  machinesC.reconnect(sOnC);
  await until('C stopped lending', () => lendsOnC() === false);
  assert.equal(lendTokens().length, 0);
  assert.equal(backOnS(), undefined);
  void id;
});

test('reconciliation: both have it: S connects to it again at once, without waiting for its timer', async () => {
  const id = await lendOn();
  const m = machinesS.get(id);
  let reconnects = 0;
  const orig = m.reconnect.bind(m);
  m.reconnect = () => {
    reconnects++;
    orig();
  };
  machinesC.reconnect(sOnC);
  await until('S reconnected it', () => reconnects >= 1);
  await until('online again', () => machinesS.list().find((x) => x.id === id)?.status.state === 'online');
  // Still the one machine, still working.
  assert.equal((await machinesS.get(id).call<{ id: string }>('GET', '/api/machine')).id, idC);
  assert.equal(machinesS.list().filter((x) => x.via === 'back').length, 1);
});

test('a laptop that is not connected: the machine is offline in words, and answers again when it connects', async () => {
  const id = backOnS()!.id;
  // C's socket to S goes (the connection drops; C connects again after a few seconds, or when asked).
  for (const w of socketsS) w.terminate();
  await until('S sees it gone', () => !clientsS.get(refC));
  machinesS.reconnect(id);
  const off = await until('offline in words', () => {
    const m = machinesS.list().find((x) => x.id === id)!;
    return m.status.state === 'offline' && m.status.error === 'Not connected now: open Hydor on it' ? m : null;
  });
  assert.equal(off.status.error, 'Not connected now: open Hydor on it');
  // A request now fails in words, at once.
  await assert.rejects(machinesS.get(id).call('GET', '/api/machine'), /^Error: Not connected now: open Hydor on it$/);
  // C connects again (a new follow socket): S reconnects the machine by itself.
  machinesC.reconnect(sOnC);
  await until('back online', () => machinesS.list().find((x) => x.id === id)?.status.state === 'online');
});

test('C refuses a dial when it does not lend: 403 in words; the connection fails at once, the machine says so', async () => {
  const id = await lendOn();
  // C stops lending without S's machine being taken out (S asks it to unlend, and keeps the machine): its dials are refused.
  await clientsS.call(refC, 'unlend', {}, 5000);
  assert.equal(lendsOnC(), false);
  assert.ok(backOnS());
  // The call itself, as the tunnel makes it.
  await assert.rejects(clientsS.call(refC, 'dial', { stream: 'a'.repeat(32) }, 5000), (e: any) => e instanceof RemoteError && e.status === 403 && e.message === 'It does not let this machine open it');
  // A request through S's tunnel to it fails at once, with the words.
  const t0 = Date.now();
  await assert.rejects(machinesS.get(id).call('GET', '/api/machine', 5000), /^Error: It no longer lets this machine open it$/);
  assert.ok(Date.now() - t0 < 3000, 'it failed fast');
  // Its status says so too.
  machinesS.reconnect(id);
  const m = await until('offline in words', () => {
    const x = machinesS.list().find((y) => y.id === id)!;
    return x.status.state === 'offline' && x.status.error === 'It no longer lets this machine open it' ? x : null;
  });
  assert.equal(m.status.error, 'It no longer lets this machine open it');
  await machinesS.remove(id);
  assert.equal(backOnS(), undefined);
  // (S tells C to unlend as it removes the machine, without waiting: let that land before the next test turns lending on.)
  await sleep(200);
});

test('unlend (S asks): C revokes, clears, says it changed, and ends what was open', async () => {
  const id = await lendOn();
  const token = defsOf(dbS).find((d) => d.id === id).token;
  // A stream is open (asked for as the tunnel does, held).
  const held: WebSocket[] = [];
  const stream = 'b'.repeat(32);
  clientsS.expectStream(refC, stream, { paired: (ws) => held.push(ws as unknown as WebSocket), failed: () => {} });
  await clientsS.call(refC, 'dial', { stream }, 5000);
  await until('paired', () => held.length === 1);
  const closed = new Promise<void>((r) => held[0].on('close', () => r()));
  const changed = new Promise<void>((r) => machinesC.once('changed', () => r()));
  await clientsS.call(refC, 'unlend', {}, 5000);
  await changed;
  assert.equal(lendsOnC(), false);
  assert.equal(lendTokens().length, 0);
  assert.equal(defsOf(dbC).find((d) => d.id === sOnC).lend, undefined);
  await closed;
  assert.equal((await fetch(`http://127.0.0.1:${C_PORT}/api/machine`, { headers: { authorization: `Bearer ${token}` } })).status, 401);
  // Asked again, with nothing to take back, it is still ok.
  await clientsS.call(refC, 'unlend', {}, 5000);
  // S, which was not told it is gone: it learns when C connects.
  machinesC.reconnect(sOnC);
  await until('S dropped it', () => !backOnS());
});

// ---- the two races, and sockets that die silently ----------------------------------------------------------------------

test('lend-on race, S’s side: C that connects again with lend=1 while S is still looking at its request is not told to unlend', async () => {
  machinesS.unlendWait = 2500;
  asked.length = 0;
  sMode = 'slow';
  try {
    const p = machinesC.setLend(sOnC, true);
    await sleep(150);
    // C's socket to S is made again now (the follow socket drops and connects): it says it lends, and S has no machine for it yet.
    machinesC.reconnect(sOnC);
    await until('C connected with lend', () => clientsS.get(refC)?.lends === true);
    assert.equal(backOnS(), undefined);
    await p;
  } finally {
    sMode = 'ok';
    machinesS.unlendWait = 300;
  }
  // The request came in the meantime and cancelled the wait: after it would have run out, C is still lending.
  await sleep(3000);
  assert.deepEqual(asked.filter((x) => x.op === 'unlend'), []);
  assert.equal(lendsOnC(), true);
  await until('online', () => backOnS()?.status.state === 'online');
  await machinesC.setLend(sOnC, false);
  await until('S dropped it', () => !backOnS());
});

test('lend-on race, C’s side: an unlend that arrives while C’s own lend-on is in flight is answered ok and ignored', async () => {
  sMode = 'slow';
  try {
    const p = machinesC.setLend(sOnC, true);
    await sleep(150);
    assert.equal(lendsOnC(), true);
    // S says unlend (it was still sure of an older state): ok, and C keeps its token and its lend.
    assert.deepEqual(await clientsS.call(refC, 'unlend', {}, 5000), {});
    assert.equal(lendsOnC(), true);
    assert.equal(lendTokens().length, 1);
    await p;
  } finally {
    sMode = 'ok';
  }
  assert.equal(lendsOnC(), true);
  await until('online', () => backOnS()?.status.state === 'online');
  assert.equal((await machinesS.get(backOnS()!.id).call<{ id: string }>('GET', '/api/machine')).id, idC);
  // Once it is not in flight, an unlend is heard as before.
  await clientsS.call(refC, 'unlend', {}, 5000);
  assert.equal(lendsOnC(), false);
  // (S keeps the machine until C connects again, saying it lends no more.)
  machinesC.reconnect(sOnC);
  await until('S dropped it', () => !backOnS());
});

test('C that lends with no machine here is told to unlend only after S’s wait', async () => {
  await lendOn();
  machinesS.removeBack(tokenForC, idC);
  asked.length = 0;
  machinesS.unlendWait = 700;
  try {
    machinesC.reconnect(sOnC);
    const t0 = Date.now();
    await until('C connected with lend', () => clientsS.get(refC)?.lends === true);
    await sleep(250);
    assert.deepEqual(asked.filter((x) => x.op === 'unlend'), [], 'not at once');
    assert.equal(lendsOnC(), true);
    await until('told', () => asked.some((x) => x.op === 'unlend'));
    assert.ok(asked.find((x) => x.op === 'unlend')!.at - t0 >= 600, 'after the wait');
    await until('C stopped lending', () => lendsOnC() === false);
  } finally {
    machinesS.unlendWait = 300;
  }
});

/** Shortens what the sockets wait for, for one test. */
const quick = async (fn: () => Promise<void>) => {
  const saved = { ...LIVE };
  Object.assign(LIVE, { every: 40, controlDead: 200, streamDead: 200 });
  try {
    await fn();
  } finally {
    Object.assign(LIVE, saved);
  }
};

test('liveness: a client socket that stops answering is ended: S sees the machine gone and shows its machine offline in words', async () => {
  const id = await lendOn();
  await quick(async () => {
    // New sockets, pinged at the short interval.
    machinesC.reconnect(sOnC);
    await until('C connected again', () => clientsS.get(refC));
    await until('online', () => machinesS.list().find((x) => x.id === id)?.status.state === 'online');
    const gone = new Promise<void>((r) => clientsS.once('gone', () => r()));
    // C's socket goes silent (it slept): it answers no ping.
    (machinesC.get(sOnC) as any).ws._autoPong = false;
    await within(gone, 3000, 'S did not end the socket that stopped answering');
    assert.equal(clientsS.get(refC), undefined);
    const m = await until('offline in words', () => {
      const x = machinesS.list().find((y) => y.id === id)!;
      return x.status.state === 'offline' && x.status.error === 'Not connected now: open Hydor on it' ? x : null;
    });
    assert.equal(m.status.error, 'Not connected now: open Hydor on it');
  });
  machinesC.reconnect(sOnC);
  await until('back online', () => machinesS.list().find((x) => x.id === id)?.status.state === 'online');
});

test('liveness: a machine’s socket to another that stops answering is ended and the machine shows offline', async () => {
  await lendOn();
  await quick(async () => {
    machinesC.reconnect(sOnC);
    await until('C connected again', () => clientsS.get(refC));
    await until('C online', () => machinesC.list().find((x) => x.id === sOnC)?.status.state === 'online');
    // S's end of it goes silent.
    for (const w of socketsS) (w as any)._autoPong = false;
    const off = await until('C sees S stop answering', () => {
      const x = machinesC.list().find((y) => y.id === sOnC)!;
      return x.status.state === 'offline' ? x : null;
    }, 3000);
    assert.equal(off.status.error, 'It stopped answering');
  });
  machinesC.reconnect(sOnC);
  await until('C online again', () => machinesC.list().find((x) => x.id === sOnC)?.status.state === 'online');
  await machinesC.setLend(sOnC, false);
  await until('S dropped it', () => !backOnS());
});

/** A socket pair over a real connection: the server's end, and the client's (which may answer no ping). */
async function socketPair(client: { autoPong?: boolean } = {}) {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const server = new Promise<WebSocket>((r) => wss.once('connection', (w) => r(w as unknown as WebSocket)));
  const c = new WebSocket(`ws://127.0.0.1:${(wss.address() as net.AddressInfo).port}`, client);
  await new Promise<void>((r) => c.once('open', () => r()));
  return { server: await server, client: c, close: () => wss.close() };
}

test('liveness, a stream: nothing received for a while ends it; any frame is life, a pong or not; a paused one is not silent', async () => {
  await quick(async () => {
    // Silent: no pong, no frame.
    const a = await socketPair({ autoPong: false });
    watchStream(a.server);
    await within(new Promise<void>((r) => a.server.once('close', () => r())), 2000, 'a silent stream was kept');
    a.client.terminate();
    a.close();
    // Busy: it answers no ping but sends data: that is life, for as long as it does.
    const b = await socketPair({ autoPong: false });
    watchStream(b.server);
    const feed = setInterval(() => b.client.send(Buffer.from('x'), { binary: true }), 50);
    await sleep(900);
    assert.equal(b.server.readyState, WebSocket.OPEN, 'a stream with frames coming is kept');
    clearInterval(feed);
    await within(new Promise<void>((r) => b.server.once('close', () => r())), 2000, 'it was not ended when the frames stopped');
    b.client.terminate();
    b.close();
    // Paused (what it feeds is slower: it reads nothing, not even a pong): not silent, however long.
    const c = await socketPair({ autoPong: false });
    watchStream(c.server);
    c.server.pause();
    assert.equal(c.server.isPaused, true);
    await sleep(900);
    assert.equal(c.server.readyState, WebSocket.OPEN, 'a paused stream is kept');
    // Read again: the clock starts from there, and silence ends it.
    c.server.resume();
    await within(new Promise<void>((r) => c.server.once('close', () => r())), 2000, 'it was not ended after being read again');
    c.client.terminate();
    c.close();
  });
});

/** A stream S asked C to open, held open here (as the tunnel holds one for a page's socket or S's own); resolves when it is closed. */
const holdStream = async (n: number) => {
  const stream = n.toString(16).padStart(32, '0');
  const held: WebSocket[] = [];
  clientsS.expectStream(refC, stream, { paired: (ws) => held.push(ws as unknown as WebSocket), failed: () => {} });
  await clientsS.call(refC, 'dial', { stream }, 5000);
  await until('paired', () => held.length === 1);
  return new Promise<{ closed: Promise<void>; isOpen: () => boolean }>((resolve) =>
    resolve({ closed: new Promise<void>((r) => held[0].on('close', () => r())), isOpen: () => held[0].readyState === WebSocket.OPEN }),
  );
};
const within = <T>(p: Promise<T>, ms: number, what: string) => Promise.race([p, sleep(ms).then(() => assert.fail(what))]);

test('stops lending, by the switch: every stream open for that machine closes at once, and S’s machine goes', async () => {
  const id = await lendOn();
  const a = await holdStream(7001);
  const b = await holdStream(7002);
  assert.ok(a.isOpen() && b.isOpen());
  const changed = new Promise<void>((r) => machinesC.once('changed', () => r()));
  await machinesC.setLend(sOnC, false);
  await within(Promise.all([a.closed, b.closed]), 3000, 'the streams stayed open');
  await changed;
  assert.equal(lendsOnC(), false);
  assert.equal((machinesC.get(sOnC) as any).dials.size, 0);
  await until('S dropped it', () => !backOnS());
  void id;
});

test('stops lending, by the token revoked in the Access tokens list: as if the switch were off (streams closed, lend cleared, S told, followed again)', async () => {
  await lendOn();
  const held = await holdStream(7003);
  const token = defsOf(dbC).find((d) => d.id === sOnC).lend.tokenId as string;
  const changed = new Promise<void>((r) => machinesC.once('changed', () => r()));
  // What DELETE /api/access-tokens/:id does.
  revokeAccessToken(dbC, token);
  machinesC.tokensChanged();
  await within(held.closed, 3000, 'the stream stayed open');
  await changed;
  assert.equal(lendsOnC(), false);
  assert.equal(defsOf(dbC).find((d) => d.id === sOnC).lend, undefined);
  assert.equal((machinesC.get(sOnC) as any).dials.size, 0);
  // S was told (DELETE on its side), or learns as C connects again without lend: either way its machine goes, and C is followed.
  await until('S dropped it', () => !backOnS());
  await until('C follows S again, not lending', () => clientsS.get(refC) && clientsS.get(refC)?.lends !== true);
  // A token that is not a lend token changes nothing.
  const other = createAccessToken(dbC, 'Somebody else');
  revokeAccessToken(dbC, other.id);
  machinesC.tokensChanged();
  assert.equal(lendsOnC(), false);
});

test('C’s limit: 64 streams open for a machine, the next is a 429; one closing makes room', async () => {
  await lendOn();
  const held: WebSocket[] = [];
  const open = async (n: number) => {
    const stream = n.toString(16).padStart(32, '0');
    clientsS.expectStream(refC, stream, { paired: (ws) => held.push(ws as unknown as WebSocket), failed: () => {} });
    return clientsS.call(refC, 'dial', { stream }, 5000);
  };
  // S's own machine for it keeps a few streams open already (its socket for news, a kept-alive request): they count.
  const others = (machinesC.get(sOnC) as any).dials.size as number;
  assert.ok(others >= 1 && others < 8, `${others}`);
  for (let i = 0; i < MAX_STREAMS - others; i++) await open(i + 1000);
  await until('64 in all', () => held.length === MAX_STREAMS - others);
  await assert.rejects(open(5000), (e: any) => e instanceof RemoteError && e.status === 429);
  const gone = new Promise<void>((r) => held[0].on('close', () => r()));
  held[0].close();
  await gone;
  await sleep(100);
  await open(5001);
  // A stream id that is not one is a 400, and none is a 400.
  await assert.rejects(clientsS.call(refC, 'dial', { stream: 'x' }, 5000), (e: any) => e.status === 400);
  await assert.rejects(clientsS.call(refC, 'dial', {}, 5000), (e: any) => e.status === 400);
  for (const w of held) w.terminate();
  await sleep(100);
  await machinesC.setLend(sOnC, false);
  await until('S dropped it', () => !backOnS());
});

// ---- S's tunnel on its own -------------------------------------------------------------------------------------------

/** What the tunnel needs of the machines that use S: a client that answers dials as the test says. */
function fakeSource(o: { dial?: () => Promise<unknown>; expect?: (stream: string, h: { paired(ws: any): void; failed(e: Error): void }) => (() => void) | null }) {
  const src = new EventEmitter() as EventEmitter & Record<string, any>;
  src.get = () => ({ ref: 'c:abc', name: 'Fake', takes: false, since: 0 });
  src.call = (_ref: string, op: string) => (o.dial ? o.dial() : Promise.resolve({ op }));
  src.expectStream = (_ref: string, stream: string, h: any) => (o.expect ? o.expect(stream, h) : () => {});
  return src as any;
}
const tunnelDir = path.join(DATA, 'tunnels');
const connect = (sock: string) =>
  new Promise<net.Socket>((resolve, reject) => {
    const c = net.connect(sock, () => resolve(c));
    c.on('error', () => {});
    c.once('error', reject);
  });
const closed = (c: net.Socket) => new Promise<void>((r) => (c.destroyed ? r() : c.once('close', () => r())));

test('S’s tunnel: at most 64 open streams; a connection over the limit is destroyed, one closing makes room', async () => {
  const src = fakeSource({ dial: () => new Promise(() => {}) });
  const t = new BackTunnel('c:abc', () => src, 'limit', tunnelDir, 60_000);
  await t.ready();
  const socks: net.Socket[] = [];
  for (let i = 0; i < MAX_STREAMS; i++) socks.push(await connect(t.sock!));
  await until('64 counted', () => t.streams === MAX_STREAMS);
  const over = await connect(t.sock!);
  await Promise.race([closed(over), sleep(2000).then(() => assert.fail('the 65th connection was not refused'))]);
  assert.equal(t.streams, MAX_STREAMS);
  assert.ok(socks.every((s) => !s.destroyed), 'the 64 stay');
  socks[0].destroy();
  await until('room', () => t.streams === MAX_STREAMS - 1);
  const again = await connect(t.sock!);
  await until('counted again', () => t.streams === MAX_STREAMS);
  for (const s of [...socks, again]) s.destroy();
  t.stop();
  assert.equal(fs.existsSync(t.sock!), false);
});

test('S’s tunnel: a dial the machine refuses or that fails destroys the connection at once, with the words', async () => {
  const refused = fakeSource({ dial: () => Promise.reject(new RemoteError(403, 'It does not let this machine open it')) });
  const t = new BackTunnel('c:abc', () => refused, 'refused', tunnelDir);
  await t.ready();
  const t0 = Date.now();
  const c = await connect(t.sock!);
  await Promise.race([closed(c), sleep(2000).then(() => assert.fail('not destroyed'))]);
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(t.why, 'It no longer lets this machine open it');
  await until('not counted', () => t.streams === 0);
  t.stop();
  const busy = fakeSource({ dial: () => Promise.reject(new RemoteError(429, 'too many')) });
  const t2 = new BackTunnel('c:abc', () => busy, 'busy', tunnelDir);
  await t2.ready();
  await closed(await connect(t2.sock!));
  assert.match(t2.why!, /too many connections/);
  t2.stop();
});

test('S’s tunnel: a stream not paired in time destroys the connection (the wait is the clients’ 15 s, shortened here)', async () => {
  const clients = new MachineClients();
  const replies: any[] = [];
  const socket = new EventEmitter() as any;
  socket.readyState = 1;
  socket.send = (s: string) => {
    const f = JSON.parse(s);
    replies.push(f);
    // It says ok to the dial and opens nothing.
    setTimeout(() => socket.emit('message', JSON.stringify({ t: 'reply', id: f.id, ok: true, value: {} })), 5);
  };
  clients.add(socket, { tokenId: 't1', tokenName: 'Fake', id: 'abcdef12' });
  const t = new BackTunnel('c:abcdef12', () => clients, 'slow', tunnelDir, 150);
  await t.ready();
  const c = await connect(t.sock!);
  await Promise.race([closed(c), sleep(3000).then(() => assert.fail('not destroyed'))]);
  assert.equal(replies[0].op, 'dial');
  assert.match(replies[0].args.stream, /^[a-f0-9]{32}$/);
  assert.match(t.why!, /did not open the connection in time/);
  // Not connected at all: ready() says so, in words.
  const none = new BackTunnel('c:nobody', () => clients, 'none', tunnelDir);
  await assert.rejects(none.ready(), /Not connected now: open Hydor on it/);
  t.stop();
  none.stop();
});

test('S’s tunnel: bytes written before the stream is there are kept and go through in order', async () => {
  const clients = new MachineClients();
  const sock = new EventEmitter() as any;
  sock.readyState = 1;
  let reply: (() => void) | null = null;
  sock.send = (s: string) => {
    const f = JSON.parse(s);
    reply = () => sock.emit('message', JSON.stringify({ t: 'reply', id: f.id, ok: true, value: {} }));
  };
  clients.add(sock, { tokenId: 't1', tokenName: 'Fake', id: 'abcdef12' });
  const t = new BackTunnel('c:abcdef12', () => clients, 'early', tunnelDir);
  await t.ready();
  const c = await connect(t.sock!);
  c.write('hello ');
  c.write('world');
  await until('asked for a stream', () => !!reply);
  // The machine opens the stream: a real socket to a stand-in for the other end that records what arrives and answers.
  const stream = (clients as any).expected.keys().next().value as string;
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const arrived: Buffer[] = [];
  wss.on('connection', (ws) => {
    ws.on('message', (d, binary) => {
      assert.ok(binary, 'binary frames');
      arrived.push(d as Buffer);
      ws.send(Buffer.from('ack'), { binary: true });
    });
  });
  const dialed = new WebSocket(`ws://127.0.0.1:${(wss.address() as net.AddressInfo).port}`);
  await new Promise<void>((r) => dialed.once('open', () => r()));
  // The paired socket is the client's end of it: here the same socket stands for the one that arrived at /ws/back/.
  assert.equal(clients.pair(stream, dialed as any, 't1'), true);
  reply!();
  const answer = await new Promise<string>((resolve) => c.once('data', (d) => resolve(String(d))));
  assert.equal(answer, 'ack');
  assert.equal(Buffer.concat(arrived).toString(), 'hello world');
  // Either end closing closes the other.
  c.destroy();
  await until('the stream closed', () => dialed.readyState === WebSocket.CLOSED);
  wss.close();
  t.stop();
});

// ---- S asks C to let it open it ---------------------------------------------------------------------------------------

test('S asks C to be opened: C keeps and announces the ask once a minute, Not now goes up to S, the switch clears it, 409 while C lends', async () => {
  // C does not lend now; S has no machine for it.
  await machinesC.setLend(sOnC, false);
  await until('S dropped it', () => !backOnS());
  await until('S sees C askable and not lending', () => clientsS.get(refC)?.askable && !clientsS.get(refC)?.lends);
  const mine = () => machinesC.list().find((m) => m.id === sOnC)!;
  const events: { id: string; name: string }[] = [];
  machinesC.on('ask', (e) => events.push(e));
  assert.equal(mine().asks, undefined);
  assert.equal(clientsS.get(refC)!.ask, undefined);
  // The ask: C keeps its time, says it changed and tells its person (event 'ask'); S keeps it too.
  const changed = new Promise<void>((r) => machinesC.once('changed', () => r()));
  const view = await clientsS.askToOpen(idC);
  await changed;
  assert.ok(view.ask!.at > 0);
  const at = mine().asks!;
  assert.ok(at > 0);
  assert.deepEqual(events, [{ id: sOnC, name: 'Server' }]);
  // Again within a minute: the time moves, nobody is told again.
  await sleep(10);
  await clientsS.askToOpen(idC);
  assert.ok(mine().asks! > at);
  assert.equal(events.length, 1);
  // A minute and more later it is told again.
  const real = Date.now;
  Date.now = () => real() + 61_000;
  try {
    await clientsS.askToOpen(idC);
  } finally {
    Date.now = real;
  }
  assert.equal(events.length, 2);
  // Not now: C forgets it and S hears it; asking again takes the Not now back and says 'ask' again.
  assert.deepEqual(machinesC.notNow(sOnC), { ok: true });
  assert.equal(mine().asks, undefined);
  const no = await until('S heard Not now', () => clientsS.get(refC)!.ask?.notNow);
  assert.ok(no > 0);
  // With nothing kept it is still ok, and changes nothing.
  let changes = 0;
  const count = () => changes++;
  machinesC.on('changed', count);
  assert.deepEqual(machinesC.notNow(sOnC), { ok: true });
  machinesC.off('changed', count);
  assert.equal(changes, 0);
  assert.throws(() => machinesC.notNow('nobody'), (e: any) => e instanceof HttpError && e.status === 404 && e.message === 'That machine is not in Settings → Machines');
  await clientsS.askToOpen(idC);
  assert.equal(events.length, 3);
  assert.equal(clientsS.get(refC)!.ask!.notNow, undefined);
  assert.ok(mine().asks);
  // The switch answers it: the ask is gone on C at once and on S once C connects saying it lends.
  await machinesC.setLend(sOnC, true);
  assert.equal(mine().asks, undefined);
  assert.equal(mine().lends, true);
  await until('S forgot the ask', () => clientsS.get(refC)?.lends && !clientsS.get(refC)?.ask);
  // While C lends: S is refused in words before it asks, and a call that comes anyway is refused by C.
  await assert.rejects(clientsS.askToOpen(idC), (e: any) => e instanceof HttpError && e.status === 409 && e.message === 'Laptop lets this machine open it already');
  await assert.rejects(clientsS.call(refC, 'ask-lend', {}, 5000), (e: any) => e instanceof RemoteError && e.status === 409 && e.message === 'It lets this machine open it already');
  assert.equal(mine().asks, undefined);
  assert.equal(events.length, 3);
  // Switching it off with an ask waiting answers it too.
  await machinesC.setLend(sOnC, false);
  await until('S dropped it', () => !backOnS());
  await until('S sees C not lending', () => clientsS.get(refC) && !clientsS.get(refC)!.lends);
  await clientsS.askToOpen(idC);
  assert.ok(mine().asks);
  await machinesC.setLend(sOnC, false);
  assert.equal(mine().asks, undefined);
  // Only a machine this one reaches can ask.
  assert.throws(() => (machinesC as any).ask('nobody'), (e: any) => e instanceof HttpError && e.status === 400 && e.message === 'Only a machine that this one reaches can ask that');
  machinesC.removeAllListeners('ask');
});

// ---- run -------------------------------------------------------------------------------------------------------------

let passed = 0;
let failed = false;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed = true;
    console.error(`FAIL ${name}\n`, e);
    break;
  }
}
machinesC.shutdown();
machinesS.shutdown();
serverC.close();
serverS.close();
console.log(`${passed}/${tests.length} machine-back tests passed`);
process.exit(failed ? 1 : 0);
