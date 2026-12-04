// The scheduler of the watches. One timer for the soonest check; three checks at once, one at a time for a site with at
// least 10 s between them; each next check is the interval ±10 %, told apart watch by watch so that watches made together
// do not fire together. A failure doubles the wait (up to a day) and a site's Retry-After is honoured; five failures in a
// row pause the watch with the reason, as three checks that cannot find the part do. After the computer was asleep or the
// server off, each watch is checked once, spread over a few minutes: nothing is played back. A model is asked only when a
// condition in words meets a change, at most 6 times a day for a watch and 30 in all.
import crypto from 'node:crypto';
import { HttpError } from '../../auth.ts';
import { kvGet, kvSet, type DB } from '../../db.ts';
import type { Watch, WatchLocator, WatchMode } from '../../../shared/watch.ts';
import { APP_WAIT_REASON, changeLine, LOST_REASON, sentenceOf, unjudgedLine } from '../../../shared/watch-words.ts';
import { calm, learnMasks, steadyShare, type CalmOptions } from './calm.ts';
import { baseline, changedLines, excerpts, judge, type Reading } from './judge.ts';
import { AppAway, LoadFailed, type Loaded } from './load.ts';
import { readWatched } from './read.ts';
import { getWatch, logCheck, RAW_MAX, saveWatch, scheduledWatches, type Stored } from './store.ts';

export const AT_ONCE = 3;
export const HOST_GAP = 10_000;
export const FAILURES_PAUSE = 5;
export const LOST_PAUSE = 3;
export const CHURN_FLAG = 3;
/** How long after the first check the second one comes, which learns what moves by itself. */
export const CALIBRATE_AFTER = 60_000;
export const CALLS_PER_WATCH = 6;
export const CALLS_PER_DAY = 30;
const DAY = 86_400_000;
/** How often a watch that waits for the app looks again. */
const WAIT_AGAIN = 5 * 60_000;
/** Checks missed while asleep or off are spread over this. */
const SPREAD = 4 * 60_000;
/** A timer that comes this late means the computer slept. */
const SLEPT = 10 * 60_000;
const CALLS_KEY = 'browser.watch.calls';

export interface ModelAsk {
  condition: string;
  before: string;
  after: string;
  title: string;
  url: string;
}

export interface RunnerEnv {
  db: DB;
  load(url: string, mode: WatchMode): Promise<Loaded>;
  /** What the part reads as on a loaded page; null when it cannot be found. */
  read?(page: Loaded, locator: WatchLocator): Reading | null;
  /** Whether the desktop app is there to make an `own` check. */
  ownThere(): boolean;
  /** The helper model: whether a change meets a condition in words, with a sentence about it. */
  ask(q: ModelAsk): Promise<{ met: boolean; sentence: string }>;
  /** A watch fired. */
  tell(w: Watch, sentence: string): void | Promise<void>;
  /** The list changed (a check ran). */
  changed?(id: string): void;
  /** A product's page was read by a watch (its price is a point of its history). */
  readProduct?(w: Watch, page: Loaded, r: Reading): void;
  now?(): number;
}

/** A number from 0 to 1 that is the same for the same text. */
const unit = (s: string) => crypto.createHash('sha256').update(s).digest().readUInt32BE(0) / 0xffffffff;

/** The interval ±10 %, told apart by the watch and the check's number. */
export const spacing = (id: string, count: number, every: number): number => Math.round(every * 60_000 * (0.9 + 0.2 * unit(`${id}:${count}`)));

/** The wait after a number of failures in a row: the interval, doubled each time, up to a day. */
export const backoff = (every: number, failures: number): number => Math.min(DAY, every * 60_000 * 2 ** Math.max(0, failures - 1));

const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** A whole page watched for any change masks its dates too; a part, or a condition, is often about one. */
export const calmFor = (w: Watch): CalmOptions => ({ dates: w.locator.kind === 'page' && w.condition.rule.kind === 'any' });

/** The calls to the model of the last day. */
function calls(db: DB, now: number): { w: string; at: number }[] {
  try {
    return (JSON.parse(kvGet(db, CALLS_KEY) ?? '[]') as { w: string; at: number }[]).filter((c) => now - c.at < DAY);
  } catch {
    return [];
  }
}

export class Runner {
  private running = new Map<string, Promise<void>>();
  private busyHosts = new Set<string>();
  private freeAt = new Map<string, number>();
  /** Sites that asked to be left alone until then. */
  private blocked = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private due = 0;
  private live = false;

  constructor(private readonly env: RunnerEnv) {}

  now = () => this.env.now?.() ?? Date.now();

  start() {
    this.live = true;
    this.spread();
    this.arm();
  }

  stop() {
    this.live = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Checks missed while the server was off or the computer asleep: one each, over the next few minutes. */
  spread() {
    const now = this.now();
    for (const s of scheduledWatches(this.env.db)) {
      if ((s.watch.nextAt ?? 0) > now || this.running.has(s.watch.id)) continue;
      s.watch.nextAt = now + Math.round(unit(`${s.watch.id}:back`) * SPREAD);
      saveWatch(this.env.db, s);
    }
  }

  /** The soonest a watch may run: its time, and its site's turn. */
  private readyAt(s: Stored): number {
    return Math.max(s.watch.nextAt ?? 0, this.freeAt.get(s.host) ?? 0, this.blocked.get(s.host) ?? 0);
  }

  private arm() {
    if (!this.live) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    // With three at work, the next one to end comes back here.
    if (this.running.size >= AT_ONCE) return;
    const times = scheduledWatches(this.env.db)
      .filter((s) => !this.running.has(s.watch.id) && !this.busyHosts.has(s.host))
      .map((s) => this.readyAt(s));
    if (!times.length) return;
    const now = this.now();
    this.due = Math.max(now, Math.min(...times));
    // At least a minute's look for a sleeping computer, whose timers stand still.
    this.timer = setTimeout(
      () => {
        this.timer = null;
        if (this.now() - this.due > SLEPT) this.spread();
        void this.tick();
      },
      Math.min(60_000, Math.max(50, this.due - now)),
    );
    this.timer.unref?.();
  }

  /** Starts what is due, as far as the limits allow, and waits for it. */
  async tick(): Promise<void> {
    const now = this.now();
    const started: Promise<void>[] = [];
    for (const s of scheduledWatches(this.env.db)) {
      if (this.running.size >= AT_ONCE) break;
      if (this.running.has(s.watch.id) || this.busyHosts.has(s.host) || this.readyAt(s) > now) continue;
      started.push(this.run(s.watch.id));
    }
    this.arm();
    await Promise.all(started);
  }

  /** One check, holding its site's turn. */
  private run(id: string): Promise<void> {
    const s = getWatch(this.env.db, id);
    if (!s) return Promise.resolve();
    this.busyHosts.add(s.host);
    const p = this.check(id)
      .catch((e) => console.error(`[watch] check ${id}:`, e))
      .finally(() => {
        this.busyHosts.delete(s.host);
        this.freeAt.set(s.host, this.now() + HOST_GAP);
        this.running.delete(id);
        this.env.changed?.(id);
        this.arm();
      });
    this.running.set(id, p);
    return p;
  }

  /** Check now, by hand: once a minute, never while the site asked to wait or another of its checks runs. */
  async checkNow(id: string): Promise<void> {
    const s = getWatch(this.env.db, id);
    if (!s) throw new HttpError(404, 'That watch is gone.');
    const now = this.now();
    if (now - (s.run.lastManual ?? 0) < 60_000) throw new HttpError(429, 'It was checked a moment ago: try again in a minute.');
    if ((this.blocked.get(s.host) ?? 0) > now) throw new HttpError(429, 'The site asked to be left alone for a while: the next check waits for that.');
    if (this.running.has(id) || this.busyHosts.has(s.host)) throw new HttpError(409, 'A check of this site is running: try again in a moment.');
    s.run.lastManual = now;
    saveWatch(this.env.db, s);
    await this.run(id);
  }

  /** A trial load for the form: it holds the site's turn, but is not made to wait between two. */
  async withSite<T>(url: string, fn: () => Promise<T>): Promise<T> {
    const host = new URL(url).host.toLowerCase().replace(/^www\./, '');
    if ((this.blocked.get(host) ?? 0) > this.now()) throw new HttpError(429, 'The site asked to be left alone for a while: try again later.');
    for (let i = 0; this.busyHosts.has(host); i++) {
      if (i >= 100) throw new HttpError(409, 'A check of this site is running: try again in a moment.');
      await new Promise((r) => setTimeout(r, 200));
    }
    this.busyHosts.add(host);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof LoadFailed && e.waitMs) this.blocked.set(host, this.now() + e.waitMs);
      throw e;
    } finally {
      this.busyHosts.delete(host);
      this.freeAt.set(host, this.now() + HOST_GAP);
      this.arm();
    }
  }

  /** Re-reads the schedule (a watch was made or changed). */
  wake() {
    this.arm();
  }

  private async check(id: string): Promise<void> {
    const { db } = this.env;
    let s = getWatch(db, id);
    if (!s) return;
    const w0 = s.watch;
    const resting = w0.state === 'paused' || w0.state === 'done';
    if (!resting && w0.until.kind === 'date' && new Date(this.now()).toLocaleDateString('sv') > w0.until.date) {
      Object.assign(w0, { state: 'done', nextAt: undefined, reason: undefined, waitingSince: undefined });
      saveWatch(db, s);
      return;
    }
    if (w0.mode === 'own' && !this.env.ownThere()) return this.wait(s);
    let page: Loaded | null = null;
    let failed: unknown = null;
    try {
      page = await this.env.load(w0.url, w0.mode);
    } catch (e) {
      failed = e;
    }
    // Changed or deleted while the page loaded: what you did stands.
    const fresh = getWatch(db, id);
    if (!fresh || fresh.watch.url !== w0.url || JSON.stringify([fresh.watch.locator, fresh.watch.condition, fresh.watch.mode]) !== JSON.stringify([w0.locator, w0.condition, w0.mode])) return;
    s = fresh;
    if (failed instanceof AppAway) return this.wait(s);
    if (failed) return this.fail(s, failed as Error);
    const reading = (this.env.read ?? ((p, l) => readWatched(p.html, l, w0.url)))(page!, s.watch.locator);
    if (!reading) return this.lost(s);
    await this.judged(s, page!, reading);
  }

  /** The app is not there: no failure, it looks again later. */
  private wait(s: Stored) {
    const w = s.watch;
    if (w.state === 'paused' || w.state === 'done') return;
    const now = this.now();
    Object.assign(w, { state: 'waiting', reason: APP_WAIT_REASON, waitingSince: w.waitingSince ?? now, nextAt: now + WAIT_AGAIN });
    saveWatch(this.env.db, s);
  }

  private fail(s: Stored, e: Error) {
    const w = s.watch;
    const now = this.now();
    const waitMs = e instanceof LoadFailed ? e.waitMs : undefined;
    if (waitMs) this.blocked.set(s.host, now + waitMs);
    const why = e.message.slice(0, 300) || 'The page could not be loaded';
    w.checkedAt = now;
    w.failures++;
    s.run.count++;
    logCheck(this.env.db, w.id, { at: now, value: '', ok: false, note: why, fired: false });
    if (w.state !== 'paused' && w.state !== 'done') {
      Object.assign(w, { waitingSince: undefined, reason: why });
      if (w.failures >= FAILURES_PAUSE) Object.assign(w, { state: 'paused', pausedBy: 'watcher', nextAt: undefined });
      else Object.assign(w, { state: 'watching', nextAt: now + Math.max(backoff(w.every, w.failures), waitMs ?? 0) });
    }
    saveWatch(this.env.db, s);
  }

  private lost(s: Stored) {
    const w = s.watch;
    const now = this.now();
    w.checkedAt = now;
    w.failures = 0;
    s.run.lost++;
    s.run.count++;
    logCheck(this.env.db, w.id, { at: now, value: '', ok: false, note: LOST_REASON, fired: false });
    if (w.state !== 'paused' && w.state !== 'done') {
      w.waitingSince = undefined;
      w.reason = LOST_REASON;
      if (s.run.lost >= LOST_PAUSE) Object.assign(w, { state: 'paused', pausedBy: 'watcher', nextAt: undefined });
      else Object.assign(w, { state: 'watching', nextAt: now + spacing(w.id, s.run.count, w.every) });
    }
    saveWatch(this.env.db, s);
  }

  private async judged(s: Stored, page: Loaded, reading: Reading) {
    const w = s.watch;
    const run = s.run;
    const now = this.now();
    const rule = w.condition.rule;
    const options = (): CalmOptions => ({ ...calmFor(w), masks: run.masks });
    const first = run.raw === undefined;
    let note = '';
    let sentence: string | null = null;
    let second = false;
    if (first) {
      Object.assign(run, baseline(rule, reading), { calibrate: true });
      note = 'The first check: what it is compared with';
    } else {
      if (run.calibrate) {
        second = true;
        run.calibrate = false;
        run.masks = learnMasks(run.raw!, reading.value, calmFor(w));
        run.hash = hash(calm(run.raw!, options()));
      }
      const value = calm(reading.value, options());
      const changed = hash(value) !== run.hash;
      if (rule.kind === 'any' || rule.kind === 'words') {
        const before = calm(run.raw!, options());
        run.churn = changed && steadyShare(before, value) < 0.2 ? run.churn + 1 : 0;
        w.noisy = run.churn >= CHURN_FLAG;
        if (changed) {
          const lines = changedLines(run.raw!, reading.value, options());
          const line = changeLine(lines.added[0], lines.removed[0]);
          if (rule.kind === 'any') sentence = line;
          else {
            const judgedBy = await this.byModel(w, run.raw!, reading.value, line);
            sentence = judgedBy.sentence;
            note = judgedBy.note;
          }
        }
      } else {
        const j = judge(rule, run, reading);
        Object.assign(run, j.state);
        if (j.told) sentence = sentenceOf(j.told);
        else if (j.unread) note = j.unread === 'price' ? 'No price was found there' : 'Nothing there says whether it is in stock';
      }
    }
    // The model took a while: what you did to the watch meanwhile stands.
    const current = getWatch(this.env.db, w.id);
    if (!current || JSON.stringify([current.watch.locator, current.watch.condition]) !== JSON.stringify([w.locator, w.condition])) return;
    Object.assign(w, { state: current.watch.state, pausedBy: current.watch.pausedBy, every: current.watch.every, until: current.watch.until, title: current.watch.title, unseen: current.watch.unseen });
    run.raw = reading.value.slice(0, RAW_MAX);
    run.hash = hash(calm(reading.value, options()));
    run.lost = 0;
    run.count++;
    Object.assign(w, { value: reading.value, checkedAt: now, failures: 0 });
    const resting = w.state === 'paused' || w.state === 'done';
    if (!resting) Object.assign(w, { state: 'watching', reason: undefined, pausedBy: undefined, waitingSince: undefined });
    else if (w.pausedBy !== 'you') w.reason = undefined;
    if (!resting) w.nextAt = now + (first ? CALIBRATE_AFTER + Math.round(unit(`${w.id}:second`) * 20_000) : spacing(w.id, run.count, w.every));
    // A second load that only taught the masks keeps the next one at the interval.
    if (second) note ||= 'The second check: it learned what moves by itself';
    const fired = sentence !== null;
    if (fired) {
      Object.assign(w, { firedAt: now, firedNote: sentence!, unseen: true });
      note = sentence!;
      if (!resting && w.until.kind === 'once') Object.assign(w, { state: 'done', nextAt: undefined });
    }
    saveWatch(this.env.db, s);
    logCheck(this.env.db, w.id, { at: now, value: reading.value, ok: true, note, fired });
    this.env.readProduct?.(w, page, reading);
    if (fired) {
      try {
        await this.env.tell(w, sentence!);
      } catch (e) {
        console.error('[watch] telling:', (e as Error).message);
      }
    }
  }

  /** A change judged by the model, within the day's calls; unjudged (and told) past them or when it cannot answer. */
  private async byModel(w: Watch, before: string, after: string, line: string): Promise<{ sentence: string | null; note: string }> {
    const now = this.now();
    const used = calls(this.env.db, now);
    if (used.length >= CALLS_PER_DAY || used.filter((c) => c.w === w.id).length >= CALLS_PER_WATCH) return { sentence: unjudgedLine(line, 'cap'), note: '' };
    kvSet(this.env.db, CALLS_KEY, JSON.stringify([...used, { w: w.id, at: now }]));
    try {
      const e = excerpts(before, after);
      const a = await this.env.ask({ condition: w.condition.text, before: e.before, after: e.after, title: w.title, url: w.url });
      const said = String(a.sentence ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (a.met === true) return { sentence: said || line, note: '' };
      return { sentence: null, note: said ? `Changed, but not what you asked for: ${said}` : 'Changed, but not what you asked for' };
    } catch (e) {
      console.error('[watch] the model:', (e as Error).message);
      return { sentence: unjudgedLine(line, 'failed'), note: '' };
    }
  }
}
