// What a run is about to cost, said before it starts: how many model calls the checks make, how many tokens they read and
// write on a program's cheapest model, and what that comes to at API prices. A program on a plan draws on the plan instead
// (Claude Code, Codex, Grok Build, Antigravity: the figure is what it would cost at API prices, to size it). A guess made
// from what the checks send, rounded up: the real figure shows in the result table, read from the sessions themselves.
import { CHECK_PROGRAMS, type CheckEstimate, type CheckProgram } from '../../shared/agent-checks.ts';
import type { DB } from '../db.ts';
import { costOf } from '../prices.ts';
import { DEFAULT_LIMITS } from './checks.ts';

/** Model calls the checks make for one program: ten short turns, the long answer (stopped early) and the answer after it, and the tool's second call. */
export const TURNS_PER_PROGRAM = 14;

/** What each program reads with every call: its own instructions are long (Claude Code, Codex), the others’ are short. */
const BASE_IN: Partial<Record<CheckProgram, number>> = { claude: 9000, codex: 6000, custom: 5000, antigravity: 4000, grok: 4000 };
const PLAN: CheckProgram[] = ['claude', 'codex', 'grok', 'antigravity'];

export interface EstimateInput {
  /** The programs the run would try, with whether each is installed and the model it would use when that is known. */
  programs: { id: CheckProgram; installed: boolean; model?: string }[];
  /** How many programs run at once (as the run does). */
  concurrency?: number;
}

export function estimateRun(db: DB, input: EstimateInput): CheckEstimate {
  const programs: CheckEstimate['programs'] = [];
  let [turns, tokensIn, tokensOut, usd, partial, ran] = [0, 0, 0, 0, false, 0];
  for (const p of input.programs) {
    if (!p.installed) {
      programs.push({ id: p.id, installed: false, turns: 0, tokensIn: 0, tokensOut: 0 });
      continue;
    }
    const base = BASE_IN[p.id] ?? 2500;
    // Each call reads its instructions and the conversation so far, which grows a little with each turn.
    const tIn = Math.round(TURNS_PER_PROGRAM * (base + 400));
    // A reply is a word, except for the long one that is stopped after a few seconds.
    const tOut = TURNS_PER_PROGRAM * 60 + 300;
    const price = p.model ? costOf(db, p.model, { tokensIn: tIn, tokensCached: 0, tokensOut: tOut }) : null;
    const plan = PLAN.includes(p.id);
    programs.push({ id: p.id, installed: true, ...(p.model ? { model: p.model } : {}), turns: TURNS_PER_PROGRAM, tokensIn: tIn, tokensOut: tOut, ...(price === null ? { usd: null } : { usd: price }), ...(plan ? { plan: true } : {}) });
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
