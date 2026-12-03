// The answer UI "maintenance": things to do every so often by time and/or by use (km, hours, uses), with when each was last
// done, when it is next due, overdue or fine, most urgent first; "Done today" resets one; a calendar file of the next dates
// (shared/answer-ui/plans.ts has what it takes).
import { useMemo } from 'react';
import { CalendarPlus, Check, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, download, fmtDate, fmtNum, Head, isObj, Md, Meter, NameLink, num, str, textOf, useKept, type AnswerUiView, type Data, type Tone } from '../kit';
import { byUrgency, icsOf, intervalOf, statusOf, type Level, type Status, type Task } from './maintenance-math';
import { dayNum, keyOfNum, parseDay, todayNum } from './plans-logic';

interface Item {
  task: Task;
  note: string;
  url: unknown;
}

const LEVEL_TONE: Record<Level, Tone> = { overdue: 'bad', soon: 'warn', fine: 'good', unknown: 'info' };

/** "12 months", "3 weeks", "10,000 km": an interval in the app's language. */
function everyText(t: Task): string {
  const parts: string[] = [];
  if (t.months !== null) parts.push(t.months % 12 === 0 ? (t.months === 12 ? tr('year') : tr('{0} years').replace('{0}', fmtNum(t.months / 12))) : t.months === 1 ? tr('month') : tr('{0} months').replace('{0}', fmtNum(t.months)));
  else if (t.days !== null) parts.push(t.days % 7 === 0 && t.days > 7 ? tr('{0} weeks').replace('{0}', fmtNum(t.days / 7)) : t.days === 7 ? tr('week') : t.days === 1 ? tr('day') : tr('{0} days').replace('{0}', fmtNum(t.days)));
  if (t.use !== null) parts.push(`${fmtNum(t.use)} ${t.unit}`.trim());
  return parts.length ? `${tr('Every')} ${parts.join(` ${tr('or')} `)}` : '';
}

function when(days: number): string {
  const a = Math.abs(days);
  if (a === 0) return tr('today');
  const n = a >= 60 ? Math.round(a / 30.4375) : a >= 14 ? Math.round(a / 7) : a;
  const unit = a >= 60 ? (n === 1 ? tr('month') : tr('months')) : a >= 14 ? tr('weeks') : n === 1 ? tr('day') : tr('days');
  return `${fmtNum(n)} ${unit}`;
}

function levelText(s: Status): string {
  if (s.level === 'unknown') return tr('No record yet');
  if (s.level === 'overdue') {
    if (s.daysLeft !== null && s.daysLeft < 0) return tr('Overdue by {0}').replace('{0}', when(s.daysLeft));
    return tr('Overdue by {0}').replace('{0}', `${fmtNum(Math.abs(s.useLeft ?? 0))}`);
  }
  if (s.level === 'soon') {
    if (s.daysLeft !== null && s.daysLeft <= 30 && s.daysLeft >= 0) return s.daysLeft === 0 ? tr('Due today') : tr('Due in {0}').replace('{0}', when(s.daysLeft));
    if (s.useLeft !== null) return tr('Due soon');
    return tr('Due soon');
  }
  return s.daysLeft !== null ? tr('Due in {0}').replace('{0}', when(Math.max(0, s.daysLeft))) : tr('Fine');
}

function Maintenance({ data, done }: { data: Data; done: boolean }) {
  const items: Item[] = useMemo(
    () =>
      arr(data.tasks ?? data.items ?? data.jobs)
        .filter(isObj)
        .map((o) => {
          const iv = intervalOf({ months: o.every_months ?? o.months, years: o.every_years ?? o.years, weeks: o.every_weeks ?? o.weeks, days: o.every_days ?? o.days });
          const d = parseDay(o.last_done ?? o.last ?? o.last_date);
          return {
            task: { name: textOf(o, 'name', 'title', 'task'), ...iv, use: num(o.every_use ?? o.use ?? o.every), unit: str(o.unit ?? o.use_unit).trim(), lastDay: d ? dayNum(d) : null, lastUse: num(o.last_use ?? o.last_at ?? o.last_reading) } as Task,
            note: str(o.note ?? o.notes),
            url: o.url,
          };
        })
        .filter((x) => x.task.name),
    [data.tasks, data.items, data.jobs],
  );
  const asOf = parseDay(data.as_of ?? data.today);
  const today = asOf ? dayNum(asOf) : todayNum();
  const units = [...new Set(items.filter((i) => i.task.use !== null).map((i) => i.task.unit.toLowerCase()))];
  const given: Record<string, number> = {};
  if (isObj(data.readings)) for (const [k, v] of Object.entries(data.readings)) if (num(v) !== null) given[k.toLowerCase()] = num(v) as number;
  if (num(data.reading) !== null) given[(str(data.unit) || units[0] || '').toLowerCase()] = num(data.reading) as number;
  const [typed, setTyped] = useKept<Record<string, number>>('readings', {});
  const [didToday, setDid] = useKept<Record<string, { day: number; use: number | null }>>('done', {});
  const readings: Record<string, number | undefined> = { ...given, ...(isObj(typed) ? typed : {}) };
  const did = isObj(didToday) ? didToday : {};
  const rows = items.map((it, i) => {
    const d = did[i];
    const task: Task = d ? { ...it.task, lastDay: d.day, lastUse: d.use ?? it.task.lastUse } : it.task;
    return { ...it, task, status: statusOf(task, today, readings), i, doneNow: !!d };
  });
  const order = byUrgency(rows);
  const nextDates = rows.filter((r) => r.status.next !== null);
  const subject = str(data.subject ?? data.title);
  const ics = () => download(`${(subject || 'maintenance').replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 50)}.ics`, 'text/calendar', icsOf(nextDates.map((r) => ({ day: r.status.next as number, title: `${subject ? `${subject}: ` : ''}${r.task.name}`, note: r.note }))));
  const overdue = rows.filter((r) => r.status.level === 'overdue').length;
  const soon = rows.filter((r) => r.status.level === 'soon').length;
  return (
    <Card>
      <Head
        title={data.title ?? data.subject}
        sub={data.title && data.subject ? data.subject : overdue + soon > 0 ? [overdue ? tr('{0} overdue').replace('{0}', String(overdue)) : '', soon ? tr('{0} due soon').replace('{0}', String(soon)) : ''].filter(Boolean).join(' · ') : undefined}
        aside={
          done && nextDates.length > 0 ? (
            <Btn icon={<CalendarPlus size={14} />} onClick={ics}>
              {tr('Add to calendar')}
            </Btn>
          ) : undefined
        }
      />
      {units.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2">
          {units.map((u) => (
            <label key={u} className="flex items-center gap-2 text-[12.5px] text-fg-2">
              <span translate="no">{tr('Reading now ({0})').replace('{0}', u)}</span>
              <input
                type="number"
                inputMode="decimal"
                value={readings[u] ?? ''}
                disabled={!done}
                onChange={(e) => setTyped({ ...(isObj(typed) ? typed : {}), ...(e.target.value === '' || !Number.isFinite(Number(e.target.value)) ? {} : { [u]: Number(e.target.value) }) })}
                className="h-8 w-28 rounded-md border border-line bg-panel px-2 text-[13px] text-fg tabular-nums"
              />
            </label>
          ))}
        </div>
      )}
      <ul className="m-0 list-none space-y-2 p-0">
        {order.map((k) => {
          const r = rows[k];
          const s = r.status;
          const t = r.task;
          return (
            <li key={r.i} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                <div className="min-w-0 grow basis-48">
                  <NameLink url={r.url} className="font-semibold">
                    {t.name}
                  </NameLink>
                  <div className="text-[12.5px] text-fg-3">{everyText(t)}</div>
                </div>
                <Chip tone={LEVEL_TONE[s.level]}>{levelText(s)}</Chip>
              </div>
              {s.level !== 'unknown' && <Meter value={Math.max(0, Math.min(1, s.used))} max={1} thin tone={LEVEL_TONE[s.level]} className="mt-2" />}
              <dl className="m-0 mt-2 grid gap-x-4 gap-y-0.5 text-[12.5px] @md:grid-cols-2">
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="text-fg-3">{tr('Last done')}</dt>
                  <dd className="m-0">{t.lastDay !== null ? [fmtDate(keyOfNum(t.lastDay), 'medium'), t.lastUse !== null ? `${fmtNum(t.lastUse)} ${t.unit}` : ''].filter(Boolean).join(' · ') : tr('not recorded')}</dd>
                </div>
                {(s.next !== null || s.dueUse !== null) && (
                  <div className="flex flex-wrap gap-x-1.5">
                    <dt className="text-fg-3">{tr('Next')}</dt>
                    <dd className="m-0 font-medium">
                      {[s.dueDay !== null ? fmtDate(keyOfNum(s.dueDay), 'medium') : '', s.dueUse !== null ? `${tr('at')} ${fmtNum(s.dueUse)} ${t.unit}` : ''].filter(Boolean).join(` ${tr('or')} `)}
                      {s.projected && s.next !== null && <span className="font-normal text-fg-3">{` (${tr('about {0} at your pace').replace('{0}', fmtDate(keyOfNum(s.next), 'medium'))})`}</span>}
                    </dd>
                  </div>
                )}
              </dl>
              {r.note && <Md text={r.note} className="mt-1.5 text-[12.5px] text-fg-3" />}
              {done && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Btn
                    icon={<Check size={14} />}
                    onClick={() => setDid({ ...did, [r.i]: { day: today, use: t.unit ? (readings[t.unit.toLowerCase()] ?? null) : null } })}
                    disabled={r.doneNow}
                  >
                    {r.doneNow ? tr('Marked done today') : tr('Done today')}
                  </Btn>
                  {r.doneNow && (
                    <Btn
                      icon={<RotateCcw size={13} />}
                      onClick={() => {
                        const { [r.i]: _gone, ...rest } = did;
                        setDid(rest);
                      }}
                    >
                      {tr('Undo')}
                    </Btn>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {str(data.note) && <Md text={data.note} className={cx('mt-3 text-[12.5px] text-fg-3')} />}
    </Card>
  );
}

export const PLANS_MAINTENANCE_UIS: Record<string, AnswerUiView> = {
  maintenance: Maintenance,
};
