// The result as text, for `npm run bench:agents` and for the logs: a table with a row for each program and a column for each
// check, a mark on every cell that differs from what Hydor's code says, and the differences below it in words.
import { CHECKS, CHECK_PROGRAMS, CHECK_SHORT, DECLARED, OUTCOME_MARK, tally, type CheckEstimate, type CheckRun } from '../../shared/agent-checks.ts';


export function renderTable(run: CheckRun): string {
  const cols = CHECKS.map((c) => CHECK_SHORT[c.id].toLowerCase());
  const name = Math.max(7, ...run.programs.map((p) => (CHECK_PROGRAMS.find((x) => x.id === p.id)?.name ?? p.id).length));
  const w = cols.map((c) => Math.max(c.length, 3));
  const row = (first: string, cells: string[]) => `${first.padEnd(name)}  ${cells.map((c, i) => c.padEnd(w[i])).join('  ')}`;
  const lines = [row('Program', cols), row('-'.repeat(name), w.map((n) => '-'.repeat(n)))];
  for (const p of run.programs) {
    const label = CHECK_PROGRAMS.find((x) => x.id === p.id)?.name ?? p.id;
    if (p.state !== 'done') {
      lines.push(`${label.padEnd(name)}  ${{ 'not-installed': 'not installed', 'not-signed-in': 'not signed in', 'not-set-up': 'not set up', 'timed-out': 'ran out of time', error: 'stopped by an error' }[p.state]}${p.note && p.state !== 'not-installed' ? `: ${p.note}` : ''}`);
      continue;
    }
    const cells = CHECKS.map((c) => {
      const r = p.checks[c.id];
      if (!r) return OUTCOME_MARK.skipped;
      const diff = run.differences.some((d) => d.program === p.id && d.check === c.id);
      return `${OUTCOME_MARK[r.outcome]}${diff ? '!' : ''}`;
    });
    lines.push(row(label, cells));
  }
  lines.push('', `${OUTCOME_MARK.pass} works   ${OUTCOME_MARK.fail} does not work   ${OUTCOME_MARK.unsupported} not there   ${OUTCOME_MARK.skipped} not tried   ! differs from what Hydor expects`);
  return lines.join('\n');
}

/** The differences, in words, and what each program said where a check did not pass. */
export function renderDifferences(run: CheckRun): string {
  if (!run.differences.length) return 'No differences: every program does what Hydor expects of it.';
  return [`${run.differences.length} ${run.differences.length === 1 ? 'difference' : 'differences'} from what Hydor expects:`, ...run.differences.map((d) => `  ! ${d.text}`)].join('\n');
}

export function renderEstimate(e: CheckEstimate): string {
  const lines = [
    `This run makes about ${e.turns} model calls (${(e.tokensIn / 1000).toFixed(0)}k tokens read, ${(e.tokensOut / 1000).toFixed(1)}k written) on each program’s cheapest model and may take up to ${e.minutes} minutes.`,
    'Tokens read include the cached ones: every call reads the program’s own instructions and Hydor’s tools again.',
  ];
  for (const p of e.programs) {
    const name = CHECK_PROGRAMS.find((x) => x.id === p.id)?.name ?? p.id;
    lines.push(
      !p.installed
        ? `  ${name.padEnd(16)} not installed`
        : `  ${name.padEnd(16)} ${String(p.turns).padStart(2)} calls  ${(p.tokensIn / 1000).toFixed(0)}k read${p.measuredAt ? ` as its run of ${new Date(p.measuredAt).toISOString().slice(0, 10)} used` : ''}  ${p.usd === null || p.usd === undefined ? 'no price known' : `$${p.usd.toFixed(3)} at API prices`}${p.plan ? ', drawn from its plan' : ''}${p.model ? `  · ${p.model}` : ''}`,
    );
  }
  lines.push(e.partial ? (e.usd > 0 ? `  Where a price is known: $${e.usd.toFixed(3)}; the rest is priced when the run ends.` : '  No price is known before the run; the result shows what it used, priced where the model has a price.') : `  About $${e.usd.toFixed(3)} at API prices.`);
  return lines.join('\n');
}

export function renderCost(run: CheckRun): string {
  const parts = run.programs.filter((p) => p.tokens).map((p) => `${CHECK_PROGRAMS.find((x) => x.id === p.id)?.name ?? p.id}: ${p.tokens!.in + p.tokens!.cached} in, ${p.tokens!.out} out${p.costUsd != null ? `, $${p.costUsd.toFixed(4)}` : ''}`);
  const total = run.programs.reduce((n, p) => n + (p.costUsd ?? 0), 0);
  return parts.length ? `Used: ${parts.join('; ')}. Total $${total.toFixed(4)} at API prices where priced.` : '';
}

export const summary = (run: CheckRun) => `${run.programs.reduce((n, p) => n + tally(p).passed, 0)} checks passed, ${run.differences.length} differ${run.differences.length === 1 ? 's' : ''} from what Hydor expects.`;
export { DECLARED };
