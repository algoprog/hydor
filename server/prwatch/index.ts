// Pull request watching: a session's agent ends its turn after opening a pull request, and the app wakes it when there is
// something for it: checks failed or passed, someone with a say in the repository wrote, or it conflicts with its base.
// The agent starts a watch with watch_pull_request, the person with the switch in the session's pull request dialog.
// It ends when the pull request is merged or closed, the session is archived, on Stop, after ten wakes in a row by
// comments alone (two agents answering each other), or when it could not be read eight times in a row.
import { isConfidential } from '../../shared/confidential.ts';
import type { PrWatch } from '../../shared/pr-watch.ts';
import type { PullRequestInfo } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { isolatedSession } from '../features/registry.ts';
import type { Deps, Feature, RunTool } from '../features/types.ts';
import { accountViews, prFromUrl, prOfBranch, prSnapshot, type PrSnapshot } from '../pullrequests.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import { advance, beginWatch, checkLines, MISSES_MAX, noticeText, QUIET_MAX, type Turn } from './events.ts';

/** How often a watched pull request is read. */
const EVERY_MS = 2 * 60_000;

/** What the app reads pull requests with; the tests put their own in its place. */
export const host = { snapshot: prSnapshot, fromUrl: prFromUrl, ofBranch: prOfBranch };

type Watching = Pick<Deps, 'db' | 'sessions' | 'broadcast'>;

export function watchOf(db: DB, key: string): PrWatch | null {
  const w = sessionExtra(db, key).prWatch;
  return w && typeof w.url === 'string' && typeof w.cursor === 'number' && Array.isArray(w.seen) ? w : null;
}

function keep(d: Watching, key: string, w: PrWatch | null) {
  setSessionExtra(d.db, key, { prWatch: w });
  d.sessions.queueSummary(key);
}

/** Why this session's agent cannot be woken by the app, or null. */
function refusal(d: Watching, key: string): string | null {
  const s = d.sessions.summary(key);
  if (!s) return 'Session not found';
  if (isolatedSession(key)) return 'Pull requests are read with the accounts of the person who runs this app';
  if (isConfidential(s.extra)) return 'A confidential session reads nothing outside this computer';
  if (d.sessions.acpAccountAgentOf(key) === 'antigravity') return 'Antigravity CLI gets only the messages you send, its subagents’ replies and the end of its runs, so it cannot be woken for a pull request';
  return null;
}

/** Starts (or starts again) the watch of a session's pull request; `told`: its agent hears how it stands now, in the tool's answer. */
export async function startWatch(d: Watching, key: string, pr: PullRequestInfo, o: { told: boolean; then?: string }): Promise<PrSnapshot> {
  const no = refusal(d, key);
  if (no) throw new HttpError(400, no);
  // The agent hears how it stands from the tool. Turned on by the person, what came since the agent's last turn is news to it.
  const since = o.told ? 0 : (d.sessions.summary(key)?.endedAt ?? pr.updatedAt ?? 0);
  const s = await host.snapshot(d.db, pr, since);
  d.sessions.setPr(key, s.pr);
  if (s.pr.state === 'merged' || s.pr.state === 'closed') {
    keep(d, key, null);
    throw new HttpError(400, `That pull request is ${s.pr.state} already`);
  }
  keep(d, key, beginWatch(s, { ...o, since }));
  return s;
}

export const stopWatch = (d: Watching, key: string) => watchOf(d.db, key) && keep(d, key, null);

const nameOf = (pr: PullRequestInfo) => `PR #${pr.number} ${pr.title}`;

function turnOf(d: Watching, key: string): Turn | null {
  const s = d.sessions.summary(key);
  const from = s?.live?.turnStartedAt;
  if (d.sessions.settleBlocked(key)) return { from: from ?? 0 };
  return s?.endedAt ? { from: from && from <= s.endedAt ? from : 0, to: s.endedAt } : null;
}

/** One look at one watched pull request. */
export async function look(d: Watching, key: string): Promise<void> {
  const w = watchOf(d.db, key);
  const s = d.sessions.summary(key);
  if (!w || !s) return;
  // Put away, or another pull request linked (or none): nothing to watch any more.
  if (s.archived || s.pr?.url !== w.url) return keep(d, key, null);
  let snap: PrSnapshot;
  try {
    snap = await host.snapshot(d.db, s.pr, w.cursor);
  } catch (e) {
    const misses = (w.misses ?? 0) + 1;
    if (misses < MISSES_MAX) return keep(d, key, { ...w, misses });
    d.broadcast({ t: 'toast', level: 'error', text: `No longer watching ${nameOf(s.pr)}: ${(e as Error).message}` });
    return keep(d, key, null);
  }
  // Stopped, or started again, while it was read: that stands.
  const now = watchOf(d.db, key);
  if (!now || now.at !== w.at) return;
  if (JSON.stringify(snap.pr) !== JSON.stringify(s.pr)) d.sessions.setPr(key, snap.pr);
  const { watch, events, outside } = advance(w, snap, turnOf(d, key));
  const name = nameOf(snap.pr);
  const toast = (level: 'info' | 'error', text: string) => d.broadcast({ t: 'toast', level, text });
  for (const e of events) {
    if (e.kind === 'merged') toast('info', `Merged · ${name}`);
    else if (e.kind === 'failed') toast('error', `Checks failed · ${name}`);
    else if (e.kind === 'passed') toast('info', `Checks passed · ${name}`);
  }
  if (outside.length) toast('info', `${[...new Set(outside.map((c) => c.by))].join(', ')} wrote on ${name}. The agent is not told: they have no say in the repository.`);
  const over = events.some((e) => e.kind === 'merged' || e.kind === 'closed');
  const tired = (watch.quiet ?? 0) >= QUIET_MAX;
  // Kept before the message goes, so a restart in between never sends it twice.
  if (over || tired) keep(d, key, null);
  else if (JSON.stringify(watch) !== JSON.stringify(w)) keep(d, key, watch);
  if (tired) toast('info', `No longer watching ${name}: ${QUIET_MAX} wakes in a row were only for comments. Turn it on again in the session’s pull request.`);
  // Merged or closed is told to the person; the agent is woken for it only when it noted something to do then.
  const tell = over ? events.filter((e) => e.kind === 'merged' && watch.then) : events;
  if (tell.length) await d.sessions.deliverOrQueue(key, noticeText(snap, tell, watch));
}

/** The sessions that watch a pull request. */
export function watched(db: DB): string[] {
  const rows = db.prepare(`select key from app_sessions where json_extract(extra, '$.prWatch') is not null`).all() as { key: string }[];
  return rows.map((r) => r.key);
}

let looking = false;
async function round(d: Watching) {
  if (looking) return;
  looking = true;
  try {
    for (const key of watched(d.db)) await look(d, key).catch((e) => console.error(`[prwatch] ${key}: ${(e as Error).message}`));
  } finally {
    looking = false;
  }
}

/** How it stands, for the agent that started the watch. */
export function standing(s: PrSnapshot): string {
  const failed = s.checks.filter((c) => c.state === 'failure');
  const running = s.checks.filter((c) => c.state === 'pending');
  const checks = failed.length
    ? [`Checks that failed:`, ...checkLines(failed), ...(running.length ? [`Still running: ${running.map((c) => c.name).join(', ')}.`] : [])].join('\n')
    : running.length
      ? `Checks still running: ${running.map((c) => c.name).join(', ')}.`
      : s.checks.length
        ? 'All its checks passed.'
        : 'It has no checks yet.';
  const said = s.comments.length ? `\nComments and reviews on it already: ${s.comments.length}. Read them there if you have not.` : '';
  return `${checks}${said}${s.conflict ? `\nIt conflicts with ${s.base}: resolve that on its branch.` : ''}`;
}

const TOOL: RunTool = {
  name: 'watch_pull_request',
  description:
    'Watch a pull request on GitHub or Gitea for this session: you are woken with a message when its checks fail or all pass, when someone with a say in the repository comments or reviews, and when it conflicts with its base. It also links the pull request to the session. Call it once you have opened one for the user, or when they ask you to see one through, then end your turn: never sleep or poll for checks or comments. The watch ends by itself when it is merged or closed, or when the session is archived; stop: true ends it now.',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'The pull request’s address, like https://github.com/owner/repo/pull/12. Left out: the one linked to this session, else the one open for its branch.' },
      after_merge: { type: 'string', description: 'Only when the user asked for something to be done once it is merged (deploy it, delete the branch): what, in a line. You are woken at the merge with it; without it, the merge ends the watch and the user is told.' },
      stop: { type: 'boolean', description: 'true: stop watching.' },
    },
  },
  async run(a, ctx) {
    const { deps: d, key } = ctx;
    if (a.stop === true) return watchOf(d.db, key) ? (stopWatch(d, key), 'No longer watching it.') : 'This session watches no pull request.';
    const s = d.sessions.summary(key);
    if (s?.extra?.parent) return { text: 'You are a subagent, so the session that started you watches it: give the pull request’s address in your reply.', isError: true };
    const url = typeof a.url === 'string' ? a.url.trim() : '';
    const then = typeof a.after_merge === 'string' ? a.after_merge.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
    try {
      const pr = url ? await host.fromUrl(d.db, url) : (s?.pr ?? (await host.ofBranch(d.db, ctx.cwd, d.sessions.worktreeOf(key))));
      if (!pr) return { text: 'There is no pull request open for this branch: open one first, or give its address as url.', isError: true };
      const snap = await startWatch(d, key, pr, { told: true, then });
      return `Watching ${pr.repo} #${pr.number} “${pr.title}”.\n${standing(snap)}\nFix what needs it now; otherwise end your turn: you are woken when there is news.`;
    } catch (e) {
      return { text: (e as Error).message, isError: true };
    }
  },
};

const GUIDE =
  'Pull requests: when you have opened one for the user, or they ask you to see one through (get its checks green, answer its review), call watch_pull_request with its address and end your turn. You are woken when checks fail or pass, someone comments or reviews, or it conflicts; do not sleep or poll for that, and merge only when asked to.';

export const prWatch: Feature = {
  id: 'prwatch',

  tools(ctx) {
    return isolatedSession(ctx.key) || !accountViews(ctx.deps.db).length || ctx.deps.sessions.acpAccountAgentOf(ctx.key) === 'antigravity' ? [] : [TOOL];
  },

  spawn(s, d) {
    // Only where it can work: an account for GitHub or Gitea is set up, and the app may wake this agent.
    if ((s.key && isolatedSession(s.key)) || isConfidential(s.extra) || s.extra?.parent || !accountViews(d.db).length || s.acpAgent === 'antigravity') return undefined;
    return { guides: [{ tools: [TOOL.name], text: GUIDE }] };
  },

  routes(d) {
    d.app.put('/api/sessions/:key/pr/watch', async (req) => {
      const key = decodeURIComponent((req.params as { key: string }).key);
      const on = (req.body as { on?: unknown } | null)?.on;
      if (typeof on !== 'boolean') throw new HttpError(400, 'on: true or false');
      if (!on) stopWatch(d, key);
      else {
        const pr = d.sessions.summary(key)?.pr;
        if (!pr) throw new HttpError(404, 'No pull request is linked to that session');
        // What already failed or conflicts is news to the agent: the first look tells it.
        await startWatch(d, key, pr, { told: false });
        void look(d, key).catch((e) => console.error(`[prwatch] ${key}: ${(e as Error).message}`));
      }
      return { watching: !!watchOf(d.db, key) };
    });
  },

  start(d) {
    setInterval(() => void round(d), EVERY_MS).unref();
    setTimeout(() => void round(d), 20_000).unref();
  },
};
