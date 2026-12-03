// The answer UI "rota": people by the days of a week, each cell a shift, off or leave; hours per person and day, cover against
// what is needed with gaps flagged, one person's shifts and the whole as text. Also a chore chart (shifts without times)
// (shared/answer-ui/plans.ts has what it takes).
import { useMemo } from 'react';
import { TriangleAlert } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, Copy, fmtDate, Head, isObj, seriesColor, str, textOf, TONE_FILL, toneOf, useKept, type AnswerUiView, type Data } from '../kit';
import { clockText, coverByDay, hoursByDay, hoursByPerson, hoursText, parseShiftDef, resolveCell, type Cell, type ShiftDef } from './rota-math';
import { dayNum, keyOfNum, parseDay, weekStart } from './plans-logic';

const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
const span = (c: Cell) => (c.start !== null && c.end !== null ? `${clockText(c.start)}–${clockText(c.end)}` : '');

interface Person {
  name: string;
  role: string;
  cells: Cell[];
}

function read(data: Data) {
  const defs = arr(data.shifts ?? data.legend ?? data.tasks)
    .filter(isObj)
    .map(parseShiftDef)
    .filter((d) => d.name);
  const map = new Map<string, ShiftDef>(defs.map((d) => [d.name.toLowerCase(), d]));
  const rawPeople = arr(data.people ?? data.staff ?? data.team ?? data.rows).filter(isObj);
  const cellsOfRaw = (o: Record<string, unknown>): unknown[] => {
    const c = o.days ?? o.cells ?? o.shifts ?? o.week;
    return Array.isArray(c) ? c : [];
  };
  const people: Person[] = rawPeople.map((o) => ({ name: textOf(o, 'name', 'person', 'label'), role: str(o.role ?? o.title), cells: cellsOfRaw(o).map((c) => resolveCell(c, map)) }));
  // Shifts used in cells but not defined get a place in the legend too, so each has a colour.
  const names = [...defs.map((d) => d.name)];
  for (const p of people) for (const c of p.cells) if (c.kind === 'shift' && c.name && !names.some((n) => n.toLowerCase() === c.name.toLowerCase())) names.push(c.name);
  const count = Math.max(arr(data.days).length, ...people.map((p) => p.cells.length), 0) || 7;
  const start = parseDay(data.start ?? data.from);
  const given = arr(data.days).map((d) => str(d));
  const days = Array.from({ length: count }, (_, k) => {
    const label = given[k];
    const day = label ? parseDay(label) : start ? { ...start } : null;
    if (label && day) return { label: fmtDate(keyOfNum(dayNum(day)), 'dayMonth'), short: fmtDate(keyOfNum(dayNum(day)), 'weekday'), sub: fmtDate(keyOfNum(dayNum(day)), 'day') };
    if (label) return { label, short: label.slice(0, 3), sub: '' };
    if (start) {
      const n = dayNum(start) + k;
      return { label: fmtDate(keyOfNum(n), 'dayMonth'), short: fmtDate(keyOfNum(n), 'weekday'), sub: fmtDate(keyOfNum(n), 'day') };
    }
    const n = weekStart(dayNum({ y: 2026, m: 11, d: 30 })) + k;
    return { label: fmtDate(keyOfNum(n), 'longWeekday'), short: fmtDate(keyOfNum(n), 'weekday'), sub: '' };
  });
  const rawNeed = data.needed ?? data.need ?? data.per_day;
  const needed = rawNeed === undefined || rawNeed === null || rawNeed === '' ? NaN : Number(rawNeed);
  return { defs, names, people, days, needed: Number.isFinite(needed) ? needed : null };
}

function ShiftCell({ c, hue }: { c: Cell | undefined; hue: string }) {
  if (!c || c.kind === 'off') return <span className="text-fg-3" aria-label={tr('Off')}>–</span>;
  if (c.kind === 'leave') return <Chip tone="warn" className="max-w-full">{c.name === 'Leave' ? tr('Leave') : c.name}</Chip>;
  return (
    <span className="flex min-w-0 flex-col items-center rounded-md px-1 py-0.5 leading-tight" style={{ background: mix(hue, 22), border: `1px solid ${mix(hue, 55, 'var(--line)')}` }} title={c.note || undefined}>
      <span className="max-w-full text-[11.5px] font-semibold break-words [overflow-wrap:anywhere]" translate="no">
        {c.name || span(c)}
      </span>
      {c.name && span(c) && <span className="text-[10.5px] whitespace-nowrap text-fg-2 tabular-nums">{span(c)}</span>}
    </span>
  );
}

function Rota({ data, done }: { data: Data; done: boolean }) {
  const { defs, names, people, days, needed } = useMemo(() => read(data), [data]);
  const [me, setMe] = useKept<string>('me', '');
  const grid = people.map((p) => p.cells);
  const hours = hoursByPerson(grid);
  const byDay = hoursByDay(grid, days.length);
  const cover = coverByDay(grid, days.length, defs, needed);
  const timed = hours.some((h) => h !== null && h > 0) || defs.some((d) => d.start !== null);
  const anyNeed = defs.some((d) => d.needed !== null) || needed !== null;
  const hue = (name: string) => {
    const i = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    const d = defs.find((x) => x.name.toLowerCase() === name.toLowerCase());
    const tone = d ? toneOf(d.tone) : 'neutral';
    return tone !== 'neutral' ? TONE_FILL[tone] : i >= 0 && i < 8 ? seriesColor(i) : 'var(--fg-3)';
  };
  const longNames = people.some((p) => p.name.length > 14 || p.role.length > 14);
  const wideCells = names.some((n) => n.length > 12);
  const mine = people.findIndex((p) => p.name === me);
  const text = () => [['', ...days.map((d) => d.label)].join('\t'), ...people.map((p) => [p.name, ...days.map((_, k) => cellText(p.cells[k]))].join('\t'))].join('\n');
  const cellText = (c: Cell | undefined) => (!c || c.kind === 'off' ? tr('Off') : c.kind === 'leave' ? c.name : [c.name, span(c)].filter(Boolean).join(' '));
  return (
    <Card>
      <Head
        title={data.title}
        sub={data.subtitle}
        aside={
          done && people.length > 0 ? (
            <span className="flex flex-wrap items-center justify-end gap-2">
              <label className="flex items-center gap-1.5 text-[12px] text-fg-3">
                {tr('My shifts')}
                <select value={mine >= 0 ? me : ''} onChange={(e) => setMe(e.target.value)} className="h-7 max-w-40 rounded-md border border-line bg-panel px-1.5 text-[12.5px] text-fg" translate="no">
                  <option value="">–</option>
                  {people.map((p, i) => (
                    <option key={i} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <Copy text={text} label={tr('Copy as text')} />
            </span>
          ) : undefined
        }
      />
      {names.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg-2">
          {names.map((n, k) => {
            const d = defs.find((x) => x.name.toLowerCase() === n.toLowerCase());
            return (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm" style={{ background: mix(hue(n), 40), border: `1px solid ${mix(hue(n), 60, 'var(--line)')}` }} />
                <span translate="no">{n}</span>
                {d && d.start !== null && d.end !== null && <span className="text-fg-3 tabular-nums">{`${clockText(d.start)}–${clockText(d.end)}`}</span>}
              </span>
            );
          })}
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 @lg:-mx-5 @lg:px-5">
        <table className="w-full min-w-[480px] border-separate border-spacing-0 text-center text-[12px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-panel py-1 pr-2 text-left text-[11px] font-semibold text-fg-3" />
              {days.map((d, k) => (
                <th key={k} scope="col" className="px-0.5 py-1 text-[11.5px] font-semibold text-fg-2" title={d.label}>
                  <span className="block">{d.short}</span>
                  {d.sub && <span className="block text-[11px] font-normal text-fg-3 tabular-nums">{d.sub}</span>}
                </th>
              ))}
              {timed && (
                <th scope="col" className="py-1 pl-2 text-right text-[11px] font-semibold text-fg-3">
                  {tr('Hours')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {people.map((p, i) => (
              <tr key={i} className={cx(mine === i && 'bg-accent-soft')}>
                <th scope="row" className={cx('sticky left-0 z-10 border-t border-line/70 py-1.5 pr-2 text-left text-[12.5px] font-semibold', mine === i ? 'bg-accent-soft' : 'bg-panel')} style={{ minWidth: longNames ? 120 : undefined }}>
                  <span className="block max-w-36 break-words" translate="no">
                    {p.name}
                  </span>
                  {p.role && (
                    <span className="block max-w-36 text-[11px] font-normal break-words text-fg-3" translate="no">
                      {p.role}
                    </span>
                  )}
                </th>
                {days.map((_, k) => (
                  <td key={k} className="border-t border-line/70 px-0.5 py-1 align-middle" style={{ minWidth: wideCells ? 104 : 56 }}>
                    <ShiftCell c={p.cells[k]} hue={hue(p.cells[k]?.name ?? '')} />
                  </td>
                ))}
                {timed && <td className="border-t border-line/70 py-1 pl-2 text-right text-[12.5px] font-semibold tabular-nums">{hours[i] === null ? '' : hoursText(hours[i] as number)}</td>}
              </tr>
            ))}
            {anyNeed && (
              <tr>
                <th scope="row" className="sticky left-0 z-10 border-t border-line bg-panel py-1.5 pr-2 text-left text-[11.5px] font-semibold text-fg-3">
                  {tr('Cover')}
                </th>
                {cover.map((c, k) => (
                  <td key={k} className="border-t border-line px-0.5 py-1 align-top">
                    <span className={cx('inline-flex items-center gap-0.5 text-[12.5px] font-semibold tabular-nums', c.gaps.length ? 'text-err' : 'text-ok')}>
                      {c.gaps.length > 0 && <TriangleAlert size={11} aria-label={tr('Short of people')} />}
                      {c.total}
                    </span>
                    {c.gaps.map((g, j) => (
                      <span key={j} className="block text-[10.5px] leading-tight text-err tabular-nums" translate="no">
                        {`${g.shift || tr('Total')} ${g.have}/${g.need}`}
                      </span>
                    ))}
                  </td>
                ))}
                {timed && <td className="border-t border-line" />}
              </tr>
            )}
            {timed && (
              <tr>
                <th scope="row" className="sticky left-0 z-10 bg-panel py-1.5 pr-2 text-left text-[11.5px] font-semibold text-fg-3">
                  {tr('Hours')}
                </th>
                {byDay.map((h, k) => (
                  <td key={k} className="px-0.5 py-1 text-[11.5px] text-fg-3 tabular-nums">
                    {h ? hoursText(h) : ''}
                  </td>
                ))}
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {cover.some((c) => c.gaps.length) && (
        <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-err">
          <TriangleAlert size={13} />
          {tr('Short of people on {0} of {1} days.').replace('{0}', String(cover.filter((c) => c.gaps.length).length)).replace('{1}', String(days.length))}
        </div>
      )}
      {mine >= 0 && (
        <div className="mt-3 rounded-xl border border-line bg-bg-1 p-3">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <h4 className="aui-h4" translate="no">
              {tr('Shifts of {0}').replace('{0}', people[mine].name)}
            </h4>
            {hours[mine] !== null && <span className="text-[12.5px] font-semibold tabular-nums">{`${hoursText(hours[mine] as number)} h`}</span>}
          </div>
          <ul className="m-0 list-none space-y-1 p-0 text-[13px]">
            {days.map((d, k) => {
              const c = people[mine].cells[k];
              if (!c || c.kind === 'off') return null;
              return (
                <li key={k} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="w-24 shrink-0 font-medium">{d.label}</span>
                  <span translate="no">{c.kind === 'leave' ? c.name : [c.name, span(c)].filter(Boolean).join(' · ')}</span>
                  {c.minutes !== null && c.kind === 'shift' && <span className="text-[12px] text-fg-3 tabular-nums">{hoursText(c.minutes / 60)}</span>}
                </li>
              );
            })}
            {people[mine].cells.every((c) => !c || c.kind === 'off') && <li className="text-fg-3">{tr('No shifts.')}</li>}
          </ul>
        </div>
      )}
      {str(data.note) && <div className="mt-2 text-[12.5px] text-fg-3">{str(data.note)}</div>}
    </Card>
  );
}

export const PLANS_ROTA_UIS: Record<string, AnswerUiView> = {
  rota: Rota,
};
