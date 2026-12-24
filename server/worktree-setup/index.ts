// Worktree setup commands: a worktree made for a session is a fresh checkout, without the dependencies, the .env file or
// a dev server. A project's commands (its settings, or .hydor/worktree.json in the repository) put those there: setup when
// the worktree is made, start for the dev server, cleanup when the session is archived or the worktree removed.
// A session's first message waits for the setup (SessionManager's gates, as for the memory question) unless the project
// says to start at once. The repository's own commands came with its code, so they run only once the person allowed
// exactly those. They run as the person who runs the app, so an account without admin rights neither sets nor starts any.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isGroup } from '../../shared/spaces.ts';
import type { SessionExtra } from '../../shared/features.ts';
import type { WorktreeInfo } from '../../shared/types.ts';
import { cleanWorktreeCommands, COMMAND_FIELDS, SETUP_HEAD, WORKTREE_FILE, worktreeCommandsProblem, type RepositoryCommands, type WorktreeCommands, type WorktreeSetupAsk, type WorktreeSetupView } from '../../shared/worktree-setup.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import { spaceById } from '../spaces/index.ts';
import { startedByPerson } from '../wiki/ask.ts';
import { repoInfo } from '../worktrees.ts';
import { allRuns, fileOf, forget, freePort, launch, readRun, settle, stepView, stop, tail, writeRun, type WorktreeRun } from './run.ts';

// ---- which commands ------------------------------------------------------------------------------------------------

const answerKey = (repo: string) => `worktree.repo:${path.resolve(repo)}`;

/** What is in the repository's file: its commands, and what is wrong with it when they cannot be read. */
function repositoryFile(checkout: string): { commands: WorktreeCommands | null; problem?: string } {
  let text: string;
  try {
    const f = path.join(checkout, WORKTREE_FILE);
    if (fs.statSync(f).size > 64_000) return { commands: null, problem: 'It is too large' };
    text = fs.readFileSync(f, 'utf8');
  } catch {
    return { commands: null };
  }
  try {
    const v = JSON.parse(text);
    const problem = worktreeCommandsProblem(v);
    return problem ? { commands: null, problem } : { commands: cleanWorktreeCommands(v) };
  } catch (e) {
    return { commands: null, problem: `It is not valid JSON (${(e as Error).message})` };
  }
}

/** The commands a repository keeps in a checkout of it, with the person's answer to exactly those. */
export function repositoryCommands(db: DB, checkout: string, repo: string): RepositoryCommands | null {
  const { commands } = repositoryFile(checkout);
  if (!commands || !COMMAND_FIELDS.some((k) => commands[k])) return null;
  const hash = crypto.createHash('sha256').update(JSON.stringify(COMMAND_FIELDS.map((k) => commands[k] ?? ''))).digest('hex').slice(0, 24);
  const [said, of] = (kvGet(db, answerKey(repo)) ?? '').split(':');
  return { commands, hash, allowed: of === hash ? said === 'yes' : null };
}

export const answerRepository = (db: DB, repo: string, hash: string, yes: boolean) => kvSet(db, answerKey(repo), `${yes ? 'yes' : 'no'}:${hash}`);

/** The project's own, each filled in from the repository's where the project leaves it empty and those are allowed. */
export function commandsFor(own: WorktreeCommands | undefined, theirs: RepositoryCommands | null): WorktreeCommands {
  const from = theirs?.allowed ? theirs.commands : {};
  const out: WorktreeCommands = {};
  for (const k of COMMAND_FIELDS) {
    const c = own?.[k] ?? from[k];
    if (c) out[k] = c;
  }
  // Who gives the setup says whether the agent waits for it.
  if ((own?.setup || own?.wait === false ? own : from).wait === false) out.wait = false;
  return out;
}

// ---- a worktree's life ---------------------------------------------------------------------------------------------

/** What SessionManager calls (sessions.worktreeSetup). */
export interface WorktreeSetup {
  /** A worktree was made for a session: its setup starts. `person`: someone is there to answer for the repository's commands. */
  begin(wt: WorktreeInfo, o: { space?: string; person: boolean; server: boolean }): Promise<void>;
  /** What its session's first message waits for, or null when it may go. */
  holds(wt: WorktreeInfo): WorktreeSetupAsk | null;
  /** The answer on the card: run (allow and run the repository's), skip (not these), retry, now (start the agent; the setup goes on), stop. */
  answer(wt: WorktreeInfo, decision: string): Promise<void>;
  /** The dev server, started or stopped by the person. */
  server(wt: WorktreeInfo, on: boolean): void;
  /** Its session was archived: the dev server stops and the clean-up runs. */
  archived(wt: WorktreeInfo): void;
  /** Its folder is about to go: the same, waited for. */
  removing(wt: WorktreeInfo): Promise<void>;
}

/**
 * Whether someone is there to answer a card about the repository's commands: a session begun on the start page, which
 * alone sends `askMemory`. Unlike the question about the project's memory, one with an agent picked counts (the start page
 * nearly always has one, General).
 */
export const someoneThere = (o: { askMemory?: boolean; extra?: SessionExtra }) => !!o.askMemory && startedByPerson({ ...o.extra, assistant: undefined });

/** Sessions answered "now": their message does not wait for the setup any more. */
const letGo = new Set<string>();

export function worktreeSetup(db: DB, ended: (wt: WorktreeInfo, ok: boolean) => void): WorktreeSetup & { tick(): void } {
  /** Worktrees with a step to look at; the timer runs only while there are any. */
  const open = new Map<string, WorktreeRun>();
  let timer: NodeJS.Timeout | undefined;
  const follow = (r: WorktreeRun) => {
    open.set(r.worktree.path, r);
    timer ??= setInterval(tick, 700).unref();
  };
  function tick() {
    for (const [p, r] of [...open]) {
      try {
        for (const step of ['cleanup', 'start'] as const) settle(r, step);
        if (settle(r, 'setup')) {
          const ok = r.steps.setup!.code === 0;
          if (ok) serve(r);
          if (!r.steps.setup!.stopped) ended(r.worktree, ok);
        }
      } catch (e) {
        console.error(`[worktree-setup] ${p}: ${(e as Error).message}`);
      }
      if (!Object.values(r.steps).some((s) => !s.endedAt)) open.delete(p);
    }
    if (!open.size && timer) timer = void clearInterval(timer) as undefined;
  }
  const serve = (r: WorktreeRun) => {
    if (!r.commands.start || (r.steps.start && !r.steps.start.endedAt)) return;
    launch(r, 'start', r.commands.start);
    follow(r);
  };
  const setUp = (r: WorktreeRun) => {
    delete r.steps.cleanup;
    letGo.delete(r.worktree.path);
    if (r.commands.setup) {
      launch(r, 'setup', r.commands.setup);
      follow(r);
    } else {
      writeRun(r);
      serve(r);
    }
  };
  const runOf = (wt: WorktreeInfo) => open.get(wt.path) ?? readRun(wt.path);
  const put = (wt: WorktreeInfo) => {
    const r = runOf(wt);
    if (!r) return null;
    for (const s of ['setup', 'start'] as const) stop(r, s);
    // Once: archived first, then its folder removed.
    if (r.commands.cleanup && !r.ask && !r.steps.cleanup && fs.existsSync(wt.path)) {
      launch(r, 'cleanup', r.commands.cleanup);
      follow(r);
    }
    return r;
  };

  // What ran when the app stopped is followed again.
  for (const r of allRuns()) if (Object.values(r.steps).some((s) => !s.endedAt)) follow(r);

  return {
    tick,
    async begin(wt, o) {
      const space = o.space ? spaceById(db, o.space) : null;
      const theirs = repositoryCommands(db, wt.path, wt.repo);
      const commands = commandsFor(space?.worktree, theirs);
      if (!o.server) delete commands.start;
      const ask = !!theirs && theirs.allowed === null && o.person && COMMAND_FIELDS.some((k) => theirs.commands[k] && !space?.worktree?.[k]);
      if (!ask && !COMMAND_FIELDS.some((k) => commands[k])) return;
      const r: WorktreeRun = { worktree: wt, commands, port: await freePort(), steps: {}, ...(ask ? { ask: theirs, own: space?.worktree } : {}) };
      if (ask) writeRun(r);
      else setUp(r);
    },
    holds(wt) {
      const r = runOf(wt);
      if (!r) return null;
      if (r.ask) return { state: 'ask', commands: r.ask.commands };
      const s = r.steps.setup;
      if (!s || r.commands.wait === false || letGo.has(wt.path)) return null;
      tick();
      if (s.endedAt && (s.stopped || s.code === 0)) return null;
      return { state: s.endedAt ? 'failed' : 'running', commands: r.commands, at: s.at, ...(s.code !== undefined ? { code: s.code } : {}), output: tail(wt.path, 'setup', 1500) };
    },
    async answer(wt, decision) {
      const r = runOf(wt);
      if (!r) return;
      if (r.ask) {
        if (decision !== 'run' && decision !== 'skip') throw new HttpError(400, 'That choice is not on the card');
        answerRepository(db, wt.repo, r.ask.hash, decision === 'run');
        r.commands = commandsFor(r.own, { ...r.ask, allowed: decision === 'run' });
        delete r.ask;
        delete r.own;
        setUp(r);
      } else if (decision === 'retry') setUp(r);
      else if (decision === 'stop') stop(r, 'setup');
      else if (decision === 'now') letGo.add(wt.path);
      else throw new HttpError(400, 'That choice is not on the card');
    },
    server(wt, on) {
      const r = runOf(wt);
      if (!r?.commands.start) throw new HttpError(404, 'This worktree has no dev server');
      if (on) {
        delete r.steps.cleanup;
        serve(r);
      }
      else stop(r, 'start');
    },
    archived: (wt) => void put(wt),
    async removing(wt) {
      const r = put(wt);
      if (!r) return;
      const s = r.steps.cleanup;
      while (s && !s.endedAt) {
        settle(r, 'cleanup');
        if (!s.endedAt) await new Promise((done) => setTimeout(done, 150));
      }
      open.delete(wt.path);
      forget(wt.path);
    },
  };
}

// ---- what the agent and the pages see -------------------------------------------------------------------------------

export function viewOf(wt: WorktreeInfo): WorktreeSetupView | null {
  const r = readRun(wt.path);
  if (!r) return null;
  return { commands: r.commands, port: r.port, setup: stepView(r, 'setup'), start: stepView(r, 'start'), cleanup: stepView(r, 'cleanup') };
}

const inline = (c: string) => `\`${c.split('\n').join(' && ')}\``;

/** What an agent in a worktree is told of its commands. The same each time it starts, so its prompt stays as it was cached. */
export function agentNote(r: WorktreeRun): string | null {
  const c = r.ask ? commandsFor(r.own, { ...r.ask, allowed: true }) : r.commands;
  const file = (step: 'setup' | 'start', what: 'log' | 'exit') => fileOf(r.worktree.path, step, what);
  const lines: string[] = [];
  if (c.setup)
    lines.push(
      `Setup: ${inline(c.setup)}. ${r.ask ? 'It runs once the user allows it.' : c.wait === false ? `It runs beside you as you start: wait for ${file('setup', 'exit')} before you build or test anything.` : 'It ran before your first message.'} Its output is in ${file('setup', 'log')} and its exit code in ${file('setup', 'exit')}: when that is not 0, say what failed and set up what you need yourself.`,
    );
  if (c.start) lines.push(`Dev server: ${inline(c.start)}, started in the background after the setup with HYDOR_PORT=${r.port} (http://localhost:${r.port} when it uses that port). Its output is in ${file('start', 'log')}. Use it rather than starting another; the app stops it when the session is archived.`);
  return lines.length ? `This session works in a git worktree of its own (${r.worktree.path}), made from ${r.worktree.repo}. The project runs commands in it:\n- ${lines.join('\n- ')}` : null;
}

const same = (a: string, b: string) => path.resolve(a) === path.resolve(b);

export const worktreeSetupFeature: Feature = {
  id: 'worktree-setup',

  spawn(s) {
    // The run whose worktree holds the session's folder.
    const r = allRuns().find((x) => same(x.worktree.path, s.cwd) || path.resolve(s.cwd).startsWith(path.resolve(x.worktree.path) + path.sep));
    const note = r && agentNote(r);
    return note ? { instructions: [note] } : undefined;
  },

  routes(d: Deps) {
    const { db, sessions } = d;
    const setup = worktreeSetup(db, (wt, ok) => void sessions.setupEnded(wt, ok).catch((e) => console.error(`[worktree-setup] ${wt.path}: ${(e as Error).message}`)));
    sessions.worktreeSetup = setup;
    const wtOf = (req: { params: unknown }) => {
      const wt = sessions.worktreeOf(decodeURIComponent((req.params as { key: string }).key));
      if (!wt) throw new HttpError(404, 'This session has no worktree');
      return wt;
    };
    d.app.get('/api/sessions/:key/worktree/setup', async (req) => ({ setup: viewOf(wtOf(req)) }));
    d.app.post('/api/sessions/:key/worktree/setup', async (req) => {
      const wt = wtOf(req);
      const action = (req.body as { action?: unknown } | null)?.action;
      const r = readRun(wt.path);
      if (!r || r.ask) throw new HttpError(404, 'This worktree has no commands to run');
      if (!fs.existsSync(wt.path)) throw new HttpError(404, 'The worktree’s folder is gone');
      if (action === 'setup') await setup.answer(wt, 'retry');
      else if (action === 'start' || action === 'stop') setup.server(wt, action === 'start');
      else throw new HttpError(400, 'action: setup, start or stop');
      return { setup: viewOf(wt) };
    });
    const project = (req: { params: unknown }) => {
      const s = spaceById(db, (req.params as { id: string }).id);
      if (!s || isGroup(s)) throw new HttpError(404, 'No such project');
      return s;
    };
    // A project's folder may be inside the repository: its file is at the repository's root.
    const repository = async (folder: string) => {
      const info = await repoInfo(folder).catch(() => null);
      return { git: !!info, repo: info?.repo, theirs: info ? repositoryCommands(db, info.repo, info.repo) : null, problem: info ? repositoryFile(info.repo).problem : undefined };
    };
    d.app.get('/api/projects/:id/worktree', async (req) => {
      const s = project(req);
      const { git, theirs, problem } = await repository(s.folder);
      return { git, own: s.worktree ?? null, repository: theirs, ...(problem ? { problem } : {}) };
    });
    d.app.put('/api/projects/:id/worktree/repository', async (req) => {
      const { repo, theirs } = await repository(project(req).folder);
      const b = (req.body ?? {}) as { hash?: unknown; allow?: unknown };
      if (!repo || !theirs) throw new HttpError(404, `The repository has no ${WORKTREE_FILE}`);
      if (typeof b.allow !== 'boolean') throw new HttpError(400, 'allow: true or false');
      if (b.hash !== theirs.hash) throw new HttpError(409, 'The commands changed meanwhile: look at them again');
      answerRepository(db, repo, theirs.hash, b.allow);
      return { repository: { ...theirs, allowed: b.allow } };
    });
  },
};

/** The message for an agent that started beside a setup that then failed. */
export function failedNotice(wt: WorktreeInfo): string {
  const r = readRun(wt.path);
  const s = r?.steps.setup;
  return `${SETUP_HEAD}\nThe setup of this worktree (${inline(s?.command ?? '')}) failed with exit code ${s?.code ?? 1}. The end of what it printed:\n\n${tail(wt.path, 'setup', 3000) || '(nothing)'}\n\n(This notice is from the app, not typed by the user. Fix what it needs, or set up what you need yourself, and tell the user if the project’s commands are wrong.)`;
}
