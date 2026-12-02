// The answer UIs proposal, run-sheet and habits (shared/answer-ui/plans.ts has what each takes); registered with the others in plans.tsx.
import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Clock, Flame, Flag, Info, Lock, MessageSquarePlus, RotateCcw, Send, Wallet } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, Copy, fmtDate, fmtMinutes, fmtMoney, Head, isObj, Md, num, Ring, SentNote, str, textOf, TONE, TONE_FILL, toneOf, useAsk, useKept, useNow, yes, type AnswerUiView, type Composed, type Data, type Tone } from '../kit';
import { addMonths, dayNum, dayOfNum, habitTarget, keyOfNum, minutesOf, overlaps, parseDay, perWeekOf, rateOf, runLayout, streakOf, todayNum, weekStart, noon, daysInMonth, type HabitTarget } from './plans-logic';

const pad2 = (n: number) => String(n).padStart(2, '0');
/** A moment's time of day as the app's language writes it. */
const clockText = (ms: number) => fmtDate(new Date(ms), 'time');

// ---- a proposal ---------------------------------------------------------------------------------------------------------

/** How risky a step is by the words agents use: 1 low, 2 medium, 3 high, 0 not said. */
function riskOf(v: unknown): 0 | 1 | 2 | 3 {
  const s = str(v).trim().toLowerCase();
  if (!s) return 0;
  if (/^(low|minor|small|safe|none|negligible|1)/.test(s)) return 1;
  if (/^(med|moderate|some|mid|2)/.test(s)) return 2;
  if (/^(high|major|big|large|risky|severe|serious|3)/.test(s)) return 3;
  return 0;
}
const RISK_TONE: Record<number, Tone> = { 1: 'good', 2: 'warn', 3: 'bad' };
const riskName = (r: number) => (r === 1 ? tr('Low risk') : r === 2 ? tr('Medium risk') : tr('High risk'));

function Proposal({ data, done }: { data: Data; done: boolean }) {
  const currency = str(data.currency);
  const steps = arr(data.steps ?? data.items ?? data.actions)
    .map((x) => (isObj(x) ? x : { title: str(x) }))
    .map((x) => {
      const rawTime = x.time ?? x.effort ?? x.duration ?? x.minutes;
      const mins = minutesOf(rawTime);
      const cost = num(x.cost ?? x.price);
      return {
        title: textOf(x, 'title', 'name', 'step', 'action'),
        text: x.text ?? x.description,
        mins,
        timeText: mins !== null ? fmtMinutes(mins) : str(rawTime),
        cost,
        costText: cost !== null ? fmtMoney(cost, currency) : str(x.cost ?? x.price),
        risk: riskOf(x.risk),
        note: x.note,
        required: yes(x.required),
        on: x.on === undefined && x.default === undefined ? true : yes(x.on ?? x.default),
      };
    })
    .filter((x) => x.title);
  const [flips, setFlips] = useKept<Record<number, boolean>>('on', {});
  const [comment, setComment] = useKept<string>('comment', '');
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const ask = useAsk();
  const isOn = (i: number) => steps[i].required || (flips[i] ?? steps[i].on);
  const chosen = steps.map((_, i) => i).filter(isOn);
  const left = steps.map((_, i) => i).filter((i) => !isOn(i));
  const sum = (f: (i: number) => number | null) => chosen.reduce((m, i) => m + (f(i) ?? 0), 0);
  const anyTime = steps.some((x) => x.mins !== null);
  const anyCost = steps.some((x) => x.cost !== null);
  const worst = Math.max(0, ...chosen.map((i) => steps[i].risk));
  const anyRisk = steps.some((x) => x.risk > 0);
  const title = str(data.title);
  const toggle = (i: number) => {
    if (!done || steps[i].required) return;
    setSent(false);
    setFlips((f) => ({ ...f, [i]: !isOn(i) }));
  };
  const line = (i: number) => `${steps[i].title}${[steps[i].timeText, steps[i].costText].filter(Boolean).length ? ` (${[steps[i].timeText, steps[i].costText].filter(Boolean).join(', ')})` : ''}`;
  const message = (first: string) =>
    [
      first,
      chosen.length ? `${tr('Do these steps:')}\n${chosen.map((i, k) => `${k + 1}. ${line(i)}`).join('\n')}` : '',
      left.length ? `${tr('Leave these out:')}\n${left.map((i) => `- ${steps[i].title}`).join('\n')}` : '',
      comment.trim() ? `${tr('My comment:')} ${comment.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  const go = () => {
    const how = ask(message(title ? tr('Go ahead with “{0}”.').replace('{0}', title) : tr('Go ahead with the plan.')), { send: true });
    if (how) setSent(how);
  };
  const change = () => {
    const how = ask(message(title ? tr('I’d like changes to “{0}”.').replace('{0}', title) : tr('I’d like changes to the plan.')));
    if (how) setSent(how);
  };
  return (
    <Card>
      <Head title={title} sub={data.summary} />
      <ul className="m-0 list-none space-y-2 p-0">
        {steps.map((s, i) => {
          const on = isOn(i);
          return (
            <li key={i}>
              <label className={cx('flex items-start gap-3 rounded-xl border p-3 transition-colors', on ? 'border-line bg-panel' : 'border-line/60 bg-bg-1 opacity-70', done && !s.required ? 'cursor-pointer hover:border-line-2' : 'cursor-default')}>
                <input type="checkbox" checked={on} disabled={!done || s.required} onChange={() => toggle(i)} className="mt-[3px] h-4 w-4 shrink-0 accent-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={cx('leading-snug font-semibold', !on && 'text-fg-2')}>{s.title}</span>
                    {s.required && (
                      <Chip>
                        <Lock size={10} />
                        {tr('Required')}
                      </Chip>
                    )}
                  </div>
                  {str(s.text) && <Md text={s.text} className="mt-0.5 text-[13px] text-fg-2" />}
                  {(s.timeText || s.costText || s.risk > 0) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-fg-2 tabular-nums">
                      {s.timeText && (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} className="text-fg-3" />
                          {s.timeText}
                        </span>
                      )}
                      {s.costText && (
                        <span className="inline-flex items-center gap-1">
                          <Wallet size={12} className="text-fg-3" />
                          {s.costText}
                        </span>
                      )}
                      {s.risk > 0 && <Chip tone={RISK_TONE[s.risk]}>{riskName(s.risk)}</Chip>}
                    </div>
                  )}
                  {str(s.note) && (
                    <div className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-fg-3">
                      <Info size={12} className="mt-[3px] shrink-0" />
                      <Md text={s.note} inline />
                    </div>
                  )}
                </div>
              </label>
            </li>
          );
        })}
      </ul>
      {steps.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 @md:grid-cols-4">
          <div className="rounded-xl bg-bg-1 px-3 py-2">
            <div className="text-[11.5px] text-fg-3">{tr('Steps')}</div>
            <div className="text-[16px] font-semibold tabular-nums">{tr('{0} of {1}').replace('{0}', String(chosen.length)).replace('{1}', String(steps.length))}</div>
          </div>
          {anyTime && (
            <div className="rounded-xl bg-bg-1 px-3 py-2">
              <div className="text-[11.5px] text-fg-3">{tr('Time')}</div>
              <div className="text-[16px] font-semibold tabular-nums">{fmtMinutes(sum((i) => steps[i].mins))}</div>
            </div>
          )}
          {anyCost && (
            <div className="rounded-xl bg-bg-1 px-3 py-2">
              <div className="text-[11.5px] text-fg-3">{tr('Cost')}</div>
              <div className="text-[16px] font-semibold tabular-nums">{fmtMoney(sum((i) => steps[i].cost), currency)}</div>
            </div>
          )}
          {anyRisk && (
            <div className="rounded-xl bg-bg-1 px-3 py-2">
              <div className="text-[11.5px] text-fg-3">{tr('Highest risk')}</div>
              <div className="text-[16px] font-semibold" style={worst ? { color: TONE_FILL[RISK_TONE[worst]] } : undefined}>
                {worst ? riskName(worst).replace(/\s*risk$/i, '') : tr('None')}
              </div>
            </div>
          )}
        </div>
      )}
      {done && steps.length > 0 && (
        <div className="mt-3">
          <textarea value={comment} onChange={(e) => (setSent(false), setComment(e.target.value))} rows={2} placeholder={tr('Add a comment, or what to change…')} aria-label={tr('Comment')} className="w-full resize-y rounded-lg border border-line bg-bg-1 px-3 py-2 text-[13px] outline-none focus:border-accent" />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            {sent ? <SentNote how={sent} className="mr-auto" /> : null}
            <Btn icon={<MessageSquarePlus size={14} />} onClick={change}>
              {tr('Suggest changes')}
            </Btn>
            <Btn primary disabled={!chosen.length} icon={<Send size={14} />} onClick={go}>
              {tr('Go ahead')}
            </Btn>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---- a run sheet ----------------------------------------------------------------------------------------------------------

/** A time of day written 18:00, 6:30 pm or 18.00, as minutes past midnight; null when it is not one. */
function timeOfDay(v: unknown): number | null {
  const m = /(\d{1,2})[:.h](\d{2})\s*([ap])?\.?m?\.?\s*$/i.exec(str(v).trim());
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return h > 23 || Number(m[2]) > 59 ? null : h * 60 + Number(m[2]);
}

function RunSheet({ data, done }: { data: Data; done: boolean }) {
  const now = useNow(30_000);
  const [ticks, setTicks] = useKept<Record<number, boolean>>('ticks', {});
  const [edited, setEdited] = useKept<string>('target', '');
  const raw = str(data.target ?? data.at ?? data.time ?? data.deadline).trim();
  const given = timeOfDay(raw);
  const mine = timeOfDay(edited);
  const minute = mine ?? given;
  const day = parseDay(raw) ?? parseDay(data.date) ?? dayOfNum(todayNum(now));
  const dayN = dayNum(day);
  const base = minute === null ? null : noon(dayN);
  const targetMs = base && minute !== null ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), Math.floor(minute / 60), minute % 60).getTime() : null;
  const steps = arr(data.steps ?? data.items ?? data.tasks)
    .map((x) => (isObj(x) ? x : { title: str(x) }))
    .map((x) => {
      const after = minutesOf(x.after);
      return {
        title: textOf(x, 'title', 'name', 'step', 'task'),
        before: minutesOf(x.before ?? x.minutes_before ?? x.offset) ?? (after !== null ? -after : null),
        duration: minutesOf(x.duration ?? x.takes ?? x.length ?? x.for),
        note: x.note ?? x.text,
        who: str(x.who ?? x.owner),
        place: str(x.place),
        tone: str(x.tone) ? toneOf(x.tone) : null,
      };
    })
    .filter((x) => x.title);
  const spans = runLayout(steps);
  const clash = overlaps(spans);
  const order = steps.map((_, i) => i).sort((a, b) => spans[a].start - spans[b].start || a - b);
  const lo = Math.min(0, ...spans.map((s) => s.start));
  const hi = Math.max(0, ...spans.map((s) => s.end));
  const range = Math.max(1, hi - lo);
  const at = (m: number) => (targetMs ?? 0) + m * 60_000;
  const nowMin = targetMs !== null ? (now - targetMs) / 60_000 : null;
  // A now line and "late" only mean something close to the sheet's day: from six hours before its first step to six after its last.
  const live = nowMin !== null && steps.length > 0 && nowMin >= lo - 360 && nowMin <= hi + 360;
  const ticked = steps.filter((_, i) => ticks[i]).length;
  const label = str(data.label ?? data.targetLabel ?? data.target_label) || tr('Target');
  const dayText = (ms: number) => (targetMs !== null && new Date(ms).toDateString() !== new Date(targetMs).toDateString() ? fmtDate(new Date(ms), 'dayMonth') : '');
  let status = '';
  if (live && nowMin !== null && steps.length) {
    if (nowMin < lo) status = tr('The first step starts in {0}').replace('{0}', fmtMinutes(Math.round(lo - nowMin)));
    else if (nowMin <= 0) status = tr('{0} until the target').replace('{0}', fmtMinutes(Math.max(1, Math.round(-nowMin))));
    else status = tr('The target time has passed');
  }
  const text = () =>
    [
      str(data.title),
      ...order.map((i) => `${clockText(at(spans[i].start))}${spans[i].end > spans[i].start ? `–${clockText(at(spans[i].end))}` : ''}  ${steps[i].title}`),
      targetMs !== null ? `${clockText(targetMs)}  ${label}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  return (
    <Card>
      <Head title={data.title} sub={data.summary} aside={done && targetMs !== null && steps.length > 0 ? <Copy text={text} label={tr('Copy as text')} /> : undefined} />
      {targetMs !== null && steps.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-bg-1 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="text-[11.5px] text-fg-3">{tr('Start by')}</div>
            <div className="text-[22px] leading-tight font-semibold tabular-nums">
              {clockText(at(lo))}
              {dayText(at(lo)) && <span className="ml-2 text-[12px] font-normal text-fg-3">{dayText(at(lo))}</span>}
            </div>
            {status && <div className="text-[12.5px] text-fg-2">{status}</div>}
          </div>
          {/* A long label keeps the line to itself and the time goes under it, instead of squeezing it beside the time. */}
          <label className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <span className={cx('flex min-w-0 items-center gap-2', label.length > 22 ? 'basis-full' : 'grow basis-24')}>
              <Flag size={14} className="shrink-0 text-accent" />
              <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{label}</span>
            </span>
            <input
              type="time"
              value={`${pad2(Math.floor((minute ?? 0) / 60))}:${pad2((minute ?? 0) % 60)}`}
              disabled={!done}
              onChange={(e) => setEdited(e.target.value)}
              aria-label={tr('Change the time')}
              className="h-8 rounded-lg border border-line bg-panel px-2 text-[13px] font-semibold tabular-nums outline-none focus:border-accent"
            />
            {mine !== null && mine !== given && (
              <button type="button" onClick={() => setEdited('')} title={tr('Back to {0}').replace('{0}', clockText(new Date(base!.getFullYear(), base!.getMonth(), base!.getDate(), Math.floor(given! / 60), given! % 60).getTime()))} aria-label={tr('Start over')} className="grid h-7 w-7 place-items-center rounded-md text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg">
                <RotateCcw size={13} />
              </button>
            )}
          </label>
        </div>
      )}
      {steps.length > 1 && (
        <div className="mb-2 flex items-center justify-between text-[12px] text-fg-3">
          <span>{tr('{0} of {1} done').replace('{0}', String(ticked)).replace('{1}', String(steps.length))}</span>
          {ticked > 0 && done && (
            <button type="button" onClick={() => setTicks({})} className="font-medium transition-colors hover:text-fg">
              {tr('Clear ticks')}
            </button>
          )}
        </div>
      )}
      <ol className="m-0 list-none p-0">
        {targetMs !== null &&
          order.map((i) => {
            const s = steps[i];
            const sp = spans[i];
            const dur = sp.end - sp.start;
            const on = !!ticks[i];
            const running = live && nowMin !== null && !on && nowMin >= sp.start && nowMin < Math.max(sp.end, sp.start + 1);
            const late = live && nowMin !== null && !on && !running && (dur > 0 ? sp.end <= nowMin : sp.start <= nowMin);
            const tone = s.tone ?? (running ? 'accent' : null);
            const day = dayText(at(sp.start));
            return (
              <li key={i} className={cx('-mx-2 rounded-lg px-2 py-2 transition-colors', running && 'bg-accent-soft')}>
                {/* The whole step is the checkbox's label: a tap anywhere on it ticks it (the box alone is small for a finger). */}
                <label className={cx('flex items-start gap-3', done && 'cursor-pointer')}>
                  <input type="checkbox" checked={on} disabled={!done} onChange={() => setTicks((t) => ({ ...t, [i]: !on }))} aria-label={s.title} className="mt-[3px] h-4 w-4 shrink-0 accent-[var(--accent)]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={cx('leading-snug font-semibold', on && 'text-fg-3 line-through decoration-line-2')}>{s.title}</span>
                        {running && <Chip tone="accent">{tr('Now')}</Chip>}
                        {late && <Chip tone="warn">{tr('Late')}</Chip>}
                      </span>
                      <span className="text-[13px] font-semibold whitespace-nowrap tabular-nums">
                        {clockText(at(sp.start))}
                        {dur > 0 && <span className="font-normal text-fg-3">{`–${clockText(at(sp.end))}`}</span>}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-fg-3">
                      {dur > 0 && <span>{fmtMinutes(dur)}</span>}
                      {day && <span>{day}</span>}
                      {s.who && <span>{s.who}</span>}
                      {s.place && <span>{s.place}</span>}
                      {clash[i].length > 0 && <span>{tr('Runs alongside {0}').replace('{0}', clash[i].length > 2 ? `${steps[clash[i][0]].title} +${clash[i].length - 1}` : clash[i].map((j) => steps[j].title).join(', '))}</span>}
                    </div>
                    {str(s.note) && <Md text={s.note} className="mt-0.5 text-[12.5px] text-fg-2" />}
                    <div className="relative mt-1.5 h-2 rounded-full bg-bg-2" aria-hidden>
                      <span className="absolute inset-y-[-3px] w-px bg-fg-3" style={{ left: `${((0 - lo) / range) * 100}%` }} />
                      {dur > 0 ? (
                        <span className={cx('absolute inset-y-0 rounded-full', on && 'opacity-40')} style={{ left: `${((sp.start - lo) / range) * 100}%`, width: `${Math.max(1.5, (dur / range) * 100)}%`, background: tone ? TONE_FILL[tone] : 'var(--viz-1)' }} />
                      ) : (
                        <span className={cx('absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px]', on && 'opacity-40')} style={{ left: `${((sp.start - lo) / range) * 100}%`, background: tone ? TONE_FILL[tone] : 'var(--viz-1)' }} />
                      )}
                      {live && nowMin !== null && nowMin >= lo && nowMin <= hi && <span className="absolute inset-y-[-3px] w-[2px] -translate-x-1/2 rounded-full bg-accent" style={{ left: `${((nowMin - lo) / range) * 100}%` }} />}
                    </div>
                  </div>
                </label>
              </li>
            );
          })}
      </ol>
      {targetMs !== null && steps.length > 0 && (
        <div className="mt-2 flex items-center gap-3 border-t border-line/70 pt-2">
          <Flag size={14} className="shrink-0 text-accent" />
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{label}</span>
          <span className="ml-auto text-[13px] font-semibold whitespace-nowrap tabular-nums">{clockText(targetMs)}</span>
        </div>
      )}
    </Card>
  );
}

// ---- a habit tracker -------------------------------------------------------------------------------------------------------

interface HabitRow {
  name: string;
  target: HabitTarget;
  given: Set<number>;
  tone: Tone | null;
}

function Habits({ data, done }: { data: Data; done: boolean }) {
  const now = useNow(60_000);
  const today = todayNum(now);
  const [marks, setMarks] = useKept<Record<string, boolean>>('marks', {});
  const [shift, setShift] = useState(0);
  const month = /^month/i.test(str(data.period ?? data.span).trim());
  const anchor = parseDay(data.start ?? data.date ?? data.from);
  const base = anchor ? dayNum(anchor) : today;
  // The days on show: the week (Monday to Sunday) or the month the start day is in, moved by the arrows.
  let from: number;
  let to: number;
  if (month) {
    const first = addMonths(dayNum({ ...dayOfNum(base), d: 1 }), shift);
    from = first;
    to = first + daysInMonth(dayOfNum(first).y, dayOfNum(first).m) - 1;
  } else {
    from = weekStart(base) + shift * 7;
    to = from + 6;
  }
  const days = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const habits: HabitRow[] = arr(data.habits ?? data.items)
    .map((x) => (isObj(x) ? x : { name: str(x) }))
    .map((x) => ({
      name: textOf(x, 'name', 'title', 'habit', 'label'),
      target: habitTarget(x.target ?? x.goal ?? x.per_week ?? x.frequency),
      given: new Set(arr(x.done ?? x.days ?? x.ticks).flatMap((v) => (parseDay(v) ? [dayNum(parseDay(v)!)] : []))),
      tone: str(x.tone) ? toneOf(x.tone) : null,
    }))
    .filter((x) => x.name);
  /** A habit's ticked days: those the agent gave, with the user's ticks and un-ticks on top. */
  const setOf = (h: HabitRow, hi: number) => {
    const s = new Set(h.given);
    for (const [k, v] of Object.entries(marks)) {
      const [i, key] = k.split(':');
      const p = parseDay(key);
      if (Number(i) === hi && p) v ? s.add(dayNum(p)) : s.delete(dayNum(p));
    }
    return s;
  };
  const sets = habits.map(setOf);
  const flip = (hi: number, n: number) => {
    if (!done || n > today) return;
    setMarks((m) => ({ ...m, [`${hi}:${keyOfNum(n)}`]: !sets[hi].has(n) }));
  };
  const rates = habits.map((h, i) => rateOf(sets[i], h.target, from, to, today));
  const known = rates.filter((r): r is number => r !== null);
  const overall = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
  const inRange = today >= from && today <= to;
  const doneToday = inRange ? sets.filter((s) => s.has(today)).length : 0;
  const wide = days.length > 7;
  // A week's seven days fit beside the names on a 360 px phone (100 + 7 × 28 px) without scrolling; a month scrolls.
  const cell = wide ? 26 : 28;
  const nameMin = wide ? 112 : 100;
  const label = month ? fmtDate(noon(from), 'monthYear') : `${fmtDate(noon(from), 'short')} – ${fmtDate(noon(to), 'short')}`;
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          overall !== null ? (
            <Ring value={overall} max={1} size={46} stroke={5} tone={overall >= 0.8 ? 'good' : overall >= 0.5 ? 'accent' : 'warn'}>
              <span className="text-[12px] font-semibold tabular-nums">{`${Math.round(overall * 100)}%`}</span>
            </Ring>
          ) : undefined
        }
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Btn icon={<ChevronLeft size={15} />} onClick={() => setShift((s) => s - 1)} title={month ? tr('Previous month') : tr('Previous week')} />
          <span className="min-w-[8.5rem] text-center text-[13px] font-semibold tabular-nums">{label}</span>
          <Btn icon={<ChevronRight size={15} />} onClick={() => setShift((s) => s + 1)} title={month ? tr('Next month') : tr('Next week')} />
          {shift !== 0 && (
            <button type="button" onClick={() => setShift(0)} className="ml-1 rounded-md px-2 py-1 text-[12px] font-medium text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg">
              {anchor ? tr('Back') : tr('Today')}
            </button>
          )}
        </div>
        {inRange && habits.length > 0 && <Chip tone={doneToday === habits.length ? 'good' : 'accent'}>{tr('Today: {0} of {1}').replace('{0}', String(doneToday)).replace('{1}', String(habits.length))}</Chip>}
      </div>
      {habits.length > 0 && (
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="grid items-center gap-y-1" style={{ gridTemplateColumns: `minmax(${nameMin}px,1.5fr) repeat(${days.length}, minmax(${cell}px,1fr))`, minWidth: wide ? nameMin + days.length * (cell + 2) : undefined }}>
            <div className="sticky left-0 z-[1] bg-panel" />
            {days.map((n) => (
              <div key={n} className={cx('pb-1 text-center leading-tight', n === today ? 'text-accent' : 'text-fg-3')}>
                {!wide && <div className="text-[11px] font-medium">{fmtDate(noon(n), 'weekday')}</div>}
                <div className={cx('text-[12px] tabular-nums', n === today && 'font-bold')}>{fmtDate(noon(n), 'day')}</div>
                {wide && <div className="text-[10px] opacity-70">{fmtDate(noon(n), 'weekday').slice(0, 1)}</div>}
              </div>
            ))}
            {habits.map((h, hi) => {
              const streak = streakOf(sets[hi], h.target, today);
              const rate = rates[hi];
              const week = inRange ? weekStart(today) : weekStart(to);
              let wc = 0;
              for (let i = 0; i < 7; i++) if (sets[hi].has(week + i)) wc++;
              const fill = h.tone ? TONE_FILL[h.tone] : 'var(--accent)';
              return (
                <div key={hi} className="contents">
                  <div className="sticky left-0 z-[1] min-w-0 bg-panel py-1 pr-2">
                    <div className="text-[13.5px] leading-snug font-semibold [overflow-wrap:anywhere]">
                      {h.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-fg-3 tabular-nums">
                      <span>
                        {'daily' in h.target ? tr('Daily') : tr('{0}× a week').replace('{0}', String(perWeekOf(h.target)))}
                        {rate !== null && ` · ${Math.round(rate * 100)}%`}
                      </span>
                      {'perWeek' in h.target && <span className={wc >= h.target.perWeek ? 'text-ok' : undefined}>{tr('{0} of {1} this week').replace('{0}', String(wc)).replace('{1}', String(h.target.perWeek))}</span>}
                      {streak.count > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-warn">
                          <Flame size={11} />
                          {(streak.unit === 'day' ? tr('{0}-day streak') : tr('{0}-week streak')).replace('{0}', String(streak.count))}
                        </span>
                      )}
                    </div>
                  </div>
                  {days.map((n) => {
                    const on = sets[hi].has(n);
                    const future = n > today;
                    return (
                      <div key={n} className="grid place-items-center">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          aria-label={`${h.name}, ${fmtDate(noon(n), 'dayMonth')}`}
                          disabled={!done || future}
                          onClick={() => flip(hi, n)}
                          className={cx(
                            'grid place-items-center rounded-full border transition-colors disabled:cursor-default',
                            wide ? 'h-[22px] w-[22px]' : 'h-7 w-7',
                            on ? 'border-transparent text-accent-fg' : future ? 'border-dashed border-line/70 text-transparent' : 'border-line text-transparent hover:bg-bg-2',
                            n === today && !on && 'border-accent/60 ring-2 ring-accent/20',
                          )}
                          style={on ? { background: fill } : undefined}
                        >
                          <Check size={wide ? 12 : 15} strokeWidth={3} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

export const PLANS_EXTRA_UIS: Record<string, AnswerUiView> = {
  proposal: Proposal,
  'run-sheet': RunSheet,
  habits: Habits,
};
