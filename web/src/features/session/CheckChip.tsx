import { useState } from 'react';
import { XCircle } from 'lucide-react';
import { checkChip, type CheckResult } from '@shared/checks';
import { cx } from '../../components/ui';

/** What a result says in detail, for the chip's hover text. */
function detail(r: CheckResult): string {
  const bits: string[] = [];
  if (r.passed !== undefined) bits.push(`${r.passed.toLocaleString()} passed`);
  if (r.failed) bits.push(`${r.failed.toLocaleString()} failed`);
  if (r.skipped) bits.push(`${r.skipped.toLocaleString()} skipped`);
  if (r.errors) bits.push(`${r.errors.toLocaleString()} ${r.errors === 1 ? 'error' : 'errors'}`);
  return bits.join(' · ');
}

/**
 * How a check command went, on its row ("214 passed", "2 failed · 212 passed", "No errors", "3 errors", "Built"), read from
 * its output (shared/checks.ts). On a phone the counts after the first drop out, so the row never overflows.
 */
export function CheckChip({ result }: { result: CheckResult }) {
  const { text, tone } = checkChip(result);
  const [main, ...rest] = text.split(' · ');
  return (
    <span
      title={detail(result) || undefined}
      className={cx('inline-flex min-w-0 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px]', tone === 'ok' ? 'bg-ok/10 text-ok' : 'bg-err/10 text-err')}
    >
      <span className="truncate">{main}</span>
      {rest.length > 0 && <span className="hidden sm:inline">·</span>}
      {rest.map((r, i) => (
        <span key={i} className="hidden sm:inline">
          {r}
        </span>
      ))}
    </span>
  );
}

const SHOWN = 8;

/** The names of what failed in a check, on lines of their own: each jumps to its place in the output. Eight, then "N more". */
export function CheckFailures({ failures, onJump }: { failures: { name: string; line: number }[]; onJump: (line: number) => void }) {
  const [all, setAll] = useState(false);
  const list = all ? failures : failures.slice(0, SHOWN);
  return (
    <ul className="space-y-px rounded-lg border border-line bg-bg-1 py-1">
      {list.map((f) => (
        <li key={`${f.line}:${f.name}`}>
          <button
            type="button"
            onClick={() => onJump(f.line)}
            title={`Line ${f.line + 1} of the output`}
            className="flex w-full min-w-0 items-center gap-2 px-2.5 py-0.5 text-left transition-colors hover:bg-bg-2"
          >
            <XCircle size={12} className="shrink-0 text-err" />
            <span translate="no" className="min-w-0 truncate font-mono text-[12px] text-fg-2">
              {f.name}
            </span>
          </button>
        </li>
      ))}
      {failures.length > SHOWN && (
        <li>
          <button type="button" onClick={() => setAll((v) => !v)} className="w-full px-2.5 py-0.5 text-left text-[12px] text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg-2">
            {all ? 'Show fewer' : `${failures.length - SHOWN} more`}
          </button>
        </li>
      )}
    </ul>
  );
}
