// The answer UI for the Moon over a month at a place: each day's phase in a calendar with its illumination, moonrise
// and moonset, the instants of the four phases, and the darkest nights marked. Everything is worked out here from the
// place and the dates (science-moon-math.ts; shared/answer-ui/science.ts has what it takes).
import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, MoonStar, Sparkles } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtDate, fmtNum, Head, Md, NameLink, num, str, useKept, useNow, type Data } from '../kit';
import { fill } from './data-math';
import { dateRange, isDarkNight, moonDay, phaseName, phasesBetween, type MoonDay, type PhaseEvent, type PhaseName } from './science-moon-math';
import { addDays, dateIn, dayNumber, knownZone, midnight } from './science-math';

const DAY = 86_400_000;
const NAME: Record<PhaseName, () => string> = {
  'New Moon': () => tr('New Moon'),
  'Waxing crescent': () => tr('Waxing crescent'),
  'First quarter': () => tr('First quarter'),
  'Waxing gibbous': () => tr('Waxing gibbous'),
  'Full Moon': () => tr('Full Moon'),
  'Waning gibbous': () => tr('Waning gibbous'),
  'Last quarter': () => tr('Last quarter'),
  'Waning crescent': () => tr('Waning crescent'),
};
const EVENT_NAME = [() => tr('New Moon'), () => tr('First quarter'), () => tr('Full Moon'), () => tr('Last quarter')];
const EVENT_SHORT = [() => tr('New'), () => tr('1st Q'), () => tr('Full'), () => tr('Last Q')];

const formats = new Map<string, Intl.DateTimeFormat>();
function format(zone: string, key: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = `${zone}|${key}`;
  let f = formats.get(k);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(LOCALE, { timeZone: zone, ...o });
    } catch {
      f = new Intl.DateTimeFormat('en', { timeZone: zone, ...o });
    }
    formats.set(k, f);
  }
  return f;
}
/** A time of day at the place, to the nearest minute. */
const clockAt = (ms: number, zone: string) => format(zone, 'clock', { hour: 'numeric', minute: '2-digit' }).format(ms + 30_000);
/** A weekday, date and time at the place. */
const stampAt = (ms: number, zone: string) => format(zone, 'stamp', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(ms + 30_000);

const hoursText = (h: number) => {
  const m = Math.round(h * 60);
  return m >= 60 ? `${Math.floor(m / 60)} ${tr('h')}${m % 60 ? ` ${m % 60} ${tr('min')}` : ''}` : `${m} ${tr('min')}`;
};

/** The first day of the week in the app's language: 1 is Monday, 7 Sunday. */
function weekStart(): number {
  try {
    const l = new Intl.Locale(LOCALE ?? 'en') as unknown as { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return l.getWeekInfo?.().firstDay ?? l.weekInfo?.firstDay ?? 1;
  } catch {
    return 1;
  }
}

/** The Moon's disc with its lit part: `phase` 0 is new, 0.5 full; seen from the south the lit side is the other. */
export function MoonDisc({ phase, size = 28, south }: { phase: number; size?: number; south?: boolean }) {
  const r = size / 2 - 1;
  const c = size / 2;
  const waxing = phase < 0.5;
  const q = waxing ? phase : 1 - phase;
  const rx = Math.abs(Math.cos(2 * Math.PI * q)) * r;
  const lit = `M${c} ${c - r}A${r} ${r} 0 0 1 ${c} ${c + r}A${rx} ${r} 0 0 ${q < 0.25 ? 0 : 1} ${c} ${c - r}Z`;
  // The lit part below is drawn on the right: from the south the waxing Moon is lit on the left.
  const litRight = waxing !== !!south;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0">
      <circle cx={c} cy={c} r={r} fill="var(--bg-3)" stroke="var(--line)" strokeWidth={1} />
      {q > 0.003 && <path d={lit} fill="#f3ecd4" transform={litRight ? undefined : `translate(${size} 0) scale(-1 1)`} />}
    </svg>
  );
}

function ranges(days: MoonDay[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const d of days) {
    if (!isDarkNight(d)) continue;
    const last = out[out.length - 1];
    if (last && addDays(last.to, 1) === d.date) last.to = d.date;
    else out.push({ from: d.date, to: d.date });
  }
  return out;
}

/** Which dates the data asks for. */
function datesOf(data: Data, today: string, shift: number): { dates: string[]; month: boolean } {
  const month = str(data.month).trim();
  const m = /^(\d{4})-(\d{2})/.exec(month);
  const monthOf = (y: number, mo: number) => {
    const first = `${y}-${String(mo).padStart(2, '0')}-01`;
    const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 10);
    return dateRange(first, addDays(next, -1));
  };
  const shifted = (y: number, mo: number) => {
    const d = new Date(Date.UTC(y, mo - 1 + shift, 1));
    return monthOf(d.getUTCFullYear(), d.getUTCMonth() + 1);
  };
  if (m) return { dates: shifted(Number(m[1]), Number(m[2])), month: true };
  const list = arr<string>(data.dates).map(str).filter((d) => dayNumber(d) !== null);
  if (list.length) return { dates: [...new Set(list.map((d) => d.slice(0, 10)))].sort().slice(0, 62), month: false };
  const first = dayNumber(str(data.date)) !== null ? str(data.date).slice(0, 10) : '';
  if (first) {
    const n = Math.max(1, Math.min(62, Math.round(num(data.days) ?? 30)));
    return { dates: dateRange(first, addDays(first, n - 1)), month: false };
  }
  const t = dayNumber(today);
  const d = t !== null ? new Date(t) : new Date();
  return { dates: shifted(d.getUTCFullYear(), d.getUTCMonth() + 1), month: true };
}

export function Moon({ data, done }: { data: Data; done: boolean }) {
  const lat = num(data.lat ?? data.latitude);
  const lng = num(data.lng ?? data.lon ?? data.longitude);
  const zone = str(data.timezone ?? data.time_zone ?? data.tz).trim();
  const placed = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const zoned = knownZone(zone);
  const now = useNow(60_000);
  const today = zoned ? dateIn(now, zone) : '';
  const [shift, setShift] = useKept<number>('month', 0);
  const [picked, setPicked] = useKept<string | null>('day', null);
  const { dates, month } = useMemo(() => datesOf(data, today, month0(data) ? shift : 0), [data, today, shift]);
  const ready = done && placed && zoned && dates.length > 0;
  const key = ready ? `${lat},${lng},${zone},${dates[0]},${dates.length},${dates[dates.length - 1]}` : '';
  const days = useMemo(() => (key ? dates.map((d) => moonDay(d, lat as number, lng as number, zone)) : []), [key]);
  const events = useMemo<PhaseEvent[]>(() => (key ? phasesBetween(midnight(dates[0], zone), midnight(addDays(dates[dates.length - 1], 1), zone)) : []), [key]);
  const byDate = useMemo(() => {
    const m = new Map<string, PhaseEvent>();
    for (const e of events) m.set(dateIn(e.at + 30_000, zone), e);
    return m;
  }, [events, zone]);
  const south = placed && (lat as number) < 0;
  const selected = days.find((d) => d.date === picked) ?? days.find((d) => d.date === today) ?? days.find((d) => byDate.get(d.date)?.q === 2) ?? days[0] ?? null;
  const dark = useMemo(() => ranges(days), [days]);
  const start = weekStart();
  const lead = dates.length ? (((new Date((dayNumber(dates[0]) ?? 0)).getUTCDay() + 6) % 7) + 1 - start + 7) % 7 : 0;
  const weekdays = useMemo(() => {
    // 2024-01-01 was a Monday.
    return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(LOCALE, { weekday: 'narrow', timeZone: 'UTC' }).format(Date.UTC(2024, 0, ((start - 1 + i) % 7) + 1)));
  }, [start]);
  const coords = placed ? `${fmtNum(Math.abs(lat as number), { maximumFractionDigits: 3 })}° ${(lat as number) >= 0 ? 'N' : 'S'}, ${fmtNum(Math.abs(lng as number), { maximumFractionDigits: 3 })}° ${(lng as number) >= 0 ? 'E' : 'W'}` : '';
  const title = str(data.title) || (dates.length && month ? new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dayNumber(dates[0]) ?? 0) : '');
  const place = str(data.place ?? data.location).trim();
  return (
    <Card>
      <Head title={title} />
      {(place || coords || zone) && (
        <div className="-mt-1 mb-3 text-[13px] text-fg-3">
          {place && (data.url ? <NameLink url={data.url}>{place}</NameLink> : <span translate="no">{place}</span>)}
          {(coords || zone) && <span translate="no"> · {[coords, zone].filter(Boolean).join(' · ')}</span>}
        </div>
      )}
      {done && !placed && <div className="text-[13px] text-warn">{tr('A latitude and longitude are needed to work out the Moon’s times.')}</div>}
      {done && placed && !zoned && <div className="text-[13px] text-warn">{fill(tr('The time zone “{0}” is not known, so no times are shown.'), zone)}</div>}
      {!ready && !(done && (!placed || !zoned)) && <div className="py-6 text-center text-[13px] text-fg-3">{tr('The place is still being written.')}</div>}
      {ready && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {month0(data) && (
              <div className="flex items-center gap-1.5">
                <Btn onClick={() => setShift(shift - 1)} icon={<ChevronLeft size={14} />} title={tr('Previous month')} />
                <Btn onClick={() => setShift(shift + 1)} icon={<ChevronRight size={14} />} title={tr('Next month')} />
                {shift !== 0 && <Btn onClick={() => setShift(0)}>{tr('This month')}</Btn>}
              </div>
            )}
          </div>
          <ul className="m-0 mb-3 grid list-none gap-2 p-0 @sm:grid-cols-2 @2xl:grid-cols-4">
            {events.map((e, i) => (
              <li key={i}>
                <button type="button" onClick={() => setPicked(dateIn(e.at + 30_000, zone))} className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-bg-1 px-2.5 py-1.5 text-left hover:bg-bg-2">
                  <MoonDisc phase={e.q / 4} size={26} south={south} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold">{EVENT_NAME[e.q]()}</span>
                    <span className="block text-[12px] text-fg-2 tabular-nums">{stampAt(e.at, zone)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label={tr('Moon phases by day')}>
            {weekdays.map((w, i) => (
              <div key={i} className="pb-0.5 text-center text-[11px] font-semibold text-fg-3" role="columnheader">
                {w}
              </div>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <div key={`pad${i}`} aria-hidden />
            ))}
            {days.map((d) => {
              const ev = byDate.get(d.date);
              const good = isDarkNight(d);
              const on = selected?.date === d.date;
              const isToday = d.date === today;
              return (
                <button
                  key={d.date}
                  type="button"
                  role="gridcell"
                  onClick={() => setPicked(d.date)}
                  aria-pressed={on}
                  aria-label={`${fmtDate(d.date, 'dayMonth')}: ${ev ? EVENT_NAME[ev.q]() : NAME[phaseName(d.phase)]()}, ${Math.round(d.illumination * 100)}%${good ? `, ${tr('a dark night')}` : ''}${isToday ? `, ${tr('today')}` : ''}`}
                  className={cx('relative flex min-h-[4.25rem] min-w-0 flex-col items-center gap-0.5 rounded-lg border px-0.5 pt-1 pb-1 text-center', on ? 'border-accent bg-accent-soft' : good ? 'border-line bg-bg-2' : 'border-line bg-panel', isToday && 'ring-2 ring-fg ring-offset-1 ring-offset-panel')}
                >
                  <span className={cx('text-[11px] leading-none tabular-nums', isToday ? 'font-bold text-fg' : 'text-fg-2')}>{Number(d.date.slice(8))}</span>
                  <MoonDisc phase={d.phase} size={26} south={south} />
                  <span className="text-[10px] leading-none text-fg-2 tabular-nums">{ev ? EVENT_SHORT[ev.q]() : `${Math.round(d.illumination * 100)}%`}</span>
                  {good && <Sparkles size={10} className="absolute top-0.5 right-0.5 text-accent" aria-hidden />}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-fg-3">
            <span className="inline-flex items-center gap-1">
              <Sparkles size={11} className="text-accent" aria-hidden />
              {tr('Dark night: the Moon is down for most of the astronomical darkness')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full ring-2 ring-fg" aria-hidden />
              {tr('Today')}
            </span>
          </div>
          {dark.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[12.5px] font-medium text-fg-2">{tr('Darkest nights')}:</span>
              {dark.map((r, i) => (
                <Chip key={i} tone="accent">
                  {r.from === r.to ? fmtDate(r.from, 'dayMonth') : `${fmtDate(r.from, 'dayMonth')} – ${fmtDate(r.to, 'dayMonth')}`}
                </Chip>
              ))}
            </div>
          )}
          {selected && <Detail day={selected} zone={zone} event={byDate.get(selected.date)} south={south} />}
        </>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

/** Whether the data asks for a month the card can step through: its own month, or none given (the current one). */
function month0(data: Data): boolean {
  return /^\d{4}-\d{2}/.test(str(data.month).trim()) || (!arr(data.dates).length && dayNumber(str(data.date)) === null);
}

function Detail({ day, zone, event, south }: { day: MoonDay; zone: string; event: PhaseEvent | undefined; south: boolean }) {
  const name = event ? EVENT_NAME[event.q]() : NAME[phaseName(day.phase)]();
  const times = (list: number[]) => (list.length ? list.map((t) => clockAt(t, zone)).join(', ') : '—');
  const good = isDarkNight(day);
  return (
    <div className="mt-4 rounded-xl border border-line bg-bg-1 p-3.5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <MoonDisc phase={day.phase} size={44} south={south} />
        <div className="min-w-0 grow basis-40">
          <div className="text-[15px] leading-tight font-semibold">{fmtDate(day.date, 'long')}</div>
          <div className="text-[13px] text-fg-2">
            {name} · {fmtNum(day.illumination * 100, { maximumFractionDigits: 0 })}% {tr('lit')}
            {event && <span className="text-fg-3"> · {clockAt(event.at, zone)}</span>}
          </div>
        </div>
        {good && (
          <Chip tone="accent">
            <MoonStar size={12} className="mr-1 inline" aria-hidden />
            {tr('A dark night')}
          </Chip>
        )}
      </div>
      <dl className="m-0 mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px] @md:grid-cols-4">
        <Fact label={tr('Moonrise')} value={times(day.rises)} />
        <Fact label={tr('Moonset')} value={times(day.sets)} />
        <Fact label={tr('Age')} value={`${fmtNum(day.age, { maximumFractionDigits: 1 })} ${tr('days')}`} />
        <Fact label={tr('Dark hours without the Moon')} value={day.darkHours > 0 ? `${hoursText(day.moonlessHours)} ${tr('of')} ${hoursText(day.darkHours)}` : tr('No full darkness')} />
      </dl>
      <div className="mt-2 text-[11.5px] text-fg-3">{tr('Computed here for a flat horizon, as the Moon’s upper edge shows it; times are the place’s own clock. The dark hours are the night that begins that evening.')}</div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-medium text-fg-3">{label}</dt>
      <dd className="m-0 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
