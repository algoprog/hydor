// What the tokens would cost at API prices, for the Usage page's estimates. Rates come from LiteLLM's
// public price table (fetched at most once a day, kept in the data folder) and from prices you set
// yourself, which win. Subscriptions are flat-rate: this is what the same work would cost per token.
import fs from 'node:fs';
import path from 'node:path';
import type { ModelPrice } from '../shared/types.ts';
import { config } from './config.ts';
import type { DB } from './db.ts';
import { kvGet, kvSet } from './db.ts';
import { catalog } from './models/openrouter.ts';

/** Where the table comes from (read at each fetch; '' for nowhere). */
const source = () => process.env.PRICES_URL ?? 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
const CACHE = path.join(config.dataDir, 'model-prices.json');
const DAY = 86400_000;

interface Rate {
  input: number;
  output: number;
  cacheRead: number;
}

let table: Map<string, Rate> | null = null;
let fetching: Promise<void> | null = null;
/** A fetch of the table failed since the app started: nothing waits for it again. */
let unreachable = false;
const OR_CACHE = path.join(config.dataDir, 'openrouter-prices.json');
let router: Record<string, ModelPrice> | undefined;
let routerAt = 0;
let routerFetch: Promise<void> | null = null;

/** OpenRouter's own rates, refreshed automatically and kept for offline use. */
export async function refreshOpenRouterPrices() {
  if (!router) {
    try {
      router = JSON.parse(fs.readFileSync(OR_CACHE, 'utf8'));
      routerAt = fs.statSync(OR_CACHE).mtimeMs;
    } catch { router = {}; }
  }
  if (Date.now() - routerAt < 3600_000) return;
  if (!routerFetch) routerFetch = catalog().then((models) => {
    const prices = Object.fromEntries(models.filter((m) => m.price).map((m) => [m.id.toLowerCase(), m.price!]));
    router = prices;
    fs.writeFileSync(OR_CACHE, JSON.stringify(prices));
    routerAt = Date.now();
  }).catch(() => { routerAt = Date.now() - 3600_000 + 60_000; }).finally(() => { routerFetch = null; });
  await routerFetch;
}

function parseTable(raw: Record<string, any>): Map<string, Rate> {
  const out = new Map<string, Rate>();
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object' || typeof v.input_cost_per_token !== 'number' || typeof v.output_cost_per_token !== 'number') continue;
    out.set(k.toLowerCase(), {
      input: v.input_cost_per_token * 1e6,
      output: v.output_cost_per_token * 1e6,
      cacheRead: (typeof v.cache_read_input_token_cost === 'number' ? v.cache_read_input_token_cost : v.input_cost_per_token) * 1e6,
    });
  }
  return out;
}

/** Loads the cached table, and refreshes it in the background when it is a day old. */
function ensureTable(): Map<string, Rate> {
  if (!table) {
    try {
      table = parseTable(JSON.parse(fs.readFileSync(CACHE, 'utf8')));
    } catch {
      table = new Map();
    }
  }
  const age = (() => {
    try {
      return Date.now() - fs.statSync(CACHE).mtimeMs;
    } catch {
      return Infinity;
    }
  })();
  const from = source();
  if (from && age > DAY && !fetching) {
    fetching = fetch(from, { signal: AbortSignal.timeout(20_000) })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const text = await r.text();
        const parsed = parseTable(JSON.parse(text));
        if (parsed.size) {
          fs.writeFileSync(CACHE, text);
          table = parsed;
        }
      })
      .catch(() => {
        unreachable = true;
        // Offline or blocked: try again in an hour, keep what we have.
        try {
          fs.utimesSync(CACHE, new Date(), new Date(Date.now() - DAY + 3600_000));
        } catch {}
      })
      .finally(() => (fetching = null));
  }
  return table;
}

/** Prices you set, per million tokens, by model. */
export function priceOverrides(db: DB): Record<string, ModelPrice> {
  try {
    return JSON.parse(kvGet(db, 'model_prices') ?? '{}');
  } catch {
    return {};
  }
}

export function setPriceOverrides(db: DB, prices: Record<string, ModelPrice>) {
  const clean: Record<string, ModelPrice> = {};
  for (const [m, p] of Object.entries(prices ?? {})) {
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
    const input = n(p?.input);
    const output = n(p?.output);
    if (!m.trim() || input === undefined || output === undefined) continue;
    clean[m.trim()] = { input, output, cacheRead: n(p?.cacheRead) };
  }
  kvSet(db, 'model_prices', JSON.stringify(clean));
}

// Family names alone ("opus") could be any generation, and synthetic replies are free.
const UNPRICED = new Set(['', 'default', 'opus', 'sonnet', 'haiku', 'fable', '<synthetic>', 'synthetic']);

/** The rate for a model as transcripts name it: yours first, then the table under the names it may use. */
export function rateFor(db: DB, model: string | null | undefined): (ModelPrice & { source: 'custom' | 'table' }) | null {
  const m = String(model ?? '').trim();
  const own = priceOverrides(db)[m];
  if (own) return { ...own, source: 'custom' };
  const key = m.toLowerCase().replace(/\[.*\]$/, '');
  if (key.startsWith('openrouter/')) {
    void refreshOpenRouterPrices();
    const r = router?.[key];
    return r ? { ...r, source: 'table' } : null;
  }
  if (UNPRICED.has(key)) return null;
  const t = ensureTable();
  const bare = key.replace(/-\d{8}$/, '');
  // Antigravity CLI and Grok Build name their models plainly ("gemini-4-neon", "grok-4.7").
  for (const k of [key, bare, `anthropic/${key}`, `anthropic/${bare}`, `openai/${key}`, `openai/${bare}`, `gemini/${key}`, `xai/${key}`, bare.replace(/(\d)-(\d)(?!\d)/g, '$1.$2')]) {
    const r = t.get(k);
    if (r) return { input: r.input, output: r.output, cacheRead: r.cacheRead, source: 'table' };
  }
  return null;
}

/**
 * Waits for the rates these models need when none have been read yet (the first use on a computer fetches them in the
 * background), so that a first answer says what a later one would. Offline, it waits for one try only.
 */
export async function ratesReady(db: DB, models: (string | null | undefined)[]): Promise<void> {
  const own = priceOverrides(db);
  const keys = models
    .map((m) => String(m ?? '').trim())
    .filter((m) => !own[m])
    .map((m) => m.toLowerCase().replace(/\[.*\]$/, ''))
    .filter((k) => !UNPRICED.has(k));
  const routed = keys.filter((k) => k.startsWith('openrouter/'));
  if (routed.some((k) => !router?.[k])) await refreshOpenRouterPrices();
  if (keys.length > routed.length && !ensureTable().size && !unreachable) await fetching;
}

/** Dollars for these tokens; null when the model has no known price. */
export function costOf(db: DB, model: string | null | undefined, t: { tokensIn: number; tokensCached: number; tokensOut: number }): number | null {
  const r = rateFor(db, model);
  if (!r) return null;
  return (t.tokensIn * r.input + t.tokensCached * (r.cacheRead ?? r.input) + t.tokensOut * r.output) / 1e6;
}
