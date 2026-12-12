// Addressing other sessions in a message with & (shared/mentions.ts): the person writes `&<short title>` in a session's message
// box. On send the message goes to this session's agent as usual, with a line saying who else got it, and a copy goes to each
// named session as the person's own message (shared/peer-message.ts peerCopyText: it shows there as "From you, in “<this
// session>”", its agent treats it as the person's request, an agent that keeps one conversation gets it in its Inbox). When
// the named session's turn that took the copy ends, its last reply comes back here as a message from that session, which
// this session's agent hears like any other. Each copy is recorded with the delivery marks of server/children/peer-log.ts
// (kind 'copy': it counts in no chain limit, since the person wrote it).
import { HttpError } from '../auth.ts';
import { MENTION_MAX, type CopySent } from '../../shared/mentions.ts';
import { newPeerId } from '../../shared/peer-marks.ts';
import { peerCopyText, peerMessageText } from '../../shared/peer-message.ts';
import type { SessionSummary } from '../../shared/types.ts';
import { isBusy } from '../aware/rank.ts';
import { placeOf } from '../aware/index.ts';
import { allAssistants, findAssistant } from '../assistants/store.ts';
import { ensureStanding, sendToInbox, standingKey } from '../assistants/inbox.ts';
import { confidentialKey } from '../confidential/index.ts';
import type { Deps, TurnInfo } from '../features/types.ts';
import { projectOfSession, targetsFor } from '../memory/across.ts';
import { turnAt } from '../opinion/turns.ts';
import { sessionExtra } from '../sessionExtra.ts';
import { peerLogOf, refusal } from './peers.ts';

/** What a session or an agent shows in the picker. */
export interface MentionOption {
  /** A session's key, or `agent:<id>` for one of the person's agents that keeps one conversation. */
  key: string;
  title: string;
  /** Claude Code, Codex, Custom… ; Agent for one of the person's agents. */
  program: string;
  /** working, waiting, starting, idle, or '' for an agent that has not started its conversation. */
  status: string;
  cwd?: string;
  /** In the same checkout as the session being written in, in another worktree of its repository, in its project, or elsewhere. */
  place: 'checkout' | 'repo' | 'project' | 'other';
  agent?: boolean;
}

const AGENT = 'agent:';
const programOf = (s: SessionSummary) => s.acpName ?? (s.agent === 'claude' ? 'Claude Code' : s.agent === 'codex' ? 'Codex' : s.agent);
const statusOf = (s: SessionSummary) => s.live?.status ?? s.external?.status ?? 'idle';
/** How many of the newest sessions are looked at (the picker searches by title among them). */
const NEWEST = 300;
const SHOWN = 12;

const WORDS = (q: string) => q.toLowerCase().split(/[\s-]+/).filter(Boolean);

/** The session's own folder, and whether it is confidential: what both sides of a copy are checked by. */
function meOf(d: Deps, key: string) {
  const s = d.sessions.summary(key);
  return { db: d.db, key, cwd: s?.cwd ?? '' };
}

/** Why the person may not address `s` from `from`'s box; null when they may. */
function noWrite(d: Deps, from: string, s: SessionSummary): string | null {
  const no = refusal(meOf(d, from), s, true);
  if (no) return no;
  if (confidentialKey(d.db, s.key) || confidentialKey(d.db, from)) return 'A confidential session keeps its words to itself: nothing goes to or from it.';
  return null;
}

/**
 * The sessions and agents the person may address from the box of session `from`, the best first: the same checkout and
 * those at work first (as sessions_at_work ranks them), then the project, then how lately they were active. `query`
 * narrows them by the words of their titles.
 */
export function mentionable(d: Deps, from: string, query = ''): MentionOption[] {
  const me = meOf(d, from);
  const { list: projects } = targetsFor(d.db, from, me.cwd);
  const mine = { cwd: me.cwd, project: projectOfSession(d.db, projects, from, me.cwd)?.id ?? null };
  const words = WORDS(query);
  const matches = (title: string) => {
    const t = title.toLowerCase();
    return words.every((w) => t.includes(w));
  };
  const out: (MentionOption & { rank: number })[] = [];
  const rank = (place: MentionOption['place'], status: string, at: number) => (place === 'checkout' ? 4 : place === 'repo' ? 2.5 : place === 'project' ? 1.5 : 0) + (isBusy(status) ? 3 : 0) + Math.min(1, Math.max(0, 1 - (Date.now() - at) / (7 * 86_400_000)));
  const standing = new Set<string>();
  for (const a of allAssistants(d.db)) if (a.standing) {
    const key = standingKey(d.db, a.id);
    if (key) standing.add(key);
  }
  for (const s of d.sessions.list({ limit: NEWEST }).sessions) {
    if (standing.has(s.key) || sessionExtra(d.db, s.key).standing || noWrite(d, from, s)) continue;
    const title = s.title?.trim() || 'Untitled session';
    if (words.length && !matches(title)) continue;
    const place = placeOf(mine, { cwd: s.cwd, project: projectOfSession(d.db, projects, s.key, s.cwd)?.id ?? null });
    out.push({ key: s.key, title, program: programOf(s), status: statusOf(s), cwd: s.cwd, place, rank: rank(place, statusOf(s), s.updatedAt ?? 0) });
  }
  for (const a of allAssistants(d.db)) {
    if (!a.standing || (words.length && !matches(a.name))) continue;
    const key = standingKey(d.db, a.id);
    const s = key ? d.sessions.summary(key) : undefined;
    const place = s?.cwd ? placeOf(mine, { cwd: s.cwd, project: projectOfSession(d.db, projects, s.key, s.cwd)?.id ?? null }) : 'other';
    const status = s ? statusOf(s) : '';
    out.push({ key: `${AGENT}${a.id}`, title: a.name, program: 'Agent', status, cwd: s?.cwd, place, agent: true, rank: rank(place, status, s?.updatedAt ?? 0) });
  }
  // A title that starts with what was typed comes before one that only has it inside.
  const first = words[0];
  const starts = (t: string) => (first && t.toLowerCase().startsWith(first) ? 1 : 0);
  return out
    .sort((a, b) => starts(b.title) - starts(a.title) || b.rank - a.rank || a.title.localeCompare(b.title))
    .slice(0, SHOWN)
    .map(({ rank: _r, ...o }) => o);
}

/** One session or agent the person addressed, resolved. */
interface Target {
  id: string;
  /** The session the copy goes to. */
  key: string;
  title: string;
  /** Set for an agent that keeps one conversation: the copy goes through its Inbox. */
  agentId?: string;
}

export interface CopyPlan {
  /** Who gets a copy, for the line that goes with the message to this session's agent. */
  sent: CopySent[];
  /** Sends the copies (after the message itself went). A copy that cannot go shows as stopped under the message. */
  go(): Promise<void>;
}

/** What the box named, checked: at most MENTION_MAX, each one the person may write to. Throws an HttpError that tells the person which one is wrong. */
export async function planCopies(d: Deps, from: string, named: unknown, text: string): Promise<CopyPlan | null> {
  if (named === undefined || named === null) return null;
  if (!Array.isArray(named)) throw new HttpError(400, 'mentions: a list of session keys');
  const keys = [...new Set(named.map((k) => String(k ?? '').trim()).filter(Boolean))];
  if (!keys.length) return null;
  if (keys.length > MENTION_MAX) throw new HttpError(400, 'One message can name at most 5 sessions with &.');
  const body = text.trim();
  if (!body) throw new HttpError(400, 'There is nothing to send the sessions you named: write a message with it.');
  const targets: Target[] = [];
  for (const k of keys) {
    if (k.startsWith(AGENT)) {
      const a = findAssistant(d.db, k.slice(AGENT.length));
      if (!a?.standing) throw new HttpError(400, `${a?.name ?? 'That agent'} does not keep a conversation of its own: start a session as it instead.`);
      if (confidentialKey(d.db, from)) throw new HttpError(400, 'A confidential session keeps its words to itself: nothing goes to or from it.');
      targets.push({ id: newPeerId(), key: await ensureStanding(d, a), title: a.name, agentId: a.id });
      continue;
    }
    const s = d.sessions.summary(k);
    if (!s) throw new HttpError(400, 'No session with that key: pick it again from the list after &.');
    const no = noWrite(d, from, s);
    if (no) throw new HttpError(400, `“${s.title}”: ${no}`);
    targets.push({ id: newPeerId(), key: s.key, title: s.title?.trim() || 'Untitled session' });
  }
  const title = d.sessions.summary(from)?.title?.trim() || 'Untitled session';
  return {
    sent: targets.map((t) => ({ id: t.id, key: t.key, title: t.title })),
    async go() {
      const log = peerLogOf(d);
      await Promise.all(
        targets.map(async (t) => {
          log.record({ id: t.id, from, to: t.key, text: body, kind: 'copy' });
          try {
            const copy = peerCopyText({ from, title, text: body, id: t.id });
            if (t.agentId) sendToInbox(d, findAssistant(d.db, t.agentId)!, { text: copy, from: { kind: 'user', name: 'You' } });
            // The person addressed it: an Antigravity CLI session, which the app never starts a turn of its own on, takes it as theirs.
            else await d.sessions.deliverOrQueue(t.key, copy, { person: d.sessions.acpAccountAgentOf?.(t.key) === 'antigravity' });
            log.afterSend(t.id);
          } catch (e) {
            log.fail(t.id, (e as Error).message || 'It could not be sent.');
          }
        }),
      );
    },
  };
}

/** The longest reply sent back whole. */
const MAX_REPLY = 12_000;

/**
 * A turn ended: the copies the person addressed to this session that it took are answered with its last reply, which goes back to
 * the session the person wrote them in as a message from this one (the same "From <session>" the agent there hears).
 */
export async function sendAnswersBack(d: Deps, t: Pick<TurnInfo, 'key' | 'status' | 'startedAt' | 'endedAt' | 'external'>): Promise<void> {
  if (t.external || t.status !== 'idle') return;
  const log = peerLogOf(d);
  const todo = log.relayable(t.key, t.endedAt);
  if (!todo.length) return;
  const tl = await d.sessions.timeline(t.key);
  let turn = turnAt(tl.parser.items, t.endedAt);
  // The transcript's last lines may land a moment late.
  for (let i = 0; i < 3 && (!turn || (!turn.status && !turn.reply)); i++) {
    await new Promise((r) => setTimeout(r, 1500));
    await tl.readMore().catch(() => {});
    turn = turnAt(tl.parser.items, t.endedAt);
  }
  const reply = turn?.reply?.trim() ?? '';
  const title = d.sessions.summary(t.key)?.title?.trim() || 'Untitled session';
  for (const m of todo) {
    log.relayed(m.id);
    // Nothing to bring back: a turn cut short, no words at the end, the session it came from gone, a confidential one.
    if (!reply || turn?.status === 'interrupted' || !d.sessions.summary(m.from) || confidentialKey(d.db, m.from) || confidentialKey(d.db, t.key)) continue;
    const text = reply.length > MAX_REPLY ? `${reply.slice(0, MAX_REPLY)}…\n(Cut short: the whole of it is in that session, ${t.key}.)` : reply;
    const id = newPeerId();
    log.record({ id, from: t.key, to: m.from, text, kind: 'copy' });
    try {
      await d.sessions.deliverOrQueue(m.from, peerMessageText({ from: t.key, title, text, id }));
      log.afterSend(id);
    } catch (e) {
      log.fail(id, (e as Error).message || 'It could not be sent.');
    }
  }
}
