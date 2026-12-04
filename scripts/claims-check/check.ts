// Check this page's claims, measured on 60 claims with known answers (set.json: 30 backed by two independent sources, 15
// contested, 15 unverifiable) with the real search (the app's own SearchService with the provider set up as a new install
// has it: Naget Search) and a real helper model asked as scripts/simplify-check/check.ts asks (`claude -p`), never the live
// app. Each claim goes through the app's own code from the search on: searchClaim, usableResults, the weighing prompt and
// schema, and judge (the label is set by code). The claims' queries are written in set.json, as the picking step would
// write them: the picking step itself is not part of this run. Reports: the confusion matrix, the share of verdicts that
// agree with the set, whether every Supported has two verified quotes from two sites (recomputed here), the spend and the
// searches. Results are kept in OUT/results.json as they come, so a stopped run goes on where it was (an allowance that
// runs out stops it: the report says how far it got).
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/claims-check/check.ts
//   DATA_DIR=/tmp/hydor-claims-check/data node dist/dev/check.js [--only 60] [--model haiku]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ClaimEvidence, ClaimKind, ClaimLabel } from '../../shared/claims.ts';
import { claimsEnv } from '../../server/browser/reading/claims-env.ts';
import { groupsOf, wordsOf } from '../../server/browser/reading/claims-rules.ts';
import { judge, searchClaim, usableResults, WEIGH_SCHEMA, weighPrompt, weighSystem } from '../../server/browser/reading/claims.ts';
import { checked, jsonIn } from '../../server/browser/reading/job.ts';
import { quoteIn } from '../../server/browser/reading/passages.ts';
import { CONTENT_RULE } from '../../server/browser/reading/prompt.ts';
import { siteOf } from '../../server/browser/product/match.ts';
import { SearchService } from '../../server/search/service.ts';

interface Item {
  id: string;
  expected: 'backed' | 'contested' | 'unverifiable';
  kind: ClaimKind;
  claim: string;
  queries: string[];
}
interface Result {
  id: string;
  label?: ClaimLabel;
  why?: string;
  evidence: ClaimEvidence[];
  quoteless: number;
  searches: number;
  credits: number;
  stopped?: string;
  weighed: boolean;
}

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const OUT = process.env.OUT ?? '/tmp/hydor-claims-check';
const CAP = Number(process.env.CAP_USD ?? 3);
const MODEL = arg('model', 'haiku');
const SET: Item[] = JSON.parse(fs.readFileSync(process.env.SET ?? path.join(process.cwd(), 'scripts/claims-check/set.json'), 'utf8')).slice(0, Number(arg('only', '60')));
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(OUT, { recursive: true });
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-claims-claude-'));
const RESULTS = path.join(OUT, 'results.json');
const done: Record<string, Result> = fs.existsSync(RESULTS) ? JSON.parse(fs.readFileSync(RESULTS, 'utf8')) : {};

let cost = Number(done.__cost ? (done.__cost as unknown as number) : 0);
let calls = 0;
const models = new Set<string>();

/** One question to the model, as scripts/i18n-translate.mjs asks it. */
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
      for (const m of Object.keys(json?.modelUsage ?? {})) models.add(m);
      if (code !== 0 || !json || json.is_error) reject(new Error(`claude: ${json?.result ?? err.slice(0, 300) ?? code}`));
      else resolve(String(json.result ?? ''));
    });
    child.stdin.end(q.prompt);
  });
}

/** The job's own way of asking: the system prompt with the content rule, the answer checked against the schema, one more try. */
async function weigh(claim: string, evidence: ClaimEvidence[]) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await ask({ system: `${weighSystem()} ${CONTENT_RULE}`, prompt: weighPrompt(claim, evidence) });
    const out = checked<{ items: { n: number; stance: 'for' | 'against' | 'unrelated'; quote?: string }[] }>(jsonIn(raw), WEIGH_SCHEMA);
    if (out) return out.items;
  }
  throw new Error('the model did not answer with a weighing');
}

const kv = new Map<string, string>();
const service = new SearchService({ kv: { get: (k) => kv.get(k), set: (k, v) => void kv.set(k, v) } });
const env = claimsEnv(null as never, () => service);

/** Whether the label's property holds, worked out again from the record alone. */
function twoQuotesFromTwoSites(r: Result): boolean {
  const forQ = r.evidence.filter((e) => e.stance === 'for' && e.quote && quoteIn(e.text, e.quote));
  const groups = groupsOf(forQ.map((e) => e.text));
  return new Set(forQ.map((e) => siteOf(e.site))).size >= 2 && new Set(groups).size >= 2;
}

async function one(it: Item): Promise<Result> {
  const cats = await env.categories().catch(() => [] as string[]);
  const s = await searchClaim(env, it, { site: '', cats, signal: new AbortController().signal });
  const base = { id: it.id, searches: s.searches, credits: s.credits ?? 0 };
  if (s.outOfCredits) return { ...base, evidence: [], quoteless: 0, stopped: 'credits', weighed: false };
  if (!s.reached) return { ...base, evidence: [], quoteless: 0, stopped: s.failure || 'search failed', weighed: false };
  const u = usableResults(s.results, { site: '', pageUrl: '', article: '' });
  const weighed = u.evidence.length >= 2 ? await weigh(it.claim, u.evidence) : [];
  const j = judge(u.evidence, weighed);
  return { ...base, label: j.label, why: `${j.why.id}:${j.why.sites.join(',')}`, evidence: j.evidence, quoteless: j.quoteless, weighed: u.evidence.length >= 2 };
}

const WANT: Record<Item['expected'], ClaimLabel> = { backed: 'supported', contested: 'disputed', unverifiable: 'unclear' };

function report() {
  const rows = SET.filter((i) => done[i.id]?.label);
  const stopped = SET.filter((i) => done[i.id] && !done[i.id].label);
  const matrix: Record<string, Record<string, number>> = {};
  for (const i of rows) {
    const m = (matrix[i.expected] ??= { supported: 0, disputed: 0, unclear: 0 });
    m[done[i.id].label!]++;
  }
  console.log(`\nclaims run: ${rows.length} of ${SET.length}${stopped.length ? `; ${stopped.length} not run (${[...new Set(stopped.map((i) => done[i.id].stopped))].join('; ')})` : ''}`);
  console.log('expected -> supported / disputed / not enough evidence');
  for (const e of ['backed', 'contested', 'unverifiable'] as const) console.log(`  ${e.padEnd(13)} ${matrix[e] ? `${matrix[e].supported} / ${matrix[e].disputed} / ${matrix[e].unclear}` : '—'}`);
  const gave = rows.filter((i) => done[i.id].label !== 'unclear');
  const agree = gave.filter((i) => done[i.id].label === WANT[i.expected]);
  const all = rows.filter((i) => done[i.id].label === WANT[i.expected]);
  const unv = rows.filter((i) => i.expected === 'unverifiable');
  const supported = rows.filter((i) => done[i.id].label === 'supported');
  const prop = supported.filter((i) => twoQuotesFromTwoSites(done[i.id]));
  console.log(`verdicts given (Supported or Disputed): ${gave.length}; agree with the set: ${agree.length} (${gave.length ? ((100 * agree.length) / gave.length).toFixed(1) : '—'} %)`);
  for (const l of ['supported', 'disputed'] as const) {
    const g = rows.filter((i) => done[i.id].label === l);
    console.log(`  ${l}: ${g.length} given, ${g.filter((i) => WANT[i.expected] === l).length} agree`);
  }
  console.log(`all ${rows.length} labels agree with the set: ${all.length} (${rows.length ? ((100 * all.length) / rows.length).toFixed(1) : '—'} %)`);
  console.log(`unverifiable claims that came out Not enough evidence: ${unv.filter((i) => done[i.id].label === 'unclear').length} of ${unv.length}`);
  console.log(`Supported with two verified quotes from two sites (recomputed): ${prop.length} of ${supported.length}`);
  const miss = rows.filter((i) => done[i.id].label !== WANT[i.expected]);
  for (const i of miss) console.log(`  differs: ${i.id} expected ${i.expected}, got ${done[i.id].label} (${done[i.id].why}) — ${i.claim.slice(0, 70)}`);
  const searches = Object.values(done).filter((r): r is Result => typeof r === 'object').reduce((n, r) => n + r.searches, 0);
  const credits = Object.values(done).filter((r): r is Result => typeof r === 'object').reduce((n, r) => n + r.credits, 0);
  console.log(`searches ${searches}, search credits charged ${credits}, model calls this run ${calls}, model ${[...models].join(', ') || MODEL}, spend $${cost.toFixed(3)}`);
  void wordsOf;
}

async function main() {
  await service.refreshTaxonomy().catch(() => {});
  const todo = SET.filter((i) => !done[i.id]?.label && !(done[i.id]?.stopped && done[i.id].stopped !== 'search failed'));
  let next = 0;
  let halted = '';
  const worker = async () => {
    while (next < todo.length && !halted) {
      const it = todo[next++];
      try {
        const r = await one(it);
        done[it.id] = r;
        if (r.stopped === 'credits') halted = 'the search allowance ran out';
      } catch (e) {
        halted = (e as Error).message;
        break;
      }
      (done as Record<string, unknown>).__cost = cost;
      fs.writeFileSync(RESULTS, JSON.stringify(done));
      const r = done[it.id];
      console.log(`${it.id} ${it.expected.padEnd(12)} -> ${r.label ?? `not run (${r.stopped})`} $${cost.toFixed(3)}`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  (done as Record<string, unknown>).__cost = cost;
  fs.writeFileSync(RESULTS, JSON.stringify(done));
  if (halted) console.log(`\nstopped: ${halted}`);
  report();
  fs.rmSync(cwd, { recursive: true, force: true });
}

void main();
