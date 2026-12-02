// The answer UIs training-plan, macros and breathing (shared/answer-ui/food.ts has what each takes); registered with the others in food.tsx.
import { useEffect, useState } from 'react';
import { Check, ChevronDown, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Btn, Card, Chip, fmtDate, fmtNum, fmtTime, Head, isObj, Md, Meter, num, Ring, Seg, seriesColor, str, textOf, TONE, TONE_FILL, useKept, type AnswerUiView, type Data } from '../kit';
import { breathAt, breathKind, energySplit, itemNutri, loadChange, sessionTone, sumNutri, weekOfPlan, withLevels, type BreathKind, type Phase, type SessionTone } from './food-logic';
import { dayNum, noon, parseDay, todayNum, weekdayOf } from './plans-logic';

const lang = () => LOCALE ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');

/** A weekday's name in the app's language, 0 for Monday to 6 for Sunday (2 November 2026 is a Monday). */
function weekdayName(i: number, weekday: 'short' | 'long' = 'short'): string {
  try {
    return new Intl.DateTimeFormat(lang(), { weekday }).format(new Date(2026, 10, 2 + i, 12));
  } catch {
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i] ?? '';
  }
}

/** The day of the week a session is on: 0 for Monday to 6, from a number or a name ("Tue", "Tuesday", or the app's language's); null when none. */
function dayIndex(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6) return v;
  const t = str(v).trim().toLowerCase().replace(/\.$/, '');
  if (!t) return null;
  if (/^[0-6]$/.test(t)) return Number(t);
  const en = /^(mon|tue|wed|thu|fri|sat|sun)/.exec(t);
  if (en) return ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(en[1]);
  for (let i = 0; i < 7; i++) for (const w of ['short', 'long'] as const) if (weekdayName(i, w).toLowerCase().replace(/\.$/, '') === t) return i;
  return null;
}

/** Seconds in words: 40 s, 2 min 30 s. */
function secsText(s: number): string {
  const t = Math.round(s);
  return t < 60 ? `${t} s` : t % 60 ? `${Math.floor(t / 60)} min ${t % 60} s` : `${t / 60} min`;
}

// ---- a training plan ------------------------------------------------------------------------------------------------------

interface Session {
  key: string;
  day: number;
  title: string;
  kind: string;
  amount: number | null;
  intensity: string;
  note: unknown;
  tone: SessionTone;
  rest: boolean;
}

interface PlanWeek {
  label: string;
  note: unknown;
  sessions: Session[];
}

const INTENSITY_WORD: Record<'good' | 'warn' | 'bad', () => string> = { good: () => tr('Easy'), warn: () => tr('Moderate'), bad: () => tr('Hard') };

function TrainingPlan({ data, done }: { data: Data; done: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [ticks, setTicks] = useKept<Record<string, boolean>>('done', {});
  const unit = str(data.unit);
  const weeks: PlanWeek[] = arr(data.weeks ?? data.plan)
    .map((w) => (isObj(w) ? w : { sessions: arr(w) }))
    .map((w, wi) => {
      let next = 0;
      const sessions = arr(w.sessions ?? w.days ?? w.workouts)
        .map((s, si) => ({ s: isObj(s) ? s : { title: str(s) }, si }))
        .map(({ s, si }): Session => {
          const day = dayIndex(s.day ?? s.weekday) ?? Math.min(6, next);
          next = day + 1;
          const title = textOf(s, 'title', 'name', 'session', 'workout');
          const kind = str(s.kind ?? s.type);
          const tone = sessionTone(s.intensity, kind, title);
          return { key: `${wi}:${si}`, day, title, kind, amount: num(s.amount ?? s.load ?? s.distance ?? s.minutes), intensity: str(s.intensity), note: s.note ?? s.text, tone, rest: tone === 'neutral' && /\b(rest|off)\b/i.test(`${kind} ${title}`) };
        })
        .filter((s) => s.title);
      return { label: str(w.label ?? w.name ?? w.phase), note: w.note, sessions };
    });
  const start = parseDay(data.start ?? data.from);
  const startN = start ? dayNum(start) : null;
  const today = todayNum();
  const current = startN !== null ? weekOfPlan(startN, today, weeks.length) : -1;
  const work = (w: PlanWeek) => w.sessions.filter((s) => !s.rest);
  const load = weeks.map((w) => work(w).reduce((m, s) => m + (s.amount ?? 0), 0));
  const doneLoad = weeks.map((w) => work(w).reduce((m, s) => m + (ticks[s.key] ? (s.amount ?? 0) : 0), 0));
  const maxLoad = Math.max(0, ...load);
  const all = weeks.flatMap(work);
  const nDone = all.filter((s) => ticks[s.key]).length;
  const amountText = (n: number | null) => (n === null ? '' : `${fmtNum(n)}${unit ? ` ${unit}` : ''}`);
  const toggle = (s: Session) => done && !s.rest && setTicks((t) => ({ ...t, [s.key]: !t[s.key] }));
  const grid = width >= 600;
  const tones = new Set(all.map((s) => s.tone));
  const range = (wi: number) => (startN === null ? '' : `${fmtDate(noon(startN + wi * 7), 'short')} – ${fmtDate(noon(startN + wi * 7 + 6), 'short')}`);
  const change = (wi: number) => (wi > 0 ? loadChange(load[wi - 1], load[wi]) : null);
  const changeChip = (wi: number) => {
    const c = change(wi);
    if (c === null || Math.abs(c) < 0.01) return null;
    return <span className={cx('text-[11.5px] font-medium tabular-nums', c > 0.1 ? 'text-warn' : 'text-fg-3')}>{`${c > 0 ? '+' : '−'}${Math.round(Math.abs(c) * 100)}%`}</span>;
  };
  return (
    <Card>
      <div ref={ref}>
        <Head title={data.title} aside={all.length > 1 ? <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{tr('{0} of {1} sessions').replace('{0}', String(nDone)).replace('{1}', String(all.length))}</span> : undefined} className="mb-2" />
        {all.length > 1 && <Meter value={nDone} max={all.length} thin tone={nDone === all.length ? 'good' : undefined} className="mb-4" />}
        {weeks.length > 1 && maxLoad > 0 && (
          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <h4 className="aui-h4">{unit ? tr('Weekly load ({0})').replace('{0}', unit) : tr('Weekly load')}</h4>
              <span className="text-[11.5px] text-fg-3 tabular-nums">{tr('Peak {0}').replace('{0}', amountText(maxLoad))}</span>
            </div>
            <div className="flex h-[72px] items-end gap-1" role="img" aria-label={weeks.map((_, i) => `${tr('Week {0}').replace('{0}', String(i + 1))}: ${amountText(load[i]) || '0'}`).join(', ')}>
              {weeks.map((_, i) => (
                <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${tr('Week {0}').replace('{0}', String(i + 1))}: ${amountText(load[i]) || '0'}`}>
                  <div className="relative w-full overflow-hidden rounded-t-md" style={{ height: `${Math.max(3, (load[i] / maxLoad) * 100 * 0.78)}%` }}>
                    <span className="absolute inset-0 opacity-30" style={{ background: i === current ? 'var(--accent)' : 'var(--viz-1)' }} />
                    <span className={cx('absolute inset-x-0 bottom-0 transition-[height]', i === current ? 'bg-accent' : '')} style={{ height: `${load[i] ? (doneLoad[i] / load[i]) * 100 : 0}%`, background: i === current ? undefined : 'var(--viz-1)' }} />
                  </div>
                  <span className={cx('text-[10.5px] leading-none tabular-nums', i === current ? 'font-bold text-accent' : 'text-fg-3')}>{i + 1}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-3">
          {weeks.map((w, wi) => {
            const isNow = wi === current;
            const notes = w.sessions.filter((s) => str(s.note));
            return (
              <section key={wi} className={cx('min-w-0 rounded-xl border p-2.5', isNow ? 'border-accent/60 bg-accent-soft/40' : 'border-line')}>
                <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h4 className="aui-h4">{tr('Week {0}').replace('{0}', String(wi + 1))}</h4>
                  {isNow && <Chip tone="accent">{tr('This week')}</Chip>}
                  {w.label && <Chip className="whitespace-normal!">{w.label}</Chip>}
                  {range(wi) && <span className="text-[12px] text-fg-3">{range(wi)}</span>}
                  <span className="ml-auto flex items-baseline gap-2 text-[12.5px] text-fg-2 tabular-nums">
                    {changeChip(wi)}
                    {load[wi] > 0 && (
                      <span className="font-semibold">
                        {doneLoad[wi] > 0 && doneLoad[wi] < load[wi] ? `${fmtNum(doneLoad[wi])} / ` : ''}
                        {amountText(load[wi])}
                      </span>
                    )}
                  </span>
                </div>
                {grid ? (
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: 7 }, (_, d) => {
                      const here = w.sessions.filter((s) => s.day === d);
                      const isToday = isNow && startN !== null && weekdayOf(today) === d;
                      return (
                        <div key={d} className="min-w-0">
                          <div className={cx('mb-1 text-center text-[11px] font-medium', isToday ? 'font-bold text-accent' : 'text-fg-3')}>{weekdayName(d)}</div>
                          <div className={cx('flex min-h-[58px] flex-col gap-1 rounded-lg', isToday && 'ring-2 ring-accent/40')}>
                            {here.length === 0 ? (
                              <div className="grid flex-1 place-items-center rounded-lg border border-dashed border-line/70 text-[11px] text-fg-3">–</div>
                            ) : (
                              here.map((s) => {
                                const on = !!ticks[s.key];
                                return (
                                  <button
                                    key={s.key}
                                    type="button"
                                    disabled={!done || s.rest}
                                    aria-pressed={s.rest ? undefined : on}
                                    title={[s.title, amountText(s.amount), s.intensity, str(s.note)].filter(Boolean).join(' · ')}
                                    onClick={() => toggle(s)}
                                    className={cx('relative flex min-w-0 flex-1 flex-col items-start rounded-lg border-l-[3px] px-1.5 py-1 text-left transition-colors disabled:cursor-default', on ? 'bg-ok/12' : s.rest ? 'bg-bg-1 text-fg-3' : 'bg-bg-1 hover:bg-bg-2')}
                                    style={{ borderLeftColor: TONE_FILL[s.tone] }}
                                  >
                                    <span className={cx('line-clamp-2 text-[11.5px] leading-tight font-medium break-words', on && 'text-fg-2')}>{s.title}</span>
                                    {s.amount !== null && <span className="mt-auto text-[11px] text-fg-3 tabular-nums">{amountText(s.amount)}</span>}
                                    {on && <Check size={12} strokeWidth={3} className="absolute top-1 right-1 text-ok" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <ul className="m-0 list-none space-y-1 p-0">
                    {[...w.sessions].sort((a, b) => a.day - b.day).map((s) => {
                      const on = !!ticks[s.key];
                      return (
                        <li key={s.key}>
                          <button type="button" disabled={!done || s.rest} aria-pressed={s.rest ? undefined : on} onClick={() => toggle(s)} className={cx('flex w-full items-start gap-2.5 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left transition-colors disabled:cursor-default', on ? 'bg-ok/12' : s.rest ? 'bg-bg-1' : 'bg-bg-1 hover:bg-bg-2')} style={{ borderLeftColor: TONE_FILL[s.tone] }}>
                            <span className="w-9 shrink-0 pt-px text-[12px] font-semibold text-fg-3">{weekdayName(s.day)}</span>
                            <span className="min-w-0 flex-1">
                              <span className={cx('block leading-snug font-medium', (on || s.rest) && 'text-fg-3')}>{s.title}</span>
                              <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-fg-3">
                                {s.amount !== null && <span className="tabular-nums">{amountText(s.amount)}</span>}
                                {s.kind && ![s.title, s.intensity].some((x) => x.toLowerCase() === s.kind.toLowerCase()) && !s.title.toLowerCase().includes(s.kind.toLowerCase()) && <span>{s.kind}</span>}
                                {s.intensity && s.intensity.toLowerCase() !== s.title.toLowerCase() && <span>{s.intensity}</span>}
                              </span>
                              {str(s.note) && <Md text={s.note} className="mt-0.5 text-[12px] text-fg-3" />}
                            </span>
                            {!s.rest && <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border', on ? 'border-ok bg-ok text-white' : 'border-line-2 text-transparent')}>{<Check size={11} strokeWidth={3} />}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {(grid && notes.length > 0) || str(w.note) ? (
                  <div className="mt-2 space-y-0.5 text-[12px] text-fg-3">
                    {str(w.note) && <Md text={w.note} className="text-fg-2" />}
                    {grid &&
                      notes.map((s) => (
                        <div key={s.key} className="flex gap-1.5">
                          <span className="shrink-0 font-semibold">{weekdayName(s.day)}</span>
                          <Md text={s.note} inline />
                        </div>
                      ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
        {(['good', 'warn', 'bad'] as const).some((t) => tones.has(t)) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-3">
            {(['good', 'warn', 'bad'] as const).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <span className="h-3 w-[3px] rounded-full" style={{ background: TONE_FILL[t] }} />
                {INTENSITY_WORD[t]()}
              </span>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

// ---- macros -------------------------------------------------------------------------------------------------------------------

/** The nutrients, in the order they are shown, with their colour and what their number is in. */
const NUTRIENTS = [
  { key: 'protein', label: () => tr('Protein'), color: 0, overOk: true },
  { key: 'carbs', label: () => tr('Carbs'), color: 3, overOk: false },
  { key: 'fat', label: () => tr('Fat'), color: 1, overOk: false },
  { key: 'fiber', label: () => tr('Fibre'), color: 2, overOk: true },
] as const;

function Macros({ data }: { data: Data }) {
  const [shut, setShut] = useState<Record<number, boolean>>({});
  const t = isObj(data.targets) ? data.targets : isObj(data.goals) ? data.goals : {};
  const target = (k: string) => {
    const v = num(t[k] ?? (k === 'calories' ? (t.kcal ?? t.energy) : k === 'fiber' ? t.fibre : undefined));
    return v !== null && v > 0 ? v : null;
  };
  const meals = arr(data.meals ?? data.log)
    .map((m) => (isObj(m) ? m : { name: str(m), items: [] }))
    .map((m) => ({
      name: textOf(m, 'name', 'meal', 'title'),
      time: str(m.time),
      items: arr(m.items ?? m.foods).map((x) => {
        const o = isObj(x) ? x : { name: str(x) };
        return { name: textOf(o, 'name', 'food', 'item', 'title'), amount: str(o.amount ?? o.serving ?? o.portion), n: itemNutri({ calories: num(o.calories ?? o.kcal), protein: num(o.protein), carbs: num(o.carbs ?? o.carbohydrates), fat: num(o.fat), fiber: num(o.fiber ?? o.fibre) }) };
      }),
    }));
  const sums = meals.map((m) => sumNutri(m.items.map((x) => x.n)));
  const total = sumNutri(sums);
  const goal = target('calories');
  const left = goal !== null ? goal - total.calories : null;
  const over = left !== null && left < 0;
  const split = energySplit(total);
  const date = parseDay(data.date);
  const shown = NUTRIENTS.filter((n) => target(n.key) !== null || total[n.key] > 0);
  const kcal = (n: number) => fmtNum(Math.round(n));
  const grams = (n: number) => `${fmtNum(Math.round(n * 10) / 10)} g`;
  return (
    <Card>
      <Head title={data.title} sub={date ? fmtDate(noon(dayNum(date)), 'long') : undefined} />
      <div className="grid items-center gap-x-8 gap-y-4 @lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2">
          <Ring value={total.calories} max={goal ?? Math.max(total.calories, 1)} size={132} stroke={11} tone={over ? 'bad' : left !== null && left < goal! * 0.1 ? 'good' : 'accent'}>
            <span className="flex flex-col items-center">
              <span className="text-[26px] leading-none font-semibold tabular-nums">{kcal(total.calories)}</span>
              <span className="mt-1 text-[11.5px] text-fg-3">{goal !== null ? tr('of {0} kcal').replace('{0}', kcal(goal)) : tr('kcal')}</span>
            </span>
          </Ring>
          {left !== null && <div className={cx('text-[13px] font-semibold tabular-nums', over ? 'text-err' : 'text-fg-2')}>{over ? tr('{0} kcal over').replace('{0}', kcal(-left)) : tr('{0} kcal left').replace('{0}', kcal(left))}</div>}
        </div>
        <div className="min-w-0 space-y-2.5">
          {shown.map((n) => {
            const goalN = target(n.key);
            const have = total[n.key];
            const rest = goalN !== null ? goalN - have : null;
            const tooMuch = rest !== null && rest < 0 && !n.overOk && -rest > goalN! * 0.05;
            return (
              <div key={n.key}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(n.color) }} />
                    {n.label()}
                  </span>
                  <span className="tabular-nums">
                    <span className="font-semibold">{grams(have)}</span>
                    {goalN !== null && <span className="text-fg-3">{` / ${grams(goalN)}`}</span>}
                    {rest !== null && <span className={cx('ml-2 text-[12px]', tooMuch ? 'text-err' : 'text-fg-3')}>{rest >= 0 ? tr('{0} left').replace('{0}', grams(rest)) : `+${grams(-rest)}`}</span>}
                  </span>
                </div>
                <Meter value={have} max={goalN ?? Math.max(have, 1)} color={tooMuch ? TONE_FILL.bad : seriesColor(n.color)} />
              </div>
            );
          })}
          {split && (
            <div className="pt-1">
              <div className="mb-1 text-[11.5px] text-fg-3">{tr('Where the calories come from')}</div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-bg-3" role="img" aria-label={`${tr('Protein')} ${Math.round(split.protein * 100)}%, ${tr('Carbs')} ${Math.round(split.carbs * 100)}%, ${tr('Fat')} ${Math.round(split.fat * 100)}%`}>
                <span style={{ width: `${split.protein * 100}%`, background: seriesColor(0) }} />
                <span style={{ width: `${split.carbs * 100}%`, background: seriesColor(3) }} />
                <span style={{ width: `${split.fat * 100}%`, background: seriesColor(1) }} />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-fg-3 tabular-nums">
                <span>{`${tr('Protein')} ${Math.round(split.protein * 100)}%`}</span>
                <span>{`${tr('Carbs')} ${Math.round(split.carbs * 100)}%`}</span>
                <span>{`${tr('Fat')} ${Math.round(split.fat * 100)}%`}</span>
              </div>
            </div>
          )}
        </div>
      </div>
      {meals.length > 0 && (
        <div className="mt-4 space-y-2">
          {meals.map((m, mi) => {
            const s = sums[mi];
            const closed = !!shut[mi];
            return (
              <section key={mi} className="overflow-hidden rounded-xl border border-line">
                <button type="button" aria-expanded={!closed} onClick={() => setShut((x) => ({ ...x, [mi]: !closed }))} className="flex w-full items-center gap-2.5 bg-bg-1 px-3 py-2 text-left transition-colors hover:bg-bg-2">
                  <ChevronDown size={15} className={cx('shrink-0 text-fg-3 transition-transform', closed && '-rotate-90')} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{m.name}</span>
                      {m.time && <span className="text-[12px] text-fg-3 tabular-nums">{fmtTime(m.time)}</span>}
                    </span>
                    <span className="block text-[11.5px] text-fg-3 tabular-nums">{`${tr('P')} ${fmtNum(Math.round(s.protein))} · ${tr('C')} ${fmtNum(Math.round(s.carbs))} · ${tr('F')} ${fmtNum(Math.round(s.fat))}`}</span>
                  </span>
                  <span className="shrink-0 text-[14px] font-semibold tabular-nums">{`${kcal(s.calories)} ${tr('kcal')}`}</span>
                </button>
                {!closed && m.items.length > 0 && (
                  <ul className="m-0 list-none divide-y divide-line/70 p-0">
                    {m.items.map((x, xi) => (
                      <li key={xi} className="flex items-baseline gap-3 px-3 py-1.5 text-[13px]">
                        <span className="min-w-0 flex-1">
                          <span>{x.name}</span>
                          {x.amount && <span className="ml-1.5 text-fg-3">{x.amount}</span>}
                        </span>
                        <span className="hidden shrink-0 text-[11.5px] text-fg-3 tabular-nums @md:inline">{`${tr('P')} ${fmtNum(Math.round(x.n.protein))} · ${tr('C')} ${fmtNum(Math.round(x.n.carbs))} · ${tr('F')} ${fmtNum(Math.round(x.n.fat))}`}</span>
                        <span className="w-16 shrink-0 text-right tabular-nums">{kcal(x.n.calories)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Card>
  );
}

// ---- a breathing pacer --------------------------------------------------------------------------------------------------------

type PresetId = 'box' | '478' | 'coherent' | 'custom';

const PRESETS: Record<Exclude<PresetId, 'custom'>, { label: () => string; phases: { seconds: number; kind: BreathKind }[] }> = {
  box: { label: () => tr('Box'), phases: [{ seconds: 4, kind: 'in' }, { seconds: 4, kind: 'hold' }, { seconds: 4, kind: 'out' }, { seconds: 4, kind: 'hold' }] },
  '478': { label: () => '4-7-8', phases: [{ seconds: 4, kind: 'in' }, { seconds: 7, kind: 'hold' }, { seconds: 8, kind: 'out' }] },
  coherent: { label: () => tr('Coherent'), phases: [{ seconds: 5.5, kind: 'in' }, { seconds: 5.5, kind: 'out' }] },
};

const kindLabel = (k: BreathKind) => (k === 'in' ? tr('Breathe in') : k === 'out' ? tr('Breathe out') : tr('Hold'));
const KIND_TONE: Record<BreathKind, SessionTone> = { in: 'accent', hold: 'info', out: 'good' };

/** Whether the system asks for less motion (and so the circle stays still). */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!m) return;
    const f = () => setReduced(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return reduced;
}

function Breathing({ data, done }: { data: Data; done: boolean }) {
  const reduced = useReducedMotion();
  const custom = arr(data.phases)
    .map((p) => (isObj(p) ? p : { seconds: num(p) }))
    .map((p) => {
      const label = str(p.label ?? p.name ?? p.phase);
      const kind = breathKind(p.kind ?? p.type, label);
      return { label: label || kindLabel(kind), seconds: num(p.seconds ?? p.secs ?? p.duration ?? p.count) ?? 0, kind };
    })
    .filter((p) => p.seconds > 0 && p.seconds <= 120);
  const pat = str(data.pattern ?? data.preset).toLowerCase();
  const initial: PresetId = custom.length ? 'custom' : /4\D?7\D?8/.test(pat) ? '478' : /coher|resonan|5\.?5/.test(pat) ? 'coherent' : 'box';
  const [choice, setChoice] = useState<PresetId | null>(null);
  const id: PresetId = choice && (choice !== 'custom' || custom.length) ? choice : initial;
  const [rounds, setRounds] = useState<number | null>(null);
  const n = Math.min(60, Math.max(1, Math.round(rounds ?? num(data.rounds) ?? 6)));
  const phases: Phase[] = withLevels(id === 'custom' ? custom : PRESETS[id].phases.map((p) => ({ ...p, label: kindLabel(p.kind) })));
  const cycle = phases.reduce((m, p) => m + p.seconds, 0);
  const totalMs = cycle * n * 1000;
  const [run, setRun] = useState<{ before: number; since: number | null }>({ before: 0, since: null });
  const [, redraw] = useState(0);
  const elapsed = run.before + (run.since ? Date.now() - run.since : 0);
  const st = breathAt(phases, n, elapsed);
  const running = run.since !== null;
  const fresh = !running && run.before === 0;
  // The circle follows the clock while it runs: a frame at a time, or four times a second when the system asks for stillness.
  useEffect(() => {
    if (!running) return;
    if (reduced) {
      const t = setInterval(() => redraw((x) => x + 1), 250);
      return () => clearInterval(t);
    }
    let raf = 0;
    const loop = () => {
      redraw((x) => x + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, reduced]);
  useEffect(() => {
    if (running && st.finished) setRun({ before: totalMs, since: null });
  }, [running, st.finished, totalMs]);
  const reset = () => setRun({ before: 0, since: null });
  const pick = (v: PresetId) => {
    setChoice(v);
    reset();
  };
  const cur = phases[st.phase];
  const finished = st.finished && !running && run.before >= totalMs && totalMs > 0;
  const level = fresh ? 0.35 : finished ? 0 : st.level;
  const scale = reduced ? 0.78 : 0.42 + 0.58 * level;
  const tone = cur && !fresh && !finished ? KIND_TONE[cur.kind] : 'neutral';
  const leftMs = Math.max(0, totalMs - elapsed);
  const clock = (ms: number) => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
  const options = [...(custom.length ? [{ value: 'custom' as PresetId, label: str(data.name) || tr('Custom') }] : []), ...(['box', '478', 'coherent'] as const).map((k) => ({ value: k as PresetId, label: PRESETS[k].label() }))];
  const words = fresh ? tr('Ready') : finished ? tr('Well done') : (cur?.label ?? '');
  return (
    <Card>
      <Head title={data.title} aside={<Seg size="sm" value={id} onChange={pick} options={options} />} />
      <div className="grid items-center gap-x-8 gap-y-4 @lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3">
          <div className="relative grid aspect-square w-full max-w-[230px] place-items-center" role="img" aria-label={words}>
            <span className="absolute inset-0 rounded-full border-2 border-dashed border-line-2" aria-hidden />
            <span className="absolute inset-0 rounded-full" aria-hidden style={{ transform: `scale(${scale})`, background: TONE_FILL[tone], opacity: reduced ? 0.22 : 0.16 + 0.22 * level, transition: reduced ? 'background-color 0.3s' : 'background-color 0.6s' }} />
            <span className="absolute inset-0 rounded-full border-[3px]" aria-hidden style={{ transform: `scale(${scale})`, borderColor: TONE_FILL[tone], transition: reduced ? 'border-color 0.3s' : 'border-color 0.6s' }} />
            <span className="relative flex flex-col items-center text-center">
              <span className="max-w-[150px] text-[15px] leading-tight font-semibold" aria-live="polite">
                {words}
              </span>
              {!fresh && !finished && <span className="mt-1 text-[36px] leading-none font-semibold tabular-nums">{st.left}</span>}
              {!fresh && !finished && n > 1 && <span className="mt-1.5 text-[11.5px] text-fg-3 tabular-nums">{tr('Round {0} of {1}').replace('{0}', String(st.round + 1)).replace('{1}', String(n))}</span>}
              {finished && <span className="mt-1 text-[12px] text-fg-3">{tr('{0} rounds').replace('{0}', String(n))}</span>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Btn disabled={!done || fresh} onClick={reset} icon={<RotateCcw size={14} />} title={tr('Start over')} />
            <Btn
              primary
              disabled={!done}
              className="min-w-[104px]"
              icon={running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              onClick={() => (running ? setRun({ before: elapsed, since: null }) : setRun({ before: finished ? 0 : run.before, since: Date.now() }))}
            >
              {running ? tr('Pause') : finished ? tr('Again') : fresh ? tr('Start') : tr('Resume')}
            </Btn>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {phases.map((p, i) => {
              const now = !fresh && !finished && i === st.phase;
              return (
                <li key={i} className={cx('rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors', now ? TONE[KIND_TONE[p.kind]] : 'bg-bg-1 text-fg-2')}>
                  <span className="font-semibold">{p.label}</span>
                  <span className="ml-1.5 tabular-nums opacity-80">{secsText(p.seconds)}</span>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
            <span className="inline-flex items-center gap-2">
              <span className="text-fg-3">{tr('Rounds')}</span>
              <Btn disabled={running || n <= 1} onClick={() => (setRounds(n - 1), reset())} icon={<Minus size={13} />} title={tr('Fewer rounds')} className="h-7 w-7" />
              <span className="min-w-5 text-center font-semibold tabular-nums">{n}</span>
              <Btn disabled={running || n >= 60} onClick={() => (setRounds(n + 1), reset())} icon={<Plus size={13} />} title={tr('More rounds')} className="h-7 w-7" />
            </span>
            <span className="text-fg-2 tabular-nums">{tr('{0} in all').replace('{0}', secsText(cycle * n))}</span>
            {!fresh && !finished && <span className="text-fg-3 tabular-nums">{tr('{0} left').replace('{0}', clock(leftMs))}</span>}
          </div>
          {str(data.note) && <Md text={data.note} className="text-[13px] text-fg-2" />}
          {reduced && <div className="text-[12px] text-fg-3">{tr('Motion is reduced: follow the words and the numbers.')}</div>}
        </div>
      </div>
    </Card>
  );
}

export const FOOD_EXTRA_UIS: Record<string, AnswerUiView> = {
  'training-plan': TrainingPlan,
  macros: Macros,
  breathing: Breathing,
};
