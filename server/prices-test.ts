// Script test for the price table's names (server/prices.ts rateFor): Antigravity CLI and Grok Build name their models plainly
// ("gemini-4-neon", "grok-4.7") where the table has "gemini/gemini-4-neon" and "xai/grok-4.7". The table is read from the cached
// file in the data folder (model-prices.json), written here first; nothing is fetched.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/prices-test.ts && DATA_DIR=/tmp/hydor-test-prices PRICES_URL= node dist/dev/prices-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config, ensureDirs } from './config.ts';
import { openDb } from './db.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || process.env.PRICES_URL !== '') {
  console.error('Run with DATA_DIR=/tmp/… and PRICES_URL= (empty) so nothing touches real data or the network.');
  process.exit(2);
}
ensureDirs();
const per = (usd: number) => usd / 1e6;
fs.writeFileSync(
  path.join(config.dataDir, 'model-prices.json'),
  JSON.stringify({
    'gemini/gemini-4-neon': { input_cost_per_token: per(2), output_cost_per_token: per(12), cache_read_input_token_cost: per(0.2) },
    'gemini/gemini-4-hydrogen': { input_cost_per_token: per(0.1), output_cost_per_token: per(0.4) },
    'xai/grok-4.7': { input_cost_per_token: per(3), output_cost_per_token: per(15), cache_read_input_token_cost: per(0.75) },
    'xai/grok-4.7-fast': { input_cost_per_token: per(6), output_cost_per_token: per(30) },
    // A plain name is the first thing tried.
    'gemini-4-carbon': { input_cost_per_token: per(1), output_cost_per_token: per(5) },
    'gemini/gemini-4-carbon': { input_cost_per_token: per(9), output_cost_per_token: per(9) },
    'anthropic/claude-opus-5-5': { input_cost_per_token: per(4), output_cost_per_token: per(20) },
    'openai/gpt-6.1-sol': { input_cost_per_token: per(5), output_cost_per_token: per(25) },
    'sample_spec': { note: 'not a model' },
  }),
);
const { costOf, rateFor, setPriceOverrides } = await import('./prices.ts');
const db = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-prices-test-')), 'test.db'));
const near = (a: number | undefined, b: number) => assert.ok(a !== undefined && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const rate = (m: string | null | undefined) => rateFor(db, m);

// Antigravity CLI's and Grok Build's plain names find the table's prefixed ones.
for (const [model, input, output, cache] of [
  ['gemini-4-neon', 2, 12, 0.2],
  ['gemini-4-hydrogen', 0.1, 0.4, 0.1],
  ['grok-4.7', 3, 15, 0.75],
  ['grok-4.7-fast', 6, 30, 6],
] as const) {
  const r = rate(model);
  assert.ok(r, model);
  assert.equal(r.source, 'table');
  near(r.input, input);
  near(r.output, output);
  near(r.cacheRead, cache);
}
// However it is written: case, the context suffix some programs add.
near(rate('Gemini-4-Neon')?.input, 2);
near(rate('gemini-4-neon[1m]')?.output, 12);
near(rate('  grok-4.7 ')?.input, 3);
// The names tried before are tried first: a plain entry beats the prefixed one, and the old prefixes still work.
near(rate('gemini-4-carbon')?.input, 1);
near(rate('claude-opus-5-5')?.input, 4);
near(rate('claude-opus-5-5-20261101')?.input, 4);
near(rate('gpt-6.1-sol')?.output, 25);
// A model the table does not have, and what is no model.
assert.equal(rate('gemini-9-made-up'), null);
assert.equal(rate('grok-9'), null);
assert.equal(rate('sample_spec'), null);
assert.equal(rate(''), null);
assert.equal(rate(undefined), null);
assert.equal(rate(null), null);
assert.equal(rate('default'), null);
// The price you set comes before the table's.
setPriceOverrides(db, { 'gemini-4-neon': { input: 1, output: 2 } });
assert.deepEqual(rate('gemini-4-neon'), { input: 1, output: 2, source: 'custom' });
near(rate('grok-4.7')?.input, 3);
setPriceOverrides(db, {});
// Dollars: a million tokens in and out.
near(costOf(db, 'gemini-4-neon', { tokensIn: 1e6, tokensCached: 0, tokensOut: 1e6 })!, 14);
near(costOf(db, 'grok-4.7', { tokensIn: 1e6, tokensCached: 1e6, tokensOut: 0 })!, 3.75);
assert.equal(costOf(db, 'gemini-9-made-up', { tokensIn: 1, tokensCached: 0, tokensOut: 1 }), null);

console.log('prices: ok');
process.exit(0);
