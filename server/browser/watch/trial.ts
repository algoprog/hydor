// The trial check of a new watch: the server loads the page as the watch will and compares the part with what you saw. A
// page the server reads differently (drawn by scripts, behind a sign-in, another country's price) is checked in the
// desktop app instead, with your own sign-ins, when it is there. Nothing is saved.
import { HttpError } from '../../auth.ts';
import type { WatchCondition, WatchLocator, WatchMode, WatchTrial } from '../../../shared/watch.ts';
import { TRIAL_FETCH_DIFFERS, TRIAL_NOWHERE, TRIAL_OWN_DIFFERS, TRIAL_OWN_FAILED, TRIAL_OWN_MISSING } from '../../../shared/watch-words.ts';
import { calm, steadyShare } from './calm.ts';
import { holds, type Reading } from './judge.ts';
import { LoadFailed, type Loaded } from './load.ts';
import { readWatched } from './read.ts';

/** A whole page read the same when this share of it is what you saw (the rest moves: dates, counters, a note for visitors). */
const SAME_PAGE = 0.85;

export interface TrialEnv {
  load(url: string, mode: WatchMode): Promise<Loaded>;
  ownThere(): boolean;
}

export interface TrialAsk {
  url: string;
  title: string;
  locator: WatchLocator;
  condition: WatchCondition;
  /** What the part read as where you saw it. */
  seen: string;
}

/** Whether what a check read is what you saw. */
export function sameAsSeen(locator: WatchLocator, seen: string, value: string): boolean {
  if (locator.kind === 'product') return seen === value;
  if (locator.kind === 'page') return steadyShare(calm(seen), calm(value)) >= SAME_PAGE;
  return calm(seen) === calm(value);
}

interface Attempt {
  reading: Reading | null;
  failed?: LoadFailed | Error;
}

async function attempt(env: TrialEnv, ask: TrialAsk, mode: WatchMode): Promise<Attempt> {
  try {
    const page = await env.load(ask.url, mode);
    return { reading: readWatched(page.html, ask.locator, ask.url) };
  } catch (e) {
    return { reading: null, failed: e as Error };
  }
}

export async function trialCheck(env: TrialEnv, ask: TrialAsk): Promise<WatchTrial> {
  const result = (mode: WatchMode, modes: WatchMode[], reading: Reading, note?: string): WatchTrial => ({
    url: ask.url,
    title: ask.title,
    locator: ask.locator,
    condition: ask.condition,
    value: reading.value,
    mode,
    modes,
    ...(note ? { note } : {}),
    ...(holds(ask.condition.rule, reading) === true ? { holds: true } : {}),
  });
  const fetched = await attempt(env, ask, 'fetch');
  if (fetched.reading && sameAsSeen(ask.locator, ask.seen, fetched.reading.value)) return result('fetch', env.ownThere() ? ['fetch', 'own'] : ['fetch'], fetched.reading);
  // The site asked the server to slow down: nothing else is asked of it now.
  if (fetched.failed instanceof LoadFailed && fetched.failed.waitMs) throw fetched.failed;
  if (env.ownThere()) {
    const own = await attempt(env, ask, 'own');
    if (own.reading) {
      const why = fetched.failed ? (fetched.failed instanceof LoadFailed && fetched.failed.challenge ? fetched.failed.message : TRIAL_OWN_FAILED) : fetched.reading ? TRIAL_OWN_DIFFERS : TRIAL_OWN_MISSING;
      return result('own', fetched.reading ? ['own', 'fetch'] : ['own'], own.reading, why);
    }
  }
  if (fetched.reading) return result('fetch', ['fetch'], fetched.reading, TRIAL_FETCH_DIFFERS);
  throw new HttpError(422, fetched.failed ? `${TRIAL_NOWHERE} ${fetched.failed.message}` : TRIAL_NOWHERE);
}
