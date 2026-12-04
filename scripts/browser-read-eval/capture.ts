// Step 0 of Search everything you've read (docs/plans/browser-features/3-memory-forms.md), the corpus: the pages of the last two
// months of your own browsing history, each opened once in a background headless Chromium with a clean profile (no cookies, so
// nothing behind your sign-ins), read as the feature would read them (the same scripts, the same rules: the never list, the
// sensitive-field rule, thin pages kept as title and address) and saved into a SCRATCH database under /tmp that eval.ts searches.
// Your own database is only read (opened read-only, never written). Nothing is sent anywhere but to the sites you already visited.
//
// Sites on the never list (mail, banking, health, tax, chat apps, password managers, account pages), local and intranet
// addresses, and addresses that look like an action (sign-out, unsubscribe, confirm, delete, tokens in the address) are not opened at all.
//
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/browser-read-eval/capture.ts
//   DATA_DIR=/tmp/hydor-read-eval/data node dist/dev/capture.js --source <your data folder>/hydor.db --out /tmp/hydor-read-eval/corpus.db [--days 60] [--limit 2000] [--pause 800]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { openDb, kvSet, type DB } from '../../server/db.ts';
import { Cdp } from '../../server/browser/cdp.ts';
import { findChromes, launchChrome } from '../../server/browser/chrome.ts';
import { readerScript } from '../../server/browser/reader-script.ts';
import { rememberablePage } from '../../server/browser/rememberable.ts';
import { addVisit, historyUrl, table as historyTable } from '../../server/browser/history.ts';
import { hostOf } from '../../server/browser/reads/never.ts';
import { readTables, saveRead } from '../../server/browser/reads/store.ts';
import { PREFS_KEY } from '../../server/browser/reads/switch.ts';
import { probeScript, readPage, skippedByShape, type Probe } from '../../server/browser/reads/watch.ts';
import { readableScript } from '../../server/browser/tab.ts';

/** An address that does something when it is opened: signing out, unsubscribing, confirming, deleting, a one-time link. */
export const ACTION_URL = /(log|sign)[-_ ]?(out|off)|unsubscribe|opt[-_]?out|confirm|verify|activate|delet(e|ion)|remove|cancel|checkout|payment|purchase|reset[-_]?password|magic[-_]?link|one[-_]?time|[?&](token|code|otp|key|auth|session|sig|signature|nonce|ticket)=|\/(invite|accept|approve|redeem|claim|authorize|callback|oauth)\b/i;
export const looksLikeAction = (url: string) => ACTION_URL.test(url);

export type Outcome = 'captured' | 'thin' | 'shape' | 'action' | 'never' | 'off' | 'sensitive' | 'error' | 'failed' | 'dropped';

/** What opening an address gave: the page's own tab, and the address it ended on. */
export interface Opened {
  url: string;
  title: string;
  evaluate<T>(expression: string): Promise<T>;
  /** A load error ('net::ERR_…'), when the page did not load. */
  error?: string;
}
/** Opens an address in a background tab and gives the tab; `close` ends it. */
export interface Driver {
  open(url: string): Promise<Opened>;
  close(): Promise<void>;
}

export interface Counts {
  history: number;
  captured: number;
  thin: number;
  shape: number;
  action: number;
  never: Record<string, number>;
  off: number;
  sensitive: number;
  error: number;
  failed: number;
  redirected: number;
  dropped: number;
}
export const emptyCounts = (): Counts => ({ history: 0, captured: 0, thin: 0, shape: 0, action: 0, never: {}, off: 0, sensitive: 0, error: 0, failed: 0, redirected: 0, dropped: 0 });

/** Copies the history of the last `days` days from a database (read-only) into the scratch one, and turns Remember what pages say on there. Returns the rows copied. */
export function copyHistory(sourceFile: string, scratch: DB, days: number, now = Date.now()): number {
  const src = new Database(sourceFile, { readonly: true, fileMustExist: true });
  try {
    historyTable(scratch);
    const rows = src.prepare('select url, title, at, visits, typed from browser_history where at >= ? order by at desc').all(now - days * 86_400_000) as { url: string; title: string; at: number; visits: number; typed: number }[];
    const put = scratch.prepare('insert or ignore into browser_history (url, title, hay, at, visits, typed) values (?, ?, ?, ?, ?, ?)');
    scratch.transaction(() => {
      for (const r of rows) put.run(r.url, r.title, `${r.title}\n${r.url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')}`.toLowerCase(), r.at, r.visits, r.typed);
    })();
    kvSet(scratch, PREFS_KEY, JSON.stringify({ rememberPages: true, rememberNever: [] }));
    return rows.length;
  } finally {
    src.close();
  }
}

/** Whether an address may be opened at all, before it is: the shape of it, the action rule, the never list and the setting. */
export function mayOpen(db: DB, url: string): { ok: true } | { ok: false; why: Outcome; group?: string } {
  if (skippedByShape(url)) return { ok: false, why: 'shape' };
  if (looksLikeAction(url)) return { ok: false, why: 'action' };
  const r = rememberablePage(db, { url, incognito: false });
  if (r.ok) return { ok: true };
  if (r.why === 'never') return { ok: false, why: 'never', group: r.group };
  if (r.why === 'page') return { ok: false, why: 'shape' };
  return { ok: false, why: 'off' };
}

const tally = (c: Counts, why: Outcome, group?: string) => {
  if (why === 'never') c.never[group ?? '?'] = (c.never[group ?? '?'] ?? 0) + 1;
  else (c[why as Exclude<Outcome, 'never' | 'captured'>] as number) = ((c[why as Exclude<Outcome, 'never' | 'captured'>] as number) ?? 0) + 1;
};

/** One address: checked, opened, looked at, read by the feature's own code, saved. */
export async function captureOne(db: DB, driver: Driver, url: string, c: Counts, now = Date.now()): Promise<Outcome> {
  const may = mayOpen(db, url);
  if (!may.ok) return tally(c, may.why, may.group), may.why;
  let opened: Opened | null = null;
  try {
    opened = await driver.open(url);
    if (opened.error) return tally(c, 'error'), 'error';
    // Where it ended: a redirect to a site that may not be read is not read.
    const sameHost = hostOf(opened.url) === hostOf(url);
    if (!sameHost) c.redirected++;
    const probe = await opened.evaluate<Probe>(probeScript());
    const after = rememberablePage(db, { url: opened.url, incognito: false }, { sensitive: probe.sensitive, error: !probe.html });
    if (!after.ok) {
      const why: Outcome = after.why === 'never' ? 'never' : after.why === 'sensitive' ? 'sensitive' : after.why === 'error' ? 'error' : 'off';
      return tally(c, why, after.group), why;
    }
    if (looksLikeAction(opened.url) || skippedByShape(opened.url)) return tally(c, 'shape'), 'shape';
    const tab = { reader: () => opened!.evaluate<any>(readerScript()), readable: (max?: number) => opened!.evaluate<string>(readableScript(max ?? 60_000)) };
    const { text, linkShare } = await readPage(tab, probe);
    const saved = saveRead(db, { url, title: opened.title, text, why: 'dwell', linkShare }, now);
    if (!saved) return tally(c, 'dropped'), 'dropped';
    if (saved.passages === 0) return c.thin++, 'thin';
    return c.captured++, 'captured';
  } catch {
    return tally(c, 'failed'), 'failed';
  }
}

export interface CaptureOptions {
  limit?: number;
  /** Wait between two addresses of one site (ms). */
  pauseMs?: number;
  log?: (s: string) => void;
  now?: number;
}

/** Every address of the scratch history, once, a site at a time at its own pace. */
export async function captureAll(db: DB, driver: Driver, o: CaptureOptions = {}): Promise<Counts> {
  const log = o.log ?? (() => {});
  readTables(db);
  const rows = db.prepare('select url from browser_history order by at desc').all() as { url: string }[];
  const c = emptyCounts();
  c.history = rows.length;
  const lastAt = new Map<string, number>();
  let n = 0;
  for (const { url } of rows) {
    if (o.limit && n >= o.limit) break;
    const may = mayOpen(db, url);
    if (!may.ok) {
      tally(c, may.why, may.group);
      continue;
    }
    n++;
    const host = hostOf(url);
    const wait = (o.pauseMs ?? 800) - (Date.now() - (lastAt.get(host) ?? 0));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    await captureOne(db, driver, url, c, o.now);
    lastAt.set(host, Date.now());
    if (n % 50 === 0) log(`  ${n} opened: ${c.captured} captured, ${c.thin} thin, ${c.failed + c.error} failed`);
  }
  return c;
}

export function report(c: Counts): string {
  const never = Object.entries(c.never).sort((a, b) => b[1] - a[1]);
  const neverTotal = never.reduce((s, [, n]) => s + n, 0);
  return [
    `History rows (last days): ${c.history}`,
    `  captured with text:        ${c.captured}`,
    `  thin (title and address):  ${c.thin}`,
    `  skipped, not a page to read (search results, a home page, not http): ${c.shape}`,
    `  skipped, looked like an action (sign-out, unsubscribe, token…):     ${c.action}`,
    `  skipped by the never list: ${neverTotal}${never.length ? ` (${never.map(([g, n]) => `${g} ${n}`).join(', ')})` : ''}`,
    `  skipped, sensitive field or not a page: ${c.sensitive + c.error}`,
    `  failed to load or read:    ${c.failed}`,
    `  redirected to another site: ${c.redirected}`,
    `  not saved (dropped): ${c.dropped}`,
  ].join('\n');
}

// ---- the real browser ----------------------------------------------------------------------------------------

/** A clean headless Chromium, one background tab, an address at a time. */
export async function chromeDriver(loadMs = 20_000, settleMs = 1500): Promise<Driver> {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) throw new Error('No Chromium found: install Chrome or Chromium, or run npx playwright install chromium.');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-read-eval-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m: string, p: Record<string, unknown> = {}, t = 30_000) => cdp.send(m, p, sessionId, t);
  await send('Page.enable');
  const evaluate = async <T>(expression: string): Promise<T> => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value as T;
  };
  return {
    async open(url) {
      await send('Page.navigate', { url: 'about:blank' });
      const nav = await send('Page.navigate', { url }, loadMs);
      if (nav.errorText) return { url, title: '', evaluate, error: String(nav.errorText) };
      const t0 = Date.now();
      while (Date.now() - t0 < loadMs) {
        const done = await evaluate<boolean>('location.href !== "about:blank" && document.readyState === "complete" && !!document.body').catch(() => false);
        if (done) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      await new Promise((r) => setTimeout(r, settleMs));
      const where = await evaluate<{ href: string; title: string }>('({ href: location.href, title: document.title || "" })');
      return { url: where.href, title: where.title, evaluate };
    },
    async close() {
      try {
        cdp.close?.();
      } catch {}
      try {
        proc.kill('SIGTERM');
      } catch {}
      await new Promise((r) => setTimeout(r, 300));
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (n: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
  if (!process.env.DATA_DIR?.startsWith('/tmp/')) throw new Error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  const source = arg('--source');
  const out = arg('--out');
  if (!source || !out) throw new Error('--source is your Hydor database (it is only read), --out the corpus to make (a file under /tmp).');
  if (!path.resolve(out).startsWith('/tmp/')) throw new Error('The corpus holds the words of your pages: keep it under /tmp.');
  if (path.resolve(source) === path.resolve(out)) throw new Error('--out must be another file than --source.');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (fs.existsSync(out)) throw new Error(`${out} exists: remove it or choose another, so one corpus is never mixed with another.`);
  const db = openDb(out, { cacheMb: 64 });
  const rows = copyHistory(source, db, Number(arg('--days')) || 60);
  console.log(`${rows} history rows copied into ${out}`);
  const driver = await chromeDriver();
  try {
    const counts = await captureAll(db, driver, { limit: Number(arg('--limit')) || undefined, pauseMs: Number(arg('--pause')) || 800, log: (s) => console.log(s) });
    console.log(report(counts));
  } finally {
    await driver.close();
  }
  console.log(`\nThe corpus is ${out} (it holds the words of your pages: delete it when you are done). Next: write your questions, then run eval.js.`);
  process.exit(0);
}

if (process.argv[1] && /[\\/]capture\.js$/.test(process.argv[1])) main().catch((e) => (console.error(String((e as Error).message ?? e)), process.exit(1)));
