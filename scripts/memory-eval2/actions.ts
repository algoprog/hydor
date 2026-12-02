// Step 4a, rules at the moment of action (workstream C). Replays every command and tool call of the sessions in order
// through the build's own hook route, as Claude Code's PreToolUse hook would post it, and records what memory answered:
//   POST /agent/claude/memory-act   { session_id, tool_name, command | tool, cwd }   with the run's hook bearer
// The answer is `hookSpecificOutput.additionalContext` ("From memory, about this command: …", at most 2 notes and 800
// characters) or `permissionDecision: "deny"` with the note as the reason (a hard rule, once). The store is the one of
// --db: the leaner store's output (store-steps.js: notes typed, folded, and their triggers backfilled), as it is now,
// because the question is what the rules would have said to those commands. What each session was given already (the notes
// of its start and later messages as the transcript shows them) is in memory_given first, so nothing fires twice.
//   node actions.js --label C1 --db /tmp/memory-eval2/store-after.db [--sets test] [--route /agent/claude/memory-act]
// Waits for workstream C: the route and the table do not exist in the base build. Where the interface differs (the route's
// name or payload, the way routes are registered), change ROUTES and payloadFor below; nothing else depends on it.
import Fastify from 'fastify';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { memoryTouchRoutes } from '../../server/memory/deliver.ts';
import { memoryHookToken } from '../../server/memory/hook-auth.ts';
import { stopMeaning } from '../../server/memory/embed.ts';
import { triggers } from './optional.ts';
import { DB_BASE, OUT, writeJson, type Cmd, type SessionRec } from './common.ts';
import { at, loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const sets = (arg('sets', 'test') as string).split(',');
const route = arg('route', '/agent/claude/memory-act') as string;
const src = arg('db', DB_BASE) as string;
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'actions.db');
fs.copyFileSync(src, file);
const db = new Database(file) as any;
db.pragma('journal_mode = MEMORY');
db.exec('delete from memory_given');

/** The payload Claude Code's hook sends for a command or tool (the plan's `{session_id, tool_name, command or tool, cwd}`). */
const TOUCH = process.argv.includes('--touch');
const payloadFor = (s: SessionRec, c: Cmd): Record<string, unknown> =>
  TOUCH
    ? // Wiring test with the base build's file-touch route (--route /agent/claude/memory-touch --touch): the first path of the command.
      { session_id: s.key.replace(/^claude:/, ''), tool_name: 'Read', file_path: /(\/[\w.-]+){2,}\.\w+/.exec(c.command)?.[0] ?? '' }
    : {
  session_id: s.key.replace(/^claude:/, ''),
  tool_name: c.tool,
  cwd: c.cwd,
  hook_event_name: 'PreToolUse',
  ...(c.tool === 'Bash' ? { command: c.command, tool_input: { command: c.command } } : { tool: c.tool, tool_input: safeJson(c.command) }),
};
const safeJson = (t: string) => {
  try {
    return JSON.parse(t);
  } catch {
    return {};
  }
};

const runOf = (key: string) => crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);
const lives = new Map<string, { key: string; agent: string; cwd: string }>();
const app = Fastify();
const sessionsApi = { liveByRun: (id: string) => lives.get(id) ?? null };
// Routes: the base build's touch routes, and whatever the candidate registers (C puts its route with the triggers; the
// registrars are found by name in the modules: any export named …Routes, called as (app, { db, sessions: { liveByRun } })).
// If C registers its route elsewhere (routes.ts takes the app's full Deps), add that registrar to the list above.
const registrars: string[] = [];
for (const [name, mod] of [['deliver', { memoryTouchRoutes }], ['triggers', triggers]] as [string, any][])
  for (const [k, f] of Object.entries(mod ?? {}))
    if (/Routes$/.test(k) && typeof f === 'function') {
      try {
        (f as any)(app, { db, sessions: sessionsApi, app, ...{ broadcast() {}, toSubscribers() {}, publicBase: () => 'http://127.0.0.1' } });
        registrars.push(`${name}.${k}`);
      } catch (e) {
        console.warn(`${name}.${k}: ${(e as Error).message}`);
      }
    }
await app.ready();
const probe = await app.inject({ method: 'POST', url: route, headers: { authorization: `Bearer ${memoryHookToken('000000000000')}` }, payload: {} });
if (probe.statusCode === 404) {
  writeJson(path.join(dir, 'meta.json'), { label, routeFound: false, route, registrars });
  console.error(`STUB: no route ${route} in this build (registrars tried: ${registrars.join(', ') || 'none'}). Waiting for workstream C; see the header of actions.ts.`);
  stopMeaning();
  process.exit(2);
}

const sessions = loadSessions(sets).sort((a, b) => a.created - b.created);
const out: unknown[] = [];
let commands = 0;
const given = db.prepare('insert or ignore into memory_given (key, ref, at, used) values (?, ?, ?, 0)');
for (const s of sessions) {
  const run = runOf(s.key);
  lives.set(run, { key: s.key, agent: 'claude', cwd: s.cwd });
  let seeded = -1;
  for (const c of s.cmds) {
    // What the session had been given by the message this command followed.
    for (let i = seeded + 1; i <= c.after && i < s.msgs.length; i++) for (const id of s.msgs[i].hist.notes) given.run(s.key, `n:${id}`, s.msgs[i].ts);
    seeded = Math.max(seeded, c.after);
    commands++;
    const r = await at(c.ts, () => app.inject({ method: 'POST', url: route, headers: { authorization: `Bearer ${memoryHookToken(run)}` }, payload: payloadFor(s, c) as any }));
    let j: any = {};
    try {
      j = r.json();
    } catch {}
    const h = j?.hookSpecificOutput ?? {};
    const text: string = h.additionalContext ?? h.permissionDecisionReason ?? '';
    if (!text && r.statusCode === 200) continue;
    out.push({
      label: s.label,
      cmd: c.id,
      ts: c.ts,
      tool: c.tool,
      command: c.command.slice(0, 600),
      cwd: c.cwd,
      status: r.statusCode,
      hard: h.permissionDecision === 'deny',
      ids: [...text.matchAll(/\[#(\d+)/g)].map((m) => Number(m[1])),
      text,
      chars: text.length,
    });
  }
}
fs.writeFileSync(path.join(dir, 'firings.jsonl'), out.map((x) => JSON.stringify(x)).join('\n') + (out.length ? '\n' : ''));
writeJson(path.join(dir, 'meta.json'), { label, routeFound: true, route, registrars, db: src, sets, sessions: sessions.length, commands, firings: out.length, when: new Date().toISOString() });
console.log(JSON.stringify({ label, sessions: sessions.length, commands, firings: out.length, hard: (out as any[]).filter((x) => x.hard).length }));
stopMeaning();
db.close();
fs.rmSync(file, { force: true });
process.exit(0);
