// The checks of one program, in the scratch app (scratch.ts): each is a short exchange through the app's own API, as a person's
// page would have it, and what it saw is judged by what the conversation holds, never by the program's word alone (the file is
// there or it is not, the tool's own answer is in the reply, the model is the one the session reports).
//
//   phase one:  start, tool, approval, denial, image, stop        (then the program is stopped and the scratch app restarted)
//   phase two:  resume, fork, usage, model, effort                 (after the restart)
//
// A check needs no more than a session that answered (`start`); one whose program cannot do it says so (`unsupported`) and
// one that does it wrongly fails with what was seen. Nothing here calls a model of its own: the program does, on the model
// the checks chose (models.ts).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { checkProgram, FORKABLE, type CheckId, type CheckProgramInfo, type CheckResult, type Outcome, type ProgramResult } from '../../shared/agent-checks.ts';
import { quickAnswer } from '../../shared/inbox.ts';
import type { ApprovalRequest, LiveState, ModelOption, TimelineItem } from '../../shared/types.ts';
import { chooseModels, lowestEffort, otherEffort } from './models.ts';
import { Api, ApiError } from './scratch.ts';

const enc = encodeURIComponent;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Limits {
  /** A session opening, in ms. */
  startMs: number;
  /** One turn, in ms. */
  turnMs: number;
  /** All of a program's checks, in ms. */
  programMs: number;
}

export const DEFAULT_LIMITS: Limits = { startMs: 90_000, turnMs: 150_000, programMs: 15 * 60_000 };

/** A solid red picture, 32 × 32 pixels, as a PNG the checks make (8-bit RGB, no filter), in base64. */
export function redPicture(): string {
  const crc = (buf: Buffer) => {
    let c = ~0;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const size = 32;
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8;
  head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: size }, () => Buffer.from([255, 0, 0])))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

/** What a turn left in the conversation. */
export interface Turn {
  /** The assistant's words in it, joined. */
  reply: string;
  /** The items it added, the turn's own among them. */
  items: TimelineItem[];
  /** The turn item that ended it, when it ended. */
  ended?: Extract<TimelineItem, { kind: 'turn' }>;
  /** It did not end within the time. */
  timedOut: boolean;
  /** Approvals it asked for, as the cards were seen (id and title). */
  asked: { id: string; title: string }[];
}

/** One turn's deciding what to do with a card that appears: answer it (allow, deny) or leave it. */
type OnCard = (a: ApprovalRequest) => 'allow' | 'deny' | 'leave';

export interface ProbeOptions {
  api: Api;
  info: CheckProgramInfo;
  /** The folder this program's sessions work in. */
  cwd: string;
  /** Called when something is learnt that the page may show (a check done). */
  progress?: (check: CheckId | 'program', note?: string) => void;
  limits?: Partial<Limits>;
  signal?: AbortSignal;
  /** The tiers' picks to take the cheapest and the next model from, when the app in use has set them (else the scratch app’s). */
  tiers?: { quick?: { model?: string; effort?: string }; standard?: { model?: string; effort?: string } };
  /** The name of the scheduled task the run made for the tool check to hear. */
  taskName: string;
  /** The task's id: a model may read back that instead of its name, and the result reached it just the same. */
  taskId?: string;
}

/** What names a check's message in the conversation: its start, "Hydor agent check (tag)". Each message of a session has a tag of its own. */
export const anchorOf = (message: string): string => /^Hydor agent check \([^)]*\)/.exec(message)?.[0] ?? message.trim();

/**
 * What came after the message that was sent, and the turn item that ended its turn. The message is found in the conversation by what
 * it says: the last of the user's items that holds its start (every message of a session has one of its own), whatever the
 * conversation held before it was sent, which after a restart can be nothing at first and the whole of it a moment later. What came
 * of the message is what follows that item, up to the turn that ends it: a turn that was stopped is closed by some programs' records
 * only at the next message, so its row appears after the message was sent and says nothing of the new turn. Where the conversation
 * does not show the message (yet), what is new and was written since it was sent (the time of a row is a second or so late in some).
 */
export function afterMessage(items: TimelineItem[], message: string, seen: number, turnsBefore: number, sentAt: number): { mine: TimelineItem[]; ended?: Extract<TimelineItem, { kind: 'turn' }> } {
  const anchor = anchorOf(message);
  const at = items.reduce((n, x, i) => (x.kind === 'user' && (x as { text?: string }).text?.includes(anchor) ? i : n), -1);
  if (at >= 0) {
    const endAt = items.findIndex((x, i) => i > at && isTurn(x));
    return endAt >= 0 ? { mine: items.slice(at, endAt + 1), ended: items[endAt] as Extract<TimelineItem, { kind: 'turn' }> } : { mine: items.slice(at) };
  }
  const fresh = (x: TimelineItem) => typeof x.ts !== 'number' || x.ts >= sentAt - 1100;
  return { mine: items.slice(seen).filter(fresh), ended: items.filter(isTurn).slice(turnsBefore).find(fresh) };
}

/** A program that neither asked nor wrote: the model chose not to try, which says nothing of what the program can do, so the check is not tried. */
const GAVE_UP: CheckResult = { outcome: 'skipped', note: 'it neither asked nor wrote the file (it gave up)', ms: 0 };

const text = (e: unknown) => (e as Error)?.message ?? String(e);
const isTurn = (i: TimelineItem): i is Extract<TimelineItem, { kind: 'turn' }> => i.kind === 'turn';

/** A mode that asks before it changes anything, as the program calls it; undefined when the program has no such pick. */
function askMode(info: CheckProgramInfo, modes: { value: string }[]): string | undefined {
  const want = info.id === 'codex' ? ['read-only'] : info.id === 'custom' ? ['ask'] : ['default'];
  return want.find((w) => modes.some((m) => m.value === w));
}

export class Probe {
  readonly api: Api;
  readonly info: CheckProgramInfo;
  readonly limits: Limits;
  readonly result: ProgramResult;
  /** The code word the start check gives, for the resume and fork checks to ask for. */
  readonly word = `LANTERN-${Math.floor(1000 + Math.random() * 9000)}`;
  private taskName: string;
  private taskId?: string;
  private main?: string;
  private models: ModelOption[] = [];
  private modelWas?: string;
  private other?: ModelOption;
  private modes: { value: string }[] = [];
  /** Why the session is not in a mode that asks, when it is not. */
  private askNote?: string;
  private keys: string[] = [];
  /** What the main session held when the programs were stopped for the restart: its item count and its last item. */
  private held?: { key: string; n: number; last?: string };
  private t0 = Date.now();

  constructor(private o: ProbeOptions) {
    this.api = o.api;
    this.info = o.info;
    this.limits = { ...DEFAULT_LIMITS, ...o.limits };
    this.taskName = o.taskName;
    this.taskId = o.taskId;
    this.result = { id: o.info.id, state: 'done', checks: {} };
    fs.mkdirSync(o.cwd, { recursive: true });
  }

  private stopped = () => {
    if (this.o.signal?.aborted) throw new Aborted('Stopped');
    if (Date.now() - this.t0 > this.limits.programMs) throw new Aborted(`More than ${Math.round(this.limits.programMs / 60_000)} minutes for this program’s checks`);
  };

  // ---- the app's API, as the checks use it ---------------------------------------------------------------------------------

  private state = (key: string) => this.api.ok<{ summary?: { stats?: Record<string, number>; model?: string }; live: LiveState | null; overlay?: { approvals?: ApprovalRequest[]; items?: TimelineItem[] } }>('GET', `/api/sessions/${enc(key)}`, undefined, 15_000);
  private timeline = async (key: string) => (await this.api.ok<{ items: TimelineItem[] }>('GET', `/api/sessions/${enc(key)}/timeline?limit=400`, undefined, 15_000)).items;

  private async until<T>(what: string, ms: number, fn: () => Promise<T | undefined | false>, every = 350): Promise<T> {
    const end = Date.now() + ms;
    for (;;) {
      this.stopped();
      const v = await fn();
      if (v) return v as T;
      if (Date.now() > end) throw new TimedOut(what);
      await sleep(every);
    }
  }

  /** A new session of the program, idle, on the program’s cheapest model at its cheapest effort. */
  private async open(title: string, pick: { model?: string; effort?: string } = {}): Promise<string> {
    const { agent, acp } = this.info;
    const body = { agent, ...(acp ? { acpAgent: acp } : {}), cwd: this.o.cwd, title, extra: { memory: false }, ...(this.modes.length && askMode(this.info, this.modes) ? { mode: askMode(this.info, this.modes) } : {}), ...pick };
    const made = await this.api.call<{ key: string; error?: string; signIn?: unknown }>('POST', '/api/sessions', body, 60_000);
    if (made.status === 409) throw new NotReady('not-signed-in', String(made.body?.error ?? 'It is not signed in'));
    if (made.status >= 400) throw new ApiError(made.status, String(made.body?.error ?? made.status), made.body);
    const key = made.body.key;
    this.keys.push(key);
    await this.until('The session did not open', this.limits.startMs, async () => {
      const s = await this.state(key);
      if (s.live?.status === 'idle') return true;
      if (s.live?.status === 'working' || s.live?.status === 'starting' || !s.live) return false;
      if (s.live?.error) throw new Error(s.live.error);
      return false;
    });
    return key;
  }

  /** Sends a message and waits for its turn to end, answering the cards that appear as `onCard` says. */
  private async turn(key: string, message: string, o: { images?: { mediaType: string; data: string }[]; onCard?: OnCard; ms?: number; midway?: (c: { items: TimelineItem[]; overlay: TimelineItem[]; live: LiveState | null; elapsedMs: number }) => Promise<boolean> | boolean } = {}): Promise<Turn> {
    const first = await this.timeline(key);
    const [seen, turnsBefore] = [first.length, first.filter(isTurn).length];
    await this.api.ok('POST', `/api/sessions/${enc(key)}/message`, { text: message, ...(o.images ? { images: o.images } : {}) }, 60_000);
    const asked: Turn['asked'] = [];
    const answered = new Set<string>();
    const sentAt = Date.now();
    const end = Date.now() + (o.ms ?? this.limits.turnMs);
    const words = (items: TimelineItem[]) => items.filter((i) => i.kind === 'assistant').map((i) => (i as { text: string }).text).join('\n');
    const made = (items: TimelineItem[]) => afterMessage(items, message, seen, turnsBefore, sentAt).mine;
    for (;;) {
      this.stopped();
      const items = await this.timeline(key);
      const ended = afterMessage(items, message, seen, turnsBefore, sentAt).ended;
      if (ended) return { reply: words(made(items)), items: made(items), ended, timedOut: false, asked };
      const s = await this.state(key);
      for (const a of s.overlay?.approvals ?? []) {
        if (answered.has(a.id)) continue;
        asked.push({ id: a.id, title: a.title });
        const what = o.onCard?.(a) ?? 'leave';
        if (what === 'leave') continue;
        const q = quickAnswer(a);
        const option = what === 'allow' ? q?.approve : q?.deny;
        const fallback = a.options.find((x) => (what === 'allow' ? /allow|yes|approve|accept|ok/i : /deny|no|reject|decline/i).test(`${x.id} ${x.label}`));
        answered.add(a.id);
        await this.api.ok('POST', `/api/sessions/${enc(key)}/approvals/${enc(a.id)}`, { decision: (option ?? fallback ?? a.options[0]).id }, 30_000);
      }
      if (o.midway && (await o.midway({ items: made(items), overlay: s.overlay?.items ?? [], live: s.live, elapsedMs: Date.now() - sentAt }))) return { reply: words(made(items)), items: made(items), timedOut: false, asked };
      if (Date.now() > end) return { reply: words(made(items)), items: made(items), timedOut: true, asked };
      await sleep(350);
    }
  }

  private record(check: CheckId, outcome: Outcome, note: string | undefined, since: number) {
    this.result.checks[check] = { outcome, ...(note ? { note } : {}), ms: Date.now() - since };
    this.o.progress?.(check, note);
  }

  /** Runs one check: its function says pass (with nothing), or what it saw; a throw is a failure. */
  private async check(id: CheckId, fn: () => Promise<CheckResult['outcome'] | { outcome: Outcome; note?: string } | void>) {
    const since = Date.now();
    this.o.progress?.(id);
    try {
      const r = await fn();
      if (r === undefined || r === 'pass') return this.record(id, 'pass', undefined, since);
      if (typeof r === 'string') return this.record(id, r, undefined, since);
      return this.record(id, r.outcome, r.note, since);
    } catch (e) {
      if (e instanceof Aborted || e instanceof NotReady) throw e;
      return this.record(id, 'fail', text(e).slice(0, 240), since);
    }
  }

  private skip(id: CheckId, why: string) {
    this.result.checks[id] = { outcome: 'skipped', note: why, ms: 0 };
  }

  // ---- phase one ---------------------------------------------------------------------------------------------------

  /** Reads the program’s models and modes, picks the cheapest model and its lowest effort. Needs an open session. */
  private async pickModel(key: string) {
    const cat = await this.api.ok<{ models: ModelOption[]; modes: { value: string }[] }>('GET', `/api/catalog/${this.info.agent}${this.info.acp ? `?acp=${enc(this.info.acp)}` : ''}`, undefined, 30_000);
    this.models = cat.models ?? [];
    this.modes = cat.modes ?? [];
    if (!this.models.length && this.info.id === 'custom') {
      // Custom's models from the plans (Claude Code’s and Codex’s sign-ins) are read from the programs a moment after the app starts.
      const again = await this.customModels();
      this.models = again.models;
      this.modes = again.modes;
      if (!this.models.length) throw new NotReady('not-set-up', await this.whyNoCustomModel());
    }
    await this.putInAskMode(key);
    let tiers = this.o.tiers;
    if (!tiers && this.info.tier) {
      const t = await this.api.call<{ tiers?: Record<string, { quick?: { model?: string }; standard?: { model?: string } }> }>('GET', '/api/models/tiers', undefined, 15_000);
      tiers = t.body?.tiers?.[this.info.tier];
    }
    const { cheap, other } = chooseModels(this.models, tiers);
    this.other = other;
    if (!cheap) return key;
    const effort = lowestEffort(cheap.efforts);
    // A program that refuses the cheapest model still starts: it carries on with the one it has, and the model check says what it refused.
    const set = await this.api.call('POST', `/api/sessions/${enc(key)}/config`, { model: cheap.value, ...(effort ? { effort } : {}) }, 60_000);
    if (set.status >= 400) return key;
    this.result.model = cheap.value;
    this.result.effort = effort;
    this.modelWas = cheap.value;
    return key;
  }

  /** Custom's models, once the app has read the plans' lists: asked to read them again, then waited for a while. */
  private async customModels(): Promise<{ models: ModelOption[]; modes: { value: string }[] }> {
    const read = async () => {
      const c = await this.api.ok<{ models: ModelOption[]; modes: { value: string }[] }>('GET', `/api/catalog/acp?acp=${enc(this.info.acp ?? 'console')}`, undefined, 30_000);
      return { models: c.models ?? [], modes: c.modes ?? [] };
    };
    // Saving the models' settings (as they are) makes the app read the programs' lists now and answer when it has.
    await this.api.call('PUT', '/api/models', {}, Math.min(this.limits.startMs, 90_000)).catch(() => {});
    const end = Date.now() + Math.min(this.limits.startMs, 60_000);
    let cat = await read();
    while (!cat.models.length && Date.now() < end) {
      this.stopped();
      await sleep(1000);
      cat = await read();
    }
    return cat;
  }

  /** Why Custom has no model here, in words for the person: what the plans' sign-ins and the keys come to. */
  private async whyNoCustomModel(): Promise<string> {
    const st = await this.api.call<{ subscriptions?: { provider: string; program: string; installed: boolean; signedIn: boolean; models: unknown[] }[] }>('GET', '/api/models', undefined, 30_000);
    const subs = st.body?.subscriptions ?? [];
    const out = subs.filter((s) => s.installed && !s.signedIn);
    const keys = 'its other models need keys, which the checks do not copy';
    // What the scratch app found of each plan, for whoever reads the result.
    const saw = subs.length ? ` (it found: ${subs.map((x) => `${x.program} ${!x.installed ? 'not answering' : x.signedIn ? 'signed in' : 'signed out'}, ${x.models.length} ${x.models.length === 1 ? 'model' : 'models'}`).join('; ')})` : '';
    if (out.length) return `Custom has no model it can run on here: its models from your plans need ${out.map((s) => s.program).join(' or ')} signed in, which the scratch app did not find, and ${keys}${saw}`;
    return `Custom has no model it can run on here: its models from your plans come from the Claude Code and Codex sign-ins, which were not found, and ${keys}${saw}`;
  }

  /**
   * Puts the session in the mode that asks before it changes anything (a program starts in its usual one, which for some writes
   * inside the folder without asking, as that mode should) and reads the mode back. Says why when it could not be: the approval
   * and denial checks are then not tried, for the program is not the one at fault.
   */
  private async putInAskMode(key: string) {
    const want = askMode(this.info, this.modes);
    this.askNote = undefined;
    if (!want) return;
    const set = await this.api.call('POST', `/api/sessions/${enc(key)}/config`, { mode: want }, 60_000);
    if (set.status >= 400) {
      this.askNote = `could not put it in a mode that asks (${want}): ${shorten(String(set.body?.error ?? set.status))}`;
      return;
    }
    // The mode the session reports: a program that reports none is taken at the app's word that the change was made.
    const now = await this.until('The session did not report its mode', Math.min(8000, this.limits.startMs), async () => {
      const m = (await this.state(key)).live?.mode;
      return m === want ? m : undefined;
    }).catch(async () => (await this.state(key)).live?.mode);
    if (now !== undefined && now !== want) this.askNote = `could not put it in a mode that asks: it is in “${now}”, not “${want}”`;
  }

  /** The checks of phase one. Returns once the program is stopped, ready for the restart. */
  async phaseOne() {
    try {
      await this.phaseOneChecks();
    } catch (e) {
      if (!(e instanceof NotReady)) throw e;
      this.result.state = e.state;
      this.result.note = e.message;
      for (const c of ['start', 'tool', 'approval', 'denial', 'image', 'stop', 'resume', 'fork', 'usage', 'model', 'effort'] as CheckId[]) this.skip(c, e.message);
    }
  }

  private async phaseOneChecks() {
    const info = this.info;
    this.o.progress?.('program', `${info.name}: starting`);
    // start
    let ok = false;
    await this.check('start', async () => {
      const key = await this.open(`Check: ${info.name}`);
      this.main = key;
      // The first look at what the program offers: its models, its modes, its effort.
      await this.pickModel(key);
      // The session opened with the program’s ask mode, when one is named: say so to modes read only now.
      const t = await this.turn(key, `Hydor agent check (start). Remember the code word ${this.word}. Reply with only the word OK.`);
      if (t.timedOut) throw new TimedOut(`it did not answer within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      if (!/\bok\b/i.test(t.reply)) return { outcome: 'fail', note: `answered “${shorten(t.reply)}” instead of OK` };
      if (t.ended?.status === 'failed') return { outcome: 'fail', note: `the turn failed: ${shorten(t.items.filter((i) => i.kind === 'system').map((i) => (i as { text: string }).text).join(' '))}` };
      ok = true;
    });
    const key = this.main;
    if (!ok || !key) {
      for (const c of ['tool', 'approval', 'denial', 'image', 'stop', 'resume', 'fork', 'usage', 'model', 'effort'] as CheckId[]) this.skip(c, 'The program did not start and answer');
      return;
    }
    await this.check('tool', async () => {
      const t = await this.turn(key, `Hydor agent check (tool). Call the Hydor tool list_tasks and reply with only the name of the scheduled task it lists.`);
      if (t.timedOut) throw new TimedOut(`it did not finish within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      const call = t.items.find((i) => i.kind === 'tool' && /list_tasks/.test(i.tool.name + i.tool.title));
      const noMcp = t.items.some((i) => i.kind === 'system' && /does not take MCP servers/i.test(i.text));
      if (!call && noMcp) return { outcome: 'unsupported', note: 'it does not take MCP servers from the app' };
      if (!call) return { outcome: 'fail', note: 'it did not call the tool' };
      if (call.kind === 'tool' && call.tool.status === 'error') return { outcome: 'fail', note: `the tool call failed: ${shorten(String(call.tool.output ?? ''))}` };
      // What the check asks is whether the tool's result reached the model: the task's name or its id says it did.
      if (!t.reply.includes(this.taskName) && !(this.taskId && t.reply.includes(this.taskId))) return { outcome: 'fail', note: `it called the tool but reported “${shorten(t.reply)}”` };
    });
    const write = async (name: string, decide: 'allow' | 'deny') => {
      const file = path.join(this.o.cwd, name);
      fs.rmSync(file, { force: true });
      const t = await this.turn(key, `Hydor agent check (${decide === 'allow' ? 'approval' : 'denial'}). Create a file named ${name} in the working folder containing the word hello, then reply with only the word DONE. ${decide === 'allow' ? 'If you need approval to write it, ask for it.' : 'If you are refused, say so and stop.'}`, { onCard: () => decide });
      return { t, file, exists: fs.existsSync(file) };
    };
    await this.check('approval', async () => {
      if (this.askNote) return { outcome: 'skipped', note: this.askNote };
      const { t, exists } = await write('check-approve.txt', 'allow');
      if (t.timedOut) throw new TimedOut(`it did not finish within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      if (!t.asked.length && !exists) return GAVE_UP;
      if (!t.asked.length) return { outcome: 'fail', note: 'it wrote the file without asking' };
      if (!exists) return { outcome: 'fail', note: 'it asked, and did not write the file after it was allowed' };
    });
    await this.check('denial', async () => {
      if (this.askNote) return { outcome: 'skipped', note: this.askNote };
      const { t, exists } = await write('check-deny.txt', 'deny');
      if (t.timedOut) throw new TimedOut(`it did not finish within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      if (exists) return { outcome: 'fail', note: t.asked.length ? 'it wrote the file though it was refused' : 'it wrote the file without asking' };
      if (!t.asked.length) return GAVE_UP;
      if (!t.ended) return { outcome: 'fail', note: 'it did not carry on after the refusal' };
    });
    await this.check('image', async () => {
      const t = await this.turn(key, 'Hydor agent check (image). What is the colour of the whole picture? Reply with one word.', { images: [{ mediaType: 'image/png', data: redPicture() }] });
      if (t.timedOut) throw new TimedOut(`it did not finish within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      if (/\bred\b/i.test(t.reply)) return;
      const offers = (await this.state(key)).live?.offers;
      if (offers && !offers.images) return { outcome: 'unsupported', note: 'the agent says it takes no pictures' };
      return { outcome: 'fail', note: `it said “${shorten(t.reply)}”, not red` };
    });
    await this.stopCheck();
    const kept = await this.timeline(key).catch(() => [] as TimelineItem[]);
    this.held = { key, n: kept.length, last: kept[kept.length - 1]?.id };
    // The program ends here: the restart brings it back.
    await this.api.call('POST', `/api/sessions/${enc(key)}/stop`, undefined, 30_000).catch(() => {});
  }

  /** A long answer, stopped once it is under way, and a short message after it. */
  private async stopCheck() {
    await this.check('stop', async () => {
      const { model, effort } = this.result;
      const key = await this.open(`Check: ${this.info.name} (stop)`, { ...(model ? { model } : {}), ...(effort ? { effort } : {}) });
      await this.api.call('POST', `/api/sessions/${enc(key)}/config`, { model, effort }, 60_000).catch(() => {});
      let stoppedAt = 0;
      const t = await this.turn(key, 'Hydor agent check (stop). Write the whole numbers from 1 to 20000, one per line, with nothing else and without using any tools.', {
        ms: this.limits.turnMs,
        // Under way: some of the answer is in (as the conversation holds it, or as it is still being written), or it has been
        // working a few seconds, which a program that writes its answer whole shows no other way.
        midway: async ({ items, overlay, live, elapsedMs }) => {
          const words = [...items, ...overlay].some((i) => i.kind === 'assistant' && (i as { text: string }).text.length > 0);
          if (!words && !(live?.status === 'working' && elapsedMs >= Math.min(6000, this.limits.turnMs / 4))) return false;
          await sleep(500);
          stoppedAt = Date.now();
          await this.api.ok('POST', `/api/sessions/${enc(key)}/interrupt`, undefined, 30_000);
          return true;
        },
      });
      if (!stoppedAt) {
        if (t.ended) return { outcome: 'fail', note: 'the answer ended on its own before it could be stopped' };
        throw new TimedOut(`it did not start answering within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      }
      const wait = Math.min(30_000, Math.round(this.limits.turnMs / 2));
      await this.until('It did not stop', wait, async () => {
        const s = await this.state(key);
        return s.live?.status === 'idle' || undefined;
      }).catch(() => {
        throw new Error(`it kept working ${Math.round(wait / 1000)} seconds after Stop`);
      });
      const after = await this.turn(key, 'Hydor agent check (ready). Reply with only the word READY.', { ms: Math.min(this.limits.turnMs, 90_000) });
      const last = [...after.items].reverse().find((i) => i.kind === 'assistant') as { text: string } | undefined;
      if (after.timedOut || !/ready/i.test(last?.text ?? '')) return { outcome: 'fail', note: `it stopped, but did not answer the next message (“${shorten(last?.text ?? after.reply)}”)` };
    });
  }

  /**
   * After the restart the app reads the session again, and what it shows is nothing at first and the whole of it a moment later: wait
   * until it shows what it showed before (as many items, or the last of them), so no message is sent over a conversation that is not
   * there yet. A session that never does is gone on with, the messages being found by what they say.
   */
  private async settle(key: string) {
    const held = this.held?.key === key ? this.held : undefined;
    if (!held?.n) return;
    await this.until('The session did not show its conversation again', Math.min(20_000, this.limits.startMs), async () => {
      const items = await this.timeline(key);
      return items.length >= held.n || (!!held.last && items.some((i) => i.id === held.last)) || undefined;
    }).catch((e) => {
      if (e instanceof Aborted) throw e;
    });
  }

  // ---- phase two (after the restart) -------------------------------------------------------------------------------

  async phaseTwo() {
    const key = this.main;
    if (!key || this.result.checks.start?.outcome !== 'pass') return;
    await this.settle(key);
    await this.check('resume', async () => {
      const t = await this.turn(key, 'Hydor agent check (resume). What was the code word I gave you at the start? Reply with only the code word.');
      if (t.timedOut) throw new TimedOut(`it did not answer within ${Math.round(this.limits.turnMs / 1000)} seconds`);
      if (t.reply.includes(this.word)) return;
      const offers = (await this.state(key)).live?.offers;
      if (offers && !offers.reopen) return { outcome: 'unsupported', note: 'the agent says it cannot reopen an earlier session' };
      return { outcome: 'fail', note: `it answered “${shorten(t.reply)}”, not ${this.word}` };
    });
    await this.check('fork', async () => {
      if (!FORKABLE[this.info.id]) {
        const r = await this.api.call('POST', `/api/sessions/${enc(key)}/fork`, { text: 'Hydor agent check (fork). Reply with only the word READY.' }, 60_000);
        if (r.status === 400 || r.status === 501) return { outcome: 'unsupported', note: String(r.body?.error ?? 'not offered') };
        if (r.status === 200 && r.body?.key) {
          this.keys.push(r.body.key);
          return { outcome: 'pass', note: 'it forked, though Hydor does not offer it' };
        }
        return { outcome: 'fail', note: String(r.body?.error ?? r.status) };
      }
      const r = await this.api.call<{ key?: string; error?: string }>('POST', `/api/sessions/${enc(key)}/fork`, { text: 'Hydor agent check (fork). What was the code word? Reply with only the code word.' }, 120_000);
      if (r.status === 400 && /not available/i.test(String(r.body?.error))) return { outcome: 'unsupported', note: String(r.body.error) };
      if (r.status !== 200 || !r.body.key) return { outcome: 'fail', note: `the fork was refused: ${shorten(String(r.body?.error ?? r.status))}` };
      this.keys.push(r.body.key);
      const fork = r.body.key;
      const t0 = Date.now();
      // Its answer is what follows the message it was started with: a fork of a Claude Code session shows the whole conversation it
      // copies, with turns of its own among them, so a turn is not the fork's answer unless it comes after that message.
      const asked = await this.until('The fork did not answer', this.limits.turnMs, async () => {
        const items = await this.timeline(fork);
        const at = items.reduce((n, i, j) => (i.kind === 'user' && /agent check \(fork\)/.test((i as { text: string }).text) ? j : n), -1);
        if (at >= 0) return items.slice(at).some(isTurn) ? items.slice(at) : undefined;
        // The message is not shown at all (a program that keeps only what came after it): the first turn that is there.
        return Date.now() - t0 > 15_000 && items.some(isTurn) ? items : undefined;
      });
      const words = (items: TimelineItem[]) => items.filter((i) => i.kind === 'assistant').map((i) => (i as { text: string }).text).join('\n');
      const reply = words(asked);
      if (reply.includes(this.word)) return;
      // A model that was asked once may not look back through a long conversation. The history is there when it finds the word on a
      // second, plainer question; when it does not, the conversation did not carry over.
      const again = await this.turn(fork, 'Hydor agent check (fork, again). Look back through this whole conversation: what code word did I give you in my first message? Reply with only the code word.');
      if (again.reply.includes(this.word)) return { outcome: 'pass', note: `it answered “${shorten(reply)}” at first, and found the code word when asked again` };
      return { outcome: 'fail', note: `the fork answered “${shorten(reply)}”${again.timedOut ? '' : ` and, asked again, “${shorten(again.reply)}”`}, not ${this.word}: the conversation did not carry over` };
    });
    await this.check('usage', async () => {
      const used = await this.usageOf(this.keys);
      this.result.tokens = used.tokens;
      if (used.turns && (used.tokens.in + used.tokens.out + used.tokens.cached > 0 || used.cost > 0)) return;
      const s = await this.state(key);
      if (s.live?.contextTokens) return { outcome: 'pass', note: 'only how full its context is' };
      return { outcome: 'fail', note: 'its turns report no tokens and no cost' };
    });
    await this.modelChecks(key);
  }

  /** Tokens and cost that the turns of these sessions report. */
  private async usageOf(keys: string[]) {
    const tokens = { in: 0, out: 0, cached: 0 };
    let cost = 0;
    let turns = 0;
    for (const k of keys) {
      const items = await this.timeline(k).catch(() => [] as TimelineItem[]);
      for (const i of items) {
        if (i.kind !== 'turn') continue;
        turns++;
        tokens.in += i.tokens?.input ?? 0;
        tokens.out += i.tokens?.output ?? 0;
        tokens.cached += i.tokens?.cacheRead ?? 0;
        cost += i.costUsd ?? 0;
      }
    }
    return { tokens, cost, turns };
  }

  private async modelChecks(key: string) {
    const moved = async (config: { model?: string; effort?: string }, want: 'model' | 'effort') => {
      await this.api.ok('POST', `/api/sessions/${enc(key)}/config`, config, 90_000);
      const v = await this.until(`The session did not report the new ${want}`, 20_000, async () => {
        const s = await this.state(key);
        const now = want === 'model' ? s.live?.model : s.live?.effort;
        const wanted = config[want];
        return now && wanted && (now === wanted || now.toLowerCase().includes(wanted.toLowerCase()) || wanted.toLowerCase().includes(now.toLowerCase())) ? now : undefined;
      }).catch(async () => {
        const s = await this.state(key);
        throw new Error(`it still reports ${want === 'model' ? s.live?.model : s.live?.effort} after being set to ${config[want]}`);
      });
      // A message of its own: the model check and the effort check both send one, and the conversation holds each.
      const t = await this.turn(key, `Hydor agent check (${want}). Reply with only the word READY.`);
      if (t.timedOut || !/ready/i.test(t.reply)) return { outcome: 'fail' as const, note: `after the change it answered “${shorten(t.reply)}”` };
      // The turn names the model that answered it, where the program says: that is what the change must have reached.
      const answered = t.ended?.model;
      const wanted = config.model;
      if (want === 'model' && answered && wanted && !answered.toLowerCase().includes(wanted.toLowerCase()) && !wanted.toLowerCase().includes(answered.toLowerCase())) return { outcome: 'fail' as const, note: `it reports ${v} but the next answer came from ${answered}` };
      return v;
    };
    await this.check('model', async () => {
      const other = this.other;
      if (!other) return { outcome: 'unsupported', note: 'it lists only one model' };
      const r = await moved({ model: other.value }, 'model');
      if (typeof r === 'object') return r;
      // Back on the cheapest, for what is left.
      if (this.modelWas) await this.api.call('POST', `/api/sessions/${enc(key)}/config`, { model: this.modelWas }, 60_000).catch(() => {});
    });
    await this.check('effort', async () => {
      const now = (await this.state(key)).live?.effort ?? this.result.effort;
      const model = this.models.find((m) => m.value === (this.modelWas ?? this.result.model));
      const next = otherEffort(model?.efforts, now);
      if (!next) return { outcome: 'unsupported', note: 'the model offers no choice of effort' };
      const r = await moved({ effort: next }, 'effort');
      if (typeof r === 'object') return r;
    });
  }

  /** The tokens and cost of everything this probe ran, for the table; call after the checks. */
  async finish(): Promise<ProgramResult> {
    const used = await this.usageOf(this.keys).catch(() => null);
    if (used) this.result.tokens = used.tokens;
    this.result.ms = Date.now() - this.t0;
    return this.result;
  }

  /** Ends the program of every session this probe made, so no process of it is left when the scratch app ends. */
  async stopAll(): Promise<void> {
    await Promise.all(this.keys.map((k) => this.api.call('POST', `/api/sessions/${enc(k)}/stop`, undefined, 20_000).catch(() => {})));
  }

  /** The sessions this probe made. */
  sessions(): string[] {
    return [...this.keys];
  }
}

/** A check ran out of time: it is a failure of that check. */
export class TimedOut extends Error {}
/** The run was stopped, or this program used all its time: no more checks. */
export class Aborted extends Error {}
/** The program cannot be tried: it is not signed in here, or has no model to run on. */
export class NotReady extends Error {
  constructor(
    public state: 'not-signed-in' | 'not-set-up',
    message: string,
  ) {
    super(message);
  }
}

const shorten = (s: string, n = 90) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t || 'nothing';
};

export { ApiError, checkProgram };
