// Check this page's claims and How others cover it tried on ten news pages (urls.json in OUT/news, fetched once as pages
// served to a real headless Chromium, the tab's address set to the page's real one so that its own site is left out), with the
// real search and a real helper model asked as scripts/claims-check/check.ts asks: the whole feature (picking, searching,
// weighing, the labels, the coverage). Writes OUT/news-results.json for reading by hand: the claims picked, each with its
// evidence quotes and label, and the lines of the coverage. The pages are not kept in the repository.
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/claims-check/news.ts
//   DATA_DIR=/tmp/hydor-claims-check/data node dist/dev/news.js [--only 10]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../server/db.ts';
import { ClaimChecks, type ClaimsTab } from '../../server/browser/reading/claims.ts';
import { claimsEnv } from '../../server/browser/reading/claims-env.ts';
import { startCoverage } from '../../server/browser/reading/coverage.ts';
import { ReadingJobs } from '../../server/browser/reading/job.ts';
import { withPage } from '../../server/browser/reading/page-for-tests.ts';
import { SearchService } from '../../server/search/service.ts';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const OUT = process.env.OUT ?? '/tmp/hydor-claims-check';
const CAP = Number(process.env.CAP_USD ?? 3);
const MODEL = arg('model', 'haiku');
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
const urls: string[] = JSON.parse(fs.readFileSync(path.join(OUT, 'news/urls.json'), 'utf8')).slice(0, Number(arg('only', '10')));
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-claims-news-'));
let cost = 0;
let calls = 0;

function ask(q: { system: string; prompt: string }): Promise<string> {
  if (cost >= CAP) return Promise.reject(new Error(`the cost cap of $${CAP} is reached`));
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', MODEL, '--effort', 'low', '--system-prompt', q.system, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'json'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      let json: any = null;
      try {
        json = JSON.parse(out);
      } catch {}
      cost += Number(json?.total_cost_usd) || 0;
      calls++;
      if (code !== 0 || !json || json.is_error) reject(new Error(`claude: ${json?.result ?? err.slice(0, 300) ?? code}`));
      else resolve(String(json.result ?? ''));
    });
    child.stdin.end(q.prompt);
  });
}

const kv = new Map<string, string>();
const service = new SearchService({ kv: { get: (k) => kv.get(k), set: (k, v) => void kv.set(k, v) } });
const env = claimsEnv(null as never, () => service);
const db = openDb(path.join(process.env.DATA_DIR!, `news-${process.pid}.db`), { cacheMb: 8 });
const wait = async (fn: () => boolean, ms = 600_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('timed out');
};

async function main() {
  await service.refreshTaxonomy().catch(() => {});
  const results: unknown[] = [];
  for (let i = 0; i < urls.length; i++) {
    const html = fs.readFileSync(path.join(OUT, `news/p${i + 1}.html`), 'utf8');
    await withPage('claims-news', { '/p': html }, async (tab) => {
      await tab.load('/p');
      const real = urls[i];
      Object.assign(tab, { url: real });
      const jobs = new ReadingJobs(db, { ask: (q) => ask(q), model: () => 'Claude Haiku', parallel: () => 3 });
      const checks = new ClaimChecks(db, jobs, env);
      const t = tab as unknown as ClaimsTab;
      const row: Record<string, unknown> = { url: real };
      try {
        await checks.start(t, true);
        await wait(() => !checks.get(real)?.running);
        const c = checks.get(real)!;
        row.title = c.title;
        row.story = c.story;
        row.claims = c.claims.map((x) => ({ claim: x.claim, quote: x.quote, kind: x.kind, state: x.state, label: x.label, why: x.why, unchecked: x.unchecked, note: x.note, evidence: x.evidence.map((e) => ({ site: e.site, date: e.date, stance: e.stance, quote: e.quote, title: e.title })), quoteless: x.quoteless, left: x.left }));
        row.stopped = c.stopped;
        row.used = c.used;
        row.credits = c.credits;
        if (c.claims.length && !c.stopped) {
          startCoverage(checks, jobs, env, t, checks.live(c.page)!);
          await wait(() => checks.get(real)?.coverage?.state !== 'working');
          row.coverage = checks.get(real)!.coverage;
        }
      } catch (e) {
        row.error = (e as Error).message;
      }
      results.push(row);
      const claims = (row.claims as { label?: string }[] | undefined) ?? [];
      console.log(`${i + 1}/${urls.length} ${real.slice(0, 80)}: ${claims.length} claims (${claims.filter((c) => c.label === 'supported').length} supported, ${claims.filter((c) => c.label === 'disputed').length} disputed, ${claims.filter((c) => c.label === 'unclear').length} not enough), coverage ${(row.coverage as { items?: unknown[] } | undefined)?.items?.length ?? '-'}${row.error ? ` ERROR ${row.error}` : ''} $${cost.toFixed(3)}`);
      jobs.close();
    });
    fs.writeFileSync(path.join(OUT, 'news-results.json'), JSON.stringify(results, null, 1));
  }
  console.log(`\nmodel calls ${calls}, spend $${cost.toFixed(3)}`);
  fs.rmSync(cwd, { recursive: true, force: true });
  db.close();
}

void main();
