// Script tests for the activity stats (stats.ts): a week, month or year so far compared with the one before up to the
// same point, an earlier period compared with the whole period before it, the whole window without a period, the
// day's boundary in the viewer's time zone, and the period keys a page may ask for. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/stats-test.ts
//   DATA_DIR=/tmp/hydor-test-stats node dist/dev/stats-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from './db.ts';
import { setPriceOverrides } from './prices.ts';
import { setSessionExtra } from './sessionExtra.ts';
import { allSpaces } from './spaces/index.ts';
import { computeStats, periodKey } from './stats.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-stats-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// Wednesday 18 Nov 2026, 15:30 UTC.
const NOW = Date.UTC(2026, 10, 18, 15, 30);
const at = (y: number, mo: number, d: number, h: number) => Math.floor(Date.UTC(y, mo - 1, d, h) / 3_600_000);

db.exec('delete from sessions');
db.prepare('insert or replace into sessions (key, agent, id, path, cwd, model, updated_at) values (?, ?, ?, ?, ?, ?, ?)').run('claude:a', 'claude', 'a', '/x/a', '/home/u/p1', 'claude-opus-5-5', NOW);
db.prepare('insert or replace into sessions (key, agent, id, path, cwd, model, updated_at) values (?, ?, ?, ?, ?, ?, ?)').run('codex:b', 'codex', 'b', '/x/b', '/home/u/p2', 'gpt-5.5', NOW);

const row = (key: string, hour: number, prompts: number) => {
  const agent = key.split(':')[0];
  db.prepare('insert into activity (key, root, agent, hour, prompts, tokens_out) values (?, ?, ?, ?, ?, ?)').run(key, key, agent, hour, prompts, prompts * 100);
};

const weekRows = () => {
  row('claude:a', at(2026, 11, 16, 10), 1);
  row('claude:a', at(2026, 11, 18, 15), 2);
  row('codex:b', at(2026, 11, 10, 9), 4);
  row('codex:b', at(2026, 11, 11, 15), 8);
  row('codex:b', at(2026, 11, 11, 16), 16);
  row('codex:b', at(2026, 11, 13, 12), 32);
  row('codex:b', at(2026, 11, 2, 8), 64);
};

test('a week so far, compared with last week up to the same hour', () => {
  db.exec('delete from activity');
  weekRows();
  const s = computeStats(db, { granularity: 'week', tz: 'UTC', period: 'current', now: NOW });
  assert.equal(s.period!.key, '2026-11-16');
  assert.equal(s.period!.current, true);
  assert.equal(s.totals.prompts, 3);
  assert.equal(s.previous.prompts, 12);
  assert.equal(s.window!.prompts, 127);
  assert.equal(s.buckets[s.buckets.length - 1].prompts, 3);
  assert.equal(s.buckets.find((b) => b.key === '2026-11-09')!.prompts, 60);
  assert.deepEqual(s.byModel.map((m) => m.model), ['claude-opus-5-5']);
  assert.deepEqual(s.agents.map((a) => a.id), ['claude']);
  assert.equal(s.totals.sessions, 1);
});

test('an earlier week, compared with the whole week before', () => {
  db.exec('delete from activity');
  weekRows();
  const s = computeStats(db, { granularity: 'week', tz: 'UTC', period: '2026-11-11', now: NOW });
  assert.equal(s.period!.key, '2026-11-09');
  assert.equal(s.period!.current, false);
  assert.equal(s.period!.label, 'Nov 9');
  assert.equal(s.totals.prompts, 60);
  assert.equal(s.previous.prompts, 64);
  assert.deepEqual(s.byModel.map((m) => m.model), ['gpt-5.5']);
  assert.deepEqual(s.agents.map((a) => a.id), ['codex']);
});

test('without a period, the window as before', () => {
  db.exec('delete from activity');
  weekRows();
  const s = computeStats(db, { granularity: 'week', tz: 'UTC', now: NOW });
  assert.equal(s.totals.prompts, 127);
  assert.equal(s.previous.prompts, 0);
  assert.equal(s.period, undefined);
  assert.equal(s.window, undefined);
  assert.deepEqual(s.byModel.map((m) => m.model).sort(), ['claude-opus-5-5', 'gpt-5.5']);
});

test('a month so far, an earlier month, and January after December', () => {
  db.exec('delete from activity');
  row('claude:a', at(2026, 11, 2, 8), 1);
  row('claude:a', at(2026, 11, 18, 15), 2);
  row('claude:a', at(2026, 10, 18, 15), 4);
  row('claude:a', at(2026, 10, 18, 16), 8);
  row('claude:a', at(2026, 10, 30, 12), 16);
  row('claude:a', at(2026, 9, 5, 10), 32);
  row('claude:a', at(2025, 12, 10, 10), 64);

  const cur = computeStats(db, { granularity: 'month', tz: 'UTC', period: 'current', now: NOW });
  assert.equal(cur.period!.key, '2026-11');
  assert.equal(cur.totals.prompts, 3);
  assert.equal(cur.previous.prompts, 4);
  assert.equal(cur.window!.prompts, 127);

  const oct = computeStats(db, { granularity: 'month', tz: 'UTC', period: '2026-10', now: NOW });
  assert.equal(oct.period!.current, false);
  assert.equal(oct.period!.label, 'Oct 2026');
  assert.equal(oct.totals.prompts, 28);
  assert.equal(oct.previous.prompts, 32);

  const jan = computeStats(db, { granularity: 'month', tz: 'UTC', period: '2026-01', now: NOW });
  assert.equal(jan.totals.prompts, 0);
  assert.equal(jan.previous.prompts, 64);
});

test('a year so far, compared with last year up to the same day and hour', () => {
  db.exec('delete from activity');
  row('claude:a', at(2026, 3, 1, 10), 1);
  row('claude:a', at(2025, 11, 18, 15), 2);
  row('claude:a', at(2025, 12, 1, 10), 4);
  const s = computeStats(db, { granularity: 'year', tz: 'UTC', period: 'current', now: NOW });
  assert.equal(s.period!.key, '2026');
  assert.equal(s.totals.prompts, 1);
  assert.equal(s.previous.prompts, 2);
  assert.equal(s.window!.prompts, 7);
  assert.deepEqual(s.buckets.map((b) => b.key), ['2025', '2026']);
});

test("today follows the viewer's time zone", () => {
  db.exec('delete from activity');
  row('claude:a', at(2026, 11, 18, 15), 1);
  row('claude:a', at(2026, 11, 18, 3), 2);
  row('claude:a', at(2026, 11, 17, 14), 4);
  row('claude:a', at(2026, 11, 17, 16), 8);

  const utc = computeStats(db, { granularity: 'day', tz: 'UTC', period: 'current', now: NOW });
  assert.equal(utc.period!.key, '2026-11-18');
  assert.equal(utc.totals.prompts, 3);
  assert.equal(utc.previous.prompts, 4);

  // New York is UTC-5 on this date: 10:30 on the 18th, so the 18th starts at 05:00 UTC.
  const ny = computeStats(db, { granularity: 'day', tz: 'America/New_York', period: 'current', now: NOW });
  assert.equal(ny.period!.key, '2026-11-18');
  assert.equal(ny.totals.prompts, 1);
  assert.equal(ny.previous.prompts, 4);
});

test('period keys', () => {
  assert.equal(periodKey('day', '2026-11-18'), '2026-11-18');
  assert.equal(periodKey('week', '2026-11-18'), '2026-11-16');
  assert.equal(periodKey('week', '2026-11-22'), '2026-11-16');
  assert.equal(periodKey('week', '2026-11-23'), '2026-11-23');
  assert.equal(periodKey('week', '2026-01-01'), '2025-12-29');
  assert.equal(periodKey('month', '2026-11'), '2026-11');
  assert.equal(periodKey('year', '2026'), '2026');
  assert.equal(periodKey('month', '2026-11-18'), null);
  assert.equal(periodKey('year', '2026-11'), null);
  assert.equal(periodKey('day', '2026-02-30'), null);
  assert.equal(periodKey('month', '2026-13'), null);
  assert.equal(periodKey('day', 'yesterday'), null);
  assert.equal(periodKey('day', '2026-11'), null);
});

test('byProject: a session and its subagent in one project, unknown and no project last, models with costs', () => {
  db.exec('delete from activity; delete from app_sessions; delete from sessions; delete from spaces;');
  allSpaces(db); // creates the spaces table
  db.prepare('insert into spaces (id, data, created_at) values (?, ?, ?)').run('spa', JSON.stringify({ id: 'spa', name: 'Alpha' }), 1);
  db.prepare('insert into spaces (id, data, created_at) values (?, ?, ?)').run('spb', JSON.stringify({ id: 'spb', name: 'Beta' }), 2);
  setPriceOverrides(db, { 'claude-opus-5-5': { input: 10, output: 50, cacheRead: 1 } });
  const session = (key: string, model: string, space?: string) => {
    db.prepare('insert into sessions (key, agent, id, path, cwd, model, updated_at) values (?, ?, ?, ?, ?, ?, ?)').run(key, key.split(':')[0], key, '/x', '/home/u/p', model, NOW);
    db.prepare('insert into app_sessions (key, agent, created_at, updated_at) values (?, ?, 1, 1)').run(key, key.split(':')[0]);
    if (space) setSessionExtra(db, key, { space });
  };
  session('claude:pa', 'claude-opus-5-5', 'spa');
  // A subagent: no record of its own; its lead names the project.
  db.prepare('insert into sessions (key, agent, id, path, cwd, model, updated_at) values (?, ?, ?, ?, ?, ?, ?)').run('claude:pa-sub', 'claude', 'pa-sub', '/x', '/home/u/p', 'claude-opus-5-5', NOW);
  session('codex:pb', 'acme-unpriced-1', 'spb');
  session('claude:gone', 'claude-opus-5-5', 'spgone');
  session('claude:none', 'claude-opus-5-5');
  const act = (key: string, root: string, h: number, prompts: number, tin: number, tcached: number, tout: number) =>
    db.prepare('insert into activity (key, root, agent, hour, prompts, tokens_in, tokens_cached, tokens_out) values (?, ?, ?, ?, ?, ?, ?, ?)').run(key, root, key.split(':')[0], h, prompts, tin, tcached, tout);
  act('claude:pa', 'claude:pa', at(2026, 11, 18, 10), 2, 1_000_000, 0, 100_000); // 10 + 5
  act('claude:pa-sub', 'claude:pa', at(2026, 11, 18, 11), 1, 0, 0, 100_000); // 5
  act('codex:pb', 'codex:pb', at(2026, 11, 18, 12), 3, 500, 0, 1000); // no price
  act('claude:gone', 'claude:gone', at(2026, 11, 17, 9), 4, 2_000_000, 1_000_000, 0); // 20 + 1
  act('claude:none', 'claude:none', at(2026, 11, 17, 10), 5, 0, 0, 200_000); // 10

  const s = computeStats(db, { granularity: 'day', tz: 'UTC', now: NOW });
  assert.deepEqual(s.byProject.map((p) => p.id), ['spa', 'spb', null], 'the null entry is last even when its cost is higher');
  const [a, b, none] = s.byProject;
  assert.equal(a.name, 'Alpha');
  assert.equal(a.sessions, 1, 'a subagent counts its lead as one session');
  assert.equal(a.prompts, 3);
  assert.equal(a.tokensIn, 1_000_000);
  assert.equal(a.tokensOut, 200_000);
  assert.ok(Math.abs(a.cost! - 20) < 1e-9);
  assert.equal(a.models.length, 1);
  assert.equal(a.models[0].model, 'claude-opus-5-5');
  assert.equal(a.models[0].sessions, 1);
  assert.equal(a.models[0].prompts, 3);
  assert.ok(Math.abs(a.models[0].cost! - 20) < 1e-9);
  assert.equal(b.name, 'Beta');
  assert.equal(b.sessions, 1);
  assert.equal(b.cost ?? 0, 0);
  assert.deepEqual(b.models.map((m) => [m.model, m.cost, m.sessions]), [['acme-unpriced-1', null, 1]]);
  assert.equal(none.id, null);
  assert.equal('name' in none, false, 'the sessions in no project have no name');
  assert.equal(none.sessions, 2, 'a session of an unknown project is in no project');
  assert.equal(none.prompts, 9);
  assert.ok(Math.abs(none.cost! - 31) < 1e-9);
  assert.deepEqual(none.models.map((m) => [m.model, m.sessions, m.prompts]), [['claude-opus-5-5', 2, 9]]);
  assert.equal(s.totals.sessions, 4, 'the lead and its subagent are one session');
  assert.equal(s.project, undefined);
});

test('the project filter: one project alone, "none" for the sessions in no project, and it is echoed', () => {
  const q = { granularity: 'day' as const, tz: 'UTC', now: NOW };
  const alpha = computeStats(db, { ...q, project: ' spa ' });
  assert.equal(alpha.project, 'spa');
  assert.equal(alpha.totals.prompts, 3);
  assert.equal(alpha.totals.tokensIn, 1_000_000);
  assert.deepEqual(alpha.byModel.map((m) => [m.model, m.prompts]), [['claude-opus-5-5', 3]]);
  assert.deepEqual(alpha.byProject.map((p) => p.id), ['spa']);
  assert.equal(alpha.totals.sessions, 1);

  const none = computeStats(db, { ...q, project: 'none' });
  assert.equal(none.project, 'none');
  assert.equal(none.totals.prompts, 9);
  assert.deepEqual(none.byModel.map((m) => m.model), ['claude-opus-5-5']);
  assert.deepEqual(none.byProject.map((p) => p.id), [null]);

  const beta = computeStats(db, { ...q, project: 'spb', model: 'acme-unpriced-1' });
  assert.equal(beta.totals.prompts, 3);
  assert.equal(beta.model, 'acme-unpriced-1');
  assert.equal(computeStats(db, { ...q, project: 'spb', model: 'claude-opus-5-5' }).totals.prompts, 0, 'the filters combine');

  assert.equal(computeStats(db, { ...q, project: 'spgone' }).totals.prompts, 0, 'an unknown project has no sessions');
  assert.equal(computeStats(db, { ...q, project: '   ' }).project, undefined, 'blank means every project');
  assert.equal(computeStats(db, { ...q, project: '   ' }).totals.prompts, 15);
  setPriceOverrides(db, {});
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    console.error(`FAIL  ${name}\n${(e as Error).stack ?? e}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
