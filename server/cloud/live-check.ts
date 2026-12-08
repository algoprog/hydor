// A check of one provider's adapter against the real service, run by hand by someone with a key (never by the tests, which
// stand in for every provider). Without --start it only reads: the sizes and prices, and the boxes this tag has there.
// With --start it makes the smallest box, waits until Hydor runs there, runs a command, and removes it, so it costs a few
// cents. The key comes from the environment, under its vault name.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/cloud/live-check.ts
//   HETZNER_API_TOKEN=… DATA_DIR=/tmp/hydor-cloud-live node dist/dev/live-check.js hetzner [--start]
//   MODAL_TOKEN_ID=… MODAL_TOKEN_SECRET=… DATA_DIR=/tmp/hydor-cloud-live node dist/dev/live-check.js modal [--start]
//   E2B_API_KEY=… DATA_DIR=/tmp/hydor-cloud-live node dist/dev/live-check.js e2b [--start]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { perHour } from '../../shared/cloud.ts';
import { realProviders } from './providers/index.ts';
import { source } from './setup.ts';

const [id, flag] = process.argv.slice(2);
if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
const p = realProviders().find((x) => x.id === id);
if (!p) {
  console.error('Name a provider: hetzner, modal or e2b');
  process.exit(2);
}
const keys = Object.fromEntries(p.keyNames.map((k) => [k, process.env[k] ?? '']));
const missing = p.keyNames.filter((k) => !keys[k]);
if (missing.length) {
  console.log(`Skipped: no ${missing.join(' or ')} in the environment.`);
  process.exit(0);
}
const owner = `live-check-${os.hostname()}`;
const sizes = await p.sizes(keys, { region: 'fsn1', eurUsd: 1.16 });
console.log(`${p.name}: ${sizes.length} sizes`);
for (const s of sizes) console.log(`  ${s.id.padEnd(16)} ${s.label.padEnd(32)} ${perHour(s.usdPerHour)} an hour${s.price ? ` (${s.price.perHour} ${s.price.currency})` : ''}`);
console.log(`Boxes tagged ${owner}: ${(await p.list(keys, owner)).length}`);
if (flag !== '--start') process.exit(0);

const box = `live${Date.now().toString(36)}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-cloud-live-'));
const spec = { box, name: `hydor-${box}`, owner, size: sizes[0], region: 'fsn1', ...source(), dir };
const t0 = Date.now();
const say = (step: string, note?: string) => console.log(`  [${Math.round((Date.now() - t0) / 1000)}s] ${step}${note ? `: ${note}` : ''}`);
const handle = await p.create(keys, spec, say);
try {
  const ready = await p.prepare(keys, spec, handle, say);
  console.log(`Ready at ${ready.address.via === 'url' ? ready.address.url : `${ready.address.user}@${ready.address.host}`} after ${Math.round((Date.now() - t0) / 1000)} s; token ${ready.token.slice(0, 8)}…`);
  const r = await p.exec(keys, spec, handle, 'uname -a && node --version', { timeoutMs: 60_000 });
  console.log(r.out.trim());
} finally {
  await p.remove(keys, handle);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`Removed. Boxes tagged ${owner} left: ${(await p.list(keys, owner)).length}`);
}
