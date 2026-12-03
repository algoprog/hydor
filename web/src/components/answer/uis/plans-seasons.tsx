// The answer UI "seasons": things by the 12 months as coloured bands of phases (in season, sow, best time, closed…), the
// current month marked, a legend, a filter by group and a note on tap (shared/answer-ui/plans.ts has what it takes).
import { useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Card, fmtDate, Head, isObj, Md, Pic, seriesColor, str, textOf, TONE_FILL, toneOf, usePicOk, useNow, type AnswerUiView, type Data } from '../kit';
import { bandMonths, monthCells, monthOf, parseMonth, phaseLook, runsOf } from './seasons-math';

interface Row {
  name: string;
  group: string;
  note: string;
  image: unknown;
  cells: (string | null)[];
}
interface Phase {
  name: string;
  color: string;
  strong: boolean;
}

const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

function cellsOf(o: Record<string, unknown>): (string | null)[] {
  const m = o.months;
  if (Array.isArray(m) && m.length === 12 && m.every((x) => x === null || typeof x === 'string')) return m.map((x) => str(x).trim() || null);
  if (isObj(m)) {
    const out: (string | null)[] = Array(12).fill(null);
    for (const [k, v] of Object.entries(m)) {
      const i = parseMonth(k);
      if (i !== null && str(v).trim()) out[i - 1] = str(v).trim();
    }
    return out;
  }
  const bands = arr(o.bands ?? o.phases ?? o.seasons ?? o.periods)
    .filter(isObj)
    .map((b) => ({ phase: textOf(b, 'phase', 'name', 'label', 'kind', 'type', 'what'), months: bandMonths(b) }));
  return monthCells(bands);
}

function read(data: Data): { rows: Row[]; phases: Phase[] } {
  const rows = arr(data.rows ?? data.items ?? data.things)
    .filter(isObj)
    .map((o): Row => ({ name: textOf(o, 'name', 'title', 'label'), group: str(o.group ?? o.category ?? o.type), note: str(o.note ?? o.description), image: o.image, cells: cellsOf(o) }))
    .filter((r) => r.name);
  // The legend: those the agent named (with a tone), then any phase the rows use that it did not.
  const named = arr(data.phases ?? data.legend).map((p) => (isObj(p) ? { name: textOf(p, 'name', 'label', 'phase'), tone: str(p.tone ?? p.color ?? p.colour) } : { name: str(p), tone: '' }));
  const used = [...new Set(rows.flatMap((r) => r.cells.filter((c): c is string => !!c)))];
  const all = [...named.filter((p) => p.name), ...used.filter((u) => !named.some((p) => p.name.toLowerCase() === u.toLowerCase())).map((name) => ({ name, tone: '' }))];
  const phases = all.map((p, i): Phase => {
    const look = phaseLook(p.name);
    const tone = toneOf(p.tone);
    const base = tone !== 'neutral' ? TONE_FILL[tone] : look.tone ? TONE_FILL[look.tone] : seriesColor(i + 3);
    return { name: p.name, color: base, strong: look.strong };
  });
  return { rows, phases };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function Bar({ row, phases, now, narrow }: { row: Row; phases: Phase[]; now: number; narrow: boolean }) {
  const runs = runsOf(row.cells);
  const look = (name: string) => phases.find((p) => same(p.name, name)) ?? { name, color: 'var(--fg-3)', strong: false };
  return (
    <div className="relative h-8 rounded-md bg-bg-2" role="img" aria-label={`${row.name}: ${runs.map((r) => `${r.phase} ${fmtDate(`2026-${String(r.from + 1).padStart(2, '0')}-15`, 'month')}${r.length > 1 ? `–${fmtDate(`2026-${String(r.from + r.length).padStart(2, '0')}-15`, 'month')}` : ''}`).join(', ')}`}>
      {runs.map((r, k) => {
        const p = look(r.phase);
        return (
          <div key={k} className="absolute top-0.5 bottom-0.5 flex items-center overflow-hidden rounded px-1 text-[11px] leading-none font-semibold" style={{ left: `calc(${(r.from / 12) * 100}% + 1px)`, width: `calc(${(r.length / 12) * 100}% - 2px)`, background: mix(p.color, p.strong ? 62 : 32, 'var(--bg-2)'), border: `1px solid ${mix(p.color, 70, 'var(--line)')}` }}>
            {r.length >= (narrow ? 3 : 2) && (
              <span className="truncate" translate="no">
                {r.phase}
              </span>
            )}
          </div>
        );
      })}
      <span className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-0.5 rounded bg-fg" style={{ left: `calc(${((now - 0.5) / 12) * 100}% - 1px)` }} />
    </div>
  );
}

function Seasons({ data }: { data: Data; done: boolean }) {
  const { rows, phases } = useMemo(() => read(data), [data]);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [group, setGroup] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const clock = useNow(3_600_000);
  const month = monthOf(clock);
  const groups = [...new Set(rows.map((r) => r.group).filter(Boolean))];
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => group === null || r.group === group);
  const narrow = width > 0 && width < 460;
  const monthName = (m: number, style: 'month' | 'narrow' | 'long') => {
    try {
      return new Intl.DateTimeFormat(LOCALE, { month: style === 'narrow' ? 'narrow' : style === 'long' ? 'long' : 'short' }).format(new Date(2026, m - 1, 15));
    } catch {
      return String(m);
    }
  };
  const south = /south/i.test(str(data.hemisphere));
  const north = /north/i.test(str(data.hemisphere));
  const hemi = north ? tr('Months are for the northern hemisphere. In the south, shift every season by six months.') : south ? tr('Months are for the southern hemisphere. In the north, shift every season by six months.') : str(data.hemisphere);
  const header = (
    <div className="grid grid-cols-12 text-center text-[11px] text-fg-3" aria-hidden>
      {Array.from({ length: 12 }, (_, k) => (
        <span key={k} className={cx('min-w-0', k + 1 === month && 'font-bold text-fg')}>
          {monthName(k + 1, width < 420 ? 'narrow' : 'month')}
        </span>
      ))}
    </div>
  );
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle} />
      <div ref={ref}>
        {groups.length > 1 && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={tr('Group')}>
            <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)} className={cx('min-h-6 rounded-full border px-2.5 text-[12px] font-medium transition-colors', group === null ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
              {tr('All')}
            </button>
            {groups.map((g) => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)} className={cx('min-h-6 rounded-full border px-2.5 text-[12px] font-medium transition-colors', group === g ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
                <span translate="no">{g}</span>
              </button>
            ))}
          </div>
        )}
        {phases.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-fg-2">
            {phases.map((p, k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="h-3 w-4 rounded-sm" style={{ background: mix(p.color, p.strong ? 62 : 32, 'var(--bg-2)'), border: `1px solid ${mix(p.color, 70, 'var(--line)')}` }} />
                <span translate="no">{p.name}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-fg-3">
              <span className="h-3.5 w-0.5 rounded bg-fg" />
              {tr('Now: {0}').replace('{0}', monthName(month, 'long'))}
            </span>
          </div>
        )}
        {narrow ? (
          <div className="space-y-3">
            {header}
            {shown.map(({ r, i }) => (
              <div key={i}>
                <RowName r={r} on={open === i} toggle={() => setOpen(open === i ? null : i)} />
                <Bar row={r} phases={phases} now={month} narrow />
                {open === i && r.note && <Md text={r.note} className="mt-1.5 text-[12.5px] text-fg-3" />}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-end gap-3">
              <span className="w-36 shrink-0 @lg:w-44" />
              <div className="min-w-0 flex-1">{header}</div>
            </div>
            {shown.map(({ r, i }) => (
              <div key={i}>
                <div className="flex items-center gap-3">
                  <div className="w-36 shrink-0 @lg:w-44">
                    <RowName r={r} on={open === i} toggle={() => setOpen(open === i ? null : i)} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Bar row={r} phases={phases} now={month} narrow={false} />
                  </div>
                </div>
                {open === i && r.note && <Md text={r.note} className="mt-1.5 ml-[156px] text-[12.5px] text-fg-3 @lg:ml-[188px]" />}
              </div>
            ))}
          </div>
        )}
      </div>
      {hemi && (
        <div className="mt-3 flex items-start gap-1.5 text-[12px] text-fg-3">
          <Globe size={13} className="mt-0.5 shrink-0" />
          <span>{hemi}</span>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-2 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

function RowName({ r, on, toggle }: { r: Row; on: boolean; toggle: () => void }) {
  const ok = usePicOk(r.image);
  const inner = (
    <>
      {ok && str(r.image) && <Pic src={r.image} alt="" zoom={false} className="h-6 w-6 shrink-0 rounded" />}
      <span className="min-w-0 text-left text-[13px] leading-tight font-semibold break-words" translate="no">
        {r.name}
      </span>
    </>
  );
  return (
    <div className="mb-1 flex min-w-0 items-center gap-1.5 @sm:mb-0">
      {r.note ? (
        <button type="button" aria-expanded={on} onClick={toggle} className="flex min-h-6 min-w-0 items-center gap-1.5 text-left hover:text-accent">
          {inner}
        </button>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5">{inner}</span>
      )}
    </div>
  );
}

export const PLANS_SEASONS_UIS: Record<string, AnswerUiView> = {
  seasons: Seasons,
};
