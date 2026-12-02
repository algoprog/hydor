// The answer UIs availability and date-calculator (shared/answer-ui/plans.ts has what each takes); registered with the others in plans.tsx.
import { useMemo, useState } from 'react';
import { Check, CalendarClock, Minus, Moon, Send } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtDate, fmtNum, Head, isObj, num, Seg, SentNote, str, textOf, useAsk, useKept, useNow, type AnswerUiView, type Composed, type Data } from '../kit';
import { addMonths, addWorkingDays, dayNum, dayOfYear, daysOff, isoWeek, keyOfNum, noon, oddHour, parseDay, parseMoment, rankSlots, scoreSlots, todayNum, validZone, wallIn, weekdayOf, workingDaysBetween, ymdBetween, zoneOffset, type Avail } from './plans-logic';

const lang = () => LOCALE ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');

// ---- availability ----------------------------------------------------------------------------------------------------------

const zoneFormats = new Map<string, Intl.DateTimeFormat>();
/** A moment written in a time zone, as the app's language does (a format made once for each zone and style). */
function inZone(ms: number, tz: string, style: 'time' | 'day' | 'long'): string {
  const k = `${tz}|${style}`;
  let f = zoneFormats.get(k);
  if (!f) {
    const o: Intl.DateTimeFormatOptions = style === 'time' ? { hour: 'numeric', minute: '2-digit' } : style === 'day' ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' };
    try {
      f = new Intl.DateTimeFormat(lang(), { ...o, timeZone: tz });
    } catch {
      f = new Intl.DateTimeFormat(lang(), o);
    }
    zoneFormats.set(k, f);
  }
  return f.format(new Date(ms));
}

/** A time cut in two for a narrow cell: "10:00" and "AM". */
function timeParts(ms: number, tz: string): { t: string; p: string } {
  try {
    const parts = new Intl.DateTimeFormat(lang(), { hour: 'numeric', minute: '2-digit', timeZone: tz }).formatToParts(new Date(ms));
    return {
      t: parts
        .filter((x) => x.type !== 'dayPeriod')
        .map((x) => x.value)
        .join('')
        .trim(),
      p: parts.find((x) => x.type === 'dayPeriod')?.value ?? '',
    };
  } catch {
    return { t: inZone(ms, tz, 'time'), p: '' };
  }
}

/** A zone as people say it: its city and its offset ("Athens, UTC+2"). */
function zoneName(tz: string, ms: number): string {
  const city = tz.split('/').pop()!.replace(/_/g, ' ');
  const off = zoneOffset(ms, tz);
  const a = Math.abs(off);
  return `${city}, UTC${off < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, '0')}` : ''}`;
}

const localZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const ICON: Record<Avail, string> = { free: 'bg-ok/15 text-ok', maybe: 'bg-warn/15 text-warn', busy: 'bg-bg-2 text-fg-3' };
const statusName = (s: Avail) => (s === 'free' ? tr('Free') : s === 'maybe' ? tr('Maybe') : tr('Busy'));

function Availability({ data, done }: { data: Data; done: boolean }) {
  const mine = useMemo(localZone, []);
  const given = validZone(data.timezone ?? data.tz) ? str(data.timezone ?? data.tz).trim() : undefined;
  const written = given ?? mine;
  const minutes = Math.max(5, num(data.minutes ?? data.duration) ?? 60);
  const [zone, setZone] = useState<string | null>(null);
  const [pick, setPick] = useKept<number | null>('pick', null);
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const ask = useAsk();
  const slots = useMemo(() => {
    const out = new Map<number, { start: number; end: number }>();
    for (const x of arr(data.slots ?? data.times)) {
      const start = parseMoment(isObj(x) ? (x.start ?? x.at ?? x.time) : x, given);
      if (start === null) continue;
      const end = isObj(x) ? parseMoment(x.end, given) : null;
      out.set(start, { start, end: end !== null && end > start ? end : start + minutes * 60_000 });
    }
    return [...out.values()].sort((a, b) => a.start - b.start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(data.slots ?? data.times), given, minutes]);
  const people = arr(data.people ?? data.participants)
    .map((x) => (isObj(x) ? x : { name: str(x) }))
    .map((x) => {
      const set = (v: unknown) => new Set(arr(v).flatMap((t) => (parseMoment(isObj(t) ? t.start : t, given) !== null ? [parseMoment(isObj(t) ? t.start : t, given)!] : [])));
      const free = set(x.free ?? x.available);
      const maybe = set(x.maybe ?? x.tentative ?? x.if_needed);
      const busy = set(x.busy ?? x.unavailable);
      const listsFree = x.free !== undefined || x.available !== undefined || x.maybe !== undefined || x.tentative !== undefined || x.if_needed !== undefined;
      const fallback: Avail = !listsFree && (x.busy !== undefined || x.unavailable !== undefined) ? 'free' : 'busy';
      return { name: textOf(x, 'name', 'who', 'person'), zone: validZone(x.timezone ?? x.tz) ? str(x.timezone ?? x.tz).trim() : written, free, maybe, busy, fallback };
    })
    .filter((x) => x.name);
  const status: Avail[][] = people.map((p) => slots.map((s) => (p.free.has(s.start) ? 'free' : p.maybe.has(s.start) ? 'maybe' : p.busy.has(s.start) ? 'busy' : p.fallback)));
  const odd: boolean[][] = people.map((p) => slots.map((s) => oddHour(wallIn(s.start, p.zone).minute)));
  const scores = scoreSlots(status, odd, slots.length);
  const ranked = rankSlots(scores).filter((x) => x.free > 0 || x.maybe > 0);
  const best = ranked.slice(0, 3);
  const zones = [...new Set([written, ...people.map((p) => p.zone), mine])];
  const view = zone && zones.includes(zone) ? zone : written;
  const at = slots[0]?.start ?? Date.now();
  const picked = slots.findIndex((s) => s.start === pick);
  const dayOf = (s: number) => wallIn(slots[s].start, view).day;
  const groups: { day: number; from: number; n: number }[] = [];
  slots.forEach((_, i) => {
    const d = dayOf(i);
    if (groups.length && groups[groups.length - 1].day === d) groups[groups.length - 1].n++;
    else groups.push({ day: d, from: i, n: 1 });
  });
  const when = (i: number) => `${inZone(slots[i].start, view, 'long')}–${inZone(slots[i].end, view, 'time')}`;
  const choose = (i: number) => {
    if (!done) return;
    setSent(false);
    setPick(slots[i].start === pick ? null : slots[i].start);
  };
  const send = () => {
    if (picked < 0) return;
    const no = people.filter((_, p) => status[p][picked] === 'busy').map((p) => p.name);
    const maybe = people.filter((_, p) => status[p][picked] === 'maybe').map((p) => p.name);
    const how = ask([tr('Let’s go with {0} ({1}).').replace('{0}', when(picked)).replace('{1}', zoneName(view, slots[picked].start)), no.length ? tr('Can’t make it: {0}.').replace('{0}', no.join(', ')) : '', maybe.length ? tr('Maybe: {0}.').replace('{0}', maybe.join(', ')) : ''].filter(Boolean).join(' '), { send: true });
    if (how) setSent(how);
  };
  const n = people.length;
  const summary = (c: (typeof scores)[number]) => (c.all ? tr('Everyone is free') : [tr('{0} of {1} free').replace('{0}', String(c.free)).replace('{1}', String(n)), c.maybe ? tr('{0} maybe').replace('{0}', String(c.maybe)) : ''].filter(Boolean).join(' · '));
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          zones.length > 1 && slots.length > 0 ? (
            <label className="flex items-center gap-1.5 text-[12px] text-fg-3">
              <span className="hidden @md:inline">{tr('Times in')}</span>
              <select value={view} onChange={(e) => setZone(e.target.value)} aria-label={tr('Times in')} className="max-w-[11rem] rounded-md border border-line bg-panel px-2 py-1 text-[12.5px] text-fg">
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {zoneName(z, at)}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />
      {slots.length > 0 && n > 0 && (
        <>
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="grid items-center gap-y-1" style={{ gridTemplateColumns: `112px repeat(${slots.length}, minmax(46px,1fr))`, minWidth: 112 + slots.length * 46 }}>
              <div className="sticky left-0 z-[1] bg-panel" />
              {groups.map((g) => (
                <div key={g.from} style={{ gridColumn: `span ${g.n}` }} className="border-l border-line/70 px-1 pb-0.5 text-[11.5px] font-semibold whitespace-nowrap text-fg-2">
                  {inZone(slots[g.from].start, view, 'day')}
                </div>
              ))}
              <div className="sticky left-0 z-[1] bg-panel" />
              {slots.map((s, i) => {
                const c = scores[i];
                const rank = best.findIndex((b) => b.slot === i);
                const on = picked === i;
                const tp = timeParts(s.start, view);
                return (
                  <button
                    key={s.start}
                    type="button"
                    disabled={!done}
                    onClick={() => choose(i)}
                    aria-pressed={on}
                    aria-label={`${when(i)}: ${summary(c)}`}
                    className={cx('relative mx-px flex h-[46px] flex-col items-center justify-end rounded-lg border pb-1 text-center leading-none transition-colors disabled:cursor-default', on ? 'border-accent bg-accent text-accent-fg' : c.all ? 'border-ok/50 bg-ok/10 text-ok hover:bg-ok/20' : 'border-transparent text-fg-2 hover:bg-bg-2')}
                  >
                    {rank >= 0 && <span className={cx('absolute -top-1 -right-1 grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold', on ? 'bg-panel text-accent' : 'bg-accent text-accent-fg')}>{rank + 1}</span>}
                    <span className="text-[12px] font-semibold tabular-nums">{tp.t}</span>
                    {tp.p && <span className="mt-0.5 text-[10px] opacity-75">{tp.p}</span>}
                  </button>
                );
              })}
              {people.map((p, pi) => (
                <div key={pi} className="contents">
                  <div className="sticky left-0 z-[1] min-w-0 bg-panel py-0.5 pr-2">
                    <div className="text-[13px] leading-tight font-semibold [overflow-wrap:anywhere]" title={p.name}>
                      {p.name}
                    </div>
                    <div className="text-[11px] leading-tight text-fg-3 [overflow-wrap:anywhere]">{zoneName(p.zone, at)}</div>
                  </div>
                  {slots.map((s, i) => {
                    const st = status[pi][i];
                    return (
                      <div key={s.start} className={cx('relative mx-px grid h-8 place-items-center rounded-md', picked === i && 'ring-2 ring-accent', ICON[st])} title={`${p.name}: ${statusName(st)}${odd[pi][i] ? ` · ${inZone(s.start, p.zone, 'time')}` : ''}`}>
                        <span className="grid place-items-center" aria-label={statusName(st)}>
                          {st === 'free' ? <Check size={14} strokeWidth={3} /> : st === 'maybe' ? <span className="text-[13px] font-bold">?</span> : <Minus size={12} />}
                        </span>
                        {odd[pi][i] && <Moon size={8} className="absolute top-0.5 right-0.5 text-fg-3" aria-hidden />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-3">
            {(['free', 'maybe', 'busy'] as Avail[]).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={cx('grid h-4 w-4 place-items-center rounded', ICON[s])}>{s === 'free' ? <Check size={10} strokeWidth={3} /> : s === 'maybe' ? <span className="text-[10px] font-bold">?</span> : <Minus size={9} />}</span>
                {statusName(s)}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <Moon size={11} />
              {tr('Before 7:00 or after 22:00 for them')}
            </span>
          </div>
          <div className="mt-4">
            <h4 className="aui-h4 mb-2">{best.length && best[0].all ? tr('Best times') : tr('Closest times')}</h4>
            {best.length === 0 ? (
              <div className="text-[13px] text-fg-3">{tr('No time suits anyone.')}</div>
            ) : (
              <ol className="m-0 list-none space-y-1.5 p-0">
                {best.map((c, k) => {
                  const on = picked === c.slot;
                  const late = people.filter((_, p) => odd[p][c.slot]).map((p) => p.name);
                  return (
                    <li key={c.slot}>
                      <button type="button" disabled={!done} onClick={() => choose(c.slot)} aria-pressed={on} className={cx('flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-default', on ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-2 hover:bg-bg-1')}>
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-accent-fg">{k + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{when(c.slot)}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Chip tone={c.all ? 'good' : c.free * 2 >= n ? 'accent' : 'warn'}>{summary(c)}</Chip>
                            {late.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[12px] text-fg-3">
                                <Moon size={11} />
                                {tr('Late or early for {0}').replace('{0}', late.join(', '))}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          {picked >= 0 && (
            <div className="mt-3 rounded-xl bg-bg-1 p-3.5">
              <div className="flex items-start gap-2.5">
                <CalendarClock size={18} className="mt-0.5 shrink-0 text-accent" />
                <div className="min-w-0">
                  <div className="font-semibold">{when(picked)}</div>
                  <div className="text-[12.5px] text-fg-3">{zoneName(view, slots[picked].start)}</div>
                </div>
              </div>
              <ul className="m-0 mt-2.5 list-none space-y-1 p-0">
                {people.map((p, pi) => (
                  <li key={pi} className="flex items-center gap-2.5 text-[13px]">
                    <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full', ICON[status[pi][picked]])}>{status[pi][picked] === 'free' ? <Check size={11} strokeWidth={3} /> : status[pi][picked] === 'maybe' ? <span className="text-[11px] font-bold">?</span> : <Minus size={10} />}</span>
                    <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{p.name}</span>
                    <span className={cx('shrink-0 tabular-nums', odd[pi][picked] ? 'text-warn' : 'text-fg-2')}>{inZone(slots[picked].start, p.zone, 'long')}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                {sent ? <SentNote how={sent} /> : null}
                <Btn primary icon={<Send size={14} />} onClick={send}>
                  {tr('Send this time')}
                </Btn>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

// ---- a date calculator ------------------------------------------------------------------------------------------------------

/** A number with its unit written for the app's language, in the right plural (3 days, 1 month). */
function unitText(n: number, unit: 'year' | 'month' | 'week' | 'day'): string {
  try {
    return new Intl.NumberFormat(lang(), { style: 'unit', unit, unitDisplay: 'long' }).format(n);
  } catch {
    return `${n} ${unit}${n === 1 ? '' : 's'}`;
  }
}

/** How far a day is from today, in words: "in 3 weeks", "yesterday". */
function relText(n: number, today: number): string {
  const diff = n - today;
  const [v, u]: [number, Intl.RelativeTimeFormatUnit] = Math.abs(diff) >= 365 ? [Math.round(diff / 365), 'year'] : Math.abs(diff) >= 60 ? [Math.round(diff / 30.44), 'month'] : Math.abs(diff) >= 14 ? [Math.round(diff / 7), 'week'] : [diff, 'day'];
  try {
    return new Intl.RelativeTimeFormat(lang(), { numeric: 'auto' }).format(v, u);
  } catch {
    return '';
  }
}

/** Years, months and days as words, leaving out what is zero ("1 year, 2 months"). */
function spanText(y: number, m: number, d: number): string {
  const parts = [y && unitText(y, 'year'), m && unitText(m, 'month'), d && unitText(d, 'day')].filter(Boolean) as string[];
  return parts.length ? parts.join(', ') : unitText(0, 'day');
}

const UNITS = ['days', 'weeks', 'months', 'years', 'working days'] as const;
type Unit = (typeof UNITS)[number];
const unitLabel = (u: Unit) => (u === 'days' ? tr('days') : u === 'weeks' ? tr('weeks') : u === 'months' ? tr('months') : u === 'years' ? tr('years') : tr('working days'));
const unitOf = (v: unknown): Unit => {
  const s = str(v).trim().toLowerCase();
  return /^(work|business)/.test(s) ? 'working days' : /^w/.test(s) ? 'weeks' : /^m/.test(s) ? 'months' : /^y/.test(s) ? 'years' : 'days';
};

const DATE_BASE = 'h-9 min-w-0 rounded-lg border border-line bg-bg-1 px-2.5 text-[13px] outline-none focus:border-accent';
const DATE_INPUT = `${DATE_BASE} w-full`;

function DateField({ label, value, onChange, today, n }: { label: string; value: string; onChange: (v: string) => void; today: number; n: number | null }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-fg-3">{label}</span>
        <button type="button" onClick={() => onChange(keyOfNum(today))} className="-my-1 py-1 text-[12px] font-medium text-accent hover:underline">
          {tr('Today')}
        </button>
      </div>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={DATE_INPUT} />
      <div className="mt-1 h-4 text-[12px] text-fg-3">{n !== null ? fmtDate(noon(n), 'long') : ''}</div>
    </div>
  );
}

function Tile({ big, label, sub, tone, small }: { big: string; label: string; sub?: string; tone?: boolean; small?: boolean }) {
  return (
    <div className={cx('min-w-0 rounded-xl px-3.5 py-3', tone ? 'bg-accent-soft' : 'bg-bg-1')}>
      <div className="text-[12px] text-fg-3">{label}</div>
      <div className={cx('mt-0.5 leading-tight font-semibold tabular-nums', small ? 'text-[17px]' : 'text-[22px]', tone && 'text-accent')}>{big}</div>
      {sub && <div className="mt-0.5 text-[12px] text-fg-3">{sub}</div>}
    </div>
  );
}

function DateCalculator({ data }: { data: Data }) {
  const now = useNow(60_000);
  const today = todayNum(now);
  const [tab, setTab] = useState<'between' | 'add' | null>(null);
  const [edit, setEdit] = useState<{ from?: string; to?: string; start?: string; amount?: string; unit?: Unit }>({});
  const [last, setLast] = useState(false);
  const off = daysOff(data.weekend ?? data.days_off ?? data.weekends);
  const holidays = arr(data.holidays)
    .map((h) => ({ n: parseDay(isObj(h) ? (h.date ?? h.day) : h), name: isObj(h) ? textOf(h, 'name', 'title', 'label') : '' }))
    .filter((h): h is { n: NonNullable<ReturnType<typeof parseDay>>; name: string } => !!h.n)
    .map((h) => ({ n: dayNum(h.n), name: h.name }));
  const hol = new Set(holidays.map((h) => h.n));
  const mode = tab ?? (/^add/i.test(str(data.mode).trim()) || (!data.from && !data.to && (data.start || data.amount !== undefined)) ? 'add' : 'between');
  const dayIn = (v: string | undefined, fallback: unknown) => {
    const p = parseDay(v ?? str(fallback));
    return p ? dayNum(p) : null;
  };
  const from = dayIn(edit.from, data.from);
  const to = dayIn(edit.to, data.to);
  const start = dayIn(edit.start, data.start ?? data.from);
  const amount = num(edit.amount ?? data.amount ?? data.add) ?? null;
  const unit: Unit = edit.unit ?? unitOf(data.unit);
  const lo = from !== null && to !== null ? Math.min(from, to) : 0;
  const hi = from !== null && to !== null ? Math.max(from, to) : 0;
  const span = hi - lo + (last ? 1 : 0);
  const inRange = (h: number) => h >= lo && h < hi + (last ? 1 : 0);
  const working = from !== null && to !== null ? workingDaysBetween(lo, hi + (last ? 1 : 0), off, hol) : 0;
  const skipped = holidays.filter((h) => inRange(h.n) && !off.has(weekdayOf(h.n))).length;
  const ymd = from !== null && to !== null ? ymdBetween(lo, hi + (last ? 1 : 0)) : { years: 0, months: 0, days: 0 };
  // Add: months and years keep the day of the month (the last of a shorter month); working days step over days off and holidays.
  let result: number | null = null;
  if (start !== null && amount !== null) {
    const k = Math.round(amount);
    result = unit === 'days' ? start + k : unit === 'weeks' ? start + 7 * k : unit === 'months' ? addMonths(start, k) : unit === 'years' ? addMonths(start, 12 * k) : addWorkingDays(start, k, off, hol);
  }
  const showAll = (h: { n: number }) => (mode === 'between' ? inRange(h.n) : result !== null && start !== null && h.n >= Math.min(start, result) && h.n <= Math.max(start, result));
  return (
    <Card>
      <Head title={data.title} aside={<Seg size="sm" value={mode} onChange={setTab} options={[{ value: 'between', label: tr('Between dates') }, { value: 'add', label: tr('Add or subtract') }]} />} />
      {mode === 'between' ? (
        <>
          <div className="grid gap-3 @md:grid-cols-2">
            <DateField label={tr('From')} value={edit.from ?? (from !== null ? keyOfNum(from) : '')} onChange={(v) => setEdit((e) => ({ ...e, from: v }))} today={today} n={from} />
            <DateField label={tr('To')} value={edit.to ?? (to !== null ? keyOfNum(to) : '')} onChange={(v) => setEdit((e) => ({ ...e, to: v }))} today={today} n={to} />
          </div>
          <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-[13px] text-fg-2">
            <input type="checkbox" checked={last} onChange={() => setLast((x) => !x)} className="h-4 w-4 accent-[var(--accent)]" />
            {tr('Count the last day too')}
          </label>
          {from !== null && to !== null ? (
            <div className="mt-3 grid grid-cols-2 gap-2 @lg:grid-cols-4">
              <Tile tone big={fmtNum(span)} label={tr('Days')} sub={to < from ? tr('{0} is earlier').replace('{0}', fmtDate(noon(to), 'dayMonth')) : relText(to, today)} />
              <Tile big={Math.floor(span / 7) ? unitText(Math.floor(span / 7), 'week') : unitText(0, 'week')} label={tr('Weeks')} sub={span % 7 ? unitText(span % 7, 'day') : undefined} />
              <Tile small big={spanText(ymd.years, ymd.months, ymd.days)} label={tr('Years, months, days')} />
              <Tile big={fmtNum(working)} label={tr('Working days')} sub={skipped ? tr('without {0} holidays').replace('{0}', String(skipped)) : tr('without weekends')} />
            </div>
          ) : (
            <div className="mt-3 text-[13px] text-fg-3">{tr('Pick two dates.')}</div>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-3 @md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <DateField label={tr('Start date')} value={edit.start ?? (start !== null ? keyOfNum(start) : '')} onChange={(v) => setEdit((e) => ({ ...e, start: v }))} today={today} n={start} />
            <div className="min-w-0">
              <div className="mb-1 text-[12px] font-medium text-fg-3">{tr('Add (or subtract with −)')}</div>
              <div className="flex gap-2">
                <input type="number" value={edit.amount ?? (amount !== null ? String(amount) : '')} onChange={(e) => setEdit((x) => ({ ...x, amount: e.target.value }))} aria-label={tr('Amount')} className={cx(DATE_BASE, 'w-24 shrink-0 tabular-nums')} />
                <select value={unit} onChange={(e) => setEdit((x) => ({ ...x, unit: e.target.value as Unit }))} aria-label={tr('Unit')} className={cx(DATE_BASE, 'flex-1')}>
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {unitLabel(u)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          {result !== null && start !== null ? (
            <div className="mt-3 grid gap-2 @md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <Tile tone big={fmtDate(noon(result), 'long')} label={tr('Result')} sub={relText(result, today)} />
              <div className="min-w-0 rounded-xl bg-bg-1 px-3.5 py-3 text-[13px]">
                <div className="flex justify-between gap-3">
                  <span className="text-fg-3">{tr('Calendar days')}</span>
                  <span className="font-medium tabular-nums">{fmtNum(Math.abs(result - start))}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-fg-3">{tr('Week of the year')}</span>
                  <span className="font-medium tabular-nums">{isoWeek(result).week}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-fg-3">{tr('Day of the year')}</span>
                  <span className="font-medium tabular-nums">{dayOfYear(result)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-[13px] text-fg-3">{tr('Pick a date and an amount.')}</div>
          )}
        </>
      )}
      {holidays.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 text-[12px] font-medium text-fg-3">{tr('Holidays')}</div>
          <div className="flex flex-wrap gap-1.5">
            {holidays.map((h, i) => {
              const counted = showAll(h) && !off.has(weekdayOf(h.n));
              return (
                <span key={i} className={cx('inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px]', counted ? 'border-accent/40 bg-accent-soft text-fg' : 'border-line text-fg-3')} title={off.has(weekdayOf(h.n)) ? tr('On a day off') : undefined}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{h.name || fmtDate(noon(h.n), 'dayMonth')}</span>
                  {h.name && <span className="shrink-0 tabular-nums opacity-75">{fmtDate(noon(h.n), 'dayMonth')}</span>}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

export const PLANS_WHEN_UIS: Record<string, AnswerUiView> = {
  availability: Availability,
  'date-calculator': DateCalculator,
};
