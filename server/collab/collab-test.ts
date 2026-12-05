// Integration tests for server/collab/rooms.ts & server/collab/index.ts:
// concurrent OT convergence over simulated staggered latency, read-only enforcement,
// external agent updates, debounced persistence + immediate flush on disconnect,
// structured model ops, peer presence, and Fastify WebSocket + HTTP routes.
//
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/collab/collab-test.ts
//   DATA_DIR=/tmp/ht-p2 node dist/dev/collab-test.js
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import WebSocket from 'ws';
import {
  applyTextChanges,
  transformTextChanges,
  type CollabClientMsg,
  type CollabPeer,
  type CollabServerMsg,
  type TextChanges,
} from '../../shared/collab.ts';
import { openDb } from '../db.ts';
import { createPage, initPages, pageModel } from '../pages/store.ts';
import { CollabHub, parseRoomId, registerCollabRoutes, type CollabSocket } from './index.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
let failed = 0;

function ok(cond: unknown, label: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

function eq(a: unknown, b: unknown, label: string) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  if (same) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}\n  got:  ${JSON.stringify(a)}\n  want: ${JSON.stringify(b)}`);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** In-memory bidirectional WebSocket mock with configurable outbound delay to simulate latency. */
class MockSocket extends EventEmitter implements CollabSocket {
  readyState = 1;
  inbox: CollabServerMsg[] = [];
  closeCode?: number;

  constructor(private latencyMs = 0) {
    super();
  }

  send(data: string) {
    const parsed = JSON.parse(data) as CollabServerMsg;
    this.inbox.push(parsed);
    this.emit('server-msg', parsed);
  }

  close(code = 1000) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.closeCode = code;
    this.emit('close');
  }

  clientSend(msg: CollabClientMsg) {
    const raw = JSON.stringify(msg);
    if (this.latencyMs > 0) {
      setTimeout(() => {
        if (this.readyState === 1) this.emit('message', raw);
      }, this.latencyMs);
    } else {
      this.emit('message', raw);
    }
  }
}

/** Minimal client OT state machine matching web/src/lib/collab.ts for staggered-latency convergence tests. */
class SimClient {
  rev = 0;
  doc = '';
  peers: CollabPeer[] = [];
  inflight: { seq: number; changes: TextChanges } | null = null;
  pending: TextChanges[] = [];
  seq = 0;
  errors: string[] = [];

  constructor(
    public readonly clientId: string,
    public readonly sock: MockSocket,
  ) {
    sock.on('server-msg', (msg: CollabServerMsg) => this.onMsg(msg));
  }

  private onMsg(msg: CollabServerMsg) {
    if (msg.t === 'init') {
      this.rev = msg.rev;
      this.doc = msg.text ?? '';
      this.peers = msg.peers;
    } else if (msg.t === 'ack') {
      this.rev = msg.rev;
      this.inflight = null;
      if (this.pending.length > 0) {
        const next = this.pending.shift()!;
        this.sendNow(next);
      }
    } else if (msg.t === 'update') {
      this.rev = msg.rev;
      let u = msg.changes;
      if (this.inflight) {
        const nextU = transformTextChanges(u, this.inflight.changes, 'left');
        this.inflight.changes = transformTextChanges(this.inflight.changes, u, 'right');
        u = nextU;
      }
      for (let i = 0; i < this.pending.length; i++) {
        const nextU = transformTextChanges(u, this.pending[i], 'left');
        this.pending[i] = transformTextChanges(this.pending[i], u, 'right');
        u = nextU;
      }
      this.doc = applyTextChanges(this.doc, u);
    } else if (msg.t === 'peers') {
      this.peers = msg.peers;
    } else if (msg.t === 'resync') {
      this.rev = msg.rev;
      if (msg.text !== undefined) this.doc = msg.text;
      this.inflight = null;
      this.pending = [];
    } else if (msg.t === 'error') {
      this.errors.push(msg.error);
    }
  }

  localEdit(changes: TextChanges) {
    this.doc = applyTextChanges(this.doc, changes);
    if (!this.inflight) this.sendNow(changes);
    else this.pending.push(changes);
  }

  private sendNow(changes: TextChanges) {
    const seq = ++this.seq;
    this.inflight = { seq, changes };
    this.sock.clientSend({ t: 'edit', baseRev: this.rev, clientId: this.clientId, seq, changes });
  }
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-collab-test-')));
const db = openDb(path.join(tmp, 'test.db'));
initPages(db);

// ---- 1. parseRoomId ------------------------------------------------------------------------------------------------
eq(parseRoomId('file:/a/b.ts'), { kind: 'file', target: '/a/b.ts' }, 'parseRoomId file');
eq(parseRoomId('page:p123'), { kind: 'page', target: 'p123' }, 'parseRoomId page');
eq(parseRoomId('tex:p123:chapters/intro.tex'), { kind: 'tex', target: 'p123', filename: 'chapters/intro.tex' }, 'parseRoomId tex');
eq(parseRoomId('bad:id'), null, 'parseRoomId rejects unknown prefix');

// ---- 2. Concurrent edits with staggered network latency converge ---------------------------------------------------
{
  const hub = new CollabHub({ idleMs: 60, maxWaitMs: 200, heartbeatMs: 0 });
  hub.init(db);

  let diskText = 'The quick brown fox';
  let saveCount = 0;
  const loader = async () => ({ kind: 'file' as const, text: diskText });
  const saver = async (_id: string, state: { text?: string }) => {
    diskText = state.text ?? '';
    saveCount++;
  };

  const sA = new MockSocket(15);
  const sB = new MockSocket(45);
  const cA = new SimClient('clientA', sA);
  const cB = new SimClient('clientB', sB);

  await hub.attachSocket(sA, 'file:/tmp/note.md', { userId: 'u1', name: 'Alice', role: 'edit' }, loader, saver);
  await hub.attachSocket(sB, 'file:/tmp/note.md', { userId: 'u2', name: 'Bob', role: 'edit' }, loader, saver);

  eq(cA.doc, 'The quick brown fox', 'client A initialized with doc');
  eq(cB.doc, 'The quick brown fox', 'client B initialized with doc');
  eq(cA.peers.length, 2, 'client A sees 2 peers after B joins');

  // Concurrent conflicting + non-conflicting edits fired in parallel before either ack returns
  cA.localEdit([{ from: 4, to: 9, insert: 'swift' }]); // 'The swift brown fox'
  cB.localEdit([{ from: 10, to: 15, insert: 'red' }]); // 'The quick red fox'
  cA.localEdit([{ from: cA.doc.length, to: cA.doc.length, insert: '!' }]); // 'The swift brown fox!'
  cB.localEdit([{ from: 0, to: 0, insert: 'Once: ' }]); // 'Once: The quick red fox'

  await wait(180);

  const serverRoom = hub.getRoom('file:/tmp/note.md');
  ok(serverRoom !== null, 'room exists while peers connected');
  eq(cA.doc, serverRoom!.text, 'client A converged to server text');
  eq(cB.doc, serverRoom!.text, 'client B converged to server text');
  ok(cA.doc.includes('Once: ') && cA.doc.includes('swift') && cA.doc.includes('red') && cA.doc.endsWith('!'), 'all concurrent edits preserved');

  // Wait for debounced save
  await wait(120);
  ok(saveCount >= 1, 'debounced persistence triggered');
  eq(diskText, serverRoom!.text, 'persisted text matches converged room text');

  // Immediate flush on last disconnect
  cA.localEdit([{ from: 0, to: 0, insert: '# ' }]);
  await wait(80);
  sA.close();
  sB.close();
  await wait(30);
  eq(diskText, '# ' + serverRoom!.text, 'immediate flush persisted final edit on last disconnect');
  eq(hub.getRoom('file:/tmp/note.md'), null, 'room evicted from memory after last disconnect + flush');
}

// ---- 3. Read-only role cannot mutate, receives live updates & presence ---------------------------------------------
{
  const hub = new CollabHub({ idleMs: 50, maxWaitMs: 150, heartbeatMs: 0 });
  let text = 'hello';
  const loader = async () => ({ kind: 'file' as const, text });
  const saver = async (_id: string, state: { text?: string }) => {
    text = state.text ?? '';
  };

  const sEditor = new MockSocket(0);
  const sViewer = new MockSocket(0);
  const cEditor = new SimClient('ed', sEditor);
  const cViewer = new SimClient('vw', sViewer);

  await hub.attachSocket(sEditor, 'file:/tmp/ro.txt', { name: 'Editor', role: 'edit' }, loader, saver);
  await hub.attachSocket(sViewer, 'file:/tmp/ro.txt', { name: 'Viewer', role: 'view' }, loader, saver);

  sViewer.clientSend({ t: 'edit', baseRev: 0, clientId: 'vw', seq: 1, changes: [{ from: 0, to: 0, insert: 'HACK' }] });
  await wait(20);
  eq(cViewer.errors[0], 'Read-only access', 'read-only peer edit rejected');
  eq(hub.getRoom('file:/tmp/ro.txt')!.text, 'hello', 'read-only edit did not mutate room');

  // Viewer presence update works
  sViewer.clientSend({ t: 'presence', cursor: { from: 2, to: 5 } });
  await wait(20);
  const viewerInEditor = cEditor.peers.find((p) => p.name === 'Viewer');
  eq(viewerInEditor?.cursor, { from: 2, to: 5 }, 'editor receives viewer presence cursor');

  // Editor edit broadcasts to viewer
  cEditor.localEdit([{ from: 5, to: 5, insert: ' world' }]);
  await wait(20);
  eq(cViewer.doc, 'hello world', 'viewer receives editor updates');

  sEditor.close();
  sViewer.close();
  await wait(20);
  eq(text, 'hello world', 'saved editor text');
}

// ---- 4. External agent write (`notifyExternalText`) merges cleanly with concurrent user edit -----------------------
{
  const hub = new CollabHub({ idleMs: 50, maxWaitMs: 150, heartbeatMs: 0 });
  let disk = 'line1\nline2\nline3\n';
  const loader = async () => ({ kind: 'file' as const, text: disk });
  const saver = async (_id: string, state: { text?: string }) => {
    disk = state.text ?? '';
  };

  const sUser = new MockSocket(35);
  const cUser = new SimClient('u', sUser);
  await hub.attachSocket(sUser, 'file:/tmp/ext.txt', { name: 'Chris', role: 'edit' }, loader, saver);

  // User starts typing at line1 while agent updates line3 on disk
  cUser.localEdit([{ from: 5, to: 5, insert: ' (edited)' }]);
  hub.notifyExternalText('file:/tmp/ext.txt', 'line1\nline2\nline3 (by agent)\n');

  await wait(90);
  const room = hub.getRoom('file:/tmp/ext.txt')!;
  eq(cUser.doc, room.text, 'user converged after concurrent external write');
  eq(room.text, 'line1 (edited)\nline2\nline3 (by agent)\n', 'both user edit and external agent edit merged cleanly');

  sUser.close();
  await wait(20);
}

// ---- 5. History cap / stale baseRev triggers resync ----------------------------------------------------------------
{
  const hub = new CollabHub({ idleMs: 500, maxWaitMs: 1000, heartbeatMs: 0 });
  const loader = async () => ({ kind: 'file' as const, text: 'start' });
  const saver = async () => {};

  const s = new MockSocket(0);
  await hub.attachSocket(s, 'file:/tmp/resync.txt', { name: 'Chris', role: 'edit' }, loader, saver);
  s.inbox.length = 0;

  s.clientSend({ t: 'edit', baseRev: 99, clientId: 'x', seq: 1, changes: [{ from: 0, to: 0, insert: 'a' }] });
  await wait(15);
  ok(s.inbox.some((m) => m.t === 'resync' && m.rev === 0 && m.text === 'start'), 'invalid baseRev triggers resync');
  s.close();
}

// ---- 6. Structured model ops (`model-op`) & external model notification --------------------------------------------
{
  const hub = new CollabHub({ idleMs: 50, maxWaitMs: 150, heartbeatMs: 0 });
  let book: any = { v: 1, sheets: [{ id: 's1', name: 'Sheet1', cells: { A1: { v: 'Item' } } }] };
  const loader = async () => ({ kind: 'page' as const, model: book });
  const saver = async (_id: string, state: { model?: unknown }) => {
    book = state.model;
  };

  const s1 = new MockSocket(0);
  const s2 = new MockSocket(0);
  await hub.attachSocket(s1, 'page:sheet1', { name: 'Alice', role: 'edit' }, loader, saver);
  await hub.attachSocket(s2, 'page:sheet1', { name: 'Bob', role: 'edit' }, loader, saver);

  s1.clientSend({
    t: 'model-op',
    baseRev: 0,
    clientId: 'c1',
    seq: 1,
    op: { kind: 'sheet-cell', sheetId: 's1', ref: 'B1', value: { v: 99 } },
  });
  await wait(20);
  ok(s2.inbox.some((m) => m.t === 'model-update' && m.op.kind === 'sheet-cell'), 'peer receives model-update');
  eq((hub.getRoom('page:sheet1')!.model as any).sheets[0].cells.B1, { v: 99 }, 'server model updated');

  hub.notifyExternalModel('page:sheet1', { v: 1, sheets: [{ id: 's1', name: 'Sheet1', cells: { A1: { v: 'Agent' } } }] });
  await wait(15);
  ok(s1.inbox.some((m) => m.t === 'model-update' && m.peerId === 'agent'), 'notifyExternalModel broadcasts to peers');

  s1.close();
  s2.close();
  await wait(20);
}

// ---- 7. Fastify `/ws/collab` + `/api/collab/rooms` + default page/tex persistence ----------------------------------
{
  const texPage = createPage(db, {
    title: 'Collab Paper',
    kind: 'tex',
    model: { main: '\\section{Intro}\nHello\n', files: [{ name: 'refs.bib', text: '' }] },
    by: 'made',
  });

  const app = Fastify();
  await app.register(websocket);
  registerCollabRoutes(app, db, (roomId, req) => {
    if (req.shareToken === 'bad') return { ok: false, name: 'Guest', role: 'view', error: 'Forbidden' };
    return { ok: true, userId: 'u1', name: req.name ?? 'Chris', role: 'edit' };
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const addr = app.server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}`;

  // Unauthorized rejected
  const badWs = new WebSocket(`${wsUrl}/ws/collab?room=tex:${texPage.id}:main.tex&shareToken=bad`);
  const badMessages: CollabServerMsg[] = [];
  await new Promise<void>((resolve) => {
    badWs.on('message', (d) => badMessages.push(JSON.parse(String(d))));
    badWs.on('close', () => resolve());
  });
  ok(badMessages.some((m) => m.t === 'error' && m.error === 'Forbidden'), 'rejected socket gets error before close');

  // Authorized connects, edits tex file, check /api/collab/rooms, disconnect flushes to page_versions
  const goodWs = new WebSocket(`${wsUrl}/ws/collab?room=${encodeURIComponent(`tex:${texPage.id}:main.tex`)}&guestName=Ada`);
  const initMsg = await new Promise<Extract<CollabServerMsg, { t: 'init' }>>((resolve) => {
    goodWs.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as CollabServerMsg;
      if (m.t === 'init') resolve(m);
    });
  });
  eq(initMsg.kind, 'tex', 'ws init returns kind=tex');
  eq(initMsg.text, '\\section{Intro}\nHello\n', 'ws init loads tex main.tex');

  const roomsRes = await fetch(`${baseUrl}/api/collab/rooms`).then((r) => r.json() as Promise<{ rooms: any[] }>);
  ok(roomsRes.rooms.some((r) => r.room === `tex:${texPage.id}:main.tex` && r.peers === 1), 'GET /api/collab/rooms lists active room');

  const ackPromise = new Promise<Extract<CollabServerMsg, { t: 'ack' }>>((resolve) => {
    goodWs.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as CollabServerMsg;
      if (m.t === 'ack') resolve(m);
    });
  });
  goodWs.send(JSON.stringify({ t: 'edit', baseRev: initMsg.rev, clientId: 'ws1', seq: 1, changes: [{ from: 21, to: 21, insert: ' World' }] }));
  const ack = await ackPromise;
  eq(ack.seq, 1, 'ws edit acknowledged');

  goodWs.close();
  await wait(80);
  const updatedTex = pageModel(db, texPage.id) as { main: string };
  eq(updatedTex.main, '\\section{Intro}\nHello World\n', 'disconnect flushes tex edit into Hydor page_versions');

  await app.close();
}

console.log(`server/collab/collab-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
