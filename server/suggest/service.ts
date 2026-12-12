// Word suggestions on the server: one connection to the Grayling engine on this computer (the `grayling` program, shared by every
// program that uses it, so that it never runs twice), made the first time suggestions are wanted (a message box used, or the
// switch turned on) and at start when they were wanted before. The engine does the work (sets itself up, runs the models, learns);
// this is Hydor's part: its own settings, the switches that decide what is asked, the state the pages show, the chat sessions fed
// to the engine's cache, the texts it learns from (texts.ts), and the program it claims, so that Grayling's desktop app leaves
// Hydor's own windows alone. docs/plans/word-suggestions.md says what it does; the engine's own documents say how.
import crypto from 'node:crypto';
import path from 'node:path';
import {
  connect,
  GRAYLING_SETTING_DEFAULTS,
  GraylingError,
  installProgram,
  optionsFor,
  suggestState,
  type Grayling,
  type GraylingState,
  type InstallProgress,
  type TextsJob,
  type Timeouts,
} from 'grayling/node';
import { SENTENCE_BEFORE_MAX, SENTENCE_MAX, SUGGEST_COUNT_KEYS, type SentenceAnswer, type SentenceRequest, type SuggestCounts, type SuggestJudged, type SuggestRequest, type SuggestResponse, type SuggestSettings, type SuggestState, type SuggestThresholds, type SuggestUsage } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { ownWords } from '../memory/learn.ts';
import { adopt } from './adopt.ts';
import { ENGINE_KEYS, merge, readSettings, splitPatch, writeSettings } from './settings.ts';
import { writeTexts } from './texts.ts';

/**
 * When word suggestions were first wanted: a message box used (warm or a request) or the switch turned on. On by default,
 * they set themselves up only from then on, so a server nobody types on (headless, Docker) downloads nothing and starts no
 * engine, and the small model is never personalised for hours on a computer whose person never used them.
 */
const USED_KEY = 'suggest.used';
/**
 * How long the n-th failure in a row waits to be tried again: ten minutes, doubled each time, at most a day. A connection that
 * cannot be made (no program, the engine would not start) would otherwise start again with every request that wants it.
 */
export const retryAfter = (n: number) => Math.min(10 * 60_000 * 2 ** Math.max(0, n - 1), 24 * 3600_000);
/** The program Hydor's suggestions are claimed under, so that Grayling's desktop app shows none of its own over Hydor's windows. */
export const CLAIM = { bundle: 'com.hydor.app', exe: 'Hydor', wmClass: 'hydor' };

/** For tests: the program a connection starts the engine with when its options name none (left out: the client finds it, as the grayling
 * package installs it for this system; null: none, so that no engine is started). */
export const testing: { program?: string | null } = {};
/** How long a program that starts the engine waits before the first connection at start (the server's start is not slowed). */
const START_DELAY_MS = 5000;

const WAITING = 'Sets itself up the first time you type in a message box (it downloads about 1.2 GB)';

/** A correction the engine gave up because a suggestion came (`busy`) is asked again this many times, after this long. */
export const CORRECT_RETRIES = 1;
export const CORRECT_RETRY_MS = 300;

/** Off for good on this run: HYDOR_SUGGEST=off (a server that never sets up suggestions), or GRAYLING=off (the engine is off). */
export const suggestDisabled = () => process.env.HYDOR_SUGGEST === 'off' || process.env.GRAYLING === 'off';

/**
 * The environment the engine and its program are given: this one's, with what the older HYDOR_SUGGEST_* variables said passed on
 * as the engine's own (a name the engine has already is kept).
 */
export function engineEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out = { ...env };
  for (const [from, to] of [['HYDOR_SUGGEST_MODEL_DIR', 'GRAYLING_MODEL_DIR'], ['HYDOR_SUGGEST_GGUF', 'GRAYLING_GGUF'], ['HYDOR_SUGGEST_LLAMA_SERVER', 'GRAYLING_LLAMA_SERVER'], ['HYDOR_SUGGEST_GPUS', 'GRAYLING_GPUS'], ['HYDOR_SUGGEST_NVIDIA_SMI', 'GRAYLING_NVIDIA_SMI']] as const) {
    if (env[from] && !env[to]) out[to] = env[from];
  }
  return out;
}

/** The data folders Hydor uses when none is given (the older names too). */
const defaultDataDirs = () => ['.hydor', '.naget-agent', '.web-agent'].map((d) => path.join(config.home, d));

/**
 * Which copy of Hydor this is, for the engine: none for the default data folder, else a short hash of the folder, so that two
 * Hydors share one engine but keep their own counts, sessions and texts.
 */
export function instanceOf(dataDir = config.dataDir): string {
  const dir = path.resolve(dataDir);
  if (defaultDataDirs().includes(dir)) return '';
  return crypto.createHash('sha256').update(dir).digest('hex').slice(0, 8);
}

const noCounts = (): SuggestCounts => Object.fromEntries(SUGGEST_COUNT_KEYS.map((k) => [k, 0])) as unknown as SuggestCounts;

/** What the pages show while the engine cannot be asked: the defaults, and nothing counted. */
function placeholder(): GraylingState {
  const zero: SuggestUsage = { since: Date.now(), total: noCounts(), today: noCounts(), week: noCounts() };
  return {
    settings: { ...GRAYLING_SETTING_DEFAULTS },
    status: { state: 'waiting', llm: { state: 'off' }, model: { kind: 'base' }, training: { state: 'idle' }, usage: zero, thresholds: { judged: 0, needed: 0, fitted: false }, kept: 0, engine: '' },
  };
}

/** The engine's error as the 4xx or 5xx the routes answer. */
export function httpError(e: unknown): HttpError {
  if (e instanceof HttpError) return e;
  if (e instanceof GraylingError) {
    if (e.code === 'bad') return new HttpError(400, e.message);
    if (e.code === 'cannot') return new HttpError(409, e.message);
    return new HttpError(503, `Word suggestions are not available: ${e.message}`);
  }
  return new HttpError(500, (e as Error)?.message ?? String(e));
}

export interface ServiceOptions {
  /** The data folder this Hydor keeps (the instance's name comes from it). */
  dataDir?: string;
  /** The environment the engine is found and started with (default: this process's, with the older names passed on). */
  env?: NodeJS.ProcessEnv;
  /** For a test: the waits of the connection. */
  timeouts?: Partial<Timeouts>;
  /** For a test: the program the engine is started with (default: the client finds it; null: none). */
  program?: string | null;
  /** For a test: gets the engine's program (default: Grayling's `installProgram`). */
  installProgram?: (o: { env: NodeJS.ProcessEnv; signal: AbortSignal }) => Promise<string>;
}

export class SuggestService {
  private own: SuggestSettings;
  private g: Grayling | null = null;
  private connecting: Promise<Grayling | null> | null = null;
  private host: GraylingState | null = null;
  private failure: { why: string; at: number } | null = null;
  /** Failures in a row since it last worked: each waits twice as long as the one before to be tried again (retryAfter). */
  private failedTimes = 0;
  private installing: string | null = null;
  private abort = new AbortController();
  private notifyTimer?: NodeJS.Timeout;
  private startTimer?: NodeJS.Timeout;
  private lastRequest = 0;
  private lastProvide = 0;
  private usedAt: number | null = null;
  private sent = new Map<string, { n: number; m: number }>();
  private offs: (() => void)[] = [];
  private stopped = false;
  readonly instance: string;

  constructor(
    private db: DB,
    private broadcast: (state: SuggestState) => void = () => {},
    private o: ServiceOptions = {},
  ) {
    this.own = readSettings(db);
    this.instance = instanceOf(o.dataDir);
  }

  /** The settings now: Hydor's own, and the engine's as it last said them. */
  get settings(): SuggestSettings {
    return this.merged();
  }

  private merged(): SuggestSettings {
    const s: SuggestSettings = { ...this.own, where: { ...this.own.where }, sources: { ...this.own.sources } };
    const host = this.host?.settings;
    if (host) for (const k of ENGINE_KEYS) (s as unknown as Record<string, unknown>)[k] = host[k as keyof typeof host];
    return s;
  }

  /** Whether the engine is connected now. */
  get connected(): boolean {
    return !!this.g?.connected;
  }

  /** The connection, for a test. */
  get grayling(): Grayling | null {
    return this.g;
  }

  // ---- the state ------------------------------------------------------------------------------------------------

  private changed() {
    if (this.notifyTimer || this.stopped) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = undefined;
      try {
        this.broadcast(this.state());
      } catch {}
    }, 150);
    this.notifyTimer.unref?.();
  }

  /** Whether word suggestions were ever wanted here (USED_KEY). */
  private used(): boolean {
    if (this.usedAt === null) this.usedAt = Number(kvGet(this.db, USED_KEY)) || 0;
    return this.usedAt > 0;
  }

  /** They are wanted: from now on they set themselves up at start. */
  private markUsed() {
    if (this.used()) return;
    this.usedAt = Date.now();
    kvSet(this.db, USED_KEY, String(this.usedAt));
  }

  state(): SuggestState {
    const s = this.merged();
    // (The package's state keeps every setting it is given, Hydor's own `fixSentences` too.)
    const base = suggestState(this.host ?? placeholder(), s) as SuggestState;
    if (!s.enabled) return base;
    const status = { ...base.status };
    if (suggestDisabled()) {
      Object.assign(status, { state: 'off', detail: process.env.GRAYLING === 'off' && process.env.HYDOR_SUGGEST !== 'off' ? 'Word suggestions are off on this computer (GRAYLING=off)' : 'Word suggestions are off on this server (HYDOR_SUGGEST=off)' });
    } else if (this.installing) Object.assign(status, { state: 'setting-up', detail: this.installing });
    else if (this.failure) Object.assign(status, { state: 'failed', detail: this.failure.why });
    else if (!this.g) {
      if (this.used()) Object.assign(status, { state: 'setting-up', detail: 'Getting ready' });
      else Object.assign(status, { state: 'waiting', detail: WAITING });
    }
    return { settings: base.settings, status };
  }

  /** The state with what the engine says now (when it is there to ask). */
  async refresh(): Promise<SuggestState> {
    const g = this.g;
    if (g?.connected) {
      try {
        this.host = await g.state();
      } catch {}
    }
    return this.state();
  }

  // ---- connecting -----------------------------------------------------------------------------------------------

  /** Connected to the engine (made if need be, and tried again after a failure only when its wait is over): null when it cannot be. */
  private attach(force = false): Promise<Grayling | null> {
    if (this.g) return Promise.resolve(this.g);
    if ((!this.own.enabled && !force) || suggestDisabled() || this.stopped) return Promise.resolve(null);
    if (this.failure && Date.now() - this.failure.at < retryAfter(this.failedTimes)) return Promise.resolve(null);
    this.connecting ??= this.open().finally(() => {
      this.connecting = null;
      this.installing = null;
      this.changed();
    });
    return this.connecting;
  }

  private fail(why: string) {
    this.failure = { why, at: Date.now() };
    this.failedTimes++;
    this.changed();
  }

  private async open(): Promise<Grayling | null> {
    const signal = this.abort.signal;
    const env = this.o.env ?? engineEnv();
    try {
      // The program is found, or (an engine that runs already serves as well) got in the background, or downloaded first: the client does it.
      let connected = false;
      const g = await connect({
        client: 'hydor',
        instance: this.instance,
        clientVersion: config.version,
        env,
        ...(this.o.program !== undefined ? { program: this.o.program } : testing.program !== undefined ? { program: testing.program } : {}),
        ...(this.o.timeouts ? { timeouts: this.o.timeouts } : {}),
        // (GRAYLING_INSTALL=off: the program is never downloaded, for a server that must not, and for tests.)
        ...(process.env.GRAYLING_INSTALL === 'off'
          ? {}
          : {
              install: {
                signal,
                progress: (p: InstallProgress) => {
                  if (connected) return;
                  const mb = (n: number) => Math.round(n / 2 ** 20);
                  this.installing = p.phase === 'download' ? `Downloading Grayling: ${mb(p.received)} of ${mb(p.total)} MB` : 'Getting ready';
                  this.changed();
                },
              },
            }),
      });
      connected = true;
      this.installing = null;
      this.failure = null;
      this.failedTimes = 0;
      // (The client says at once when the engine goes: a `failed` state; and the real one when it is back.)
      this.offs.push(
        g.on('state', (s) => {
          this.host = s;
          this.changed();
        }),
      );
      // Connected to an engine another program started, with no program of its own: when that engine goes (the person quit Grayling's
      // app) there is nothing to start one with. The program is got then, if the background download of the client has not got it.
      this.offs.push(g.on('disconnect', () => void this.getProgram(g, env)));
      // What this connection tells the engine: the program it claims, and the texts it can give for learning.
      await g.claim([CLAIM]);
      await g.provide((job) => this.texts(job), Date.now());
      // What an older Hydor kept goes over first, once (the engine takes what it has none of): before a first suggestion asks the
      // engine to set itself up, which would download what is there already.
      try {
        await adopt(g, this.db, { dataDir: this.o.dataDir });
      } catch (e) {
        console.warn(`[suggest] bringing over what an earlier version kept: ${(e as Error).message}`);
      }
      if (signal.aborted || this.stopped) {
        await g.close();
        return null;
      }
      this.g = g;
      this.host = await g.state();
      this.changed();
      return g;
    } catch (e) {
      if (!signal.aborted) this.fail(e instanceof GraylingError ? e.message : ((e as Error)?.message ?? String(e)));
      return null;
    }
  }

  private gettingProgram = false;

  /** The engine this connection used has gone and there is no program here to start one: get it, and the connection starts one with it. */
  private async getProgram(g: Grayling, env: NodeJS.ProcessEnv) {
    if (this.gettingProgram || this.stopped || this.g !== g || g.hasProgram) return;
    if (!this.o.installProgram && process.env.GRAYLING_INSTALL === 'off') return;
    this.gettingProgram = true;
    try {
      const program = await (this.o.installProgram ?? ((o) => installProgram(o)))({ env, signal: this.abort.signal });
      if (!this.stopped && this.g === g && !g.hasProgram) g.setProgram(program);
    } catch (e) {
      if (!this.abort.signal.aborted) console.warn(`[suggest] getting the engine's program: ${(e as Error).message}`);
    } finally {
      this.gettingProgram = false;
    }
  }

  /** What the engine asks for when it learns: the person's texts, in the file it names. */
  private async texts(job: TextsJob) {
    const s = this.own;
    if (!s.enabled) return { user: 0, agent: 0, doc: 0, fresh: 0 };
    const n = await writeTexts(this.db, job.file, { since: job.since, until: job.until, sources: s.sources, freshSince: job.freshSince });
    return { user: n.user, agent: n.agent, doc: n.doc, fresh: n.fresh ?? 0 };
  }

  // ---- what it did ----------------------------------------------------------------------------------------------

  /** Adds the counts the page sent (checked by `cleanUsage` and `cleanJudged`): nothing is broadcast, the page reads them when it needs them. */
  async addUsage(c: Partial<SuggestCounts>, judged: SuggestJudged = {}): Promise<{ usage: SuggestUsage; thresholds: SuggestThresholds }> {
    const g = this.g;
    if (!g) throw new HttpError(503, 'Word suggestions are not running yet');
    try {
      return await g.usage(c, Object.keys(judged).length ? judged : undefined);
    } catch (e) {
      throw httpError(e);
    }
  }

  /** Starts the counts again from nothing, and what was judged with them. */
  async resetUsage(): Promise<SuggestState> {
    return this.viaHost((g) => g.resetUsage());
  }

  /** Keeps a word as typed (checked by `cleanWord`): it is never a fix again, in any program. Returns how many are kept now. */
  async keep(word: string): Promise<number> {
    const g = this.g ?? (await this.attach());
    if (!g) throw new HttpError(503, this.failure?.why ?? 'Word suggestions are not running yet');
    try {
      return await g.keep(word);
    } catch (e) {
      throw httpError(e);
    }
  }

  /** Forgets the words kept as typed. */
  async forgetKept(): Promise<SuggestState> {
    return this.viaHost((g) => g.forgetKept());
  }

  /** Asks the engine, and gives the state it answers with. */
  private async viaHost(f: (g: Grayling) => Promise<GraylingState>): Promise<SuggestState> {
    const g = this.g ?? (await this.attach());
    if (!g) throw new HttpError(503, this.failure?.why ?? 'Word suggestions are not running yet');
    try {
      this.host = await f(g);
    } catch (e) {
      throw httpError(e);
    }
    this.changed();
    return this.state();
  }

  // ---- the settings ---------------------------------------------------------------------------------------------

  /** Changes settings (a part of them): checked; Hydor's own are kept here, the engine's go to the engine. */
  async configure(patch: unknown): Promise<SuggestState> {
    const before = this.merged();
    const next = merge(before, patch, true);
    const { engine } = splitPatch((patch ?? {}) as Record<string, unknown>);
    if (Object.keys(engine).length) {
      // The engine checks them again, and is shared by every program that uses it.
      const g = this.g ?? (await this.attach(true));
      if (!g) throw new HttpError(503, `The Grayling engine is not reachable: ${this.failure?.why ?? 'it could not be started'}`);
      try {
        this.host = await g.set(Object.fromEntries(Object.keys(engine).map((k) => [k, (next as unknown as Record<string, unknown>)[k]])));
      } catch (e) {
        throw httpError(e);
      }
    }
    writeSettings(this.db, next);
    this.own = { ...next, where: { ...next.where }, sources: { ...next.sources } };
    if (before.enabled && !next.enabled) await this.shutdown();
    else if (next.enabled && !before.enabled) {
      this.markUsed();
      this.failure = null;
      this.failedTimes = 0;
      this.abort = new AbortController();
      void this.attach();
    }
    this.changed();
    return this.state();
  }

  // ---- suggestions ----------------------------------------------------------------------------------------------

  /** Whether the surface is switched on in the settings. */
  surfaceOn(surface: SuggestRequest['surface']): boolean {
    const w = this.own.where;
    return surface === 'chat' ? w.chat : surface === 'doc' ? w.docs : w.other || w.notes;
  }

  /** A suggestion for the text, or null: off, not ready (the engine starts now), cancelled by a newer one, or too late. */
  async suggest(req: SuggestRequest, signal?: AbortSignal): Promise<SuggestResponse | null> {
    const s = this.own;
    if (suggestDisabled()) return null;
    // Nothing to work out: off, off where it was asked, inside a text with that turned off, or a fix alone with fixing turned off.
    const options = optionsFor(s, req);
    if (!options) return null;
    this.markUsed();
    this.lastRequest = Date.now();
    const g = this.g;
    if (!g) {
      void this.attach();
      return null;
    }
    // The person is typing: said to the engine (at most every few seconds; it does not learn while they type).
    if (this.lastRequest - this.lastProvide > 5000) {
      this.lastProvide = this.lastRequest;
      void g.provide((job) => this.texts(job), this.lastRequest).catch(() => {});
    }
    if (req.surface === 'chat' && req.session && (s.sessionCache || s.fixTypos)) this.feedSession(g, req.session);
    try {
      return await g.suggest({ ...req, ...options }, { signal, tab: req.client });
    } catch {
      return null;
    }
  }

  /**
   * Whole sentences (a preview): the sentence the person has just finished, corrected (each change shown only where the model is sure of it), or
   * null: off (`fixSentences` is off until it is turned on), off where it was asked, not ready (the engine starts now), nothing to fix, no
   * language model, or the page gave up on it (the text changed). Suggestions go first on the engine: a correction never makes one wait, and one
   * that comes while it is worked on stops it (`busy`), so it is asked once more after a moment. It has a tab of its own, so the next word's
   * suggestion of the same box never drops it.
   */
  async correct(req: SentenceRequest, signal?: AbortSignal): Promise<SentenceAnswer | null> {
    const s = this.own;
    if (suggestDisabled() || !s.enabled || !s.fixSentences || !this.surfaceOn(req.surface)) return null;
    this.markUsed();
    const g = this.g;
    if (!g) {
      void this.attach();
      return null;
    }
    const text = req.text.trim();
    if (!text || [...text].length > SENTENCE_MAX) return null;
    const before = req.before ? [...req.before].slice(-SENTENCE_BEFORE_MAX).join('') : '';
    const ask = { text, mode: 'fix' as const, ...(before ? { before } : {}), ...(req.lang ? { lang: req.lang } : {}) };
    const tab = req.client ? `${req.client}:sentence` : undefined;
    try {
      for (let tries = 0; ; tries++) {
        const out = await g.correctRaw(ask, { signal, tab });
        if (signal?.aborted) return null;
        if (out.response) {
          const r = out.response;
          if (!r.edits.length || r.text === text) return null;
          return { text: r.text, edits: r.edits.map(({ start, end, replacement, kind }) => ({ start, end, replacement, kind })) };
        }
        if (out.why !== 'busy' || tries >= CORRECT_RETRIES) return null;
        await new Promise((res) => setTimeout(res, CORRECT_RETRY_MS));
        if (signal?.aborted) return null;
      }
    } catch {
      return null;
    }
  }

  /** Gives the engine a chat session's earlier text for its cache: once, and again when the session has grown. */
  private feedSession(g: Grayling, key: string) {
    try {
      const r = this.db.prepare("select count(*) as n, coalesce(max(id), 0) as m from chunk_text where key = ? and kind in ('user', 'assistant')").get(key) as { n: number; m: number };
      if (!r.n) return;
      const had = this.sent.get(key);
      if (had && had.n === r.n && had.m === r.m) return;
      const rows = this.db.prepare("select kind, text from chunk_text where key = ? and kind in ('user', 'assistant') order by id desc limit 200").all(key) as { kind: string; text: string }[];
      const texts: string[] = [];
      // Which of them the person wrote: a word the agents wrote is no typo of theirs.
      const own: boolean[] = [];
      let room = 120_000;
      for (const row of rows) {
        const t = (row.kind === 'user' ? ownWords(row.text) : row.text).trim().slice(0, 4000);
        if (!t) continue;
        if (t.length > room) break;
        room -= t.length;
        texts.unshift(t);
        own.unshift(row.kind === 'user');
      }
      this.sent.set(key, { n: r.n, m: r.m });
      while (this.sent.size > 50) this.sent.delete(this.sent.keys().next().value!);
      if (texts.length) void g.session(key, texts, own).catch(() => {});
    } catch {}
  }

  /** A message box has the focus: what is set up starts now. */
  async warm(): Promise<SuggestState> {
    if (this.own.enabled && !suggestDisabled()) {
      this.markUsed();
      this.lastRequest = Date.now();
      const g = this.g;
      if (g) {
        try {
          this.host = await g.warm() ?? this.host;
        } catch {}
        this.changed();
      } else void this.attach();
    }
    return this.state();
  }

  // ---- learning -------------------------------------------------------------------------------------------------

  /** Learning, as the person asks for it: now (a paused run goes on), pause, stop, forget. A 409 when it cannot. */
  async learn(action: 'now' | 'pause' | 'stop' | 'forget'): Promise<SuggestState> {
    if (action === 'now') {
      if (!this.own.enabled) throw new HttpError(409, 'Turn on word suggestions first');
      if (suggestDisabled()) throw new HttpError(409, 'Word suggestions are off on this server (HYDOR_SUGGEST=off)');
      if (this.host && !this.host.settings.personalise) throw new HttpError(409, 'Learning from what you write is turned off');
    }
    return this.viaHost((g) => g.learn(action));
  }

  // ---- life -----------------------------------------------------------------------------------------------------

  /** Once, when the server is up: where suggestions were wanted before, the connection is made (the engine starts if it is not running). */
  start() {
    if (suggestDisabled() || !this.own.enabled || !this.used()) return;
    this.startTimer = setTimeout(() => void this.attach(), START_DELAY_MS);
    this.startTimer.unref?.();
  }

  /** Turned off: this program no longer claims, gives texts or holds the engine; it ends by itself when nobody else uses it. */
  private async shutdown() {
    this.abort.abort();
    const g = this.g;
    const offs = this.offs.splice(0);
    this.g = null;
    this.host = null;
    this.failure = null;
    this.failedTimes = 0;
    for (const off of offs) off();
    if (g) {
      await g.claim([]).catch(() => {});
      await g.provide(null).catch(() => {});
      await g.close().catch(() => {});
    }
  }

  /** For a clean exit: the connection closes (the engine ends by itself when nobody is connected). */
  stop() {
    this.stopped = true;
    clearTimeout(this.startTimer);
    clearTimeout(this.notifyTimer);
    this.abort.abort();
    const g = this.g;
    this.g = null;
    for (const off of this.offs.splice(0)) off();
    void g?.close().catch(() => {});
  }
}
