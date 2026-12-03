// Small things the money views share: an amount as the app writes it, a slider's round end, a span of months, a figure's tile.
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fmtMoney, fmtNum } from '../kit';

/** Money as the app's language writes it; whole amounts without cents. */
export function money(n: number | null | undefined, currency: string, whole = false): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  const round = whole || Math.abs(n) >= 1000 || Number.isInteger(n);
  return fmtMoney(round ? Math.round(n) : n, currency, round ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** A round number at or above `x` (1, 2, 2.5, 5 times a power of ten): a slider's end. */
export function niceCeil(x: number): number {
  if (!(x > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  const f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/** A length of time in months as years and months: "24 years 8 months". */
export function spanText(months: number): string {
  const y = Math.floor(months / 12);
  const m = Math.round(months % 12);
  const ys = y === 1 ? tr('1 year') : y ? tr('{0} years').replace('{0}', fmtNum(y)) : '';
  const ms = m === 1 ? tr('1 month') : m ? tr('{0} months').replace('{0}', fmtNum(m)) : '';
  return [ys, ms].filter(Boolean).join(' ') || tr('{0} months').replace('{0}', '0');
}

/** A figure in a tile: its label, the amount large, a line under it. */
export function Tile({ label, value, sub, tone, big }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad'; big?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl bg-bg-1 px-3.5 py-3">
      <div className="truncate text-[12.5px] text-fg-3">{label}</div>
      <div className={cx('mt-0.5 leading-tight font-semibold tracking-tight tabular-nums', big ? 'text-[24px]' : 'text-[19px]', tone === 'good' && 'text-ok', tone === 'bad' && 'text-err')}>{value || '—'}</div>
      {sub && <div className="mt-0.5 text-[12px] leading-snug text-fg-3">{sub}</div>}
    </div>
  );
}
