// The answer UIs lab-results and medications (shared/answer-ui/food.ts has what each takes); registered with the others in food.tsx.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, Clock, Info, Minus, Pill, RotateCcw, TriangleAlert, Utensils } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Sparkline } from '../charts';
import { arr, Btn, Card, Chip, fmtDate, fmtNum, fmtTime, Head, isObj, Md, num, Section, str, textOf, TONE_FILL, useKept, useNow, type AnswerUiView, type Data, type Tone } from '../kit';
import { distanceOut, isOut, labScale, labStatus, outFirst, pointsOf, rangeOf, trendOf, valueOf, type LabPoint, type LabRange, type LabStatus } from './lab-math';
import { courseOf, dayOf, daysOfSupply, dosesOn, minutesUntil, nextDose, runOutDay, slotMinute, slotName, weekGrid, weekdaysOf, type Dose, type Med } from './medication-math';
import { keyOfNum, noon, todayNum, weekStart } from './plans-logic';

const lang = () => LOCALE ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');

/** A line that says the card is not medical advice. */
function Disclaimer({ children }: { children: string }) {
  return (
    <p className="mt-4 mb-0 flex items-start gap-2 rounded-lg bg-bg-1 px-3 py-2 text-[12px] leading-snug text-fg-3">
      <Info size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}

// ---- lab results ------------------------------------------------------------------------------------------------------------

interface Marker {
  key: string;
  panel: string;
  name: string;
  value: number | null;
  shown: string;
  unit: string;
  range: LabRange;
  rangeText: string;
  status: LabStatus;
  out: number;
  meaning: string;
  moves: string;
  earlier: LabPoint[];
}

const num1 = (n: number) => fmtNum(n, { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2 });

/** What a range reads as: "4.0–5.6", "< 5.2", "> 1.0". */
function rangeLabel(r: LabRange, unit: string): string {
  const u = unit ? ` ${unit}` : '';
  if (r.low !== null && r.high !== null) return `${num1(r.low)}–${num1(r.high)}${u}`;
  if (r.high !== null) return `< ${num1(r.high)}${u}`;
  if (r.low !== null) return `> ${num1(r.low)}${u}`;
  return '';
}

function markersOf(data: Data): Marker[] {
  const read = (m: unknown, panel: string, i: number): Marker | null => {
    if (!isObj(m)) return null;
    const name = textOf(m, 'name', 'marker', 'test', 'title');
    if (!name) return null;
    const range = rangeOf({ low: m.low ?? m.min, high: m.high ?? m.max, range: m.range ?? m.reference ?? m.referenceRange, criticalLow: m.criticalLow ?? m.critical_low, criticalHigh: m.criticalHigh ?? m.critical_high });
    const value = valueOf(m.value ?? m.result);
    const unit = str(m.unit);
    return {
      key: `${panel}:${name}:${i}`,
      panel,
      name,
      value,
      shown: value !== null ? num1(value) : str(m.value ?? m.result),
      unit,
      range,
      rangeText: rangeLabel(range, ''),
      status: labStatus(value, range),
      out: distanceOut(value, range),
      meaning: str(m.meaning ?? m.about ?? m.note),
      moves: str(m.moves ?? m.affectedBy ?? m.what_moves_it),
      earlier: pointsOf(m.earlier ?? m.history ?? m.previous),
    };
  };
  const out: Marker[] = [];
  arr(data.panels ?? data.groups).forEach((p, pi) => {
    const panel = isObj(p) ? textOf(p, 'name', 'title', 'panel') : '';
    arr(isObj(p) ? (p.markers ?? p.tests ?? p.items) : []).forEach((m, i) => {
      const x = read(m, panel, pi * 1000 + i);
      if (x) out.push(x);
    });
  });
  arr(data.markers ?? data.tests ?? data.results).forEach((m, i) => {
    const x = read(m, isObj(m) ? str(m.panel ?? m.group) : '', 100000 + i);
    if (x) out.push(x);
  });
  return out;
}

const STATUS_TONE: Record<LabStatus, Tone> = { normal: 'good', low: 'warn', high: 'warn', 'critical-low': 'bad', 'critical-high': 'bad', unknown: 'neutral' };
const statusWord = (s: LabStatus) => ({ normal: tr('In range'), low: tr('Low'), high: tr('High'), 'critical-low': tr('Very low'), 'critical-high': tr('Very high'), unknown: '' })[s];

function StatusChip({ status }: { status: LabStatus }) {
  if (status === 'unknown') return null;
  const Icon = status === 'normal' ? Check : status.endsWith('low') ? ArrowDown : ArrowUp;
  return (
    <Chip tone={STATUS_TONE[status]} className="shrink-0">
      <Icon size={11} strokeWidth={2.5} />
      {statusWord(status)}
    </Chip>
  );
}

/** A value on its reference range: the low, in-range and high parts of a bar, and a dot where the value is. */
function RangeBar({ m }: { m: Marker }) {
  const { low, high } = m.range;
  const sc = labScale(m.value, m.range);
  const a = sc.at;
  const cuts = [0, a.critLow, a.low, a.high, a.critHigh, 1].filter((x): x is number => x !== null).sort((x, y) => x - y);
  const bands: { from: number; to: number; tone: Tone }[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const mid = sc.min + ((cuts[i] + cuts[i + 1]) / 2) * (sc.max - sc.min);
    const s = labStatus(mid, m.range);
    bands.push({ from: cuts[i], to: cuts[i + 1], tone: s === 'normal' ? 'good' : STATUS_TONE[s] });
  }
  const label = `${m.name}: ${m.shown} ${m.unit}, ${statusWord(m.status)}${m.rangeText ? `, ${tr('range')} ${m.rangeText}` : ''}`.trim();
  return (
    <div className="mt-2" role="img" aria-label={label}>
      <div className="relative h-4">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-bg-3">
          {bands.map((b, i) => (
            <span key={i} className="absolute inset-y-0" style={{ left: `${b.from * 100}%`, width: `${(b.to - b.from) * 100}%`, background: TONE_FILL[b.tone], opacity: b.tone === 'good' ? 0.4 : b.tone === 'warn' ? 0.35 : 0.5 }} />
          ))}
        </div>
        {m.value !== null && (
          <span
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel shadow"
            style={{ left: `${a.value * 100}%`, background: m.status === 'normal' || m.status === 'unknown' ? 'var(--fg)' : TONE_FILL[STATUS_TONE[m.status]] }}
          />
        )}
      </div>
      <div className="relative h-3.5 text-[10.5px] leading-none text-fg-3 tabular-nums">
        {low !== null && a.low !== null && <span className="absolute -translate-x-1/2" style={{ left: `${Math.max(6, Math.min(94, a.low * 100))}%` }}>{num1(low)}</span>}
        {high !== null && a.high !== null && <span className="absolute -translate-x-1/2" style={{ left: `${Math.max(6, Math.min(94, a.high * 100))}%` }}>{num1(high)}</span>}
      </div>
    </div>
  );
}

function Trend({ m }: { m: Marker }) {
  if (!m.earlier.length || m.value === null) return null;
  const pts: LabPoint[] = [...m.earlier, { label: tr('Now'), value: m.value }];
  const dir = trendOf(m.earlier, m.value);
  const before = m.earlier[m.earlier.length - 1];
  const label = (p: LabPoint) => (/^\d{4}-\d{2}(-\d{2})?$/.test(p.label) ? fmtDate(p.label, 'short') : p.label);
  return (
    <div className="mt-3">
      <div className="aui-h4 mb-1">{tr('Earlier results')}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Sparkline values={pts.map((p) => p.value)} width={120} height={30} />
        <div className="min-w-0 grow basis-40 text-[12.5px] text-fg-2">
          <span translate="no" className="tabular-nums">
            {pts.map((p, i) => (
              <span key={i}>
                {i > 0 && ' → '}
                {num1(p.value)}
              </span>
            ))}
          </span>
          <span className="block text-[11.5px] text-fg-3">
            {dir === 'flat' ? tr('Little changed since {0}').replace('{0}', label(before)) : dir === 'up' ? tr('Up from {0} on {1}').replace('{0}', num1(before.value)).replace('{1}', label(before)) : tr('Down from {0} on {1}').replace('{0}', num1(before.value)).replace('{1}', label(before))}
          </span>
        </div>
      </div>
    </div>
  );
}

function MarkerRow({ m, open, toggle, showPanel }: { m: Marker; open: boolean; toggle: () => void; showPanel: boolean }) {
  const hasMore = !!(m.meaning || m.moves || m.earlier.length);
  const head = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <div className="min-w-0 grow basis-40">
        <div className="font-medium break-words" translate="no">
          {m.name}
        </div>
        {showPanel && m.panel && (
          <div className="text-[11.5px] text-fg-3" translate="no">
            {m.panel}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <span className="text-[15px] font-semibold tabular-nums" translate="no">
          {m.shown}
          {m.unit && <span className="ml-1 text-[12px] font-normal text-fg-3">{m.unit}</span>}
        </span>
        <StatusChip status={m.status} />
        {hasMore && <ChevronDown size={15} className={cx('shrink-0 text-fg-3 transition-transform', open && 'rotate-180')} />}
      </div>
    </div>
  );
  return (
    <li className="px-3 py-2.5">
      {hasMore ? (
        <button type="button" onClick={toggle} aria-expanded={open} className="block w-full min-w-0 text-left">
          {head}
        </button>
      ) : (
        head
      )}
      {m.status !== 'unknown' && <RangeBar m={m} />}
      {m.rangeText && (
        <div className="mt-0.5 text-[11.5px] text-fg-3">
          {tr('Reference range')}: <span className="tabular-nums" translate="no">{`${m.rangeText}${m.unit ? ` ${m.unit}` : ''}`}</span>
        </div>
      )}
      {open && hasMore && (
        <div className="mt-2 text-[13px] text-fg-2">
          {m.meaning && <Md text={m.meaning} />}
          {m.moves && (
            <div className="mt-1.5">
              <span className="font-medium text-fg">{tr('What moves it')}: </span>
              <Md text={m.moves} inline />
            </div>
          )}
          <Trend m={m} />
        </div>
      )}
    </li>
  );
}

function LabResults({ data }: { data: Data }) {
  const all = markersOf(data);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const isOpen = (m: Marker) => opened[m.key] ?? isOut(m.status);
  const flip = (m: Marker) => setOpened((o) => ({ ...o, [m.key]: !isOpen(m) }));
  const outside = outFirst(all.filter((m) => isOut(m.status)), (m) => m.status, (m) => m.out);
  const rest = all.filter((m) => !isOut(m.status));
  const panels: { name: string; items: Marker[] }[] = [];
  for (const m of rest) {
    let p = panels.find((x) => x.name === m.panel);
    if (!p) panels.push((p = { name: m.panel, items: [] }));
    p.items.push(m);
  }
  const known = all.filter((m) => m.status !== 'unknown').length;
  const inRange = all.filter((m) => m.status === 'normal').length;
  const note = str(data.note) || str(data.disclaimer);
  return (
    <Card>
      <Head
        title={data.title}
        sub={str(data.date) ? fmtDate(data.date, 'long') : undefined}
        aside={
          known > 0 ? (
            <span className="flex flex-wrap justify-end gap-1.5">
              <Chip tone="good">
                <Check size={11} strokeWidth={2.5} />
                {tr('{0} in range').replace('{0}', String(inRange))}
              </Chip>
              {outside.length > 0 && <Chip tone="warn">{tr('{0} outside the range').replace('{0}', String(outside.length))}</Chip>}
            </span>
          ) : undefined
        }
      />
      {outside.length > 0 && (
        <Section title={tr('Outside the range')} className="mb-4">
          <ul className="m-0 list-none divide-y divide-line/70 overflow-hidden rounded-xl border border-line p-0">
            {outside.map((m) => (
              <MarkerRow key={m.key} m={m} open={isOpen(m)} toggle={() => flip(m)} showPanel />
            ))}
          </ul>
        </Section>
      )}
      <div className="space-y-4">
        {panels.map((p, i) => (
          <Section key={i} title={p.name ? <span translate="no">{p.name}</span> : outside.length ? tr('In range') : undefined} aside={p.name ? <span className="text-[11.5px] text-fg-3 tabular-nums">{tr('{0} markers').replace('{0}', String(p.items.length))}</span> : undefined}>
            <ul className="m-0 list-none divide-y divide-line/70 overflow-hidden rounded-xl border border-line p-0">
              {p.items.map((m) => (
                <MarkerRow key={m.key} m={m} open={isOpen(m)} toggle={() => flip(m)} showPanel={false} />
              ))}
            </ul>
          </Section>
        ))}
      </div>
      {note && <Md text={note} className="mt-3 text-[12.5px] text-fg-3" />}
      <Disclaimer>{tr('This is not a diagnosis. Reference ranges differ between laboratories, so go by the ones on your own report, and talk to your doctor about what the results mean for you.')}</Disclaimer>
    </Card>
  );
}

// ---- medication schedule ------------------------------------------------------------------------------------------------------

interface Medicine {
  med: Med;
  dose: string;
  food: string;
  purpose: string;
  note: string;
  asNeeded: boolean;
  from: number | null;
  to: number | null;
}

const FOOD_WORD = (f: string) => {
  const t = f.trim().toLowerCase();
  if (/^(with|with food|after (?:food|meals?)|during meals?)$/.test(t)) return tr('With food');
  if (/^(without|without food|empty stomach|before (?:food|meals?|breakfast))$/.test(t)) return tr('On an empty stomach');
  if (/^(either|any|with or without|with or without food)$/.test(t)) return tr('With or without food');
  return f;
};

const weekdayShort = (day: number) => {
  try {
    return new Intl.DateTimeFormat(lang(), { weekday: 'short' }).format(noon(day));
  } catch {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][noon(day).getDay()];
  }
};

const SLOT_LABEL = { morning: () => tr('Morning'), noon: () => tr('Noon'), afternoon: () => tr('Afternoon'), evening: () => tr('Evening'), bedtime: () => tr('Bedtime') };

/** Minutes as a wait: "in 3 h 20 min", "in 45 min", "now". */
function waitText(min: number): string {
  if (min <= 0) return tr('now');
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h >= 48) return tr('in {0} days').replace('{0}', String(Math.round(h / 24)));
  return tr('in {0}').replace('{0}', h ? `${h} ${tr('h')}${m ? ` ${m} ${tr('min')}` : ''}` : `${m} ${tr('min')}`);
}

const clockText = (minute: number) => fmtTime(`${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);

function medicinesOf(data: Data, start: number): Medicine[] {
  return arr(data.medicines ?? data.medications ?? data.meds)
    .map((x): Medicine | null => {
      if (!isObj(x)) return null;
      const name = textOf(x, 'name', 'medicine', 'medication', 'drug');
      if (!name) return null;
      const timesRaw = arr(x.times ?? x.time ?? x.at);
      const times = [...new Set(timesRaw.map((t) => slotMinute(t)).filter((t): t is number => t !== null))].sort((a, b) => a - b);
      const course = courseOf(dayOf(x.from ?? x.start), dayOf(x.to ?? x.end ?? x.until), num(x.days ?? x.duration), start);
      const supplyOn = dayOf(x.supplyOn ?? x.supply_on ?? x.countedOn);
      const supply = num(x.supply ?? x.left ?? x.remaining);
      return {
        med: { name, times, from: course.from, to: course.to, weekdays: weekdaysOf(x.weekdays ?? x.days_of_week ?? x.on), perDose: Math.max(0, num(x.perDose ?? x.per_dose ?? x.unitsPerDose) ?? 1), supply: supply !== null && supply >= 0 ? supply : null, supplyOn: supplyOn ?? start },
        dose: str(x.dose ?? x.strength),
        food: str(x.food ?? x.withFood),
        purpose: str(x.purpose ?? x.for),
        note: str(x.note ?? x.notes ?? x.warnings),
        asNeeded: !times.length,
        from: course.from,
        to: course.to,
      };
    })
    .filter((x): x is Medicine => x !== null);
}

function Medications({ data, done }: { data: Data; done: boolean }) {
  const now = useNow(30_000);
  const today = todayNum(now);
  const [seen, setSeen] = useKept<string>('seen', '');
  useEffect(() => {
    if (done && !seen) setSeen(keyOfNum(today));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, seen]);
  const start = dayOf(data.start) ?? dayOf(seen) ?? today;
  const list = medicinesOf(data, start);
  const meds = list.map((x) => x.med);
  const [taken, setTaken] = useKept<Record<string, boolean>>('taken', {});
  const d = new Date(now);
  const minute = d.getHours() * 60 + d.getMinutes();
  const doses = dosesOn(meds, today);
  const takenNow = (x: Dose) => !!taken[x.key];
  const nTaken = doses.filter(takenNow).length;
  const next = nextDose(meds, today, 0, (x) => (x.day === today ? takenNow(x) : false));
  const late = next && next.day === today && next.minute < minute - 30 ? next : null;
  const upcoming = nextDose(meds, today, minute, (x) => x.day === today && takenNow(x));
  const first = weekStart(today);
  const grid = weekGrid(meds, first);
  const tick = (x: Dose) => setTaken((t) => ({ ...t, [x.key]: !t[x.key] }));
  const bySlot: { slot: keyof typeof SLOT_LABEL; doses: Dose[] }[] = [];
  for (const x of doses) {
    const slot = slotName(x.minute);
    const last = bySlot[bySlot.length - 1];
    if (last && last.slot === slot) last.doses.push(x);
    else bySlot.push({ slot, doses: [x] });
  }
  const note = str(data.note) || str(data.disclaimer);
  const courseLine = (m: Medicine) => {
    if (m.to !== null && m.from !== null) {
      if (today > m.to) return tr('Course finished {0}').replace('{0}', fmtDate(noon(m.to), 'medium'));
      if (today < m.from) return tr('Starts {0}').replace('{0}', fmtDate(noon(m.from), 'medium'));
      return tr('Day {0} of {1}').replace('{0}', String(today - m.from + 1)).replace('{1}', String(m.to - m.from + 1)) + ` · ${tr('until {0}').replace('{0}', fmtDate(noon(m.to), 'medium'))}`;
    }
    if (m.to !== null) return today > m.to ? tr('Course finished {0}').replace('{0}', fmtDate(noon(m.to), 'medium')) : tr('until {0}').replace('{0}', fmtDate(noon(m.to), 'medium'));
    if (m.from !== null && today < m.from) return tr('Starts {0}').replace('{0}', fmtDate(noon(m.from), 'medium'));
    return '';
  };
  return (
    <Card>
      <Head title={data.title ?? tr('Medication schedule')} sub={fmtDate(noon(today), 'long')} aside={doses.length > 0 ? <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{tr('{0} of {1} doses today').replace('{0}', String(nTaken)).replace('{1}', String(doses.length))}</span> : undefined} />
      {meds.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-accent-soft px-3 py-2.5 text-[13px]">
          <Clock size={16} className="shrink-0 text-accent" />
          {late || upcoming ? (
            <>
              <span className="min-w-0 grow basis-40">
                <span className="text-fg-3">{late ? tr('Not ticked yet') : tr('Next dose')}: </span>
                <span className="font-semibold" translate="no">
                  {meds[(late ?? upcoming)!.med].name}
                </span>
                {list[(late ?? upcoming)!.med].dose && (
                  <span className="text-fg-2" translate="no">
                    {` · ${list[(late ?? upcoming)!.med].dose}`}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {late || upcoming!.day === today ? clockText((late ?? upcoming)!.minute) : `${weekdayShort(upcoming!.day)} ${clockText(upcoming!.minute)}`}
                <span className="ml-2 font-normal text-fg-3">{late ? tr('earlier today') : waitText(minutesUntil(upcoming!, today, minute))}</span>
              </span>
            </>
          ) : next ? (
            <span className="font-medium">{tr('Nothing left today. Next: {0} at {1}').replace('{0}', meds[next.med].name).replace('{1}', `${weekdayShort(next.day)} ${clockText(next.minute)}`)}</span>
          ) : (
            <span className="font-medium">{doses.length ? tr('All of today\'s doses are done.') : tr('No doses due today.')}</span>
          )}
        </div>
      )}
      {bySlot.length > 0 && (
        <Section title={tr('Today')} className="mb-4" aside={nTaken > 0 ? <Btn icon={<RotateCcw size={13} />} onClick={() => setTaken((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !k.includes(`@${keyOfNum(today)}@`))))}>{tr('Reset today')}</Btn> : undefined}>
          <div className="space-y-3">
            {bySlot.map((g) => (
              <div key={g.slot}>
                <div className="mb-1 text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">{SLOT_LABEL[g.slot]()}</div>
                <ul className="m-0 list-none space-y-1 p-0">
                  {g.doses.map((x) => {
                    const m = list[x.med];
                    const t = takenNow(x);
                    return (
                      <li key={x.key}>
                        <label className={cx('flex min-h-9 cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2 transition-colors hover:bg-bg-1', t && 'bg-bg-1')}>
                          <input type="checkbox" checked={t} disabled={!done} onChange={() => tick(x)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
                          <span className="w-[4.75rem] shrink-0 text-[13px] font-semibold whitespace-nowrap tabular-nums">{clockText(x.minute)}</span>
                          <span className={cx('min-w-0 grow basis-32 text-[13.5px]', t && 'text-fg-3 line-through decoration-line-2')}>
                            <span className="font-medium" translate="no">
                              {m.med.name}
                            </span>
                            {m.dose && (
                              <span className="text-fg-3" translate="no">
                                {` · ${m.dose}`}
                              </span>
                            )}
                            {m.food && (
                              <span className="mt-0.5 flex items-center gap-1 text-[12px] text-fg-3 no-underline">
                                <Utensils size={11} />
                                {FOOD_WORD(m.food)}
                              </span>
                            )}
                          </span>
                          {t && <Check size={15} className="mt-0.5 shrink-0 text-ok" />}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}
      {grid.some((g) => g.days.some((t) => t.length)) && (
        <Section title={tr('This week')} className="mb-4">
          <div className="overflow-hidden rounded-xl border border-line text-[12px]">
            <div className="grid grid-cols-7 items-center gap-x-0.5 border-b border-line bg-bg-1 px-2 py-1.5 text-fg-3 @md:grid-cols-[minmax(0,1fr)_repeat(7,2.25rem)]">
              <span className="hidden @md:block" />
              {Array.from({ length: 7 }, (_, k) => (
                <span key={k} className={cx('text-center', first + k === today && 'font-semibold text-accent')}>
                  {weekdayShort(first + k).slice(0, 3)}
                </span>
              ))}
            </div>
            {grid.map((g) => (
              <div key={g.med} className="grid grid-cols-7 items-center gap-x-0.5 border-b border-line/70 px-2 py-1.5 last:border-b-0 @md:grid-cols-[minmax(0,1fr)_repeat(7,2.25rem)]">
                <span className="col-span-full min-w-0 pb-0.5 pr-1 text-[12.5px] leading-tight font-medium break-words @md:col-span-1 @md:pb-0" translate="no">
                  {meds[g.med].name}
                </span>
                {g.days.map((times, k) => {
                  const day = first + k;
                  const n = times.length;
                  const got = times.filter((t) => taken[`${g.med}@${keyOfNum(day)}@${t}`]).length;
                  const full = n > 0 && got === n;
                  return (
                    <span key={k} className={cx('flex h-7 items-center justify-center rounded-md tabular-nums', day === today && 'bg-accent-soft', n === 0 && 'text-fg-3/60')} title={n ? times.map(clockText).join(', ') : undefined}>
                      {n === 0 ? <Minus size={11} aria-label={tr('None')} /> : full ? <Check size={14} className="text-ok" strokeWidth={2.5} aria-label={tr('All taken')} /> : <span>{day < today ? `${got}/${n}` : n}</span>}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-1 text-[11.5px] text-fg-3">{tr('A number is how many doses that day; a tick means all were taken.')}</div>
        </Section>
      )}
      <Section title={tr('Your medicines')}>
        <ul className="m-0 list-none space-y-2 p-0">
          {list.map((m, i) => {
            const out = runOutDay(m.med, today);
            const left = daysOfSupply(m.med, today);
            const course = courseLine(m);
            const soon = left !== null && left <= 7;
            return (
              <li key={i} className="rounded-xl border border-line px-3 py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0 grow basis-40">
                    <span className="font-semibold" translate="no">
                      {m.med.name}
                    </span>
                    {m.dose && (
                      <span className="text-fg-2" translate="no">
                        {` · ${m.dose}`}
                      </span>
                    )}
                    {m.purpose && (
                      <div className="text-[12px] text-fg-3" translate="no">
                        {m.purpose}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    {m.asNeeded ? <Chip>{tr('As needed')}</Chip> : m.med.times.map((t) => <Chip key={t} tone="info">{clockText(t)}</Chip>)}
                    {m.food && (
                      <Chip>
                        <Utensils size={11} />
                        {FOOD_WORD(m.food)}
                      </Chip>
                    )}
                    {m.med.weekdays && <Chip>{m.med.weekdays.map((w) => weekdayShort(first + w).slice(0, 3)).join(', ')}</Chip>}
                  </div>
                </div>
                {course && <div className="mt-1 text-[12.5px] text-fg-3">{course}</div>}
                {m.note && (
                  <div className="mt-1 flex items-start gap-1.5 text-[12.5px] text-fg-2">
                    <TriangleAlert size={13} className="mt-0.5 shrink-0 text-warn" />
                    <Md text={m.note} inline />
                  </div>
                )}
                {m.med.supply !== null && (
                  <div className={cx('mt-1.5 flex items-center gap-1.5 text-[12.5px]', soon ? 'font-medium text-warn' : 'text-fg-3')}>
                    <Pill size={13} className="shrink-0" />
                    {out === null
                      ? m.to !== null
                        ? tr('Enough for the whole course')
                        : tr('Supply lasts more than a year')
                      : left === 0
                        ? tr('Out of supply: refill now')
                        : `${tr('Supply lasts until {0}').replace('{0}', fmtDate(noon(out - 1), 'medium'))} · ${tr('refill by {0}').replace('{0}', fmtDate(noon(out - 4), 'medium'))}`}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      {note && <Md text={note} className="mt-3 text-[12.5px] text-fg-3" />}
      <Disclaimer>{tr('This follows the list your assistant wrote down. It is not a prescription: always go by your doctor\'s or pharmacist\'s instructions.')}</Disclaimer>
    </Card>
  );
}

export const FOOD_HEALTH_UIS: Record<string, AnswerUiView> = {
  'lab-results': LabResults,
  medications: Medications,
};
