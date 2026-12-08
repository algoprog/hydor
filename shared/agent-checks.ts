// Agent checks (Settings → Agents → Check agents, `npm run bench:agents`): each agent program Hydor runs goes through the same
// short checks in a scratch copy of the app, and what came of them is compared with what Hydor's code says the program does.
// This file has the words both sides use: the programs, the checks, what the code declares for each pair, how a result is
// compared with it (a difference is marked), and the settings of the weekly run. The work itself is server/agentchecks/.
import type { Agent } from './types.ts';

/** The programs a check run covers. `custom` is Hydor's own agent (its id in the code is "console"). */
export type CheckProgram = 'claude' | 'codex' | 'gemini' | 'opencode' | 'grok' | 'antigravity' | 'qwen' | 'goose' | 'kimi' | 'auggie' | 'custom';

export interface CheckProgramInfo {
  id: CheckProgram;
  name: string;
  agent: Agent;
  /** The ACP agent's id in Settings → More agents (Custom's is "console"). */
  acp?: string;
  /** The tier the program's cheapest model comes from (shared/tiers.ts); the others take the cheapest by name. */
  tier?: 'claude' | 'codex' | 'console' | 'grok' | 'antigravity';
}

/** In the order the table lists them. */
export const CHECK_PROGRAMS: CheckProgramInfo[] = [
  { id: 'claude', name: 'Claude Code', agent: 'claude', tier: 'claude' },
  { id: 'codex', name: 'Codex', agent: 'codex', tier: 'codex' },
  { id: 'gemini', name: 'Gemini CLI', agent: 'acp', acp: 'gemini' },
  { id: 'opencode', name: 'OpenCode', agent: 'acp', acp: 'opencode' },
  { id: 'grok', name: 'Grok Build', agent: 'acp', acp: 'grok', tier: 'grok' },
  { id: 'antigravity', name: 'Antigravity CLI', agent: 'acp', acp: 'antigravity', tier: 'antigravity' },
  { id: 'qwen', name: 'Qwen Code', agent: 'acp', acp: 'qwen' },
  { id: 'goose', name: 'Goose', agent: 'acp', acp: 'goose' },
  { id: 'kimi', name: 'Kimi CLI', agent: 'acp', acp: 'kimi' },
  { id: 'auggie', name: 'Auggie', agent: 'acp', acp: 'auggie' },
  { id: 'custom', name: 'Custom', agent: 'acp', acp: 'console', tier: 'console' },
];

export const isCheckProgram = (v: unknown): v is CheckProgram => CHECK_PROGRAMS.some((p) => p.id === v);
export const checkProgram = (id: string): CheckProgramInfo | undefined => CHECK_PROGRAMS.find((p) => p.id === id);

export type CheckId = 'start' | 'tool' | 'approval' | 'denial' | 'image' | 'stop' | 'resume' | 'fork' | 'usage' | 'model' | 'effort';

export interface CheckInfo {
  id: CheckId;
  label: string;
  /** What it asks the program to do, in a line. */
  what: string;
}

/** In the order they run, and the table's columns. */
export const CHECKS: CheckInfo[] = [
  { id: 'start', label: 'Starts and answers', what: 'Starts a session and answers a short message.' },
  { id: 'tool', label: 'Hydor’s tool', what: 'Uses one of Hydor’s own tools and reports what it returned.' },
  { id: 'approval', label: 'Asks for approval', what: 'Asks before it writes a file, and writes it once allowed.' },
  { id: 'denial', label: 'Respects a denial', what: 'Leaves the file unwritten when you say no, and carries on.' },
  { id: 'image', label: 'Reads a picture', what: 'Looks at a small picture and names its colour.' },
  { id: 'stop', label: 'Stops mid-turn', what: 'Stops a long answer when asked, and takes the next message.' },
  { id: 'resume', label: 'Resumes after a restart', what: 'After Hydor and the program restart, still knows what it was told.' },
  { id: 'fork', label: 'Forks', what: 'Starts a copy of the conversation that knows what came before.' },
  { id: 'usage', label: 'Reports usage', what: 'Says what its turns used (tokens or cost).' },
  { id: 'model', label: 'Switches model', what: 'Moves to another model in the middle of a session and still answers.' },
  { id: 'effort', label: 'Switches effort', what: 'Moves to another reasoning effort and still answers.' },
];

/** The checks' short names, for the heads of a table's columns. */
export const CHECK_SHORT: Record<CheckId, string> = { start: 'Start', tool: 'Tool', approval: 'Ask', denial: 'Deny', image: 'Picture', stop: 'Stop', resume: 'Resume', fork: 'Fork', usage: 'Usage', model: 'Model', effort: 'Effort' };

export const checkInfo = (id: string): CheckInfo | undefined => CHECKS.find((c) => c.id === id);

/**
 * What Hydor's code says of a program for a check: `yes` (Hydor expects it to work), `no` (Hydor does not offer it for this
 * program), or `offered` (Hydor does it when the program says it can: pictures, reopening a session, a thinking level…).
 */
export type Declared = 'yes' | 'no' | 'offered';

export interface Declaration {
  says: Declared;
  /** Why, in a line: where Hydor's code decides it. */
  why: string;
}

const yes = (why: string): Declaration => ({ says: 'yes', why });
const no = (why: string): Declaration => ({ says: 'no', why });
const offered = (why: string): Declaration => ({ says: 'offered', why });

/** Fork, handoff and rewind are for the programs Hydor holds the conversation of itself: server/sessions.ts (fork). */
export const FORKABLE: Record<CheckProgram, boolean> = { claude: true, codex: true, gemini: false, opencode: false, grok: false, antigravity: false, qwen: false, goose: false, kimi: false, auggie: false, custom: true };

const NATIVE_FORK = 'Hydor forks Claude Code, Codex and Custom sessions; other agents answer “Not available for this agent”.';
const NO_FORK = no(NATIVE_FORK);

/** What the code says of an ACP agent other than Custom, from what ACP lets an agent announce when it starts. */
function acpGeneric(): Record<CheckId, Declaration> {
  return {
    start: yes('Hydor starts it over ACP and sends the first message.'),
    tool: offered('Hydor gives its tools by address, or through a bridge when the agent takes servers only as commands; an agent that refuses MCP servers keeps its own tools.'),
    approval: yes('The agent asks with session/request_permission and Hydor shows the card.'),
    denial: yes('A refusal goes back as the card’s deny option.'),
    image: offered('Pictures go with the message only when the agent says it takes them.'),
    stop: yes('Stop sends session/cancel.'),
    resume: offered('Hydor reopens the agent’s session when it says it can load one; otherwise it starts afresh with a note.'),
    fork: NO_FORK,
    usage: offered('Hydor reads what the agent reports with its updates; not every agent reports.'),
    model: offered('Hydor switches among the models the agent lists for the session.'),
    effort: offered('Hydor sets the agent’s thought-level option when it has one.'),
  };
}

/** The agents that sign in with an account of Hydor’s and report each turn’s use (Grok Build, Antigravity CLI). */
function acpAccount(): Record<CheckId, Declaration> {
  return {
    ...acpGeneric(),
    usage: yes('Hydor reads each turn’s tokens from the answer to the prompt.'),
    model: yes('Hydor asks the program for its models and their efforts.'),
    effort: yes('Hydor asks the program for the efforts each model takes.'),
  };
}

const NATIVE: Record<CheckId, Declaration> = {
  start: yes('Hydor starts the program and sends the first message.'),
  tool: yes('Hydor gives its tools to the program over MCP, and they need no approval.'),
  approval: yes('The program asks for each step in Ask mode and Hydor shows the card.'),
  denial: yes('A refusal goes back to the program as the answer to its question.'),
  image: yes('Pictures go with the message.'),
  stop: yes('Stop interrupts the turn and the program stays ready.'),
  resume: yes('Hydor starts the program again with the session’s own id.'),
  fork: yes(NATIVE_FORK),
  usage: yes('Hydor counts the tokens each turn reports.'),
  model: yes('Hydor sets the model on the running program.'),
  effort: yes('Hydor sets the effort on the running program.'),
};

const CUSTOM: Record<CheckId, Declaration> = {
  ...NATIVE,
  tool: yes('Custom has Hydor’s tools in its own list.'),
  approval: yes('Custom asks before a step in its Ask mode.'),
  image: offered('Custom sends the picture to a model that takes pictures.'),
  stop: yes('Stop cancels the turn and the model call.'),
  resume: yes('Custom keeps its conversation in Hydor’s own files.'),
  model: yes('Hydor sets the model between turns.'),
  effort: offered('Custom offers an effort for a model that reasons.'),
};

/** What Hydor’s code says of each program for each check. */
export const DECLARED: Record<CheckProgram, Record<CheckId, Declaration>> = {
  claude: NATIVE,
  codex: NATIVE,
  gemini: acpGeneric(),
  opencode: acpGeneric(),
  grok: acpAccount(),
  antigravity: acpAccount(),
  qwen: acpGeneric(),
  goose: acpGeneric(),
  kimi: acpGeneric(),
  auggie: acpGeneric(),
  custom: CUSTOM,
};

/**
 * How a check came out. pass: it did what the check asks. fail: it did not, or did something else. unsupported: the program
 * says it cannot (no pictures, no way to reopen a session) or Hydor does not offer it (fork). skipped: not tried, because an
 * earlier check it needs did not pass.
 */
export type Outcome = 'pass' | 'fail' | 'unsupported' | 'skipped';

export interface CheckResult {
  outcome: Outcome;
  /** What was seen, in a line (what failed, or what the program said). */
  note?: string;
  /** How long it took. */
  ms: number;
}

/** broken: Hydor expects it and it does not work. more: it works where Hydor says it is not offered. lacks: Hydor expects it and the program says it cannot. */
export type DifferenceKind = 'broken' | 'more' | 'lacks';

export interface Difference {
  program: CheckProgram;
  check: CheckId;
  kind: DifferenceKind;
  says: Declared;
  saw: Outcome;
  /** Plain words, for the table and the Inbox. */
  text: string;
}

/** The difference between a declaration and a result, or null when they agree (or the check was not tried). */
export function compare(program: CheckProgram, check: CheckId, result: CheckResult | undefined, declared: Declaration = DECLARED[program][check]): Difference | null {
  if (!result || result.outcome === 'skipped') return null;
  const name = checkProgram(program)?.name ?? program;
  const label = checkInfo(check)?.label ?? check;
  const pre = { program, check, says: declared.says, saw: result.outcome };
  const seen = result.note ? ` (${result.note})` : '';
  if (declared.says === 'no') {
    return result.outcome === 'pass' ? { ...pre, kind: 'more', text: `${name}: “${label}” works, though Hydor does not offer it for ${name}${seen}.` } : null;
  }
  if (result.outcome === 'fail') return { ...pre, kind: 'broken', text: `${name}: “${label}” did not work${seen}, and Hydor expects ${declared.says === 'yes' ? 'it to' : 'it to when the program offers it'}.` };
  if (result.outcome === 'unsupported' && declared.says === 'yes') return { ...pre, kind: 'lacks', text: `${name}: “${label}” is not there${seen}, and Hydor expects it.` };
  return null;
}

export type ProgramState = 'done' | 'not-installed' | 'not-signed-in' | 'not-set-up' | 'timed-out' | 'error';

export interface ProgramResult {
  id: CheckProgram;
  state: ProgramState;
  /** Why it was not run, or what stopped it. */
  note?: string;
  /** What `--version` said. */
  version?: string;
  /** The model the checks ran on (the cheapest one), and its effort. */
  model?: string;
  effort?: string;
  checks: Partial<Record<CheckId, CheckResult>>;
  /** What the checks used, as the sessions counted it. */
  tokens?: { in: number; out: number; cached: number };
  /** In dollars at API prices, when the model has one. */
  costUsd?: number | null;
  ms?: number;
}

export type CheckTrigger = 'manual' | 'weekly' | 'cli';

export interface CheckRun {
  id: string;
  trigger: CheckTrigger;
  startedAt: number;
  endedAt?: number;
  /** Stopped by the person before it was done. */
  stopped?: boolean;
  /** The app’s version, and what each program’s version was, so a later run can say what updated. */
  app?: string;
  /** How many files and folders of the programs' own histories the run took away: its own, and the leftovers of earlier runs. */
  tidied?: number;
  programs: ProgramResult[];
  differences: Difference[];
}

/** What a run is about to cost, shown before it starts (shared/agent-checks.ts → server/agentchecks/estimate.ts). */
export interface CheckEstimate {
  programs: {
    id: CheckProgram;
    installed: boolean;
    /** The model it would use, when known before it starts. */
    model?: string;
    /** Model calls (turns) the checks make. */
    turns: number;
    /** Tokens read, those read from the cache (the program's instructions and Hydor's tools are sent with every call) included. */
    tokensIn: number;
    /** Of those, the ones read from the cache (priced lower). */
    tokensCached?: number;
    tokensOut: number;
    /** What an earlier run of this program really used is what the figures say; when it was (ms). Else they are a guess from what the checks send. */
    measuredAt?: number;
    /** Dollars at API prices; null when the model has no price; undefined for what runs on a plan that bills nothing extra. */
    usd?: number | null;
    /** Where it is drawn: the program’s plan or key. */
    plan?: boolean;
  }[];
  turns: number;
  tokensIn: number;
  tokensOut: number;
  /** The sum of the prices that are known. */
  usd: number;
  /** Some model had no price: the sum is a part. */
  partial: boolean;
  /** Longest it may take, in minutes. */
  minutes: number;
}

export interface CheckSettings {
  /** Run every week (off until you turn it on: it uses your plans). */
  weekly: boolean;
  /** 0 Sunday … 6 Saturday. */
  day: number;
  /** "HH:MM", in your time zone. */
  time: string;
  /** Skip a week when no program updated since the last run. */
  onlyUpdated: boolean;
  /** Programs left out of runs. */
  skip: CheckProgram[];
}

export const DEFAULT_CHECK_SETTINGS: CheckSettings = { weekly: false, day: 1, time: '03:00', onlyUpdated: true, skip: [] };

export function cleanCheckSettings(v: unknown, base: CheckSettings = DEFAULT_CHECK_SETTINGS): CheckSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof CheckSettings, unknown>>;
  const time = typeof o.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) ? o.time : base.time;
  const day = typeof o.day === 'number' && Number.isInteger(o.day) && o.day >= 0 && o.day <= 6 ? o.day : base.day;
  return {
    weekly: typeof o.weekly === 'boolean' ? o.weekly : base.weekly,
    day,
    time,
    onlyUpdated: typeof o.onlyUpdated === 'boolean' ? o.onlyUpdated : base.onlyUpdated,
    skip: Array.isArray(o.skip) ? [...new Set(o.skip.filter(isCheckProgram))] : base.skip,
  };
}

/** The state of the page: the last run, the settings, the estimate for a run now, and a run under way. */
export interface CheckState {
  settings: CheckSettings;
  last: CheckRun | null;
  /** The runs before it, newest first, shortened to what changed between them. */
  history: { id: string; startedAt: number; trigger: CheckTrigger; differences: number; passed: number; tried: number }[];
  estimate: CheckEstimate;
  running: { id: string; trigger: CheckTrigger; startedAt: number; program?: CheckProgram; check?: CheckId; done: number; total: number } | null;
  /** When the next weekly run is due, if it is on. */
  nextAt?: number;
}

/** How a result reads in a table cell. */
export const OUTCOME_MARK: Record<Outcome, string> = { pass: '✓', fail: '✗', unsupported: '–', skipped: '·' };

/** Counts for a program’s row. */
export function tally(r: ProgramResult): { passed: number; failed: number; unsupported: number; skipped: number } {
  const t = { passed: 0, failed: 0, unsupported: 0, skipped: 0 };
  for (const c of CHECKS) {
    const o = r.checks[c.id]?.outcome;
    if (o === 'pass') t.passed++;
    else if (o === 'fail') t.failed++;
    else if (o === 'unsupported') t.unsupported++;
    else if (o === 'skipped') t.skipped++;
  }
  return t;
}

/** The differences of a run, found again from its results (the declared table may have changed since). */
export function differencesOf(programs: ProgramResult[]): Difference[] {
  const out: Difference[] = [];
  for (const p of programs) for (const c of CHECKS) {
    const d = compare(p.id, c.id, p.checks[c.id]);
    if (d) out.push(d);
  }
  return out;
}

/**
 * What changed between two runs, for the Inbox: a difference now that the last run did not have, or one it had that is gone,
 * and programs whose version changed. Empty when nothing did.
 */
export function changesBetween(before: CheckRun | null | undefined, now: CheckRun): { fresh: Difference[]; gone: Difference[]; updated: { program: CheckProgram; from?: string; to?: string }[] } {
  const key = (d: Difference) => `${d.program}:${d.check}:${d.kind}`;
  const had = new Set((before?.differences ?? []).map(key));
  const has = new Set(now.differences.map(key));
  const updated = now.programs
    .map((p) => ({ program: p.id, from: before?.programs.find((b) => b.id === p.id)?.version, to: p.version }))
    .filter((u) => u.to && u.from && u.to !== u.from);
  return { fresh: now.differences.filter((d) => !had.has(key(d))), gone: (before?.differences ?? []).filter((d) => !has.has(key(d))), updated };
}
