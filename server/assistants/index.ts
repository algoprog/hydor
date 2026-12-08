// Assistants: presets (Researcher, Writer, Tutor…) that shape a session: who the agent is for it, how it
// works, what it may use, and the agent, model and mode it suggests. The start page picks one
// (extra.assistant); every agent then gets its instructions and the user's tone ("how the agents talk to
// you"), and its tool limits are enforced where the agent's program can. A session's message box switches
// it: the agent hears of the switch with the next message, and an idle Claude Code or Codex agent starts
// afresh first, with the new one's instructions and limits (its conversation carries on). It also makes
// task folders for sessions started without one. Settings → Assistants lists and edits them.
//
// For other capabilities (apps, automations): listAssistants(), assistantById(id) and assistantStart(id).
import crypto from 'node:crypto';
import { agentFileName, type AgentVersion } from '../../shared/agent-files.ts';
import { agentMode, ASSISTANT_ICONS, assistantExtra, TOOL_KINDS, type AgentDraft, type AgentResults, type Assistant, type AssistantsState, type AssistantSwitch } from '../../shared/assistants.ts';
import { isTier } from '../../shared/tiers.ts';
import type { SessionExtra } from '../../shared/features.ts';
import type { Agent } from '../../shared/types.ts';
import { CONSOLE_ID } from '../agents/acp.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { connections } from '../connections/apps.ts';
import type { DB } from '../db.ts';
import { isInternal } from '../internal.ts';
import { resolvePath } from '../files.ts';
import { featureDeps, runTools } from '../features/registry.ts';
import type { Deps, Feature, SpawnInfo } from '../features/types.ts';
import { PAGE_SERVER, runOf } from '../mcp.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import { userTimezone } from '../userPrefs.ts';
import { helperJson } from '../helper.ts';
import { dropScopeRules } from '../rules/marker.ts';
import { validSchedule } from '../scheduler.ts';
import { allSpaces, updateSpace } from '../spaces/index.ts';
import { makeProjectAgent } from './projectAgent.ts';
import { handBackTool } from './output.ts';
import { agentTools } from './tools.ts';
import { madePlaces, resultsPage } from './results.ts';
import { ensureStanding, inboxCounts, inboxOf, inboxTurnEnded, sendToInbox, standingKey, sweepInboxes } from './inbox.ts';
import { activity, monthSpend } from './rules.ts';
import { seenModels, setTeam, setTiers, teamOf, tierDefaults, tiersOf } from './tiers.ts';
import { findAgentFiles, parseAgentFile, readAgentFile } from './importer.ts';
import { instructionsFor, spawnFor, switchNote, type Target } from './instructions.ts';
import { allAssistants, bringBack, cleanAssistant, cleanUpOn, DEFAULT_TASK_ROOT, findAssistant, removeAssistant, saveAssistant, setSettings, taskRoot, toneOf, type SaveHow } from './store.ts';
import { exportAgent, installAgent, previewInstall } from './agentFile.ts';
import { exampleTurnEnded, examplesByVersion, examplesState, sweepExampleFolders, tryExamples } from './examples.ts';
import { agentVersion, agentVersions } from './versions.ts';
import { dayIn, makeTaskFolder } from './taskFolder.ts';
import { browserOnlyKinds } from '../browser/handoff.ts';

// ---- for other capabilities -----------------------------------------------------------------------------

/** Every assistant, the built-ins first. */
export const listAssistants = (db: DB = featureDeps().db): Assistant[] => allAssistants(db);

/** One assistant by its id; null when there is none (deleted, or never was). */
export const assistantById = (id: string | null | undefined, db: DB = featureDeps().db): Assistant | null => findAssistant(db, id);

/**
 * What to start a session with an assistant with (SessionManager.create's options): the agent it
 * suggests unless `use` names one, its model when that agent is its own, its mode in that agent's own
 * names, and the session settings (extra) that pick it and turn its connections on. Null for no such assistant.
 */
export function assistantStart(
  id: string,
  use: { agent?: Agent; acpAgent?: string } = {},
  db: DB = featureDeps().db,
): { agent?: Agent; acpAgent?: string; model?: string; mode?: string; extra: SessionExtra } | null {
  const a = findAssistant(db, id);
  if (!a) return null;
  const agent = use.agent ?? a.agent;
  const acpAgent = use.agent ? use.acpAgent : a.acpAgent;
  const own = !!agent && agent === a.agent && (agent !== 'acp' || acpAgent === a.acpAgent);
  return { agent, acpAgent, model: own ? a.model : undefined, mode: agent ? agentMode(a.mode, agent, acpAgent) : undefined, extra: assistantExtra(a) };
}

// ---- switching a session's assistant ------------------------------------------------------------------------

const isCustom = (t: Target) => t.agent === 'acp' && t.acpAgent === CONSOLE_ID;
const agentOf = (key: string): Agent => (key.startsWith('codex:') ? 'codex' : key.startsWith('acp:') ? 'acp' : 'claude');

/** What an agent's instructions and limits from its assistant come to, in a few characters. */
const stamp = (a: Assistant | null, tone: string, t: Target) => crypto.createHash('sha1').update(instructionsFor(a, tone, t)).digest('base64url').slice(0, 16);

/** What each Claude Code or Codex process was started with, by its run id: a later switch or change starts it afresh. */
const given = new Map<string, string>();
function remember(runId: string, s: string) {
  given.delete(runId);
  given.set(runId, s);
  // A few hundred runs at most: the oldest go.
  if (given.size > 500) given.delete(given.keys().next().value!);
}

/** Sessions switched to another assistant, by key: the one their agent last heard of (null: none), until the next message tells it. */
const switched = new Map<string, string | null>();

/**
 * Switches a session to assistant `a`: its id in the session's settings, the connections it turns on in
 * place of the previous one's, and the model and mode it suggests, as the start page sets them (the model
 * only on its own agent). The agent hears of it with the next message.
 */
async function switchAssistant(d: Deps, key: string, a: Assistant): Promise<AssistantSwitch> {
  const s = d.sessions.summary(key);
  if (!s) throw new HttpError(404, 'No such session');
  const extra = sessionExtra(d.db, key);
  const was = typeof extra.assistant === 'string' ? extra.assistant : null;
  const choices: Record<string, boolean> = { ...(extra.connections && typeof extra.connections === 'object' ? (extra.connections as Record<string, boolean>) : {}) };
  for (const c of findAssistant(d.db, was)?.connections ?? []) if (choices[c] === true) delete choices[c];
  for (const c of a.connections ?? []) choices[c] = true;
  const next = setSessionExtra(d.db, key, { assistant: a.id, connections: Object.keys(choices).length ? choices : null });
  const heard = switched.has(key) ? switched.get(key)! : was;
  switched.delete(key);
  if (heard !== a.id) switched.set(key, heard);
  // Sessions switched and never messaged again: the oldest go.
  if (switched.size > 500) switched.delete(switched.keys().next().value!);
  const cfg: { model?: string; mode?: string } = {};
  const mode = agentMode(a.mode, s.agent, s.acpAgent);
  if (mode) cfg.mode = mode;
  if (a.agent && a.model && a.agent === s.agent && (a.agent !== 'acp' || a.acpAgent === s.acpAgent)) cfg.model = a.model;
  if (cfg.mode || cfg.model) await d.sessions.configure(key, cfg);
  d.sessions.queueSummary(key);
  return { extra: next, ...cfg };
}

// ---- drafting an agent from a description -------------------------------------------------------------

const DRAFT_SYSTEM = [
  'You turn what the user says an agent should do into its settings. Answer with one JSON object and nothing else:',
  '{"name": 1 to 4 words, "icon": one of ICONS, "description": one line of at most 120 characters on what it does,',
  '"instructions": what the agent reads at the start of each session: second person, 3 to 10 short lines on what to do, how, and what to hand back,',
  '"tools": the kinds it needs, from read (read files), edit (create and change files), run (run commands), web (search and read the web), mcp (other tools),',
  '"tier": "quick" for small, very clear jobs whose result can be checked, "standard" for clear tasks of medium size, "best" for work that needs planning and judgement, "max" only for the hardest problems,',
  '"schedule": null, or when it should run by itself: {"kind":"daily","time":"HH:MM","days":[0-6, Sunday is 0; leave out for every day]} or {"kind":"every","minutes":n},',
  '"task": with a schedule, the message each run starts with (one sentence, an instruction); else null,',
  '"budgetUsd": a monthly budget in dollars only when the user names one; else null}.',
  'Write in the language the user wrote in. Give it only the tools the job needs.',
].join(' ');

/** An agent's settings from a description, by the helper model: checked as a saved agent would be, not saved. */
async function draftAgent(db: DB, text: string): Promise<AgentDraft> {
  const want = text.trim();
  if (!want) throw new HttpError(400, 'Say what the agent should do');
  if (want.length > 4000) throw new HttpError(400, 'That is long for a description: say it in a few sentences');
  const raw = await helperJson<Record<string, unknown>>(
    db,
    { system: DRAFT_SYSTEM.replace('ICONS', ASSISTANT_ICONS.join(', ')), prompt: `What the agent should do, in the user's words:\n\n${want}`, timeoutMs: 60_000 },
    'an agent',
  );
  const tools = Array.isArray(raw.tools) ? raw.tools.filter((t) => TOOL_KINDS.some((k) => k.id === t)) : undefined;
  const agent = cleanAssistant({
    name: String(raw.name ?? '').trim() || 'New agent',
    icon: raw.icon,
    description: raw.description,
    instructions: raw.instructions,
    tools: tools?.length ? tools : undefined,
    tier: isTier(raw.tier) ? raw.tier : undefined,
    budgetUsd: typeof raw.budgetUsd === 'number' ? raw.budgetUsd : undefined,
  });
  let schedule: AgentDraft['schedule'];
  try {
    if (raw.schedule && typeof raw.schedule === 'object') schedule = validSchedule(raw.schedule);
  } catch {
    schedule = undefined;
  }
  const task = schedule
    ? String(raw.task ?? '')
        .trim()
        .slice(0, 2000) || `Do your work for ${agent.name}.`
    : undefined;
  return { agent, ...(schedule ? { schedule, task } : {}) };
}

// ---- routes --------------------------------------------------------------------------------------------

function routes(d: Deps) {
  const { app, db } = d;
  const state = (): AssistantsState => ({ assistants: allAssistants(db), tone: toneOf(db), taskRoot: taskRoot(db), defaultTaskRoot: DEFAULT_TASK_ROOT, cleanUp: cleanUpOn(db) });
  // Open pages (the start page's picker, Settings) load the list again.
  const changed = () => d.broadcast({ t: 'feature', id: 'assistants', data: { changed: true } });
  const body = (req: { body?: unknown }) => (req.body ?? {}) as Record<string, unknown>;
  const idOf = (req: { params: unknown }) => (req.params as { id: string }).id;

  app.get('/api/assistants', async () => state());
  // The Agents page: each agent's schedules, sessions at work or waiting, and what it spent this month.
  app.get('/api/assistants/activity', async () => {
    const act = activity(
      db,
      d.scheduler,
      [...d.sessions.lives.keys()].map((key) => ({ key, status: d.sessions.summary(key)?.live?.status })),
    );
    for (const [id, n] of Object.entries(inboxCounts(db))) if (act[id]) act[id].inbox = n;
    return { activity: act };
  });
  // A standing agent's inbox: its messages, newest first, and its conversation; a message from you, in its turn.
  app.get('/api/assistants/:id/inbox', async (req) => ({ key: standingKey(db, idOf(req)), items: inboxOf(db, idOf(req)) }));
  app.post('/api/assistants/:id/inbox', async (req) => {
    const a = findAssistant(db, idOf(req));
    if (!a) throw new HttpError(404, 'No such agent');
    if (!a.standing) throw new HttpError(400, `${a.name} does not keep a conversation of its own: start a session as it instead`);
    try {
      return { item: sendToInbox(d, a, { text: String(body(req).text ?? ''), from: { kind: 'user', name: 'You' } }) };
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
  });
  // Its conversation, made now when it has none yet.
  app.post('/api/assistants/:id/standing', async (req) => {
    const a = findAssistant(db, idOf(req));
    if (!a?.standing) throw new HttpError(400, 'That agent does not keep a conversation of its own');
    return { key: await ensureStanding(d, a) };
  });
  // Its history: the results it handed back (hand_back), newest first, a page at a time (before: the last one's id), and
  // the pages its first run made for them.
  app.get('/api/assistants/:id/results', async (req): Promise<AgentResults> => {
    const q = req.query as { before?: string; limit?: string };
    if (!findAssistant(db, idOf(req))) throw new HttpError(404, 'There is no such agent');
    return { ...resultsPage(db, idOf(req), { before: Number(q.before) || undefined, limit: Number(q.limit) || undefined }), made: madePlaces(db, idOf(req)) };
  });
  // New agent → Draft it: settings from a description, to change and save.
  app.post('/api/assistants/draft', async (req) => draftAgent(db, String(body(req).text ?? '')));
  // An agent for a project that has none of its own: drafted to fit it, or its kind's template, or the default one.
  app.post('/api/projects/:id/agent', async (req) => {
    const r = await makeProjectAgent(db, idOf(req));
    changed();
    d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
    return { assistant: r.agent, how: r.how, kind: r.kind, ...state() };
  });
  // Settings → Models → Tiers: what each tier means for each program, and how sessions use them (the team).
  const tiersState = () => ({ tiers: tiersOf(db), defaults: tierDefaults(db), team: teamOf(db) });
  app.get('/api/models/tiers', async () => {
    // The tiers nobody changed follow the models each program offers: asked for once, before they are first shown.
    const seen = seenModels(db);
    await Promise.all((['claude', 'codex'] as const).filter((p) => !seen[p]?.length).map((p) => Promise.race([d.sessions.catalog(p).catch(() => null), new Promise((r) => setTimeout(r, 8000))])));
    return tiersState();
  });
  app.put('/api/models/tiers', async (req) => {
    const b = body(req);
    if (b.tiers !== undefined) setTiers(db, b.tiers);
    if (b.team !== undefined) setTeam(db, b.team);
    changed();
    return tiersState();
  });
  // Who saved it, for its versions: an agent through the app's API, the draft that made it, or you.
  const names = (kind: 'agent' | 'project', id: string) => (kind === 'agent' ? allAssistants(db).find((a) => a.id === id)?.name : allSpaces(db).find((s) => s.id === id)?.name) ?? id;
  const how = (req: { body?: unknown; headers: Record<string, unknown> }, drafted = false): SaveHow => {
    const b = body(req);
    const why = typeof b.why === 'string' ? b.why.slice(0, 600) : undefined;
    return { by: isInternal(req as never) ? 'agent' : drafted && b.drafted === true ? 'draft' : 'you', why, name: names };
  };
  app.post('/api/assistants', async (req) => {
    const a = saveAssistant(db, { ...body(req), id: undefined }, how(req, true));
    changed();
    return { assistant: a, ...state() };
  });
  app.put('/api/assistants/settings', async (req) => {
    setSettings(db, body(req));
    changed();
    return state();
  });
  app.put('/api/assistants/:id', async (req) => {
    const a = saveAssistant(db, { ...body(req), id: idOf(req) }, how(req));
    changed();
    return { assistant: a, ...state() };
  });

  // Its versions: each save that changed what it is, newest first, with how its examples went with each.
  const own = (req: { params: unknown }) => {
    const a = findAssistant(db, idOf(req));
    if (!a) throw new HttpError(404, 'There is no such agent');
    return a;
  };
  app.get('/api/assistants/:id/versions', async (req): Promise<{ versions: AgentVersion[] }> => {
    const a = own(req);
    const tried = examplesByVersion(db, a.id);
    return { versions: agentVersions(db, a.id).map((v) => (tried.get(v.n) ? { ...v, examples: tried.get(v.n) } : v)) };
  });
  app.get('/api/assistants/:id/versions/:n', async (req) => {
    const v = agentVersion(db, own(req).id, Number((req.params as { n: string }).n));
    if (!v) throw new HttpError(404, 'There is no such version: only the latest 50 are kept');
    return { version: v };
  });
  // Bring it back: an earlier version becomes the current one, as a new version (its examples stay as they are now).
  app.post('/api/assistants/:id/versions/:n/restore', async (req) => {
    const saved = bringBack(db, own(req).id, Number((req.params as { n: string }).n), { ...how(req), projects: new Set(allSpaces(db).map((s) => s.id)) });
    changed();
    return { assistant: saved, ...state() };
  });

  // Its examples: the latest try of each, what a try costs, and whether it changed since they were last tried.
  app.get('/api/assistants/:id/examples', async (req) => examplesState(d, own(req)));
  // Try the examples (or those named): each in a throwaway session as the agent. `agent`: the program picked on the start page.
  app.post('/api/assistants/:id/examples/try', async (req) => {
    const b = body(req);
    const only = Array.isArray(b.only) ? b.only.map(String) : typeof b.example === 'string' ? [b.example] : undefined;
    const use = b.agent === 'claude' || b.agent === 'codex' || b.agent === 'acp' ? { agent: b.agent as Agent, acpAgent: typeof b.acpAgent === 'string' ? b.acpAgent : undefined } : undefined;
    const runs = await tryExamples(d, own(req), { only, use });
    return { started: runs, ...examplesState(d, own(req)) };
  });

  // Download as a file: the agent as a .hydor-agent file, with nothing of yours in it.
  app.get('/api/assistants/:id/export', async (req, reply) => {
    const a = own(req);
    const all = connections(db);
    const file = exportAgent(db, d.scheduler, a, { connName: (id) => all.find((c) => c.id === id)?.entry?.name ?? id, version: config.version });
    const name = agentFileName(a);
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`)
      .send(JSON.stringify(file, null, 2));
  });
  // Install from a file: what it brings and needs, before anything is saved; then the agent saved.
  app.post('/api/assistants/install/check', { bodyLimit: 1024 * 1024 }, async (req) => previewInstall(db, body(req).file));
  app.post('/api/assistants/install', { bodyLimit: 1024 * 1024 }, async (req) => {
    const b = body(req);
    const use = b.agent === 'claude' || b.agent === 'codex' || b.agent === 'acp' ? { agent: b.agent as Agent, acpAgent: typeof b.acpAgent === 'string' ? b.acpAgent : undefined } : undefined;
    const r = installAgent(d, b.file, { replace: b.replace === true, schedules: b.schedules === true, use });
    changed();
    return { assistant: r.assistant, schedules: r.schedules, ...state() };
  });
  app.delete('/api/assistants/:id', async (req) => {
    const id = idOf(req);
    removeAssistant(db, id);
    // Its rules go with it: they can reach no session now.
    dropScopeRules(db, 'agent', id);
    changed();
    // Projects that started their sessions as it no longer name it: they start as the default again.
    const freed = allSpaces(db).filter((s) => s.assistant === id);
    for (const s of freed) updateSpace(db, s.id, { assistant: '' });
    if (freed.length) d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
    // Its schedules go with it: one left behind would run without the instructions it was written for.
    const gone = d.scheduler.list({ boards: false }).filter((t) => t.extra?.assistant === id);
    for (const t of gone) d.scheduler.remove(t.id);
    return { ...state(), schedules: gone.length };
  });

  // Claude Code's agent files (.claude/agents/*.md): the user's, and a folder's own.
  app.get('/api/assistants/import', async (req) => {
    const cwd = String((req.query as Record<string, string>).cwd ?? '');
    const done = new Map(allAssistants(db).flatMap((a) => (a.source ? [[a.source, a.id] as const] : [])));
    return { files: findAgentFiles(cwd ? resolvePath(cwd) : undefined).map((f) => ({ ...f, imported: done.get(f.path) })) };
  });
  app.post('/api/assistants/import', async (req) => {
    const b = body(req);
    const file = typeof b.path === 'string' && b.path ? resolvePath(b.path) : '';
    const src = file ? readAgentFile(file) : String(b.text ?? '');
    if (!src.trim()) throw new HttpError(400, 'Pick an agent file, or paste one');
    if (src.length > 256 * 1024) throw new HttpError(400, 'That is too long for an agent file');
    // A pasted or uploaded file is named by its file name when its frontmatter has none.
    const parsed = parseAgentFile(src, file || String(b.name ?? '').slice(0, 200));
    // Imported again: the same assistant, brought up to date (its icon kept).
    const prev = file ? allAssistants(db).find((a) => !a.builtin && a.source === file) : undefined;
    const a = saveAssistant(db, prev ? { ...parsed, id: prev.id, icon: prev.icon } : parsed, { by: 'import' });
    changed();
    return { assistant: a, ...state() };
  });

  // Another assistant for a session, from its message box.
  app.put('/api/assistants/session/:key', async (req) => {
    const a = findAssistant(db, body(req).id);
    if (!a) throw new HttpError(404, 'No such assistant');
    return switchAssistant(d, (req.params as { key: string }).key, a);
  });

  // A new folder for a session started without one.
  app.post('/api/assistants/task-folder', async (req) => ({ path: makeTaskFolder(taskRoot(db), String(body(req).prompt ?? ''), dayIn(userTimezone(db))) }));

  // Custom asks which tools its session's assistant allows before each turn; its run's token is the permission.
  app.get('/agent/run/:token/assistant', async (req, reply) => {
    const runId = runOf((req.params as { token: string }).token);
    const live = runId ? d.sessions.liveByRun(runId) : null;
    if (!live) return reply.code(403).send({ error: 'Not a running agent' });
    // A browser-only session (Do this here) gets the browser and nothing else, whatever assistant it started as.
    return { tools: browserOnlyKinds(db, live.key) ?? findAssistant(db, sessionExtra(db, live.key).assistant)?.tools ?? null };
  });
}

/** The app's own tools as Claude Code names them ("mcp__hydor__web_search"), to switch off those an assistant leaves out. */
const appTools = (s: SpawnInfo, d: Deps) =>
  runTools({ runId: s.runId, key: s.key ?? '', agent: s.agent, acpAgent: s.acpAgent, cwd: s.cwd, deps: d }).map((t) => `mcp__${PAGE_SERVER}__${t.name}`);

export const assistants: Feature = {
  id: 'assistants',
  routes,
  tools(ctx) {
    const t = handBackTool(ctx);
    return [...(t ? [t] : []), ...agentTools(ctx)];
  },
  spawn(s, d) {
    // Custom reads them before each turn (context below) and leaves the tools out itself.
    if (isCustom(s)) return;
    const a = findAssistant(d.db, s.extra.assistant);
    const tone = toneOf(d.db);
    remember(s.runId, stamp(a, tone, s));
    if (!a && !tone.trim()) return;
    return spawnFor(a, tone, s, a?.tools ? appTools(s, d) : []);
  },
  async beforeSend(key, d) {
    // Claude Code and Codex read their instructions once, when they start: another assistant (or a changed one) starts them afresh.
    if (!key.startsWith('claude:') && !key.startsWith('codex:')) return;
    const run = d.sessions.runOf(key);
    const was = run ? given.get(run) : undefined;
    const lv = run ? d.sessions.liveByRun(run) : null;
    if (!run || !lv || was === undefined) return;
    const st = d.sessions.adapterByRun(run)?.state;
    // Not mid-turn, nor with a goal or work in the background, which a new process would lose.
    if (!st || st.status !== 'idle' || st.goal || st.backgroundTasks?.length) return;
    if (stamp(findAssistant(d.db, sessionExtra(d.db, key).assistant), toneOf(d.db), lv) === was) return;
    await d.sessions.recycle(key);
  },
  beforeMessage(key, d) {
    if (!switched.has(key)) return null;
    const from = findAssistant(d.db, switched.get(key));
    switched.delete(key);
    const a = findAssistant(d.db, sessionExtra(d.db, key).assistant);
    if (!a || a.id === from?.id) return null;
    const run = d.sessions.runOf(key);
    const lv = run ? d.sessions.liveByRun(run) : null;
    const t: Target = lv ? { agent: lv.agent, acpAgent: lv.acpAgent } : { agent: agentOf(key) };
    // Other ACP agents had their instructions with their first message only: the block goes again.
    const has = isCustom(t) || (t.agent !== 'acp' && !!run && given.get(run) === stamp(a, toneOf(d.db), t));
    return switchNote(from, a, t, has);
  },
  context(s, d) {
    return instructionsFor(findAssistant(d.db, s.extra.assistant), toneOf(d.db), { agent: 'acp', acpAgent: CONSOLE_ID });
  },
  turnEnd(t, d) {
    // A try of an example: its checks are read in the background (the helper model takes a while).
    void exampleTurnEnded(d, t).catch(() => {});
    return inboxTurnEnded(d, t);
  },
  start(d) {
    // A standing agent's scheduled runs post into its own conversation.
    d.scheduler.useStanding(async (id) => {
      const a = findAssistant(d.db, id);
      if (!a?.standing) return null;
      // Its conversation lives on from month to month: the budget is checked as each run goes in, as for its inbox.
      if (a.budgetUsd && monthSpend(d.db, a.id).usd >= a.budgetUsd) throw new Error(`${a.name} has spent its $${a.budgetUsd} budget for this month`);
      return ensureStanding(d, a);
    });
    // Example tries' folders left behind (a try that ended, or any older than a day).
    try {
      sweepExampleFolders(d.db);
    } catch {}
    setTimeout(() => void sweepInboxes(d).catch(() => {}), 30_000).unref();
    setInterval(() => void sweepInboxes(d).catch(() => {}), 60_000).unref();
  },
};
