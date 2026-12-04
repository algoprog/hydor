// Reading jobs: one helper-model run over a page of your own browsing, with Stop and progress. A tab has one at a time
// (a new one takes its place), of one kind (quiz, claims, coverage, terms); the tab's view reports it as TabReading, as a
// translation is. The model's answers are checked against a schema before use. A job ends when the page navigates, and a
// private tab refuses it (409). The page's text goes to the model between delimiters (prompt.ts), and the model has no tools.
import { BROWSING_KEY } from '../../../shared/browser.ts';
import type { ReadingKind, TabReading } from '../../../shared/reading.ts';
import { HttpError } from '../../auth.ts';
import type { DB } from '../../db.ts';
import { helper, helperModelId, helperName, helperParallel } from '../../helper.ts';
import { browserOf } from '../session.ts';
import { CONTENT_RULE } from './prompt.ts';

/** What this needs of a tab (server/browser/tab.ts Tab). */
export interface ReadingTab {
  targetId: string;
  url: string;
  closed?: boolean;
  navigating?: boolean;
  loadedAt: number;
  incognito?: boolean;
  reading: TabReading | undefined;
  owner: { changed(): void };
  evaluate<T>(expression: string): Promise<T>;
}

export interface ModelQuestion {
  system: string;
  prompt: string;
  maxTokens: number;
  signal?: AbortSignal;
}

export interface ReadingOptions {
  /** The model's answer to a question (the helper model by default). */
  ask?: (q: ModelQuestion) => Promise<string>;
  /** The model's name, as the tab and the panels show it. */
  model?: () => string;
  /** How many questions may be on their way at once. */
  parallel?: () => number;
}

// ---- the shape of an answer -------------------------------------------------------------------------------------------

/** A small part of JSON Schema: what an answer must be. An array with `drop` leaves out the items that do not fit. */
export type Schema =
  | { type: 'string'; max?: number; enum?: readonly string[] }
  | { type: 'number' | 'integer' | 'boolean' }
  | { type: 'array'; items: Schema; max?: number; drop?: boolean }
  | { type: 'object'; properties: Record<string, Schema>; required?: readonly string[] };

const MISFIT = Symbol('misfit');

function fits(v: unknown, s: Schema): unknown {
  switch (s.type) {
    case 'string': {
      if (typeof v !== 'string') return MISFIT;
      if (s.enum) return s.enum.includes(v) ? v : MISFIT;
      return s.max && v.length > s.max ? v.slice(0, s.max) : v;
    }
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) ? v : MISFIT;
    case 'integer':
      return Number.isInteger(v) ? v : MISFIT;
    case 'boolean':
      return typeof v === 'boolean' ? v : MISFIT;
    case 'array': {
      if (!Array.isArray(v)) return MISFIT;
      const out: unknown[] = [];
      for (const x of v) {
        if (s.max && out.length >= s.max) break;
        const y = fits(x, s.items);
        if (y !== MISFIT) out.push(y);
        else if (!s.drop) return MISFIT;
      }
      return out;
    }
    case 'object': {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return MISFIT;
      const out: Record<string, unknown> = {};
      for (const [k, sub] of Object.entries(s.properties)) {
        const x = (v as Record<string, unknown>)[k];
        const need = s.required?.includes(k);
        if (x === undefined || x === null) {
          if (need) return MISFIT;
          continue;
        }
        const y = fits(x, sub);
        if (y !== MISFIT) out[k] = y;
        else if (need) return MISFIT;
      }
      return out;
    }
  }
}

/** The answer as its schema has it (only the parts named in it), or null when it does not fit. */
export function checked<T>(value: unknown, schema: Schema): T | null {
  const y = fits(value, schema);
  return y === MISFIT ? null : (y as T);
}

/** The first JSON object in a model's answer (a fence or words round it are passed over), or null. */
export function jsonIn(raw: string): unknown {
  const s = String(raw ?? '');
  try {
    return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
}

/**
 * One question to the model with its answer checked against a schema, asked once more when it does not fit or the call
 * fails. `check` throws when the work was stopped; the content rule is added to the system prompt.
 */
export async function jsonAnswer<T>(
  ask: (q: ModelQuestion) => Promise<string>,
  q: { system: string; prompt: string; maxTokens?: number },
  schema: Schema,
  what: string,
  o: { signal?: AbortSignal; check?: () => void } = {},
): Promise<T> {
  const check = o.check ?? (() => {});
  let failure: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    check();
    try {
      const raw = await ask({ system: `${q.system} ${CONTENT_RULE}`, prompt: q.prompt, maxTokens: q.maxTokens ?? 4000, signal: o.signal });
      check();
      const out = checked<T>(jsonIn(raw), schema);
      if (out !== null) return out;
      failure = new HttpError(502, `The helper model did not answer with ${what}`);
    } catch (e) {
      if (e instanceof JobEnded) throw e;
      failure = e;
    }
  }
  check();
  throw failure;
}

// ---- the jobs ------------------------------------------------------------------------------------------------------------

/** The job was stopped, or its page went away: not a failure. */
export class JobEnded extends Error {
  constructor() {
    super('The job ended');
  }
}

export interface JobContext {
  tab: ReadingTab;
  signal: AbortSignal;
  /** Throws JobEnded once the job was stopped or its page went away. */
  check(): void;
  /** Where it is, for the panel: a step by name, and how much of it is done. */
  progress(step: string, done: number, total: number): void;
  /** A call to the page code (a page that went away ends the job). */
  page<T>(expression: string): Promise<T>;
  /** One question to the model, its answer checked against the schema; asked once more when it does not fit or the call fails. */
  json<T>(q: { system: string; prompt: string; maxTokens?: number }, schema: Schema, what: string): Promise<T>;
  /** Runs `fn` over the items, as many at a time as the model takes, results in the items' order. */
  each<T, R>(items: T[], fn: (x: T, i: number) => Promise<R>): Promise<R[]>;
}

interface Job {
  tab: ReadingTab;
  reading: TabReading;
  page: string;
  loadedAt: number;
  ctl: AbortController;
}

const pageOf = (url: string) => url.split('#')[0];

export class ReadingJobs {
  private jobs = new Map<string, Job>();
  private askFn: NonNullable<ReadingOptions['ask']>;
  private modelName: () => string;
  private parallel: () => number;

  constructor(db: DB, o: ReadingOptions = {}) {
    this.askFn = o.ask ?? ((q) => helper(db, { system: q.system, prompt: q.prompt, maxTokens: q.maxTokens, timeoutMs: 120_000, task: 'reading a web page', signal: q.signal }));
    this.modelName = o.model ?? (() => helperModelName(db));
    this.parallel = o.parallel ?? (() => helperParallel(db));
  }

  /** The model's name, as a panel says where the page's text goes. */
  model() {
    return this.modelName();
  }

  running(tab: ReadingTab): ReadingKind | null {
    return this.jobs.get(tab.targetId)?.reading.kind ?? null;
  }

  /**
   * Starts a job on a tab (in place of the one it has). `result` is what `run` gives, or undefined when the job was stopped
   * or its page went away; a failure is kept in the tab's `reading` and rejects `result`.
   */
  start<R>(tab: ReadingTab, kind: ReadingKind, run: (ctx: JobContext) => Promise<R>): { result: Promise<R | undefined> } {
    if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
    if (tab.closed) throw new HttpError(404, 'No such tab');
    this.end(tab.targetId, false);
    const reading: TabReading = { kind, state: 'working', step: 'reading', done: 0, total: 0, model: this.modelName() };
    const job: Job = { tab, reading, page: pageOf(tab.url), loadedAt: tab.loadedAt, ctl: new AbortController() };
    this.jobs.set(tab.targetId, job);
    tab.reading = reading;
    tab.owner.changed();
    const result = this.run(job, run);
    // Whoever does not wait for it still hears no unhandled rejection.
    result.catch(() => {});
    return { result };
  }

  private alive(job: Job): boolean {
    return !job.ctl.signal.aborted && this.jobs.get(job.tab.targetId) === job && !job.tab.closed && job.tab.loadedAt === job.loadedAt && pageOf(job.tab.url) === job.page;
  }

  private context(job: Job): JobContext {
    const check = () => {
      if (!this.alive(job)) throw new JobEnded();
    };
    const ctx: JobContext = {
      tab: job.tab,
      signal: job.ctl.signal,
      check,
      progress: (step, done, total) => {
        check();
        const r = job.reading;
        if (r.step === step && r.done === done && r.total === total) return;
        Object.assign(r, { step, done, total });
        job.tab.owner.changed();
      },
      page: async <T>(expression: string) => {
        check();
        try {
          const v = await job.tab.evaluate<T>(expression);
          check();
          return v;
        } catch (e) {
          if (!this.alive(job) || job.tab.navigating) throw new JobEnded();
          throw e;
        }
      },
      json: <T>(q: { system: string; prompt: string; maxTokens?: number }, schema: Schema, what: string) => jsonAnswer<T>(this.askFn, q, schema, what, { signal: job.ctl.signal, check }),
      each: async <T, R>(items: T[], fn: (x: T, i: number) => Promise<R>) => {
        const out = new Array<R>(items.length);
        let next = 0;
        const worker = async () => {
          while (next < items.length) {
            const i = next++;
            check();
            out[i] = await fn(items[i], i);
          }
        };
        await Promise.all(Array.from({ length: Math.min(Math.max(1, this.parallel()), items.length) }, worker));
        return out;
      },
    };
    return ctx;
  }

  private async run<R>(job: Job, run: (ctx: JobContext) => Promise<R>): Promise<R | undefined> {
    try {
      const out = await run(this.context(job));
      if (!this.alive(job)) return undefined;
      job.reading.state = 'done';
      job.tab.owner.changed();
      return out;
    } catch (e) {
      if (e instanceof JobEnded || !this.alive(job)) {
        this.clear(job);
        return undefined;
      }
      job.reading.state = 'failed';
      job.reading.error = (e as Error).message || 'The page could not be read';
      job.tab.owner.changed();
      throw e;
    } finally {
      // The job is over; what it says stays on the tab until the page goes or another job starts.
      if (this.jobs.get(job.tab.targetId) === job) {
        this.jobs.delete(job.tab.targetId);
        if (job.ctl.signal.aborted || job.tab.loadedAt !== job.loadedAt || pageOf(job.tab.url) !== job.page) this.clear(job);
      }
    }
  }

  private clear(job: Job) {
    if (job.tab.reading !== job.reading) return;
    job.tab.reading = undefined;
    if (!job.tab.closed) job.tab.owner.changed();
  }

  private end(id: string, clear: boolean) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.ctl.abort();
    this.jobs.delete(id);
    if (clear) this.clear(job);
  }

  /** Stop: the tab's job ends (of this kind, when one is named) and is gone from its view. */
  stop(tab: ReadingTab, kind?: ReadingKind) {
    const job = this.jobs.get(tab.targetId);
    if (job && (!kind || job.reading.kind === kind)) this.end(tab.targetId, true);
    else if (!job && tab.reading && (!kind || tab.reading.kind === kind)) {
      tab.reading = undefined;
      tab.owner.changed();
    }
  }

  /** The view of your browsing changed: a job ends when its page navigates, or its tab closes. */
  seen(view: { open: boolean }) {
    for (const [id, job] of [...this.jobs]) if (!view.open || !this.alive(job)) this.end(id, true);
  }

  /** Ends every job (for a test, or when the browser stops). */
  close() {
    for (const id of [...this.jobs.keys()]) this.end(id, true);
  }
}

/** The helper model's name as pages show it: on Automatic it asks Claude's Haiku while Claude Code is signed in. */
export function helperModelName(db: DB): string {
  const name = helperName(db);
  return helperModelId(db) === 'auto' && name === 'Claude' ? 'Claude Haiku' : name;
}

/** Your own browsing's tabs. */
export const ownTabs = () => browserOf(BROWSING_KEY)?.tabs ?? [];

/** A tab of your own browsing by id, for a reading route: 404 when there is none, 409 for a private tab. */
export function readingTab<T extends { targetId: string; closed?: boolean; incognito?: boolean }>(id: string, tabs: readonly T[]): T {
  const tab = tabs.find((t) => t.targetId === id && !t.closed);
  if (!tab) throw new HttpError(404, 'No such tab');
  if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
  return tab;
}
