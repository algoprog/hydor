// The record of messages between sessions and how far each has got (shared/peer-marks.ts): written by message_session
// (server/children/peers.ts) and, later, by the copies a person sends to other sessions; moved on by what the session
// manager sees of the receiving session (the message went into its agent's turn, the turn is under way, it ended, an
// error or a usage limit stopped it) and by the receiving agent writing back. It tells the pages (the mark under the
// sending step) and, when a message stopped on an error or a usage limit, the sending agent.
//
// The chain limit lives here too: between two sessions at most PEER_CHAIN_LIMIT messages in a row, either way, until the
// person writes in one of them (the page's own send route calls personWrote).
import { peerIdsIn } from '../../shared/peer-message.ts';
import { newPeerId, peerDetail, type PeerKind, type PeerMessage, type PeerState } from '../../shared/peer-marks.ts';
import { DELIVERY_HEAD } from '../../shared/app-notice.ts';
import type { DB } from '../db.ts';

/** What the log asks of the app around it (a session manager's answers), so it can be tried on its own. */
export interface PeerEnv {
  /** What a session is doing now, in the words the sidebar and sessions_at_work use ('' or undefined: nothing to say). */
  doing(key: string): string | undefined;
  /** The program's status ('idle', 'working', 'waiting', 'starting', 'error', 'exited'), or undefined when it is not running. */
  status(key: string): string | undefined;
  /** The error a session's last turn ended on. */
  error(key: string): string | undefined;
  /** A usage limit stopped the session's turn and the app has not yet settled how it goes on. */
  limitPending(key: string): boolean;
  /** When the app will continue a session by itself after a usage limit: a time, null when it will not, undefined when it is not waiting on one. */
  limitUntil(key: string): number | null | undefined;
  titleOf(key: string): string | undefined;
  /** A note from the app to a session (it queues behind the turn as any app note does). */
  tell(key: string, text: string): Promise<unknown> | void;
  /** A message changed: the pages showing its sender hear of it. */
  changed(m: PeerMessage): void;
}

interface Row {
  id: string;
  from_key: string;
  to_key: string;
  from_title: string | null;
  to_title: string | null;
  text: string;
  kind: string;
  sent_at: number;
  state: string;
  state_at: number;
  detail: string | null;
  until: number | null;
  answer: string | null;
  noted: number;
  delivered_at: number | null;
  relayed: number;
}

const OPEN: PeerState[] = ['queued', 'delivered', 'working', 'limit'];
const AT_WORK: PeerState[] = ['delivered', 'working', 'limit'];
/** A message answered right after its turn ended still counts as an answer to it. */
const ANSWER_AFTER_DONE_MS = 5 * 60_000;
/** A message that went into an idle agent whose turn the app saw nothing of: done after this long. */
const SETTLE_MS = 4000;
/** How long a usage limit's note waits for the app to say how the session goes on, before it says it does not know. */
const LIMIT_NOTE_MS = 20_000;
const busy = (st: string | undefined) => st === 'working' || st === 'waiting' || st === 'starting';

const mapped = (r: Row): PeerMessage => ({
  id: r.id,
  from: r.from_key,
  to: r.to_key,
  ...(r.from_title ? { fromTitle: r.from_title } : {}),
  ...(r.to_title ? { toTitle: r.to_title } : {}),
  text: r.text,
  kind: r.kind === 'copy' ? 'copy' : 'agent',
  sentAt: r.sent_at,
  state: r.state as PeerState,
  stateAt: r.state_at,
  ...(r.detail ? { detail: r.detail } : {}),
  ...(r.until ? { until: r.until } : {}),
  ...(r.answer ? { answer: r.answer } : {}),
});

/** "21:00", or "Tue 21:00" when not today: when a session that hit its usage limit goes on. */
export function backAt(at: number, now = Date.now()): string {
  const d = new Date(at);
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return new Date(now).toDateString() === d.toDateString() ? hm : `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${hm}`;
}

export class PeerLog {
  private timers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly db: DB,
    private readonly env: PeerEnv,
    private readonly now: () => number = Date.now,
  ) {
    db.exec(`create table if not exists peer_messages (
      id text primary key, from_key text not null, to_key text not null, from_title text, to_title text, text text not null,
      kind text not null default 'agent', sent_at integer not null, state text not null, state_at integer not null,
      detail text, until integer, answer text, noted integer not null default 0);
      create index if not exists peer_messages_from on peer_messages (from_key, sent_at);
      create index if not exists peer_messages_to on peer_messages (to_key, state);
      create table if not exists peer_person (key text primary key, at integer not null);`);
    // Added with the copies a person sends with &: when each went into the other agent's turn, and whether its answer was sent back.
    const cols = (db.prepare('pragma table_info(peer_messages)').all() as { name: string }[]).map((c) => c.name);
    if (!cols.includes('delivered_at')) db.exec('alter table peer_messages add column delivered_at integer');
    if (!cols.includes('relayed')) db.exec('alter table peer_messages add column relayed integer not null default 0');
    // Until 0.163.1 a message could go to one part of a conversation that switched agents. Those still waiting are the
    // conversation's now (as its queue has them); one a second agent process took there ended with that process.
    db.exec(`update peer_messages set
        state = case when state in ('delivered', 'working', 'limit') then 'stopped' else state end,
        detail = case when state in ('delivered', 'working', 'limit') then 'the program ended' else detail end,
        to_key = (select p.session_key from session_agent_parts p where p.key = peer_messages.to_key)
      where to_key in (select key from session_agent_parts where key <> session_key)`);
  }

  /** Ends the timers (for a test, or when the app stops). */
  close() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  private later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    t.unref?.();
    this.timers.add(t);
  }

  // ---- reading ------------------------------------------------------------------------------------------------

  get(id: string): PeerMessage | undefined {
    const r = this.db.prepare('select * from peer_messages where id = ?').get(id) as Row | undefined;
    return r ? mapped(r) : undefined;
  }

  /** The messages `from` sent, the latest first. */
  sentBy(from: string, limit = 200, to?: string): PeerMessage[] {
    const rows = (to
      ? this.db.prepare('select * from peer_messages where from_key = ? and to_key = ? order by sent_at desc, rowid desc limit ?').all(from, to, limit)
      : this.db.prepare('select * from peer_messages where from_key = ? order by sent_at desc, rowid desc limit ?').all(from, limit)) as Row[];
    return rows.map(mapped);
  }

  /** The messages that wait for, or are in the turn of, a session (the ones its state tells about). */
  private openTo(key: string, states: PeerState[]): PeerMessage[] {
    const rows = this.db.prepare(`select * from peer_messages where to_key = ? and state in (${states.map(() => '?').join(',')}) order by sent_at`).all(key, ...states) as Row[];
    return rows.map(mapped);
  }

  /**
   * The copies a person sent this session whose turn has ended (`endedAt`) and that went in before it ended, answered
   * nowhere yet: what the session's last reply is sent back for. Not those still waiting, stopped, held by a usage limit or
   * already answered by the agent itself with message_session.
   */
  relayable(to: string, endedAt: number): PeerMessage[] {
    const rows = this.db
      .prepare(`select * from peer_messages where to_key = ? and kind = 'copy' and relayed = 0 and delivered_at is not null and delivered_at <= ? and state in ('delivered','working','done') order by sent_at`)
      .all(to, endedAt) as Row[];
    return rows.map(mapped);
  }

  /** The answer to a copy is on its way back (or there is none to send): it is not sent again. */
  relayed(id: string) {
    this.db.prepare('update peer_messages set relayed = 1 where id = ?').run(id);
  }

  // ---- limits -------------------------------------------------------------------------------------------------

  /** The person wrote in this session (the page's send route): the chain limit starts again for every session it wrote to or heard from. */
  personWrote(key: string) {
    this.db.prepare('insert into peer_person (key, at) values (?, ?) on conflict(key) do update set at = excluded.at').run(key, this.now());
  }

  private personAt(key: string): number {
    return (this.db.prepare('select at from peer_person where key = ?').get(key) as { at: number } | undefined)?.at ?? 0;
  }

  /** How many messages in a row have gone between two sessions, either way, since the person last wrote in either. */
  chain(a: string, b: string): number {
    const since = Math.max(this.personAt(a), this.personAt(b));
    return (
      this.db
        .prepare(`select count(*) n from peer_messages where kind = 'agent' and sent_at > ? and ((from_key = ? and to_key = ?) or (from_key = ? and to_key = ?))`)
        .get(since, a, b, b, a) as { n: number }
    ).n;
  }

  /** How many messages one session's agent sent in the last hour. */
  lastHour(from: string): number {
    return (this.db.prepare(`select count(*) n from peer_messages where kind = 'agent' and from_key = ? and sent_at > ?`).get(from, this.now() - 3_600_000) as { n: number }).n;
  }

  // ---- writing ------------------------------------------------------------------------------------------------

  /** A message goes from one session to another: waiting for the other's turn to end, until it is handed to its agent. */
  record(o: { from: string; to: string; text: string; kind?: PeerKind; id?: string }): PeerMessage {
    const at = this.now();
    const id = o.id ?? newPeerId();
    this.db
      .prepare(`insert into peer_messages (id, from_key, to_key, from_title, to_title, text, kind, sent_at, state, state_at) values (?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?)`)
      .run(id, o.from, o.to, this.env.titleOf(o.from) ?? null, this.env.titleOf(o.to) ?? null, o.text, o.kind ?? 'agent', at, at);
    const m = this.get(id)!;
    this.env.changed(m);
    // What the other session had written to this one and not been answered is answered now.
    this.answered(o.from, o.to, id);
    return m;
  }

  private set(id: string, state: PeerState, f: { detail?: string | null; until?: number | null; answer?: string } = {}): PeerMessage | undefined {
    const before = this.get(id);
    if (!before) return undefined;
    const detail = f.detail === undefined ? (state === before.state ? (before.detail ?? null) : null) : f.detail;
    const until = f.until === undefined ? (state === 'limit' ? (before.until ?? null) : null) : f.until;
    const answer = f.answer ?? before.answer ?? null;
    if (before.state === state && (before.detail ?? null) === detail && (before.until ?? null) === until && (before.answer ?? null) === answer) return before;
    this.db.prepare('update peer_messages set state = ?, state_at = ?, detail = ?, until = ?, answer = ? where id = ?').run(state, state === before.state ? before.stateAt : this.now(), detail, until, answer, id);
    const m = this.get(id)!;
    this.env.changed(m);
    return m;
  }

  /** The other session wrote back to `to` with message_session (`reply` is that message): what it had not answered of `to`'s is answered. */
  private answered(replier: string, to: string, reply: string) {
    const now = this.now();
    for (const m of this.db.prepare(`select * from peer_messages where from_key = ? and to_key = ? and id != ? and state in ('delivered','working','limit','done') order by sent_at`).all(to, replier, reply) as Row[]) {
      if (m.state === 'done' && now - m.state_at > ANSWER_AFTER_DONE_MS) continue;
      this.set(m.id, 'answered', { answer: reply });
    }
  }

  /** Whether a message answers one its receiver had sent. */
  isAnswer(id: string): boolean {
    return !!this.db.prepare('select 1 from peer_messages where answer = ?').get(id);
  }

  /** Messages the session's agent was just handed (the text it got carries each one's id): they went into its turn. */
  delivered(key: string, text: string) {
    for (const id of peerIdsIn(text)) this.deliveredId(key, id);
  }

  deliveredId(key: string, id: string) {
    const m = this.get(id);
    if (!m || m.to !== key || (m.state !== 'queued' && m.state !== 'limit')) return;
    this.db.prepare('update peer_messages set delivered_at = ? where id = ?').run(this.now(), id);
    this.set(id, 'delivered');
    this.sync(key, this.env.status(key));
    // A turn too quick for the app to have seen it begin: it is over by now.
    this.later(SETTLE_MS, () => {
      const now = this.get(id);
      if (now?.state === 'delivered' && !busy(this.env.status(key))) this.finish(key, 'idle');
    });
  }

  /** A message that could not be handed over at all (the session is gone, the program refused it): it stopped, with why. */
  fail(id: string, why: string) {
    this.set(id, 'stopped', { detail: peerDetail(why) || 'It could not be sent' });
  }

  /** A queued message the person took out of the queue: it will not go. */
  dropped(text: string) {
    for (const id of peerIdsIn(text)) {
      const m = this.get(id);
      if (m && m.state === 'queued') this.set(id, 'stopped', { detail: 'Taken out of the queue' });
    }
  }

  /** Right after a message was handed over: when the session is under a usage limit, it waits for that. */
  afterSend(id: string) {
    const m = this.get(id);
    if (m?.state !== 'queued') return;
    const until = this.env.limitUntil(m.to);
    if (until !== undefined) this.enterLimit(m.to, until ?? undefined);
  }

  /** A session's agent changed status, or what it is doing: messages in its turn follow. */
  status(key: string, now: string | undefined, was?: string) {
    if (busy(now)) return this.sync(key, now);
    if (busy(was) && (now === 'idle' || now === 'error' || now === 'exited')) this.finish(key, now);
  }

  /** What the session is doing changed (the sidebar's words for it). */
  doingChanged(key: string) {
    this.sync(key, this.env.status(key));
  }

  /** The session is at work: the messages in its turn say what it is doing. */
  private sync(key: string, st: string | undefined) {
    if (!busy(st)) return;
    const mine = this.openTo(key, AT_WORK);
    if (!mine.length) return;
    const doing = this.env.doing(key) || (st === 'waiting' ? 'waiting for the user' : undefined);
    for (const m of mine) this.set(m.id, 'working', { detail: doing ?? null, until: null });
  }

  /** The turn ended: what was in it is done (no reply), stopped (an error) or held by a usage limit. */
  private finish(key: string, st: string) {
    const mine = this.openTo(key, ['delivered', 'working']);
    if (!mine.length) return;
    if (this.env.limitPending(key)) {
      this.enterLimit(key, this.env.limitUntil(key) ?? undefined);
      return;
    }
    if (st === 'idle') {
      for (const m of mine) this.set(m.id, 'done');
      return;
    }
    const detail = peerDetail(st === 'error' ? this.env.error(key) : 'the program ended') || (st === 'error' ? 'it stopped on an error' : 'the program ended');
    for (const m of mine) {
      const s = this.set(m.id, 'stopped', { detail });
      if (s) this.tellSender(s, `The session “${this.nameOf(s)}” stopped on an error before answering your message: ${detail}`);
    }
  }

  /** A usage limit stopped the turn the messages were in (or the session they wait for): they wait for it to continue. */
  private enterLimit(key: string, until: number | undefined, settled = false) {
    const held = this.openTo(key, OPEN);
    for (const m of held) {
      const was = m.state;
      const s = this.set(m.id, 'limit', { detail: 'usage limit', until: until ?? null });
      if (s && (was !== 'limit' || settled || (until !== undefined && s.until !== m.until))) this.noteLimit(s, settled);
    }
  }

  /** How the app carries on a session that a usage limit stopped (afterTurn, once settled): when it continues, or that it does not. */
  limited(key: string, goes: 'resume' | 'on' | 'none', at?: number) {
    if (goes === 'on') {
      // On another account or on API credit: it is at work again in a moment.
      for (const m of this.openTo(key, ['limit'])) this.set(m.id, 'delivered');
      return;
    }
    this.enterLimit(key, goes === 'resume' ? at : undefined, true);
  }

  /** The note for the sender of a message a usage limit holds: once the time it continues is known, or after a while without. */
  private noteLimit(m: PeerMessage, settled = false) {
    const row = this.db.prepare('select noted from peer_messages where id = ?').get(m.id) as { noted: number } | undefined;
    if (!row || row.noted) return;
    const send = () => {
      const cur = this.get(m.id);
      const done = (this.db.prepare('select noted from peer_messages where id = ?').get(m.id) as { noted: number } | undefined)?.noted;
      if (!cur || cur.state !== 'limit' || done) return;
      this.db.prepare('update peer_messages set noted = 1 where id = ?').run(m.id);
      const who = `The session “${this.nameOf(cur)}” hit its usage limit before answering your message`;
      this.tellSender(cur, cur.until ? `${who}; it continues at ${backAt(cur.until, this.now())} and may answer then.` : `${who}, and Hydor will not continue it by itself: an answer comes only when the user continues it.`);
    };
    if (m.until || settled) send();
    else this.later(LIMIT_NOTE_MS, send);
  }

  private nameOf(m: PeerMessage) {
    return this.env.titleOf(m.to)?.trim() || m.toTitle?.trim() || 'Untitled session';
  }

  private tellSender(m: PeerMessage, what: string) {
    if (m.kind !== 'agent') return;
    try {
      void Promise.resolve(this.env.tell(m.from, `${DELIVERY_HEAD}\n${what} (message ${m.id})`)).catch(() => {});
    } catch {
      /* the sender is gone: nothing to tell */
    }
  }

  /** What an agent is told of a message: its state in words. */
  static words(m: PeerMessage, now = Date.now()): string {
    switch (m.state) {
      case 'queued':
        return 'queued: it goes to the other agent when its current turn ends';
      case 'delivered':
        return 'delivered: it went into the other agent’s turn';
      case 'working':
        return `working: the other session is at work${m.detail ? ` (${m.detail})` : ''}`;
      case 'answered':
        return `answered: the other session wrote back${m.answer ? ` (message ${m.answer})` : ''}`;
      case 'done':
        return 'done: its turn ended without a message back to you';
      case 'stopped':
        return `stopped: ${m.detail ?? 'its turn ended on an error'}`;
      case 'limit':
        return m.until ? `usage limit: it continues at ${backAt(m.until, now)}` : 'usage limit: the app will not continue it by itself';
    }
  }
}
