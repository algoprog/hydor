// Integration tests for server/collab/rooms.ts & server/collab/index.ts:
// concurrent OT convergence over simulated staggered latency, read-only enforcement, external agent updates, file rooms
// that never write by themselves (their editors' Save does, and the others hear it), structured model patches
// (sequencing, rebasing, resync, view-only refused, an agent's save merged with live edits), page autosave folding into
// one version per stretch of editing and Save starting a new one, locked pages, the comment role (comments only, a
// shared link's under its person's name), presence, and the Fastify routes.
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
  textHash,
  transformTextChanges,
  type CollabClientMsg,
  type CollabPeer,
  type CollabServerMsg,
  type TextChanges,
} from '../../shared/collab.ts';
import { LiveSync, applyPatch, deepEqual, diffModel, modelHash, type Patch } from '../../shared/collab-model.ts';
import { openDb } from '../db.ts';
import { createPage, initPages, pageModel, versionsOf } from '../pages/store.ts';
import { CollabHub, createDefaultRoomIO, parseRoomId, registerCollabRoutes, type CollabSocket } from './index.ts';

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

/** A browser editing a structured model: LiveSync over a mock socket, as web/src/lib/live-model.ts does. */
class SimModelClient {
  sync: LiveSync<any>;
  peers: CollabPeer[] = [];
  errors: string[] = [];
  inbox: CollabServerMsg[] = [];
  saved: { req: number; ok: boolean }[] = [];
  saveStates: string[] = [];
  outOfStep = 0;

  constructor(
    public readonly clientId: string,
    public readonly sock: MockSocket,
    initial: unknown,
  ) {
    this.sync = new LiveSync(initial);
    sock.on('server-msg', (msg: CollabServerMsg) => this.onMsg(msg));
  }

  get model() {
    return this.sync.local;
  }

  private onMsg(msg: CollabServerMsg) {
    this.inbox.push(msg);
    if (msg.t === 'init') {
      this.peers = msg.peers;
      this.sync.reset(msg.model, msg.rev, msg.lastSeq);
      this.pump();
    } else if (msg.t === 'resync') {
      this.sync.reset(msg.model, msg.rev, msg.lastSeq);
      this.pump();
    } else if (msg.t === 'ack') {
      this.sync.ack(msg.seq, msg.rev);
      this.pump();
    } else if (msg.t === 'model-patched') {
      if (msg.clientId !== this.clientId) this.sync.remote(msg.patch, msg.rev);
    } else if (msg.t === 'model-check') {
      if (!this.sync.inStep(msg.rev, msg.hash)) this.outOfStep++;
    } else if (msg.t === 'peers') this.peers = msg.peers;
    else if (msg.t === 'peer') this.peers = this.peers.map((p) => (p.peerId === msg.peer.peerId ? msg.peer : p));
    else if (msg.t === 'saved') this.saved.push({ req: msg.req, ok: msg.ok });
    else if (msg.t === 'save-state') this.saveStates.push(msg.state);
    else if (msg.t === 'error') this.errors.push(msg.error);
  }

  edit(fn: (m: any) => void) {
    const next = JSON.parse(JSON.stringify(this.sync.local));
    fn(next);
    this.sync.edit(next);
    this.pump();
  }

  pump() {
    const out = this.sync.outgoing();
    if (out) this.sock.clientSend({ t: 'model-patch', baseRev: out.baseRev, clientId: this.clientId, seq: out.seq, patch: out.patch });
  }
}

/** A page locked (as More → Lock the page does, server/pages/page-tools.ts). */
const setLocked = (d: ReturnType<typeof openDb>, id: string, locked: boolean) => d.prepare('update pages set locked = ? where id = ?').run(locked ? 1 : null, id);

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

  // A file room never writes the file by itself: only its editor's Save does.
  await wait(260);
  eq(saveCount, 0, 'file room: nothing written while people type');
  eq(diskText, 'The quick brown fox', 'file room: the file on disk as it was');

  // A's editor saves (PUT /api/fs/write): the room hears it, and B learns the file was saved (no false conflict).
  const saved = cA.doc;
  diskText = saved;
  hub.notifyExternalText('file:/tmp/note.md', saved, { mtime: 1234, fromRoom: true });
  await wait(60);
  const fsMsg = sB.inbox.find((m) => m.t === 'file-saved') as Extract<CollabServerMsg, { t: 'file-saved' }> | undefined;
  ok(fsMsg && fsMsg.hash === textHash(cB.doc) && fsMsg.mtime === 1234, 'the other editor hears the file was saved, with its hash and mtime');
  ok(!sB.inbox.some((m) => m.t === 'update' && m.clientId === 'external'), 'a save of the words the room has changes nothing');

  // A save by one editor while another's typing is on its way: the room keeps the typing (no write takes words away),
  // and the file's CRLF line ends are not the room's business.
  cB.localEdit([{ from: cB.doc.length, to: cB.doc.length, insert: ' more' }]);
  await wait(60);
  const typed = hub.getRoom('file:/tmp/note.md')!.text!;
  hub.notifyExternalText('file:/tmp/note.md', `${saved}\nend`.replace(/\n/g, '\r\n'), { mtime: 1300, fromRoom: true });
  await wait(60);
  eq(hub.getRoom('file:/tmp/note.md')!.text, typed, 'a save from the room leaves typing made since in the room');
  const crlf = sB.inbox.filter((m) => m.t === 'file-saved').pop() as Extract<CollabServerMsg, { t: 'file-saved' }>;
  ok(crlf.hash === textHash(`${saved}\nend`) && crlf.crlf === true && crlf.mtime === 1300, 'a file written with CRLF: the hash of its lines as editors have them, and crlf');
  eq([cA.doc, cB.doc], [typed, typed], 'and in every editor');

  // Unsaved words when everyone leaves stay with their editors; the room writes nothing and goes.
  cA.localEdit([{ from: 0, to: 0, insert: '# ' }]);
  await wait(80);
  sA.close();
  sB.close();
  await wait(30);
  eq([saveCount, diskText], [0, saved], 'file room: still nothing written after everyone left');
  eq(hub.getRoom('file:/tmp/note.md'), null, 'room evicted from memory after last disconnect');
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
  sEditor.on('server-msg', (m: CollabServerMsg) => {
    if (m.t === 'peer') cEditor.peers = cEditor.peers.map((p) => (p.peerId === m.peer.peerId ? m.peer : p));
  });
  sViewer.clientSend({ t: 'presence', cursor: { from: 2, to: 5 } });
  await wait(20);
  const viewerInEditor = cEditor.peers.find((p) => p.name === 'Viewer');
  eq(viewerInEditor?.cursor, { from: 2, to: 5 }, 'editor receives viewer presence cursor');
  eq([viewerInEditor?.canEdit, cEditor.peers.find((p) => p.name === 'Editor')?.canEdit], [false, true], 'peers say who may edit');

  // Editor edit broadcasts to viewer
  cEditor.localEdit([{ from: 5, to: 5, insert: ' world' }]);
  await wait(20);
  eq(cViewer.doc, 'hello world', 'viewer receives editor updates');

  sEditor.close();
  sViewer.close();
  await wait(20);
  eq(text, 'hello', 'a file room wrote nothing');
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

// ---- 6. Structured model patches: sequencing, rebasing, convergence over latency --------------------------------------
{
  const hub = new CollabHub({ idleMs: 40, maxWaitMs: 150, heartbeatMs: 0 });
  let saved: any = null;
  let saves = 0;
  const start = { v: 1, blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'The fox jumps.' }] }, { id: 'p2', type: 'p', runs: [{ t: 'Second one' }] }] };
  const loader = async () => ({ kind: 'page' as const, model: JSON.parse(JSON.stringify(start)) });
  const saver = async (_id: string, state: { model?: unknown; turn?: string }) => {
    saved = state;
    saves++;
  };
  const sA = new MockSocket(20);
  const sB = new MockSocket(45);
  const sC = new MockSocket(5);
  const a = new SimModelClient('ma', sA, start);
  const b = new SimModelClient('mb', sB, start);
  const c = new SimModelClient('mc', sC, start);
  await hub.attachSocket(sA, 'page:doc1', { name: 'Alice', role: 'edit', clientId: 'ma' }, loader, saver);
  await hub.attachSocket(sB, 'page:doc1', { name: 'Bob', role: 'edit', clientId: 'mb' }, loader, saver);
  await hub.attachSocket(sC, 'page:doc1', { name: 'Cleo', role: 'edit', clientId: 'mc' }, loader, saver);

  // Several edits each, before any ack comes back.
  a.edit((m) => (m.blocks[0].runs = [{ t: 'The ' }, { t: 'quick', b: true }, { t: ' fox jumps.' }]));
  b.edit((m) => (m.blocks[0].runs = [{ t: 'The fox jumps high.' }]));
  c.edit((m) => m.blocks.splice(1, 0, { id: 'p3', type: 'p', runs: [{ t: 'Inserted by Cleo' }] }));
  a.edit((m) => (m.blocks[1].style = 'h2'));
  b.edit((m) => (m.blocks[1].runs = [{ t: 'Second one, longer' }]));
  c.edit((m) => (m.blocks[0].align = 'center'));
  await wait(400);
  const room = hub.getRoom('page:doc1')!;
  ok(deepEqual(a.model, room.model) && deepEqual(b.model, room.model) && deepEqual(c.model, room.model), 'model patches: every browser ends as the room');
  const runs = (room.model as any).blocks[0].runs;
  eq(runs, [{ t: 'The ' }, { t: 'quick', b: true }, { t: ' fox jumps high.' }], 'model patches: both typed in one paragraph, words and looks kept');
  eq((room.model as any).blocks.map((x: any) => x.id), ['p1', 'p3', 'p2'], 'model patches: the block put in');
  ok(sB.inbox.some((m) => m.t === 'model-patched' && m.clientId === 'ma') && !sA.inbox.some((m) => m.t === 'model-patched' && m.clientId === 'ma'), 'patches go to the others, an ack to the sender');
  ok(saves >= 1 && deepEqual(saved.model, room.model) && String(saved.turn).startsWith('live:doc1:'), 'the page saved itself, with its live turn');
  ok(a.inbox.some((m) => m.t === 'model-check') && a.outOfStep + b.outOfStep + c.outOfStep === 0, 'model checks after a save: everyone in step');
  ok(a.saveStates.includes('saving') && a.saveStates[a.saveStates.length - 1] === 'saved', 'save state: saving, then saved');

  // ---- resync: a patch made on a revision the room no longer knows
  sA.inbox.length = 0;
  sA.clientSend({ t: 'model-patch', baseRev: room.rev + 5, clientId: 'ma', seq: 99, patch: [{ o: 'set', p: ['x'], v: 1 }] });
  await wait(40);
  const rs = sA.inbox.find((m) => m.t === 'resync') as Extract<CollabServerMsg, { t: 'resync' }> | undefined;
  ok(rs && rs.rev === hub.getRoom('page:doc1')!.rev && deepEqual(rs.model, hub.getRoom('page:doc1')!.model) && typeof rs.lastSeq === 'number', 'a patch on an unknown revision: resync with the model, its revision and the last batch taken');
  ok(!(hub.getRoom('page:doc1')!.model as any).x, 'and it was not applied');
  // A batch sent again (taken already): not applied twice.
  const before = hub.getRoom('page:doc1')!.rev;
  sA.clientSend({ t: 'model-patch', baseRev: before, clientId: 'ma', seq: 1, patch: [{ o: 'set', p: ['y'], v: 1 }] });
  await wait(40);
  eq([hub.getRoom('page:doc1')!.rev, (hub.getRoom('page:doc1')!.model as any).y], [before, undefined], 'a batch taken already is not applied again');

  // ---- view-only: refused
  const sV = new MockSocket(0);
  const v = new SimModelClient('mv', sV, start);
  await hub.attachSocket(sV, 'page:doc1', { name: 'Viewer', role: 'view', clientId: 'mv' }, loader, saver);
  await wait(10);
  eq(v.model, hub.getRoom('page:doc1')!.model, 'a viewer joins with the room model');
  sV.clientSend({ t: 'model-patch', baseRev: hub.getRoom('page:doc1')!.rev, clientId: 'mv', seq: 1, patch: [{ o: 'set', p: ['font'], v: 'Comic' }] });
  await wait(20);
  ok(v.errors.includes('Read-only access') && (hub.getRoom('page:doc1')!.model as any).font === undefined, 'a view-only peer cannot send a patch');
  ok(v.peers.every((p) => p.canEdit === (p.role === 'edit')), 'canEdit for each peer');
  a.edit((m) => (m.blocks[0].lvl = 1));
  await wait(60);
  eq(v.model, hub.getRoom('page:doc1')!.model, 'a viewer follows live');

  // ---- presence: selections passed on, capped
  sA.clientSend({ t: 'presence', selection: { block: 'p1', from: 2, to: 5 } });
  await wait(100);
  eq(b.peers.find((p) => p.name === 'Alice')?.selection, { block: 'p1', from: 2, to: 5 }, 'a selection reaches the others');
  sA.clientSend({ t: 'presence', selection: { big: 'x'.repeat(5000) } });
  await wait(100);
  eq(b.peers.find((p) => p.name === 'Alice')?.selection, undefined, 'a selection over 2 KB is dropped');

  // ---- an agent's save merged with live edits not saved yet
  await wait(200);
  const keptByAgentBase = JSON.parse(JSON.stringify(hub.getRoom('page:doc1')!.model));
  b.edit((m) => (m.blocks[0].runs = [...m.blocks[0].runs, { t: ' Bob was here.' }]));
  await wait(60);
  const agent = JSON.parse(JSON.stringify(keptByAgentBase));
  agent.blocks.push({ id: 'p9', type: 'p', runs: [{ t: 'Written by an agent' }] });
  agent.blocks[0].runs = [{ t: 'Agent: ' }, ...agent.blocks[0].runs];
  hub.notifyExternalModel('page:doc1', agent);
  await wait(120);
  const merged = hub.getRoom('page:doc1')!.model as any;
  ok(merged.blocks.some((x: any) => x.id === 'p9'), 'agent save: its new block is there');
  const text0 = merged.blocks[0].runs.map((r: any) => r.t).join('');
  ok(text0.startsWith('Agent: ') && text0.endsWith('Bob was here.'), 'agent save merged with the live typing not saved yet');
  ok(deepEqual(a.model, merged) && deepEqual(b.model, merged) && deepEqual(c.model, merged), 'everyone has the merged model');
  ok(sA.inbox.some((m) => m.t === 'model-patched' && m.peerId === 'agent'), 'the agent save comes as a patch, not a replace');
  await wait(250);
  ok(hub.getRoom('page:doc1')!.dirty === false && deepEqual(saved.model, merged), 'the merged model is saved');

  // ---- old clients' whole-model op still works (as the patch to it)
  sC.clientSend({ t: 'model-op', baseRev: 0, clientId: 'old', seq: 1, op: { kind: 'model-replace', model: { ...merged, font: 'Georgia' } } });
  await wait(80);
  eq((hub.getRoom('page:doc1')!.model as any).font, 'Georgia', 'a model-op becomes a patch');
  eq(a.model, hub.getRoom('page:doc1')!.model, 'and reaches the others');

  for (const sk of [sA, sB, sC, sV]) sk.close();
  await wait(80);
}

// ---- 6b. Reconnect: a batch in flight is not lost, nor applied twice ----------------------------------------------------
{
  const hub = new CollabHub({ idleMs: 1000, maxWaitMs: 2000, heartbeatMs: 0 });
  const start = { v: 1, text: 'one two three' };
  const loader = async () => ({ kind: 'page' as const, model: { ...start } });
  const saver = async () => {};
  const other = new MockSocket(0);
  const o = new SimModelClient('o', other, start);
  await hub.attachSocket(other, 'page:rc', { name: 'Other', role: 'edit', clientId: 'o' }, loader, saver);
  const s1 = new MockSocket(0);
  const c = new SimModelClient('rc', s1, start);
  await hub.attachSocket(s1, 'page:rc', { name: 'Me', role: 'edit', clientId: 'rc' }, loader, saver);
  // The ack is lost: nothing more reaches this browser (the socket is dropping) after the server takes the batch.
  s1.send = () => {};
  c.edit((m) => (m.text = 'one two three four'));
  await wait(10);
  o.edit((m) => (m.text = 'zero ' + m.text));
  c.edit((m) => (m.text = m.text + ' five'));
  await wait(10);
  s1.emit('close');
  const s2 = new MockSocket(1);
  s1.removeAllListeners('server-msg');
  (c as any).sock = s2;
  s2.on('server-msg', (msg: CollabServerMsg) => (c as any).onMsg(msg));
  await hub.attachSocket(s2, 'page:rc', { name: 'Me', role: 'edit', clientId: 'rc' }, loader, saver);
  await wait(30);
  const room = hub.getRoom('page:rc')!.model as any;
  eq(room.text, 'zero one two three four five', 'reconnect: taken once, the rest sent, the other change kept');
  eq([c.model, o.model], [room, room], 'reconnect: both in step');
  other.close();
  s2.close();
  await wait(20);
}

// ---- 6c. Pages: autosave folds a stretch of editing into one version; Save starts a new one; locked → read-only ------
{
  const hub = new CollabHub({ idleMs: 30, maxWaitMs: 120, heartbeatMs: 0, burstMs: 60_000 });
  hub.init(db);
  const io = createDefaultRoomIO(db);
  const page = createPage(db, { title: 'Live doc', kind: 'doc', model: { blocks: [{ type: 'p', runs: [{ t: 'Start' }] }] }, by: 'made' });
  const startModel = pageModel(db, page.id) as any;
  const n0 = versionsOf(db, page.id).length;
  const heard: string[] = [];
  hub.onSaved((room) => heard.push(room));
  const s = new MockSocket(0);
  const c = new SimModelClient('pc', s, startModel);
  await hub.attachSocket(s, `page:${page.id}`, { name: 'Ada', role: 'edit', clientId: 'pc' }, io.loader, io.saver);
  for (let i = 0; i < 4; i++) {
    c.edit((m) => (m.blocks[0].runs = [{ t: m.blocks[0].runs.map((r: any) => r.t).join('') + ` word${i}` }]));
    await wait(70);
  }
  await wait(120);
  const vs = versionsOf(db, page.id);
  eq(vs.length, n0 + 1, 'autosave: one version for the stretch of editing');
  ok((vs[0].steps ?? 1) >= 2 && vs[0].by === 'edit', 'its saves folded into it');
  eq((pageModel(db, page.id) as any).blocks[0].runs.map((r: any) => r.t).join(''), 'Start word0 word1 word2 word3', 'the version has every word');
  ok(heard.length >= 2 && heard.every((r) => r === `page:${page.id}`), "each of the room's saves is told (the page's header and Versions follow)");
  // Save: kept at once, and the next changes make a new version.
  c.edit((m) => (m.blocks[0].runs = [{ t: m.blocks[0].runs[0].t + ' saved' }]));
  await wait(20);
  s.clientSend({ t: 'save', req: 7 });
  await wait(40);
  eq(c.saved, [{ req: 7, ok: true }], 'Save: confirmed');
  eq(versionsOf(db, page.id).length, n0 + 1, 'Save keeps the stretch as its version');
  ok((pageModel(db, page.id) as any).blocks[0].runs[0].t.endsWith(' saved'), 'with the last words');
  c.edit((m) => (m.blocks[0].runs = [{ t: m.blocks[0].runs[0].t + ' after' }]));
  await wait(160);
  eq(versionsOf(db, page.id).length, n0 + 2, 'after Save: a new version');
  // Locked: the save fails with 423, the room goes read-only for everyone.
  setLocked(db, page.id, true);
  c.edit((m) => (m.blocks[0].runs = [{ t: m.blocks[0].runs[0].t + ' locked' }]));
  await wait(200);
  const r = hub.getRoom(`page:${page.id}`)!;
  ok(r.readonly && r.saveState === 'readonly' && c.saveStates.includes('readonly'), 'locked: read-only, and the browsers hear it');
  ok(c.peers.every((p) => p.canEdit === false), 'locked: nobody may edit');
  eq(versionsOf(db, page.id).length, n0 + 2, 'locked: no new version');
  c.errors.length = 0;
  c.edit((m) => (m.blocks[0].lvl = 2));
  await wait(30);
  ok(c.errors.includes('Read-only access'), 'locked: patches refused');
  setLocked(db, page.id, false);
  s.close();
  await wait(30);
}

// ---- 6f. Comments: someone who may only comment changes comments and their marks on words, nothing else; a person ----
// ---- on a shared link writes under their own name only (as their link's saves do) ------------------------------------
{
  const hub = new CollabHub({ idleMs: 30, maxWaitMs: 120, heartbeatMs: 0, burstMs: 60_000 });
  hub.init(db);
  const io = createDefaultRoomIO(db);
  const page = createPage(db, {
    title: 'Commented doc',
    kind: 'doc',
    model: { blocks: [{ id: 'b1', type: 'p', runs: [{ t: 'Hello', cm: ['cown0001'] }, { t: ' world' }] }], comments: [{ id: 'cown0001', by: 'user', text: 'The owner says', at: 1, quote: 'Hello' }] },
    by: 'made',
  });
  const start = pageModel(db, page.id) as any;
  const room = `page:${page.id}`;
  const sE = new MockSocket(0);
  const sK = new MockSocket(5);
  const sL = new MockSocket(0);
  const e = new SimModelClient('fe', sE, start);
  const k = new SimModelClient('fk', sK, start);
  const l = new SimModelClient('fl', sL, start);
  await hub.attachSocket(sE, room, { userId: 'owner', name: 'Ada', role: 'edit', clientId: 'fe' }, io.loader, io.saver, io.guard);
  await hub.attachSocket(sK, room, { userId: 'share:s1', name: 'Kim', role: 'comment', clientId: 'fk' }, io.loader, io.saver, io.guard);
  await hub.attachSocket(sL, room, { userId: 'u2', name: 'Lee', role: 'comment', clientId: 'fl' }, io.loader, io.saver, io.guard);
  await wait(20);
  const r = () => hub.getRoom(room)!.model as any;
  const kimPeer = e.peers.find((p) => p.name === 'Kim');
  ok(kimPeer && kimPeer.canComment === true && kimPeer.canEdit === false && e.peers.find((p) => p.name === 'Ada')?.canComment === true, 'comment role: canComment, not canEdit');

  // A comment on words, claimed as the owner's: taken, under Kim's name, with its mark on the words.
  k.edit((m) => {
    m.comments.push({ id: 'ckim0001', by: 'user', text: 'Kim asks', at: 5, quote: 'world' });
    m.blocks[0].runs = [{ t: 'Hello', cm: ['cown0001'] }, { t: ' ' }, { t: 'world', cm: ['ckim0001'] }];
  });
  await wait(80);
  const kc = r().comments.find((c: any) => c.id === 'ckim0001');
  ok(kc && kc.by === 'person' && kc.name === 'Kim' && kc.who === 's1' && kc.text === 'Kim asks', "a shared link's comment is kept under its person's name, whatever it claimed");
  eq(r().blocks[0].runs, [{ t: 'Hello', cm: ['cown0001'] }, { t: ' ' }, { t: 'world', cm: ['ckim0001'] }], 'its mark on the words taken');
  ok(k.errors.length === 0 && deepEqual(k.model, r()) && deepEqual(e.model, r()), 'everyone (Kim too) ends as the room, the name put right');

  // Anything else: refused whole (a comment with it too), and Kim gets the room as it is.
  const rev0 = hub.getRoom(room)!.rev;
  k.edit((m) => (m.blocks[0].runs = [{ t: 'Hi', cm: ['cown0001'] }, { t: ' ' }, { t: 'world', cm: ['ckim0001'] }]));
  await wait(60);
  ok(k.errors.includes('Only comments can be changed here') && hub.getRoom(room)!.rev === rev0 && r().blocks[0].runs[0].t === 'Hello', 'comment role: words refused');
  ok(deepEqual(k.model, r()) && !k.sync.busy, 'and the refused change is undone in its browser (resync), not sent again');
  k.edit((m) => {
    m.comments.push({ id: 'ckim0002', by: 'person', text: 'second', at: 6 });
    m.title = 'Mine now';
  });
  await wait(60);
  ok(hub.getRoom(room)!.rev === rev0 && !r().comments.some((c: any) => c.id === 'ckim0002') && r().title === undefined, 'a comment sent with another change: refused whole');
  k.edit((m) => (m.blocks[0].runs = [{ t: 'Hello', cm: ['cown0001'], b: true }, { t: ' ' }, { t: 'world', cm: ['ckim0001'] }]));
  await wait(60);
  ok(hub.getRoom(room)!.rev === rev0 && !r().blocks[0].runs[0].b, 'a look other than the comment mark: refused');

  // Another's comment: its words stay theirs; taken out, it comes back; resolved, it is resolved.
  k.edit((m) => (m.comments.find((c: any) => c.id === 'cown0001').text = 'Kim rewrote it'));
  await wait(60);
  eq(r().comments.find((c: any) => c.id === 'cown0001')?.text, 'The owner says', "another's words stay theirs");
  k.edit((m) => (m.comments = m.comments.filter((c: any) => c.id !== 'cown0001')));
  await wait(60);
  ok(r().comments.some((c: any) => c.id === 'cown0001') && deepEqual(k.model, r()), "another's comment taken out comes back, for Kim too");
  k.edit((m) => (m.comments.find((c: any) => c.id === 'cown0001').resolved = true));
  await wait(60);
  ok(r().comments.find((c: any) => c.id === 'cown0001')?.resolved === true, "another's comment resolved");
  k.edit((m) => (m.comments.find((c: any) => c.id === 'ckim0001').text = 'Kim asks again'));
  await wait(60);
  eq(r().comments.find((c: any) => c.id === 'ckim0001')?.text, 'Kim asks again', 'their own comment changed');

  // An account with comment: comments taken as sent (as its saves are), and nothing else.
  l.edit((m) => m.comments.push({ id: 'clee0001', by: 'person', name: 'Lee', who: 'u2', text: 'Lee notes', at: 7 }));
  await wait(60);
  ok(r().comments.some((c: any) => c.id === 'clee0001' && c.name === 'Lee'), "an account's comment taken");
  l.edit((m) => (m.blocks[0].type = 'li'));
  await wait(60);
  ok(l.errors.includes('Only comments can be changed here') && r().blocks[0].type === 'p', "an account with comment: anything else refused");
  ok(deepEqual(e.model, r()) && deepEqual(k.model, r()) && deepEqual(l.model, r()), 'comment role: everyone in step');

  // Kept: the saved version has them as the room does.
  sE.clientSend({ t: 'save', req: 1 });
  await wait(60);
  const kept = pageModel(db, page.id) as any;
  ok(kept.comments.some((c: any) => c.id === 'ckim0001' && c.name === 'Kim' && c.who === 's1') && kept.comments.some((c: any) => c.id === 'clee0001'), 'comments kept in the version');

  // Locked: comments refused too.
  setLocked(db, page.id, true);
  e.edit((m) => (m.blocks[0].lvl = 1));
  await wait(200);
  k.errors.length = 0;
  k.edit((m) => m.comments.push({ id: 'ckim0003', by: 'person', text: 'late', at: 8 }));
  await wait(40);
  ok(k.errors.includes('Read-only access') && !r().comments.some((c: any) => c.id === 'ckim0003'), 'locked: comments refused');
  setLocked(db, page.id, false);
  for (const s of [sE, sK, sL]) s.close();
  await wait(60);
}

// ---- 6d. A LaTeX room saves itself, folding; an agent's save merges with its unsaved typing --------------------------
{
  const hub = new CollabHub({ idleMs: 30, maxWaitMs: 120, heartbeatMs: 0, burstMs: 60_000 });
  hub.init(db);
  const io = createDefaultRoomIO(db);
  const texPage = createPage(db, { title: 'Live paper', kind: 'tex', model: { main: 'Hello world\n', files: [] }, by: 'made' });
  const n0 = versionsOf(db, texPage.id).length;
  const s = new MockSocket(0);
  const c = new SimClient('tx', s);
  await hub.attachSocket(s, `tex:${texPage.id}:main.tex`, { name: 'Ada', role: 'edit' }, io.loader, io.saver);
  c.localEdit([{ from: 5, to: 5, insert: ',' }]);
  await wait(60);
  c.localEdit([{ from: 0, to: 0, insert: '% a note\n' }]);
  await wait(160);
  eq(versionsOf(db, texPage.id).length, n0 + 1, 'tex: one version for its stretch of typing');
  eq((pageModel(db, texPage.id) as any).main, '% a note\nHello, world\n', 'tex: saved itself');
  // Typing not saved yet, and an agent saves the page from the version it read.
  c.localEdit([{ from: c.doc.length, to: c.doc.length, insert: 'More\n' }]);
  await wait(5);
  hub.notifyExternalText(`tex:${texPage.id}:main.tex`, '% a note\nHello, world\n\\section{Agent}\n', { merge: true });
  await wait(30);
  eq(c.doc, hub.getRoom(`tex:${texPage.id}:main.tex`)!.text, 'tex: in step after the agent save');
  ok(c.doc.includes('More') && c.doc.includes('\\section{Agent}'), 'tex: the agent save merged with the typing');
  s.close();
  await wait(60);
  ok((pageModel(db, texPage.id) as any).main.includes('More'), 'tex: kept when the last one leaves');
}

// ---- 6e. File rooms with the real I/O never write the file -----------------------------------------------------------
{
  const hub = new CollabHub({ idleMs: 20, maxWaitMs: 60, heartbeatMs: 0 });
  const io = createDefaultRoomIO(db);
  const file = path.join(tmp, 'notes.md');
  fs.writeFileSync(file, 'line one\n');
  const s = new MockSocket(0);
  const c = new SimClient('f', s);
  await hub.attachSocket(s, `file:${file}`, { name: 'Ada', role: 'edit' }, io.loader, io.saver);
  c.localEdit([{ from: 0, to: 0, insert: '# ' }]);
  await wait(120);
  eq(fs.readFileSync(file, 'utf8'), 'line one\n', 'file room: the file untouched while typing');
  s.close();
  await wait(60);
  eq(fs.readFileSync(file, 'utf8'), 'line one\n', 'file room: untouched after everyone left');
  eq(hub.getRoom(`file:${file}`), null, 'file room: gone');
  void applyPatch;
  void diffModel;
  void modelHash;
  void ({} as Patch);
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
