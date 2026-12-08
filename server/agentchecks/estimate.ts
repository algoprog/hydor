// What a run is about to cost, said before it starts: how many model calls the checks make, how many tokens they read and
// write on a program's cheapest model, and what that comes to at API prices. A program on a plan draws on the plan instead
// (Claude Code, Codex, Grok Build, Antigravity: the figure is what it would cost at API prices, to size it).
//
// Every call carries the program's own instructions and Hydor's tools, which are read again (from the cache, mostly) with each of
// the program's calls, so a few words of answer cost tens of thousands of tokens read. Where an earlier run of the program exists,
// the figures are what it really used; else a guess from what each program sends, as the first live runs measured it (Claude Code
// read about 66,000 tokens a call, Codex about 33,000). The real figure shows in the result table, read from the sessions themselves.
import { CHECK_PROGRAMS, CHECKS, type CheckEstimate, type CheckProgram, type CheckRun } from '../../shared/agent-checks.ts';
import type { DB } from '../db.ts';
import { costOf } from '../prices.ts';
import { DEFAULT_LIMITS } from './checks.ts';
import { runsOf } from './store.ts';

/** Model calls the checks make for one program: ten short turns, the long answer (stopped early) and the answer after it, and the tool's second call. */
export const TURNS_PER_PROGRAM = 14;

/** What each program reads with every call before the conversation: its instructions and the tools it is given. */
const BASE_IN: Partial<Record<CheckProgram, number>> = { claude: 62_000, codex: 31_000, grok: 30_000, antigravity: 25_000, custom: 15_000 };
const BASE_OTHER = 15_000;
/** What each call adds to the next one's reading: the conversation so far. */
const GROWTH = 300;
/** The share of what is read that comes from the cache, where a program has one. */
const CACHED = 0.85;
const PLAN: CheckProgram[] = ['claude', 'codex', 'grok', 'antigravity'];

export interface EstimateInput {
  /** The programs the run would try, with whether each is installed and the model it would use when that is known. */
  programs: { id: CheckProgram; installed: boolean; model?: string }[];
  /** How many programs run at once (as the run does). */
  concurrency?: number;
  /** Earlier runs, newest first, to take what a program used from (the app's own kept runs by default). */
  earlier?: CheckRun[];
}

/** What the newest earlier run that went through the checks used, for a program: tokens read (cached included), cached, written, and when. */
export function measuredBy(runs: CheckRun[], id: CheckProgram): { read: number; cached: number; written: number; at: number } | null {
  for (const r of runs) {
    const p = r.programs.find((x) => x.id === id);
    if (!p || p.state !== 'done' || !p.tokens || r.stopped) continue;
    // A run that stopped early, or a program that did not start, used less than a whole one.
    if (Object.values(p.checks).filter((c) => c && c.outcome !== 'skipped').length < Math.ceil(CHECKS.length * 0.7)) continue;
    const read = p.tokens.in + p.tokens.cached;
    if (read > 0) return { read, cached: p.tokens.cached, written: p.tokens.out, at: r.endedAt ?? r.startedAt };
  }
  return null;
}

export function estimateRun(db: DB, input: EstimateInput): CheckEstimate {
  const earlier = input.earlier ?? runsOf(db);
  const programs: CheckEstimate['programs'] = [];
  let [turns, tokensIn, tokensOut, usd, partial, ran] = [0, 0, 0, 0, false, 0];
  for (const p of input.programs) {
    if (!p.installed) {
      programs.push({ id: p.id, installed: false, turns: 0, tokensIn: 0, tokensOut: 0 });
      continue;
    }
    const seen = measuredBy(earlier, p.id);
    const base = BASE_IN[p.id] ?? BASE_OTHER;
    // Each call reads its instructions and the conversation so far, which grows a little with each turn.
    const tIn = seen ? seen.read : Math.round(TURNS_PER_PROGRAM * base + (GROWTH * TURNS_PER_PROGRAM * (TURNS_PER_PROGRAM - 1)) / 2);
    const tCached = seen ? seen.cached : Math.round(tIn * CACHED);
    // A reply is a word, except for the long one that is stopped after a few seconds.
    const tOut = seen ? seen.written : TURNS_PER_PROGRAM * 60 + 300;
    const price = p.model ? costOf(db, p.model, { tokensIn: tIn - tCached, tokensCached: tCached, tokensOut: tOut }) : null;
    const plan = PLAN.includes(p.id);
    programs.push({
      id: p.id,
      installed: true,
      ...(p.model ? { model: p.model } : {}),
      turns: TURNS_PER_PROGRAM,
      tokensIn: tIn,
      tokensCached: tCached,
      tokensOut: tOut,
      ...(seen ? { measuredAt: seen.at } : {}),
      ...(price === null ? { usd: null } : { usd: price }),
      ...(plan ? { plan: true } : {}),
    });
    turns += TURNS_PER_PROGRAM;
    tokensIn += tIn;
    tokensOut += tOut;
    ran++;
    if (price === null) partial = true;
    else usd += price;
  }
  const waves = Math.ceil(ran / Math.max(1, input.concurrency ?? 3));
  return { programs, turns, tokensIn, tokensOut, usd: Math.round(usd * 1e4) / 1e4, partial, minutes: waves * Math.round(DEFAULT_LIMITS.programMs / 60_000) };
}

/** The programs of a run: all of them, less those left out. */
export const programIds = (skip: CheckProgram[] = []): CheckProgram[] => CHECK_PROGRAMS.map((p) => p.id).filter((id) => !skip.includes(id));
