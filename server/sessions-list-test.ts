// Script test for the session list (SessionManager.list) with `perProject`, which the sidebar asks for so that every
// project has its sessions there however old they are: the first page is the newest sessions and that many of each
// project's newest besides, each once; not archived or hidden ones, nor those of a project that is gone; the total stays
// the count of all; and without it, or on a later page, the list is as before.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/sessions-list-test.ts
//   DATA_DIR=/tmp/hydor-test-list node dist/dev/sessions-list-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from './db.ts';
import { SessionManager } from './sessions.ts';
import { allSpaces } from './spaces/index.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-list-test-'));
const db = openDb(path.join(tmp, 'test.db'));
allSpaces(db); // makes the table
for (const id of ['sp1', 'sp2', 'empty']) db.prepare('insert into spaces (id, data, created_at) values (?, ?, 1)').run(id, JSON.stringify({ id, name: id, color: 'blue', folder: `/tmp/${id}`, createdAt: 1 }));

/** A session last at work at `at`, in a project or none. */
const add = (id: string, at: number, space?: string, more: { archived?: boolean; hidden?: boolean } = {}) => {
  const key = `claude:${id}`;
  db.prepare('insert into sessions (key, agent, id, path, title, created_at, updated_at, hidden) values (?, ?, ?, ?, ?, ?, ?, ?)').run(key, 'claude', id, `/tmp/x/${id}.jsonl`, id, at, at, more.hidden ? 1 : 0);
  db.prepare('insert into app_sessions (key, agent, archived, created_at, updated_at, extra) values (?, ?, ?, ?, ?, ?)').run(key, 'claude', more.archived ? 1 : 0, at, at, JSON.stringify(space ? { space } : {}));
};
for (let i = 1; i <= 4; i++) add(`new${i}`, 1000 + i, i === 4 ? 'sp1' : undefined);
for (let i = 1; i <= 3; i++) add(`one${i}`, 100 + i, 'sp1');
add('two1', 50, 'sp2');
add('two2', 60, 'sp2', { archived: true });
add('two3', 61, 'sp2', { hidden: true });
add('gone1', 70, 'gone');
add('loose', 80);

const m: any = Object.create(SessionManager.prototype);
Object.assign(m, { db, runningHelpers: () => new Map(), rowToSummary: (r: any) => ({ key: r.key, id: r.id, updatedAt: r.updated_at }), withDependencyStates: (l: unknown[]) => l });
const list = (o: Parameters<SessionManager['list']>[0]) => {
  const r = m.list(o) as { sessions: { id: string }[]; total: number };
  return { ids: r.sessions.map((s) => s.id), total: r.total };
};

try {
  const ALL = 10; // neither the archived one nor the hidden one
  assert.deepEqual(list({ limit: 3 }), { ids: ['new4', 'new3', 'new2'], total: ALL });
  console.log('ok   without it, the newest alone');
  assert.deepEqual(list({ limit: 3, perProject: 2 }), { ids: ['new4', 'new3', 'new2', 'one3', 'two1'], total: ALL });
  assert.deepEqual(list({ limit: 3, perProject: 50 }).ids, ['new4', 'new3', 'new2', 'one3', 'one2', 'one1', 'two1']);
  console.log('ok   with it, each project’s newest too, once each, and the total as it was');
  assert.deepEqual(list({ limit: 3, offset: 3, perProject: 2 }).ids, ['new1', 'one3', 'one2']);
  assert.deepEqual(list({ limit: 1000, perProject: 2 }), list({ limit: 1000 }));
  assert.deepEqual(list({ limit: 3, perProject: 5, archived: true }).ids, ['two2']);
  assert.deepEqual(list({ limit: 3, perProject: -4 }).ids, list({ limit: 3 }).ids);
  console.log('ok   later pages, a list that has everything, the archived ones and a number that is none');
  console.log('\nall passed');
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
