// message_session: one session's agent writes to another session of the person's, whatever program either runs on
// (Claude Code, Codex, Custom, Antigravity CLI and other ACP agents). Claude Code's own peer messaging reaches only
// Claude Code sessions, and app_api leaves a session's queue to its own page, so before this an agent that had changed
// what another session relied on (a refactor under a Codex session's running jobs) could only ask the person to pass it on.
//
// The message goes as the app's own guidelines say messages to another session go: on a card each time (Full access
// asks nothing), into the session's queue while it works, marked as from the sending session (shared/peer-message.ts),
// so the receiving agent knows it is not the person, and the page shows it as "From <session>".
import { peerMessageText } from '../../shared/peer-message.ts';
import type { SessionSummary } from '../../shared/types.ts';
import { confirmChange } from '../guide/api.ts';
import { projectOfSession, targetsFor } from '../memory/across.ts';
import { getSessionOwner } from '../users/store.ts';
import type { RunCtx, RunTool } from '../features/types.ts';
import { childKeys, parentOf } from './family.ts';

/** At most this many messages a session sends others in an hour: two agents that keep answering each other stop there. */
export const PEER_HOURLY = 20;
const sent = new Map<string, number[]>();

/** The key in what an agent was given: a key, or a link to the session's page (…/s/claude%3A…). */
export function keyFrom(v: unknown): string {
  const s = String(v ?? '').trim();
  const m = /\/s\/([^/?#\s]+)/.exec(s);
  if (!m) return s;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

const ago = (ts?: number) => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60_000);
  return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

const programOf = (s: SessionSummary) => s.acpName ?? (s.agent === 'claude' ? 'Claude Code' : s.agent === 'codex' ? 'Codex' : s.agent);
const statusOf = (s: SessionSummary) => s.live?.status ?? s.external?.status ?? 'idle';

/** Why this session may not write to `s`; null when it may. */
function refusal(ctx: RunCtx, s: SessionSummary): string | null {
  const db = ctx.deps.db;
  if (s.key === ctx.key) return 'That is this session: just answer here.';
  if (getSessionOwner(db, s.key) !== getSessionOwner(db, ctx.key)) return 'That session is not one of this person’s.';
  if (s.archived) return 'That session is archived. Ask the user whether to bring it back first.';
  if (s.subagentOf) return `That is a subagent its program runs inside the session ${s.subagentOf}: write to that session instead.`;
  const lead = parentOf(db, s.key);
  if (lead === ctx.key) return 'That is one of your Hydor subagents: use message_child.';
  if (lead) return `That is a Hydor subagent of the session ${lead}: write to that session, which leads it.`;
  if (s.external) return 'That session is open in another program (VS Code or a terminal), not run by the app: the user writes to it there.';
  // A project that keeps itself to itself takes no messages from other projects' sessions (as they cannot read it); its
  // own sessions may still write out, as they may still look into other projects.
  const { list } = targetsFor(db, ctx.key, ctx.cwd);
  const theirs = projectOfSession(db, list, s.key, s.cwd);
  if (theirs?.shut && projectOfSession(db, list, ctx.key, ctx.cwd)?.id !== theirs.id)
    return `“${theirs.name}” keeps itself to itself: its sessions take no messages from other projects’ sessions.`;
  return null;
}

/** The person's sessions this one may write to, the latest first. */
function others(ctx: RunCtx): string {
  const list = ctx.deps.sessions
    .list({ limit: 80 })
    .sessions.filter((s) => !refusal(ctx, s))
    .slice(0, 25);
  if (!list.length) return 'There are no other sessions you can write to.';
  return [
    'Sessions you can write to, the latest first (message_session with a key and text writes to one; sessions_at_work ranks those at work by how much they bear on yours; search_sessions finds older ones):',
    ...list.map((s) => `- ${s.key} · "${s.title}" · ${programOf(s)} · ${statusOf(s)} · last active ${ago(s.updatedAt)}${s.cwd ? ` · ${s.cwd}` : ''}`),
  ].join('\n');
}

export const MESSAGE_SESSION: RunTool = {
  name: 'message_session',
  description:
    'Write to another of the user’s sessions, whatever agent it runs (Claude Code, Codex, Custom, another ACP agent): to tell it something it needs (a change under its work, a finding it relies on) or to ask it something. key: its key, or the link to its page; leave key and text out to list the sessions you can write to. The user allows each message on a card (Full access asks nothing). A session at work gets it when its turn ends. It shows there as from this session, not from the user, and its agent may answer with message_session too: an answer comes to you as a message. Not for your Hydor subagents (message_child).',
  inputSchema: {
    type: 'object',
    properties: {
      key: { type: 'string', description: 'The session’s key (claude:…, codex:…, acp:…) or the link to its page.' },
      text: { type: 'string', description: 'The message: self-contained, as the other agent knows nothing of this conversation.' },
    },
  },
  async run(a, ctx) {
    const d = ctx.deps;
    const key = keyFrom(a.key);
    const text = String(a.text ?? '').trim();
    if (!key && !text) return others(ctx);
    if (!key) throw new Error('Give the session’s key or the link to its page (leave both key and text out to list the sessions you can write to).');
    if (!text) throw new Error('The text is empty.');
    const s = d.sessions.summary(key);
    if (!s) throw new Error('No session with that key. message_session with no key lists the sessions you can write to; search_sessions finds older ones.');
    const no = refusal(ctx, s);
    if (no) throw new Error(no);
    if (childKeys(d.db, ctx.key).includes(s.key)) throw new Error('That is one of your Hydor subagents: use message_child.');
    const now = Date.now();
    const recent = (sent.get(ctx.key) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= PEER_HOURLY) throw new Error(`This session has written to other sessions ${PEER_HOURLY} times in the last hour, the most it may. Tell the user what is left to say instead.`);
    const me = d.sessions.summary(ctx.key);
    const title = me?.title?.trim() || 'Untitled session';
    const declined = await confirmChange(ctx, {
      title: `Send a message to the session “${s.title}”?`,
      detail: `It goes to **${s.title}** (${programOf(s)}${statusOf(s) === 'working' ? ', at work now: it gets it when its turn ends' : ''}) as a message from this session, not from you, and its agent may answer.\n\n${text.length > 1500 ? `${text.slice(0, 1500)}…` : text}`,
      level: 'always',
      label: 'Send',
    });
    if (declined) return declined;
    recent.push(now);
    sent.set(ctx.key, recent);
    const busy = ['working', 'waiting', 'starting'].includes(statusOf(s));
    await d.sessions.deliverOrQueue(s.key, peerMessageText({ from: ctx.key, title, text }));
    const link = `${d.publicBase()}/s/${encodeURIComponent(s.key)}`;
    // The app starts no turn of its own on Antigravity CLI: the message waits in that session for the person to send.
    if (d.sessions.acpAccountAgentOf?.(s.key) === 'antigravity')
      return `Not sent to its agent: Hydor starts no turns of its own on Antigravity CLI, so the message shows in "${s.title}" for the user to pass on (${link}). Tell them it waits there.`;
    return `${busy ? 'Queued: it goes to' : 'Sent to'} "${s.title}" (${s.key}${busy ? ') when its current turn ends' : ')'}. An answer, if its agent writes one, comes to you as a message. The user can open it at ${link}.`;
  },
};
