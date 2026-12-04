// The shopping checks under way and the finished ones: one at a time for a product, kept 7 days when every part worked
// (one that failed in part stays only while the server runs, so that a new press tries again).
import { highlightKey } from '../../../shared/highlights.ts';
import type { ShopCheck } from '../../../shared/shop-check.ts';
import type { DB } from '../../db.ts';
import { runCheck, type CheckEnv, type CheckInput } from './check.ts';
import { checkAtPage, clearedSince, forgetCheck, keptCheck, saveCheck } from './store.ts';

interface Job {
  check: ShopCheck;
  ctl: AbortController;
  done: Promise<void>;
}

const PARTIAL_MAX = 20;

export class ShopChecks {
  private jobs = new Map<string, Job>();
  /** Finished ones that are not kept. */
  private partial = new Map<string, ShopCheck>();
  private now: () => number;

  constructor(private o: { db: DB; env: CheckEnv; changed: (check: ShopCheck) => void; now?: () => number }) {
    this.now = o.now ?? Date.now;
  }

  private unkept(key: string): ShopCheck | null {
    const c = this.partial.get(key);
    if (!c) return null;
    // History cleared since takes it too.
    if (clearedSince(c.at)) {
      this.partial.delete(key);
      return null;
    }
    return c;
  }

  /** A product's check: the one under way, else the last one. */
  get(key: string): ShopCheck | null {
    return this.jobs.get(key)?.check ?? this.unkept(key) ?? keptCheck(this.o.db, key, this.now());
  }

  atPage(url: string): ShopCheck | null {
    const page = highlightKey(url);
    if (!page) return null;
    const here = (c: ShopCheck) => highlightKey(c.product.url) === page;
    const running = [...this.jobs.values()].find((j) => here(j.check))?.check;
    const unkept = [...this.partial.keys()].map((k) => this.unkept(k)).find((c) => c && here(c));
    return running ?? unkept ?? checkAtPage(this.o.db, url, this.now());
  }

  /** A check of a product: the one under way or the one kept, unless `again`. */
  start(input: CheckInput, again = false): ShopCheck {
    const key = input.product.key;
    const running = this.jobs.get(key);
    if (running) return running.check;
    if (!again) {
      const kept = keptCheck(this.o.db, key, this.now());
      if (kept) return kept;
    }
    this.partial.delete(key);
    const ctl = new AbortController();
    const started = this.now();
    const job = { ctl } as Job;
    this.jobs.set(key, job);
    const onChange = (check: ShopCheck) => {
      if (this.jobs.get(key) !== job) return;
      job.check = check;
      this.o.changed(check);
    };
    job.done = runCheck(input, this.o.env, { now: started, signal: ctl.signal, onChange }).then(
      (check) => {
        if (this.jobs.get(key) !== job) return;
        this.jobs.delete(key);
        // History cleared while it ran: nothing of it is kept.
        if (clearedSince(started)) return;
        if (Object.values(check.parts).every((p) => p.state === 'done')) saveCheck(this.o.db, check);
        else {
          this.partial.set(key, check);
          if (this.partial.size > PARTIAL_MAX) this.partial.delete(this.partial.keys().next().value!);
        }
        this.o.changed(check);
      },
      (e) => {
        if (this.jobs.get(key) !== job) return;
        this.jobs.delete(key);
        console.error('[shop check] it could not finish:', (e as Error).message);
      },
    );
    return job.check;
  }

  /** When the check of a product under way has finished. */
  settled(key: string): Promise<void> {
    return this.jobs.get(key)?.done ?? Promise.resolve();
  }

  /** The product is forgotten: its check goes, and one under way stops. */
  forget(key: string) {
    this.jobs.get(key)?.ctl.abort();
    this.jobs.delete(key);
    this.partial.delete(key);
    forgetCheck(this.o.db, key);
  }

  stop() {
    for (const j of this.jobs.values()) j.ctl.abort();
    this.jobs.clear();
  }
}
