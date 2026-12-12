// Hydor's own settings of word suggestions: kept in the database (kv, "suggest.settings") as the part that differs from
// SUGGEST_DEFAULTS, read through the same checks a change goes through, so a value that is no longer valid reads as its default.
// Only the settings that are Hydor's own are kept here (where suggestions show, how sure they must be, whole sentences, what is read,
// what is learned from); the engine's (language model, its size, threads, learning, its schedule) belong to the Grayling engine on
// this computer, which every program that uses it shares: configure() hands those to it (service.ts).
import { GRAYLING_SETTING_KEYS } from 'grayling/node';
import { SUGGEST_DEFAULTS, SUGGEST_LIMITS, type SuggestSettings } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

export const KEY = 'suggest.settings';

const LLM = ['auto', 'on', 'off'] as const;
const QUANT = ['q8', 'q4'] as const;
const SCHEDULE = ['nightly', 'weekly', 'manual'] as const;
const WHERE = ['chat', 'docs', 'notes', 'other'] as const;
const SOURCES = ['messages', 'replies', 'notes', 'docs'] as const;
const NUMBERS = ['precision', 'typedWords', 'contextWords', 'threads', 'userWeight', 'trainThreads'] as const;
const SWITCHES = ['enabled', 'nextWord', 'midText', 'fixTypos', 'fixSentences', 'switchByLanguage', 'sessionCache', 'personalise', 'trainGpu'] as const;

/** The settings that are the engine's, shared by every program that uses it (what `GraylingSettings` holds). */
export const ENGINE_KEYS: readonly (keyof SuggestSettings)[] = GRAYLING_SETTING_KEYS;
const OWN_KEYS = (Object.keys(SUGGEST_DEFAULTS) as (keyof SuggestSettings)[]).filter((k) => !ENGINE_KEYS.includes(k));

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * `patch` laid over `base`, every field checked: a field of the wrong type or outside its limits is a 400 naming it
 * (`strict`), or left as it was (reading what is kept). Unknown fields are refused (strict) or ignored.
 */
export function merge(base: SuggestSettings, patch: unknown, strict: boolean): SuggestSettings {
  const out: SuggestSettings = { ...base, where: { ...base.where }, sources: { ...base.sources } };
  if (!isObj(patch)) {
    if (strict) throw new HttpError(400, 'Send the settings to change as an object');
    return out;
  }
  const bad = (field: string, why: string) => {
    if (strict) throw new HttpError(400, `${field}: ${why}`);
  };
  const o = out as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if ((SWITCHES as readonly string[]).includes(k)) {
      if (typeof v === 'boolean') o[k] = v;
      else bad(k, 'true or false');
    } else if (k === 'llm' || k === 'quant' || k === 'schedule') {
      const allowed: readonly string[] = k === 'llm' ? LLM : k === 'quant' ? QUANT : SCHEDULE;
      if (typeof v === 'string' && allowed.includes(v)) o[k] = v;
      else bad(k, `one of ${allowed.join(', ')}`);
    } else if ((NUMBERS as readonly string[]).includes(k)) {
      const [lo, hi] = SUGGEST_LIMITS[k as (typeof NUMBERS)[number]];
      const whole = k !== 'precision';
      if (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!whole || Number.isInteger(v))) o[k] = whole ? v : Math.round(v * 100) / 100;
      else bad(k, `${whole ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
    } else if (k === 'where' || k === 'sources') {
      const names: readonly string[] = k === 'where' ? WHERE : SOURCES;
      if (!isObj(v)) {
        bad(k, `an object with ${names.join(', ')}`);
        continue;
      }
      for (const [n, b] of Object.entries(v)) {
        if (!names.includes(n)) bad(`${k}.${n}`, `not one of ${names.join(', ')}`);
        else if (typeof b !== 'boolean') bad(`${k}.${n}`, 'true or false');
        else (o[k] as Record<string, boolean>)[n] = b;
      }
    } else bad(k, 'not a setting of word suggestions');
  }
  return out;
}

/** What a patch holds of the engine's settings (the keys it names), and what of Hydor's own. */
export function splitPatch(patch: Record<string, unknown>): { engine: Record<string, unknown>; own: Record<string, unknown> } {
  const engine: Record<string, unknown> = {};
  const own: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) ((ENGINE_KEYS as readonly string[]).includes(k) ? engine : own)[k] = v;
  return { engine, own };
}

/** Hydor's own settings now: the defaults, with what is kept laid over them (the engine's are the defaults here: the engine says its own). */
export function readSettings(db: DB): SuggestSettings {
  const raw = kvGet(db, KEY);
  if (!raw) return structuredClone(SUGGEST_DEFAULTS);
  try {
    const kept = JSON.parse(raw) as Record<string, unknown>;
    // An older version kept the engine's settings here too: they went to the engine (adopt), and are not read from here again.
    return merge(structuredClone(SUGGEST_DEFAULTS), splitPatch(isObj(kept) ? kept : {}).own, false);
  } catch {
    return structuredClone(SUGGEST_DEFAULTS);
  }
}

/** Keeps `next`'s own settings (only what differs from the defaults, so a later default shows in what was never changed). */
export function writeSettings(db: DB, next: SuggestSettings) {
  const diff: Record<string, unknown> = {};
  for (const k of OWN_KEYS) {
    if (JSON.stringify(next[k]) !== JSON.stringify(SUGGEST_DEFAULTS[k])) diff[k] = next[k];
  }
  kvSet(db, KEY, JSON.stringify(diff));
}
