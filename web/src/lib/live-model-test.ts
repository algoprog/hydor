// End-to-end test of the structured editors' live channel (live-model.ts) against a real /ws/collab server and its
// rooms (server/collab/rooms.ts): several editors typing in one paragraph at once all end with the room's model, the
// others' changes reach each editor's subscriber with who made them and where its caret goes, Save keeps the page, a
// view-only editor follows, a dropped connection loses nothing, and closing sends what was not sent yet.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/lib/live-model-test.ts && node dist/dev/live-model-test.js
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import WS from 'ws';
import { deepEqual, diffModel, stableJson } from '@shared/collab-model';
import { CollabHub, type CollabSocket } from '../../../server/collab/rooms.ts';

// A browser, as far as the collab client needs one.
const g = globalThis as any;
g.location = { pathname: '/', protocol: 'http:', host: '127.0.0.1:1' };
g.window = g;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.WebSocket = WS;

let passed = 0;
let failed = 0;
const ok = (c: unknown, label: string) => {
  if (c) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
};
const eq = (a: unknown, b: unknown, label: string) => ok(deepEqual(a, b), `${label}\n  got:  ${stableJson(a)}\n  want: ${stableJson(b)}`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await wait(10);
  return cond();
}

const { LiveModel } = await import('./live-model');
const { CollabClient } = await import('./collab');
type Doc = { v: number; blocks: { id: string; type: string; runs: { t: string; b?: boolean }[]; style?: string }[] };
const start: Doc = { v: 1, blocks: [{ id: 'p1', type: 'p', runs: [{ t: 'The fox.' }] }, { id: 'p2', type: 'p', runs: [{ t: 'Two' }] }] };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

const hub = new CollabHub({ idleMs: 40, maxWaitMs: 200, heartbeatMs: 0 });
let saved: Doc | null = null;
let saves = 0;
let texSaved = '';
const loader = async (id: string) => (id.startsWith('tex:') ? { kind: 'tex' as const, text: 'abc' } : { kind: 'page' as const, model: clone(start) });
const saver = async (id: string, st: { model?: unknown; text?: string }) => {
  if (id.startsWith('tex:')) return void (texSaved = st.text ?? '');
  saved = st.model as Doc;
  saves++;
};
let sockets = 0;
const presence: Record<string, number> = {};
const app = Fastify();
await app.register(websocket);
app.get('/ws/collab', { websocket: true }, async (ws, req) => {
  const q = req.query as Record<string, string>;
  sockets++;
  (ws as unknown as { on: (e: string, f: (d: unknown) => void) => void }).on('message', (d) => {
    if (JSON.parse(String(d)).t === 'presence') presence[q.guestName ?? ''] = (presence[q.guestName ?? ''] ?? 0) + 1;
  });
  const role = q.guestName === 'Viewer' ? 'view' : q.guestName === 'Critic' ? 'comment' : 'edit';
  await hub.attachSocket(ws as unknown as CollabSocket, q.room, { name: q.guestName ?? 'Someone', role, clientId: q.clientId }, loader, saver);
});
await app.listen({ port: 0, host: '127.0.0.1' });
g.location.host = `127.0.0.1:${(app.server.address() as { port: number }).port}`;

/** An editor: its model, made of what it does and of what the channel gives it. */
function editor(name: string, initial: Doc, readOnly = false) {
  const live = new LiveModel<Doc>('page:d1', clone(initial), readOnly, { guestName: name });
  const ed = { live, model: clone(initial), undo: [] as Doc[], remotes: [] as { peer: string | null; caret?: number }[], caret: 0, snap: live.snapshot };
  live.onState((s) => (ed.snap = s));
  live.subscribe((apply, info) => {
    ed.undo = ed.undo.map(apply);
    ed.model = apply(ed.model);
    ed.caret = info.mapOffset(['blocks', { id: 'p1' }, 'runs'], ed.caret);
    ed.remotes.push({ peer: info.peer?.name ?? null, caret: ed.caret });
    live.changed(ed.model);
  });
  const type = (fn: (m: Doc) => void) => {
    ed.undo.push(ed.model);
    const m = clone(ed.model);
    fn(m);
    ed.model = m;
    live.changed(m);
  };
  live.connect();
  return { ed, live, type };
}
const text = (m: Doc, i = 0) => m.blocks[i].runs.map((r) => r.t).join('');
const room = () => hub.getRoom('page:d1')!.model as Doc;
/** The same page (an editor may keep a paragraph's runs split where the room joins those with the same look). */
const same = (a: Doc, b: Doc) => diffModel(a, b).length === 0;

// ---- joining: an edit made before the room answered is kept and sent ------------------------------------------------
const A = editor('Ada', start);
A.type((m) => (m.blocks[1].runs = [{ t: 'Two words' }]));
const B = editor('Ben', start);
ok(await until(() => A.ed.snap.connected && B.ed.snap.connected), 'both connected');
ok(await until(() => text(room(), 1) === 'Two words'), 'an edit made before joining reaches the room');
ok(await until(() => text(B.ed.model, 1) === 'Two words'), 'and the other editor');
eq(A.ed.snap.peers.map((p) => [p.name, p.self]), [['Ada', true], ['Ben', false]], 'peers: this browser first');

// ---- typing in one paragraph at once, keystroke by keystroke ---------------------------------------------------------
A.ed.caret = 4;
for (const ch of 'quick ') {
  A.type((m) => (m.blocks[0].runs = [{ t: text(m).slice(0, A.ed.caret) + ch + text(m).slice(A.ed.caret) }]));
  A.ed.caret++;
  B.type((m) => {
    const t = text(m);
    m.blocks[0].runs = [{ t: t.slice(0, t.length - 1) }, { t: ch === ' ' ? '!' : ch.toUpperCase(), b: true }, { t: '.' }];
  });
  await wait(15);
}
ok(await until(() => same(A.ed.model, room()) && same(B.ed.model, room()) && !A.live['sync'].busy && !B.live['sync'].busy), 'concurrent typing: both editors end as the room');
const words = text(room());
ok(words.startsWith('The quick fox') && words.includes('QUICK!'), `both people's words kept: ${words}`);
eq(A.ed.caret, 10, "A's caret kept after its own word while B typed elsewhere");
ok(B.ed.remotes.some((r) => r.peer === 'Ada'), 'remote changes say who made them');
ok(await until(() => A.ed.snap.status === 'saved' && saves > 0), 'status: saved once the room kept it');

// ---- Save -------------------------------------------------------------------------------------------------------------
A.type((m) => (m.blocks[1].style = 'h2'));
ok(await A.live.saveNow(), 'Save: resolves true');
eq(saved && (saved as Doc).blocks[1].style, 'h2', 'Save: the last change is in the kept page');

// ---- a view-only editor follows -----------------------------------------------------------------------------------------
const V = editor('Viewer', start, true);
ok(await until(() => V.ed.snap.connected && same(V.ed.model, room())), 'view-only: joins with the room as it is');
eq([V.ed.snap.canEdit, V.ed.snap.status], [false, 'readonly'], 'view-only: cannot edit');
V.type((m) => (m.blocks[1].runs = [{ t: 'HACK' }]));
B.type((m) => m.blocks.push({ id: 'p3', type: 'p', runs: [{ t: 'Third' }] }));
ok(await until(() => V.ed.model.blocks.length === 3), 'view-only: follows live');
ok(await until(() => A.ed.undo.length > 5 && A.ed.undo.every((u) => u.blocks.some((b) => b.id === 'p3'))), "A's undo history entries get the others' changes too");
await wait(100);
ok(!text(room(), 1).includes('HACK'), 'view-only: its changes go nowhere');

// ---- someone who may only comment: their comments go, nothing else ------------------------------------------------------
type Commented = Doc & { comments?: { id: string; by: string; text: string; at: number }[] };
const K = editor('Critic', room(), true);
ok(await until(() => K.ed.snap.connected && same(K.ed.model, room())), 'comment role: joins');
eq([K.ed.snap.canEdit, K.ed.snap.canComment, K.ed.snap.status], [false, true, 'readonly'], 'comment role: may comment, not edit');
eq([A.ed.snap.canComment, V.ed.snap.canComment], [true, false], 'whoever may edit may comment; view-only may not');
K.type((m) => {
  (m as Commented).comments = [{ id: 'ck1', by: 'person', text: 'Why?', at: 1 }];
  m.blocks[0].runs = [{ t: 'CHANGED' }];
});
ok(await until(() => ((room() as Commented).comments ?? []).some((c) => c.id === 'ck1')), 'comment role: the comment reaches the room');
ok(await until(() => !K.live['sync'].busy && K.ed.snap.status === 'readonly'), 'comment role: nothing left waiting, read-only again');
ok(!text(room()).includes('CHANGED') && text(K.ed.model) === 'CHANGED', 'comment role: the rest is not sent (it stays in that editor)');
ok(await until(() => ((B.ed.model as Commented).comments ?? []).some((c) => c.id === 'ck1')), 'the others get the comment');
K.live.destroy();

// ---- the connection drops while typing: nothing lost, nothing twice -----------------------------------------------------
A.type((m) => (m.blocks[2].runs = [{ t: 'Third, by Ada' }]));
(A.live['client'] as any).ws.close();
A.type((m) => (m.blocks[2].runs = [{ t: m.blocks[2].runs[0].t + ' offline' }]));
B.type((m) => (m.blocks[0].runs = [{ t: 'Before: ' }, ...m.blocks[0].runs]));
ok(await until(() => A.ed.snap.status === 'offline' || A.ed.snap.connected, 1000), 'offline seen');
ok(await until(() => A.ed.snap.connected && same(A.ed.model, room()) && same(B.ed.model, room()) && !A.live['sync'].busy, 5000), 'back: everyone as the room');
eq(text(room(), 2), 'Third, by Ada offline', 'back: the edits made while offline are there, once');
ok(text(room()).startsWith('Before: '), "back: the other's change made meanwhile is there");

// ---- closing sends what is not sent yet ---------------------------------------------------------------------------------
A.type((m) => (m.blocks[1].runs = [{ t: 'Last words before closing' }]));
A.live.destroy();
ok(await until(() => text(room(), 1) === 'Last words before closing'), 'closing: the last change still reaches the room');
ok(await until(() => text(B.ed.model, 1) === 'Last words before closing'), 'and the others');

// ---- an editor that changes its model in place after reporting it (the spreadsheet does) -----------------------------------
const inPlace = clone(room());
const S = new LiveModel<Doc>('page:d1', inPlace, false, { guestName: 'Sam' });
let sm = inPlace;
const sUndo: Doc[] = [];
S.subscribe((apply) => {
  sUndo.forEach((u, i) => (sUndo[i] = apply(u)));
  sm = apply(sm);
});
S.connect();
ok(await until(() => S.snapshot.connected && !S['sync'].busy), 'in place: joined');
sUndo.push(clone(sm));
sm.blocks[0].runs = [{ t: 'In place one' }];
S.changed(sm);
sm.blocks[0].runs[0].t = 'In place two';
S.changed(sm);
sm.blocks[0].runs[0].t = 'In place three';
ok(await until(() => text(room()) === 'In place three' && text(B.ed.model) === 'In place three'), 'in place: the last state reaches the room and the others');
ok(S['sync'].local !== sm && S['sync'].shadow !== sm && S['sync'].local.blocks !== sm.blocks, "in place: the channel keeps a copy of its own");
B.type((m) => m.blocks.push({ id: 'p4', type: 'p', runs: [{ t: 'Fourth' }] }));
ok(await until(() => sm.blocks.some((b) => b.id === 'p4')), "in place: the others' change arrives");
sm.blocks.find((b) => b.id === 'p4')!.runs[0].t = 'Changed here, in place, not reported';
eq(text(S['sync'].local, 3), 'Fourth', "in place: changing what arrived does not change the channel's copy");
ok(sUndo[0].blocks.some((b) => b.id === 'p4') && text(sUndo[0], 3) === 'Fourth', 'in place: nor the undo history it went into');
S.destroy();

// ---- a selection given again (an editor drawing itself) sends nothing ----------------------------------------------------------
const sent0 = presence.Ben ?? 0;
for (let i = 0; i < 12; i++) {
  B.live.select({ cell: 'A1', sheet: 's1' });
  await wait(40);
}
await wait(250);
eq((presence.Ben ?? 0) - sent0, 1, 'the same selection, given 12 times: sent once');
B.live.select({ cell: 'A2', sheet: 's1' });
await wait(250);
eq((presence.Ben ?? 0) - sent0, 2, 'a new one is sent');

// ---- a client made and closed in one go (React's StrictMode, an editor started again at once) opens no socket ------------
const before = sockets;
const once = new CollabClient({ room: 'page:d1' });
once.connect();
once.destroy();
await wait(150);
eq(sockets, before, 'a client closed as soon as made opens no socket');

// ---- a text room's Save: the changes made just before it are in what it keeps ----------------------------------------------
const tex = new CollabClient({ room: 'tex:d1:main.tex' });
tex.connect();
ok(await until(() => tex.connected && tex.rev >= 0 && hub.getRoom('tex:d1:main.tex') !== null), 'text room joined');
await wait(50);
tex.sendChanges([{ from: 3, to: 3, insert: 'd' }]);
tex.sendChanges([{ from: 4, to: 4, insert: 'e' }]);
ok(await tex.save(), 'text room Save: resolves true');
eq(texSaved, 'abcde', 'text room Save: keeps every change made before it');
tex.destroy();

B.live.destroy();
V.live.destroy();
await wait(100);
await app.close();
console.log(`web/src/lib/live-model-test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
