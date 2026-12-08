// Agent checks: Settings → Agents → Check agents. Each installed agent program (Claude Code, Codex, Gemini CLI, OpenCode,
// Grok Build, Antigravity, Qwen Code, Goose, Kimi, Auggie, Custom) goes through the same short checks in a scratch Hydor
// (server/agentchecks/run.ts), the result is compared with what the code says each program does (shared/agent-checks.ts),
// and every difference is marked. A weekly run can follow program updates and put what changed in the Inbox.
//
// The weekly run is this capability's own timer, not a scheduled task: a scheduled task starts a model session, and
// this one needs none of its own: the programs are what it tries.
import crypto from 'node:crypto';
import {
  CHECK_PROGRAMS,
  changesBetween,
  isCheckProgram,
  tally,
  type CheckProgram,
  type CheckRun,
  type CheckState,
  type CheckTrigger,
} from '../../shared/agent-checks.ts';
import type { InboxItem } from '../../shared/inbox.ts';
import { HttpError } from '../auth.ts';
import { versionOf } from '../clients.ts';
import { tiersOf } from '../assistants/tiers.ts';
import { config } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import { costOf } from '../prices.ts';
import { estimateRun, programIds } from './estimate.ts';
import { findPrograms, runChecks, sweepHistory, type Progress } from './run.ts';

/** What a run uses to find the programs and to run the checks: the tests put stand-ins here. */
export const engine = { find: findPrograms, run: runChecks };
import { addRun, lastRun, runsOf, setSettings, settingsOf } from './store.ts';

const SLOT = 'agentchecks.slot';
const NEWS = 'agentchecks.news';

interface Running {
  id: string;
  trigger: CheckTrigger;
  startedAt: number;
  program?: CheckProgram;
  check?: string;
  done: number;
  total: number;
  ctrl: AbortController;
}
let running: Running | null = null;

/** What the Inbox shows after a weekly run: what changed since the run before it. */
interface News {
  id: string;
  at: number;
  title: string;
  detail: string;
}

/** The most recent time the weekly run was due (day of the week and "HH:MM", local time) at or before `now`. */
export function lastSlot(now: number, day: number, time: string): number {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() - day + 7) % 7));
  if (d.getTime() > now) d.setDate(d.getDate() - 7);
  return d.getTime();
}

/** When the weekly run is next due, after `now`. */
export const nextSlot = (now: number, day: number, time: string): number => {
  const d = new Date(lastSlot(now, day, time));
  d.setDate(d.getDate() + 7);
  return d.getTime();
};

const readNews = (db: DB): News | null => {
  try {
    return JSON.parse(kvGet(db, NEWS) ?? 'null');
  } catch {
    return null;
  }
};

/** What to tell of a run against the one before: the Inbox item's words, or null when nothing changed. */
export function newsOf(before: CheckRun | null, now: CheckRun): News | null {
  const c = changesBetween(before, now);
  if (!c.fresh.length && !c.gone.length && !c.updated.length) return null;
  const lines = [
    ...c.fresh.map((d) => d.text),
    ...c.gone.map((d) => `${d.text.split(' did not work')[0].split(' is not there')[0].split(' works')[0]}: no longer different from what Hydor expects.`),
    ...c.updated.map((u) => `${CHECK_PROGRAMS.find((p) => p.id === u.program)?.name ?? u.program} updated from ${u.from} to ${u.to}.`),
  ];
  const title = c.fresh.length ? `Agent checks: ${c.fresh.length === 1 ? 'a new difference' : `${c.fresh.length} new differences`}` : c.updated.length ? 'Agent checks: programs updated, nothing differs' : 'Agent checks: differences gone';
  return { id: now.id, at: now.endedAt ?? Date.now(), title, detail: lines.join('\n') };
}

/** The look of the page: settings, the last run, the cost of a run now, a run under way. */
async function stateOf(d: Deps, programs?: CheckProgram[]): Promise<CheckState> {
  const settings = settingsOf(d.db);
  const runs = runsOf(d.db);
  const tiers = tiersOf(d.db) as unknown as Record<string, { quick?: { model?: string } }>;
  const ids = programs?.length ? programs : programIds(settings.skip);
  const found = engine.find().filter((f) => ids.includes(f.info.id));
  const estimate = estimateRun(d.db, { programs: found.map((f) => ({ id: f.info.id, installed: f.installed, model: f.info.tier ? tiers[f.info.tier]?.quick?.model : undefined })) });
  return {
    settings,
    last: runs[0] ?? null,
    history: runs.slice(1).map((r) => ({ id: r.id, startedAt: r.startedAt, trigger: r.trigger, differences: r.differences.length, passed: r.programs.reduce((n, p) => n + tally(p).passed, 0), tried: r.programs.reduce((n, p) => n + tally(p).passed + tally(p).failed + tally(p).unsupported, 0) })),
    estimate,
    running: running ? { id: running.id, trigger: running.trigger, startedAt: running.startedAt, program: running.program, check: running.check as never, done: running.done, total: running.total } : null,
    ...(settings.weekly ? { nextAt: nextSlot(Date.now(), settings.day, settings.time) } : {}),
  };
}

const tell = (d: Deps) => void stateOf(d).then((state) => d.broadcast({ t: 'feature', id: 'agentchecks', data: state })).catch(() => {});

/** Starts a run in the background; throws 409 when one is under way. */
export function startRun(d: Deps, trigger: CheckTrigger, programs?: CheckProgram[]): Running {
  if (running) throw new HttpError(409, 'A check is already running');
  const settings = settingsOf(d.db);
  const only = (programs?.length ? programs : programIds(settings.skip)).filter((id) => engine.find().some((f) => f.info.id === id && f.installed));
  if (!only.length) throw new HttpError(400, 'None of the agent programs is installed here');
  const ctrl = new AbortController();
  const me: Running = { id: crypto.randomUUID(), trigger, startedAt: Date.now(), done: 0, total: only.length * 2, ctrl };
  running = me;
  const before = lastRun(d.db);
  const onProgress = (p: Progress) => {
    me.done = p.done;
    me.total = p.total;
    me.program = p.program;
    me.check = p.check;
    tell(d);
  };
  void (async () => {
    try {
      const run = await engine.run({
        trigger,
        only,
        signal: ctrl.signal,
        onProgress,
        versionOf,
        tiers: tiersOf(d.db) as never,
        price: (model, t) => costOf(d.db, model, { tokensIn: t.in, tokensCached: t.cached, tokensOut: t.out }),
        app: config.version,
      });
      run.id = me.id;
      addRun(d.db, run);
      if (trigger === 'weekly' && !run.stopped) {
        const news = newsOf(before, run);
        if (news) kvSet(d.db, NEWS, JSON.stringify(news));
        else kvSet(d.db, NEWS, 'null');
      }
      d.broadcast({ t: 'toast', level: run.differences.length ? 'error' : 'info', text: run.stopped ? 'The agent checks were stopped' : run.differences.length ? `Agent checks: ${run.differences.length} ${run.differences.length === 1 ? 'difference' : 'differences'} from what Hydor expects` : 'Agent checks: everything works as Hydor expects' });
    } catch (e) {
      d.broadcast({ t: 'toast', level: 'error', text: `The agent checks failed: ${(e as Error).message}` });
    } finally {
      running = null;
      tell(d);
    }
  })();
  tell(d);
  return me;
}

/** The weekly run, when it is due: once for each due time, only after a program updated when the setting says so. */
async function weekly(d: Deps) {
  const s = settingsOf(d.db);
  if (!s.weekly || running) return;
  const now = Date.now();
  const slot = lastSlot(now, s.day, s.time);
  const handled = Number(kvGet(d.db, SLOT));
  if (!Number.isFinite(handled) || handled <= 0) return void kvSet(d.db, SLOT, String(slot));
  if (slot <= handled) return;
  kvSet(d.db, SLOT, String(slot));
  // A due time long past (the computer was off) is not made up for.
  if (now - slot > 24 * 3_600_000) return;
  if (s.onlyUpdated) {
    const last = lastRun(d.db);
    if (last) {
      const found = engine.find().filter((f) => f.installed && f.bin && !s.skip.includes(f.info.id));
      const now2 = await Promise.all(found.map(async (f) => [f.info.id, await versionOf(f.bin!).catch(() => null)] as const));
      const same = now2.every(([id, v]) => !v || last.programs.find((p) => p.id === id)?.version === v) && last.app === config.version;
      if (same && found.every((f) => last.programs.some((p) => p.id === f.info.id))) return;
    }
  }
  try {
    startRun(d, 'weekly');
  } catch {}
}

let timer: NodeJS.Timeout | null = null;

export const agentChecks: Feature = {
  id: 'agentchecks',

  routes(d) {
    const programsOf = (v: unknown): CheckProgram[] | undefined => {
      if (v === undefined || v === null) return undefined;
      const list = (Array.isArray(v) ? v : String(v).split(',')).map(String).filter(Boolean);
      const bad = list.find((p) => !isCheckProgram(p));
      if (bad) throw new HttpError(400, `${bad} is not an agent program the checks know`);
      return list as CheckProgram[];
    };
    /** The page's state: the settings of the weekly run, the last run and the ones before it, what a run now would cost, a run under way. */
    d.app.get('/api/agent-checks', async (req) => stateOf(d, programsOf((req.query as { programs?: string }).programs)));
    /** One run kept, whole. */
    d.app.get('/api/agent-checks/runs/:id', async (req) => {
      const run = runsOf(d.db).find((r) => r.id === (req.params as { id: string }).id);
      if (!run) throw new HttpError(404, 'No such run');
      return run;
    });
    /** Starts a run now. Body: { programs?: string[] }. */
    d.app.post('/api/agent-checks/run', async (req) => {
      startRun(d, 'manual', programsOf(((req.body ?? {}) as { programs?: unknown }).programs));
      return stateOf(d);
    });
    /** Stops the run under way: the programs end, nothing is left running. */
    d.app.post('/api/agent-checks/stop', async () => {
      running?.ctrl.abort();
      return stateOf(d);
    });
    /** Changes the weekly run: { weekly?, day?, time?, onlyUpdated?, skip? }. */
    d.app.put('/api/agent-checks/settings', async (req) => {
      const was = settingsOf(d.db);
      const now = setSettings(d.db, req.body);
      // Turning it on starts from the last due time: it does not run for one that is already past.
      if (now.weekly && (!was.weekly || was.day !== now.day || was.time !== now.time)) kvSet(d.db, SLOT, String(lastSlot(Date.now(), now.day, now.time)));
      return stateOf(d);
    });
    /** Puts the Inbox note about the last weekly run away. */
    d.app.post('/api/agent-checks/news/dismiss', async () => {
      kvSet(d.db, NEWS, 'null');
      return { ok: true };
    });
  },

  start(d) {
    // What a run killed in the middle left in the programs' histories, taken away a little after the app is up (a folder that is still
    // there belongs to a run under way, and is left).
    const sweep = setTimeout(() => {
      try {
        if (!running) sweepHistory();
      } catch {}
    }, 30_000);
    sweep.unref();
    timer = setInterval(() => void weekly(d).catch(() => {}), 60_000);
    timer.unref();
  },

  stop() {
    if (timer) clearInterval(timer);
    timer = null;
    running?.ctrl.abort();
  },

  inbox(d): InboxItem[] {
    const n = readNews(d.db);
    return n ? [{ id: `agentchecks:${n.id}`, kind: 'checks', title: n.title, detail: n.detail, at: n.at, path: '/settings?s=agents&find=Check%20agents' }] : [];
  },
};
