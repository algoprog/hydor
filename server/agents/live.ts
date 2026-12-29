import type { ModelPause } from '../history/claude.ts';
import { EventEmitter } from 'node:events';
import type {
  Agent,
  ApprovalRequest,
  BackgroundTask,
  LiveOverlay,
  LiveState,
  TimelineItem,
  ToolInfo,
} from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import type { Runner } from '../runner/client.ts';
import type { RulesCheck } from '../rules/enforce.ts';

export interface ImageInput {
  mediaType: string;
  /** base64 */
  data: string;
  /** Saved copy on disk (Codex takes local paths). */
  path?: string;
  /** The file's own name, when it had one. */
  name?: string;
}

export interface ApprovalAnswer {
  decision: string;
  message?: string;
  answers?: Record<string, string>;
  /** A form's values, by field (as the form's controls give them). */
  form?: Record<string, string>;
}

/**
 * One model call's use, as an agent reports it while it works (spending caps are checked after each).
 * A call reported again under the same id replaces what was said of it.
 */
export interface ModelCall {
  id: string;
  model?: string;
  /** Fresh input, input read from the cache, output. */
  tokens?: { in: number; cached: number; out: number };
  /** Its cost in dollars, when the agent knows it (Custom). */
  usd?: number;
}

export interface LiveConfig {
  model?: string | null;
  effort?: string | null;
  mode?: string | null;
}

/**
 * One running agent process. Events:
 *   'change'     live state or overlay changed (throttled by the session manager)
 *   'activity'   the agent wrote something; re-read the transcript
 *   'identity'   the session id / transcript path became known
 *   'ratelimit'  fresh plan-usage numbers
 *   'limithit'   the turn stopped because the plan's usage ran out
 *   'modelpaused'  the turn stopped because the maker paused the session's model for the account for a while (Claude Code): no usage limit
 *   'signedout'  the turn stopped because the program's account is signed out (or its token was turned away)
 *   'verifyneeded'  the turn did nothing because the maker wants the signed-in account verified first (Antigravity CLI)
 *   'call'       a model call finished: what it used (ModelCall)
 *   'joined'     the agent took in a message (by its id; also one that only joined the turn)
 *   'unjoined'   a message handed over for the running turn (join) was not taken in, and will not be
 *   'exit'
 */
export abstract class LiveAdapter extends EventEmitter {
  abstract readonly agent: Agent;
  state: LiveState;
  overlayItems = new Map<string, TimelineItem>();
  patches = new Map<string, Partial<ToolInfo>>();
  approvals = new Map<string, ApprovalRequest>();
  /** The person's rules for this session's steps (server/rules), for the steps the program asks about. */
  rules?: RulesCheck;
  tasks = new Map<string, BackgroundTask>();
  /** Session id once known (Claude: given or from init; Codex: the thread id). */
  sessionId?: string;
  transcriptPath?: string;
  exited = false;
  lastActivity = Date.now();
  /** The last completed turn actually stopped at a usage limit; undefined until its outcome is known. */
  limitStopped?: boolean;
  /**
   * The last completed turn stopped because the maker paused the session's model for its account (LiveAdapter 'modelpaused'),
   * and until when, as far as it said. The session counts as stopped (limitStopped) too, but it is no usage limit: no other
   * account takes it.
   */
  modelPaused?: ModelPause;
  /** The last completed turn stopped because its account is signed out, or must be verified first (not a usage limit); reset at each turn's end. */
  signedOut?: boolean;
  /**
   * Its own subagents (Claude Code's Agent tool) that the plan's usage limit stopped, by task id, with what each was
   * doing: their work is kept, and a message to each continues it once an account has usage again.
   */
  limitTasks = new Map<string, string>();
  /** Cards the app asks for itself (a connected app's form), beside the agent's own approvals: answered here. */
  private asides = new Map<string, { done: (a: ApprovalAnswer | null) => void; check?: (a: ApprovalAnswer) => string | null }>();
  /**
   * Messages handed over for the running turn (join) that the agent has not taken in yet, by their ids. Each ends with one
   * event: 'joined' (it has it) or 'unjoined' (taken back, or the turn or the process ended first: it never had it).
   */
  readonly joining = new Map<string, string>();
  /** The latest messages the agent said it took in, by their ids. */
  private taken = new Set<string>();

  constructor(public readonly runner: Runner) {
    super();
    this.state = { status: 'starting', startedAt: Date.now(), pendingApprovals: 0 };
    runner.on('exit', (info) => {
      this.exited = true;
      this.state = {
        ...this.state,
        status: 'exited',
        pendingApprovals: 0,
        error: info.code && info.code !== 0 ? `exited with code ${info.code}` : info.error ?? undefined,
      };
      this.overlayItems.clear();
      this.approvals.clear();
      this.patches.clear();
      for (const id of [...this.joining.keys()]) this.notTaken(id);
      this.onExited();
      this.emit('exit', info);
      this.changed();
    });
  }

  protected onExited() {}

  /**
   * One of the app's own tools (served at /mcp/run) was just called, with the id of the agent's step for it ('' when the
   * agent does not say which): a step Claude Code held back until the one before it ended shows as waiting until then.
   */
  callStarted(_toolUseId: string): void {}

  protected changed() {
    // The app's own cards end when the agent's code clears the approvals (the turn ended, it stopped).
    for (const [id, x] of this.asides) if (!this.approvals.has(id)) x.done(null);
    if (this.asides.size && this.state.status === 'working') this.state.status = 'waiting';
    this.state.pendingApprovals = this.approvals.size;
    this.state.backgroundTasks = [...this.tasks.values()].filter((t) => t.status === 'running');
    // The ones that ended meanwhile stay listed a while (the work tray), newest first; those the replay of a transcript
    // brought have no start and no end worth showing.
    const now = Date.now();
    for (const t of this.tasks.values()) {
      if (t.status === 'running') delete t.endedAt;
      else t.endedAt ??= now;
    }
    const ended = [...this.tasks.values()].filter((t) => t.status !== 'running' && t.startedAt).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0)).slice(0, 20);
    this.state.endedTasks = ended.length ? ended : undefined;
    this.emit('change');
  }

  protected touch() {
    this.lastActivity = Date.now();
  }

  overlay(): LiveOverlay {
    return {
      items: [...this.overlayItems.values()],
      patches: Object.fromEntries(this.patches),
      approvals: [...this.approvals.values()],
    };
  }

  /** The program writes each entry to its transcript in the order it streams them (Claude Code does). */
  protected readonly writesInOrder: boolean = false;

  /**
   * Drops overlay entries the transcript now has, and, where it is written in order, the agent's own ones it has passed
   * over: it holds something written after them, so they will not come (a message taken back), and would stay as the last.
   */
  prune(has: (id: string) => boolean, userTexts: (sinceTs: number) => string[]) {
    let changed = false;
    let passed = false;
    for (const [id, item] of [...this.overlayItems].reverse()) {
      let gone = has(id);
      if (item.kind === 'assistant' || item.kind === 'thinking' || item.kind === 'tool') {
        if (gone) passed = true;
        else gone = passed && this.writesInOrder;
      } else if (!gone && item.kind === 'user') {
        // The CLI may store the prompt under its own id; match on the text instead.
        gone = userTexts((item.ts ?? 0) - 5000).some((t) => t.trim() === item.text.trim());
      }
      if (gone) {
        this.overlayItems.delete(id);
        changed = true;
      }
    }
    for (const [id, p] of this.patches) {
      if (p.status && p.status !== 'running' && has(id)) {
        this.patches.delete(id);
        changed = true;
      }
    }
    if (changed) this.changed();
  }

  /**
   * Shows a card of the app's own in the session (a connected app asks for a form) and waits for the
   * user: their answer, or null when the turn ended, the agent stopped or `signal` aborted first. An
   * answer `check` finds wrong is refused with what to fix, and the card stays.
   */
  ask(req: ApprovalRequest, o: { signal?: AbortSignal; check?: (a: ApprovalAnswer) => string | null } = {}): Promise<ApprovalAnswer | null> {
    const { signal } = o;
    return new Promise((resolve) => {
      if (this.exited || signal?.aborted) return resolve(null);
      const done = (a: ApprovalAnswer | null) => {
        if (!this.asides.delete(req.id)) return;
        signal?.removeEventListener('abort', abort);
        if (this.approvals.delete(req.id) && this.state.status === 'waiting' && !this.approvals.size) this.state.status = 'working';
        resolve(a);
        this.changed();
      };
      const abort = () => done(null);
      signal?.addEventListener('abort', abort, { once: true });
      this.asides.set(req.id, { done, check: o.check });
      this.approvals.set(req.id, req);
      this.state.status = 'waiting';
      this.changed();
    });
  }

  /** Answers one of the app's own cards; false when the card is the agent's. */
  answerAside(id: string, a: ApprovalAnswer): boolean {
    const x = this.asides.get(id);
    if (!x) return false;
    const wrong = x.check?.(a);
    if (wrong) throw new HttpError(400, wrong);
    x.done(a);
    return true;
  }

  // ---- messages that join the running turn ------------------------------------------------------------
  // sendMessage puts a message into the running turn and leaves it there: one the agent has not taken in when its process
  // ends, or (Codex) when the turn is stopped, is gone. One that must not be lost (a subagent's reply, waiting in the queue)
  // joins instead: it is known to have been taken in, or not.

  /** Whether a message handed over now goes into the running turn at the agent's next step, and the agent says when it has it. */
  canJoin(): boolean {
    return false;
  }

  /** Hands over a message for the running turn under an id (a UUID, new each time); false when the agent does not take it now. */
  async join(_id: string, _text: string): Promise<boolean> {
    return false;
  }

  /** Takes back a message handed over that the agent has not taken in; false when it has, or when its program cannot give it back. */
  async unjoin(_id: string): Promise<boolean> {
    return false;
  }

  /** A message handed over before the app restarted (`took` says it was not taken in then): joining still, when the agent holds it. */
  adopt(_id: string, _text: string): void {}

  /** Whether the agent took the message in (read again from its output after a restart of the app). */
  took(id: string): boolean {
    return this.taken.has(id);
  }

  protected tookIn(id: string) {
    if (this.taken.has(id)) return;
    this.taken.add(id);
    if (this.taken.size > 1000) this.taken.delete(this.taken.values().next().value!);
    this.joining.delete(id);
    this.emit('joined', id);
  }

  /** A message handed over will not be taken in: it was taken back, or nothing is left to take it. */
  notTaken(id: string) {
    if (this.joining.delete(id)) this.emit('unjoined', id);
  }

  abstract sendMessage(text: string, images: ImageInput[]): Promise<void>;
  abstract interrupt(): Promise<void>;
  abstract answer(approvalId: string, answer: ApprovalAnswer): Promise<void>;
  abstract configure(cfg: LiveConfig): Promise<void>;
  abstract stopTask(taskId: string): Promise<void>;
  abstract rename(title: string): Promise<void>;

  stop() {
    this.runner.stop();
  }
}

export function approvalTitleFor(tool: string, input: Record<string, any>): string {
  switch (tool) {
    case 'Bash':
      return 'Run a command';
    case 'Edit':
    case 'MultiEdit':
    case 'Write':
    case 'NotebookEdit':
      return `Edit ${String(input.file_path ?? input.notebook_path ?? 'a file').split('/').pop()}`;
    case 'WebFetch':
      return `Fetch ${input.url ?? 'a page'}`;
    case 'WebSearch':
      return `Search the web`;
    case 'ExitPlanMode':
      return 'Approve the plan';
    case 'AskUserQuestion':
      return 'Claude has a question';
    default:
      if (tool.startsWith('mcp__')) {
        const [, server, ...rest] = tool.split('__');
        return `Use ${server} · ${rest.join('__')}`;
      }
      return `Use ${tool}`;
  }
}
