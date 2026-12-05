// Script tests for SessionManager permission mode propagation to current and future subagents:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/sessions-mode-test.ts && DATA_DIR=/tmp/hydor-test-perm node dist/dev/sessions-mode-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from './db.ts';
import { setSessionExtra } from './sessionExtra.ts';
import { saveAssistant } from './assistants/store.ts';
import { effectiveChildMode } from './children/modes.ts';
import { SessionManager } from './sessions.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-mode-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

class FakeAdapter extends EventEmitter {
  state: any;
  agent: string;
  configured: any[] = [];
  answered: any[] = [];
  failConfigure?: Error;
  constructor(agent: string, mode: string) {
    super();
    this.agent = agent;
    this.state = { status: 'working', mode };
  }
  async configure(cfg: any) {
    if (this.failConfigure) throw this.failConfigure;
    this.configured.push(cfg);
    if (cfg.mode !== undefined) this.state.mode = cfg.mode;
  }
  async answer(id: string, a: any) {
    this.answered.push([id, a]);
    if (a.decision === 'allow_accept_edits') this.state.mode = 'acceptEdits';
  }
  answerAside() {
    return false;
  }
}

let seq = 0;
function insertSession(o: {
  key?: string;
  agent?: string;
  mode?: string;
  parentKey?: string | null;
  acpAgent?: string | null;
  assistantId?: string | null;
}) {
  const agent = o.agent ?? 'claude';
  const key = o.key ?? `${agent}:s${++seq}`;
  const now = Date.now();
  db.prepare(
    `INSERT INTO app_sessions (key, agent, title, cwd, mode, acp_agent, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(key, agent, key, tmp, o.mode ?? 'default', o.acpAgent ?? null, now, now);
  if (o.parentKey || o.assistantId) {
    setSessionExtra(db, key, {
      ...(o.parentKey ? { parent: o.parentKey } : {}),
      ...(o.assistantId ? { assistant: o.assistantId } : {}),
    });
  }
  return key;
}

function makeManager() {
  const mgr = Object.assign(Object.create(SessionManager.prototype), new EventEmitter()) as any;
  mgr.db = db;
  mgr.lives = new Map();
  mgr.prefsSaved = [] as any[];
  mgr.savePrefs = (...args: any[]) => mgr.prefsSaved.push(args);
  mgr.queueSummary = () => {};
  mgr.broadcast = () => {};
  mgr.syncState = () => {};
  mgr.emitState = () => {};
  return mgr;
}

test('effectiveChildMode: same program, cross program, stricter named mode, freer named mode', () => {
  assert.equal(effectiveChildMode({ family: 'claude', mode: 'bypassPermissions' }, { agent: 'claude' }), 'bypassPermissions');
  assert.equal(effectiveChildMode({ family: 'claude', mode: 'bypassPermissions' }, { agent: 'codex' }), 'full');
  assert.equal(effectiveChildMode({ family: 'claude', mode: 'bypassPermissions' }, { agent: 'acp', acpAgent: 'antigravity' }), 'bypass');
  // Stricter named mode caps parent's freer mode
  assert.equal(
    effectiveChildMode({ family: 'claude', mode: 'bypassPermissions' }, { agent: 'claude', namedMode: 'plan' }),
    'plan',
  );
  // Freer named mode tightens to parent's stricter mode
  assert.equal(
    effectiveChildMode({ family: 'claude', mode: 'default' }, { agent: 'claude', namedMode: 'full' }),
    'default',
  );
});

test('configure propagates to live same-program, cross-program, named-assistant, and stopped subagents without overwriting global prefs', async () => {
  const mgr = makeManager();
  const parent = insertSession({ agent: 'claude', mode: 'default' });
  const parentLive = new FakeAdapter('claude', 'default');
  mgr.lives.set(parent, { adapter: parentLive });

  // a) live same-program Claude subagent
  const cClaude = insertSession({ agent: 'claude', mode: 'default', parentKey: parent });
  const cClaudeLive = new FakeAdapter('claude', 'default');
  mgr.lives.set(cClaude, { adapter: cClaudeLive });

  // b) live cross-program Codex, Custom, Antigravity subagents
  const cCodex = insertSession({ agent: 'codex', mode: 'auto', parentKey: parent });
  const cCodexLive = new FakeAdapter('codex', 'auto');
  mgr.lives.set(cCodex, { adapter: cCodexLive });

  const cCustom = insertSession({ agent: 'acp', acpAgent: 'console', mode: 'default', parentKey: parent });
  const cCustomLive = new FakeAdapter('acp', 'default');
  mgr.lives.set(cCustom, { adapter: cCustomLive });

  const cAgy = insertSession({ agent: 'acp', acpAgent: 'antigravity', mode: 'default', parentKey: parent });
  const cAgyLive = new FakeAdapter('acp', 'default');
  mgr.lives.set(cAgy, { adapter: cAgyLive });

  // c) live subagent with stricter named assistant mode ('plan')
  const strictAssistant = saveAssistant(db, { name: 'Strict', instructions: 'Be careful', mode: 'plan' }).id;
  const cStrict = insertSession({ agent: 'claude', mode: 'plan', parentKey: parent, assistantId: strictAssistant });
  const cStrictLive = new FakeAdapter('claude', 'plan');
  mgr.lives.set(cStrict, { adapter: cStrictLive });

  // c2) live subagent with freer named assistant mode ('full')
  const freeAssistant = saveAssistant(db, { name: 'Free', instructions: 'Go fast', mode: 'full' }).id;
  const cFree = insertSession({ agent: 'claude', mode: 'default', parentKey: parent, assistantId: freeAssistant });
  const cFreeLive = new FakeAdapter('claude', 'default');
  mgr.lives.set(cFree, { adapter: cFreeLive });

  // d) stopped/idle subagent (not in lives)
  const cStopped = insertSession({ agent: 'codex', mode: 'auto', parentKey: parent });

  await mgr.configure(parent, { mode: 'bypassPermissions' });

  // Parent & live children configured
  assert.equal(parentLive.state.mode, 'bypassPermissions');
  assert.equal(cClaudeLive.state.mode, 'bypassPermissions');
  assert.equal(cCodexLive.state.mode, 'full');
  assert.equal(cCustomLive.state.mode, 'full');
  assert.equal(cAgyLive.state.mode, 'bypass');
  // Strict named assistant stays capped at plan
  assert.equal(cStrictLive.state.mode, 'plan');
  // Free named assistant gets bypassPermissions
  assert.equal(cFreeLive.state.mode, 'bypassPermissions');

  // Stopped child updated in DB
  const stoppedRow = db.prepare(`SELECT mode FROM app_sessions WHERE key = ?`).get(cStopped) as { mode: string };
  assert.equal(stoppedRow.mode, 'full');

  // savePrefs only called for parent (if at all), never for child agents
  assert.ok(mgr.prefsSaved.every((args: any[]) => args[0] === 'claude'));

  // Now parent switches to 'default': free named assistant tightens to 'default'
  await mgr.configure(parent, { mode: 'default' });
  assert.equal(cFreeLive.state.mode, 'default');
  assert.equal(cStrictLive.state.mode, 'plan');
});

test('configure propagates even when parent itself is NOT live', async () => {
  const mgr = makeManager();
  const parent = insertSession({ agent: 'claude', mode: 'default' });
  const cLiveKey = insertSession({ agent: 'claude', mode: 'default', parentKey: parent });
  const cLive = new FakeAdapter('claude', 'default');
  mgr.lives.set(cLiveKey, { adapter: cLive });

  await mgr.configure(parent, { mode: 'bypassPermissions' });

  const parentRow = db.prepare(`SELECT mode FROM app_sessions WHERE key = ?`).get(parent) as { mode: string };
  assert.equal(parentRow.mode, 'bypassPermissions');
  assert.equal(cLive.state.mode, 'bypassPermissions');
});

test('if one live child rejects configure, other children and parent still succeed and rejecting child DB stays aligned', async () => {
  const mgr = makeManager();
  const parent = insertSession({ agent: 'claude', mode: 'default' });
  const parentLive = new FakeAdapter('claude', 'default');
  mgr.lives.set(parent, { adapter: parentLive });

  const cGoodKey = insertSession({ agent: 'claude', mode: 'default', parentKey: parent });
  const cGood = new FakeAdapter('claude', 'default');
  mgr.lives.set(cGoodKey, { adapter: cGood });

  const cBadKey = insertSession({ agent: 'claude', mode: 'default', parentKey: parent });
  const cBad = new FakeAdapter('claude', 'default');
  cBad.failConfigure = new Error('refused');
  mgr.lives.set(cBadKey, { adapter: cBad });

  await mgr.configure(parent, { mode: 'bypassPermissions' });

  assert.equal(parentLive.state.mode, 'bypassPermissions');
  assert.equal(cGood.state.mode, 'bypassPermissions');
  assert.equal(cBad.state.mode, 'default');
  const badRow = db.prepare(`SELECT mode FROM app_sessions WHERE key = ?`).get(cBadKey) as { mode: string };
  assert.equal(badRow.mode, 'default');
});

test('Claude answer(allow_accept_edits) updates app_sessions.mode and propagates acceptEdits to subagents', async () => {
  const mgr = makeManager();
  const parent = insertSession({ agent: 'claude', mode: 'plan' });
  const parentLive = new FakeAdapter('claude', 'plan');
  mgr.lives.set(parent, { adapter: parentLive });

  const cKey = insertSession({ agent: 'claude', mode: 'plan', parentKey: parent });
  const cLive = new FakeAdapter('claude', 'plan');
  mgr.lives.set(cKey, { adapter: cLive });

  await mgr.answer(parent, 'req-1', { decision: 'allow_accept_edits' });

  const parentRow = db.prepare(`SELECT mode FROM app_sessions WHERE key = ?`).get(parent) as { mode: string };
  assert.equal(parentRow.mode, 'acceptEdits');
  assert.equal(cLive.state.mode, 'acceptEdits');
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
