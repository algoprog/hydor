// `npm run bench:agents`: runs the same short checks on every agent program installed here (Claude Code, Codex, Gemini CLI,
// OpenCode, Grok Build, Antigravity, Qwen Code, Goose, Kimi, Auggie, Custom) in a scratch Hydor, and prints a table of what
// worked, with every difference from what Hydor's code says marked. It shows what the run will cost first and asks.
//
//   npm run bench:agents -- [--only claude,codex] [--skip goose] [--yes] [--json] [--keep]
//   npm run bench:agents -- --demo [pass|mixed]      stand-in programs that need no account and make no model call
//
// Exit code: 0 when everything is as Hydor expects, 1 when something differs, 2 when it could not run or was not confirmed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { CHECK_PROGRAMS, isCheckProgram, type CheckProgram } from '../../shared/agent-checks.ts';
import { tierDefaults, tiersOf } from '../assistants/tiers.ts';
import { versionOf } from '../clients.ts';
import { config } from '../config.ts';
import { openDb } from '../db.ts';
import { costOf } from '../prices.ts';
import { estimateRun } from './estimate.ts';
import { renderCost, renderDifferences, renderEstimate, renderTable, summary } from './report.ts';
import { findPrograms, runChecks, type Progress, type RunOptions } from './run.ts';
import { DEMO_SCENARIOS, makeStandins, startModels, type ModelStandin, type Scenarios } from './standins/index.ts';

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(n);
const value = (n: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
const list = (v: string | undefined): CheckProgram[] =>
  (v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      if (!isCheckProgram(x)) {
        console.error(`${x} is not a program the checks know. They know: ${CHECK_PROGRAMS.map((p) => p.id).join(', ')}.`);
        process.exit(2);
      }
      return x;
    });

if (flag('--help') || flag('-h')) {
  console.log(`Usage: npm run bench:agents -- [options]
  --only a,b      only these programs (${CHECK_PROGRAMS.map((p) => p.id).join(', ')})
  --skip a,b      leave these out
  --yes           run without asking after the cost is shown
  --json          print the result as JSON
  --keep          keep the scratch folder and its log
  --demo [name]   stand-in programs, no account and no model call: pass (all work) or mixed (default)
  --turn N        seconds a program may take to answer (default 150)
  --program N     minutes a program may take in all (default 15)
  --server DIR    where the built server is (default dist/server)`);
  process.exit(0);
}

const demoName = flag('--demo') ? (['pass', 'mixed'].includes(argv[argv.indexOf('--demo') + 1]) ? (argv[argv.indexOf('--demo') + 1] as 'pass' | 'mixed') : 'mixed') : null;
const out = (s: string) => console.log(s);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-bench-agents-'));
let models: ModelStandin | undefined;

async function ask(question: string): Promise<boolean> {
  if (flag('--yes')) return true;
  if (!process.stdin.isTTY) {
    out(`${question} (not asked: no terminal; pass --yes to run)`);
    return false;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await new Promise<string>((r) => rl.question(`${question} [y/N] `, r));
  rl.close();
  return /^y(es)?$/i.test(a.trim());
}

async function main(): Promise<number> {
  const only = list(value('--only'));
  const skip = list(value('--skip'));
  const ids = (only.length ? only : CHECK_PROGRAMS.map((p) => p.id)).filter((id) => !skip.includes(id));
  let env: Record<string, string> | undefined;
  let commands: RunOptions['commands'];
  let prepare: ((dataDir: string) => void) | undefined;
  let tiers: RunOptions['tiers'];
  const limits = { ...(value('--turn') ? { turnMs: Number(value('--turn')) * 1000 } : {}), ...(value('--program') ? { programMs: Number(value('--program')) * 60_000 } : {}) };
  if (demoName) {
    const scenarios = DEMO_SCENARIOS[demoName] as Scenarios;
    const st = makeStandins(path.join(work, 'standins'), scenarios, ids);
    env = st.env;
    commands = st.commands;
    if (ids.includes('custom') && scenarios.custom !== ('missing' as never)) {
      models = await startModels(path.join(work, 'models'), (scenarios.custom as object) ?? {});
      prepare = models.prepare;
      tiers = { console: { quick: { model: 'endpoint/standin/standin-mini' }, standard: { model: 'endpoint/standin/standin-pro' } } };
    }
    Object.assign(limits, { startMs: 20_000, turnMs: 25_000, programMs: 180_000 }, limits);
    out(`Demo: stand-in programs (${demoName}); no account and no model is used.\n`);
  }
  // The cost, first: what the checks send, at the price of each program’s cheapest model (its Quick tier).
  const db = openDb(path.join(work, 'bench.db'));
  const pick = (tiers ?? tiersOf(db)) as Record<string, { quick?: { model?: string } }>;
  const found = findPrograms({ env, commands }).filter((f) => ids.includes(f.info.id));
  const estimate = estimateRun(db, { programs: found.map((f) => ({ id: f.info.id, installed: f.installed, model: f.info.tier ? pick[f.info.tier]?.quick?.model ?? (tierDefaults(db) as never as Record<string, { quick?: { model?: string } }>)[f.info.tier]?.quick?.model : undefined })) });
  out(renderEstimate(estimate) + '\n');
  if (!found.some((f) => f.installed)) {
    out('None of these programs is installed here.');
    return 2;
  }
  if (!(await ask('Run the checks?'))) return 2;
  let last = '';
  const run = await runChecks({
    trigger: 'cli',
    only: ids,
    env,
    commands,
    prepare,
    tiers,
    limits,
    keep: flag('--keep'),
    versionOf,
    app: config.version,
    root: path.join(work, 'scratch'),
    server: value('--server'),
    price: (model, t) => costOf(db, model, { tokensIn: t.in, tokensCached: t.cached, tokensOut: t.out }),
    onProgress: (p: Progress) => {
      const line = `[${p.done}/${p.total}] ${p.program ?? ''}${p.check ? ` · ${p.check}` : ''}${p.note ? ` · ${p.note}` : ''}`;
      if (line !== last && process.stderr.isTTY) process.stderr.write(`\r\x1b[K${line}`);
      last = line;
    },
  });
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  if (flag('--json')) out(JSON.stringify(run, null, 2));
  else out([renderTable(run), '', renderDifferences(run), '', renderCost(run), summary(run)].filter((l) => l !== undefined).join('\n'));
  db.close();
  return run.differences.length ? 1 : 0;
}

let code = 2;
try {
  code = await main();
} catch (e) {
  console.error((e as Error).message);
} finally {
  models?.stop();
  if (!flag('--keep')) fs.rmSync(work, { recursive: true, force: true });
  else out(`Kept: ${work}`);
}
process.exit(code);
