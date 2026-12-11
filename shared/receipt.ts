// What a turn left, told from what it ran: the last result of each check (tests, types, lint, build) after its last edit,
// whether it edited files after its last check, and the words the sidebar's "Done" line and the row under the reply use
// for them and for where the changes stand in git. Pure: the server keeps the receipt when a turn ends (server/receipt),
// the page reads `turnChecks` itself for the turns it shows.
import { readCheck, type CheckKind, type CheckResult } from './checks.ts';
import type { CheckLite, TimelineItem, ToolInfo, TurnReceipt } from './types.ts';

/** A check that ran in a turn: its result and the step it ran in (the page scrolls to it). */
export interface TurnCheck extends CheckResult {
  /** The id and sequence number of its command's item. */
  id: string;
  seq: number;
}

export interface TurnChecks {
  /** The last result of each kind that ran after the turn's last edit (all of them when it edited nothing), in the order they ran. */
  checks: TurnCheck[];
  /** The turn edited files after the last check it ran: none of the results is for what it left. */
  stale: boolean;
  /** The command step to show for them: the first check that failed, else the last that ran (when stale, the last one that did). */
  target?: string;
}

/** The result of a command step that has ended, null for any other step (or one that only started a background task). */
export function checkOfTool(t: ToolInfo): CheckResult | null {
  if (t.category !== 'command' || t.background) return null;
  if (t.status !== 'ok' && t.status !== 'error') return null;
  const exit = t.exitCode ?? (t.status === 'ok' ? 0 : 1);
  return readCheck(t.title, t.output ?? t.liveOutput, exit, t.truncated);
}

/** Whether a step changed files (one that failed or was declined changed none). */
const edited = (t: ToolInfo) => !!t.files?.length && t.status !== 'error' && t.status !== 'declined';

/**
 * The checks of one turn (its items, oldest first): the last result of each kind that ran after the turn's last edit, and
 * whether files were edited after the last check that ran. A turn that ran no check has none, and is not stale.
 */
export function turnChecks(items: TimelineItem[]): TurnChecks {
  let lastEdit = -1;
  let lastCheck = -1;
  const results: { at: number; check: TurnCheck }[] = [];
  items.forEach((it, i) => {
    if (it.kind !== 'tool') return;
    if (edited(it.tool)) lastEdit = i;
    const r = checkOfTool(it.tool);
    if (!r) return;
    lastCheck = i;
    results.push({ at: i, check: { ...r, id: it.id, seq: it.seq } });
  });
  if (lastCheck < 0) return { checks: [], stale: false };
  if (lastEdit > lastCheck) return { checks: [], stale: true, target: results[results.length - 1].check.id };
  const last = new Map<CheckKind, { at: number; check: TurnCheck }>();
  // A check that is itself the last edit (a command that changed files and ran the tests) counts: it ran on what it changed.
  for (const r of results) if (r.at >= lastEdit) last.set(r.check.kind, r);
  const checks = [...last.values()].sort((a, b) => a.at - b.at).map((r) => r.check);
  return { checks, stale: false, target: (checks.find((c) => !c.ok) ?? checks[checks.length - 1]).id };
}

/** A result as the receipt keeps it: no list of failures. */
export function checkLite(c: CheckResult): CheckLite {
  const out: CheckLite = { kind: c.kind, ok: c.ok };
  if (c.passed !== undefined) out.passed = c.passed;
  if (c.failed !== undefined) out.failed = c.failed;
  if (c.errors !== undefined) out.errors = c.errors;
  return out;
}

// ---- the words ------------------------------------------------------------------------------------------------------------

export type Tone = 'ok' | 'warn';
export interface Phrase {
  text: string;
  tone: Tone;
}

const num = (n: number) => n.toLocaleString('en');

/** How bad each kind of failure is, the worst first: the one a line of words names. */
const WORST: CheckKind[] = ['tests', 'build', 'types', 'lint'];

/**
 * What the checks of a turn come to, in a few words: "checks pass", "2 tests failing", "3 type errors", "build failing",
 * "checks not re-run" (edits came after the last check). Null when no check ran.
 */
export function checksPhrase(checks: CheckLite[] | undefined, stale?: boolean): Phrase | null {
  if (stale) return { text: 'checks not re-run', tone: 'warn' };
  if (!checks?.length) return null;
  const bad = checks.filter((c) => !c.ok);
  if (!bad.length) return { text: 'checks pass', tone: 'ok' };
  const c = [...bad].sort((a, b) => WORST.indexOf(a.kind) - WORST.indexOf(b.kind))[0];
  const n = c.kind === 'tests' ? c.failed || c.errors : c.errors;
  // Each count is a whole phrase, so a translation has the whole of it (the page translates the text it shows).
  if (c.kind === 'tests') return { text: !n ? 'tests failing' : n === 1 ? '1 test failing' : `${num(n)} tests failing`, tone: 'warn' };
  if (c.kind === 'types') return { text: !n ? 'type errors' : n === 1 ? '1 type error' : `${num(n)} type errors`, tone: 'warn' };
  if (c.kind === 'lint') return { text: !n ? 'lint errors' : n === 1 ? '1 lint error' : `${num(n)} lint errors`, tone: 'warn' };
  return { text: 'build failing', tone: 'warn' };
}

/** Where a turn's changes stand in git: "not committed", "2 commits · not pushed", "committed", "pushed". Null when it says nothing. */
export function gitPhrase(git: TurnReceipt['git']): Phrase | null {
  if (!git) return null;
  if (git.uncommitted > 0) return { text: 'not committed', tone: 'warn' };
  if (git.commits > 0) {
    if (git.pushed === false) return { text: git.commits === 1 ? '1 commit · not pushed' : `${num(git.commits)} commits · not pushed`, tone: 'warn' };
    return git.pushed ? { text: 'pushed', tone: 'ok' } : { text: 'committed', tone: 'ok' };
  }
  return null;
}

/** "1 file", "3 files" for what the turn changed; null when it changed none. */
export function filesPhrase(r: Pick<TurnReceipt, 'made' | 'changed'>): Phrase | null {
  const n = r.made + r.changed;
  return n > 0 ? { text: n === 1 ? '1 file' : `${num(n)} files`, tone: 'ok' } : null;
}

/**
 * The parts of the sidebar's "Done" line after the word, in order, each only when known: files, checks, git. With both
 * checks and git known the files' count is left out, so what matters most fits a sidebar's width.
 */
export function receiptParts(r: TurnReceipt | undefined): Phrase[] {
  if (!r) return [];
  const rest = [checksPhrase(r.checks, r.stale), gitPhrase(r.git)].filter((p): p is Phrase => !!p);
  const files = filesPhrase(r);
  return rest.length >= 2 || !files ? rest : [files, ...rest];
}
