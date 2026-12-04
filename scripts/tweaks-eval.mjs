// Change this site… measured with the real helper model (scripts/tweaks-eval/run.ts, which says how): builds it and runs it with a scratch
// data folder under /tmp. It asks `claude -p`, so it needs Claude Code signed in, and costs a few cents a run (capped: CAP_USD, 3).
// Not part of npm test. The numbers measured are in scripts/tweaks-eval/README.md.
//   node scripts/tweaks-eval.mjs [--check] [--only yt-ads,docs-toc] [--model haiku] [--again sonnet]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, DATA_DIR: process.env.DATA_DIR ?? '/tmp/hydor-tweaks-eval/data', CUDA_VISIBLE_DEVICES: '' };
const run = (args, extra) => spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...env, ...extra } }).status ?? 1;
const built = run(['scripts/build-server.mjs', 'scripts/tweaks-eval/run.ts'], { OUTDIR: 'dist/dev' });
process.exit(built || run(['dist/dev/run.js', ...process.argv.slice(2)]));
