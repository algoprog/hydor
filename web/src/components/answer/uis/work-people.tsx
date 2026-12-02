// Answer UIs about the people work is for and the messages it brings: a user persona and an inbox to triage
// (shared/answer-ui/work.ts has what each takes).
import { useState } from 'react';
import { Activity, Check, CircleAlert, Lightbulb, Sparkles, Target, type LucideIcon } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Ask, Avatar, Card, Chip, fmtDate, Head, isObj, Md, NameLink, num, parseDate, Section, str, textOf, useKept, words, yes, type AnswerUiView, type Data, type Tone } from '../kit';
import { capital, clamp, lines, plainLine } from './work-bits';

// ---- persona ----------------------------------------------------------------------------------------------------------------

const PERSONA_PARTS: { key: string; keys: string[]; title: () => string; Icon: LucideIcon; tone: string; dot: string }[] = [
  { key: 'goals', keys: ['goals', 'goal', 'motivations'], title: () => tr('Goals'), Icon: Target, tone: 'text-ok', dot: 'bg-ok' },
  { key: 'frustrations', keys: ['frustrations', 'pain_points', 'pains', 'challenges'], title: () => tr('Frustrations'), Icon: CircleAlert, tone: 'text-err', dot: 'bg-err' },
  { key: 'behaviours', keys: ['behaviours', 'behaviors', 'habits'], title: () => tr('Behaviours'), Icon: Activity, tone: 'text-fg-2', dot: 'bg-fg-3' },
  { key: 'needs', keys: ['needs', 'wants', 'expectations'], title: () => tr('Needs'), Icon: Lightbulb, tone: 'text-info', dot: 'bg-info' },
];

function Persona({ data }: { data: Data; done: boolean }) {
  const name = str(data.name);
  const role = str(data.role ?? data.title ?? data.occupation);
  const details = arr(data.details ?? data.facts ?? data.demographics)
    .filter(isObj)
    .map((d) => ({ label: textOf(d, 'label', 'name', 'key'), value: textOf(d, 'value', 'text') }))
    .filter((d) => d.label && d.value);
  const scales = arr(data.scales ?? data.sliders)
    .filter(isObj)
    .map((s) => {
      const max = num(s.max) || 100;
      return { label: textOf(s, 'label', 'name'), low: str(s.low ?? s.left ?? s.min_label), high: str(s.high ?? s.right ?? s.max_label), share: clamp((num(s.value) ?? 0) / max, 0, 1), has: num(s.value) !== null };
    })
    .filter((s) => s.label && s.has);
  const parts = PERSONA_PARTS.map((p) => {
    const k = p.keys.find((x) => data[x] !== undefined);
    return { ...p, items: k ? lines(data[k], textOf, 'text', 'title') : [] };
  }).filter((p) => p.items.length);
  const tags = words(data.tags);
  const side = details.length > 0 || scales.length > 0;
  return (
    <Card>
      <div className="flex items-start gap-3.5">
        {(name || str(data.image)) && <Avatar name={name || '?'} image={data.image} className="h-[68px] w-[68px] text-[22px] @lg:h-20 @lg:w-20 @lg:text-[26px]" />}
        <div className="min-w-0 flex-1">
          <div className="mb-0.5 text-[11.5px] font-semibold tracking-wide text-accent uppercase">{tr('Persona')}</div>
          <h3 className="aui-h3 !text-[19px]">{name}</h3>
          {role && <div className="text-[13.5px] text-fg-2">{role}</div>}
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((t, k) => (
                <Chip className="whitespace-normal!" key={k}>{t}</Chip>
              ))}
            </div>
          )}
        </div>
      </div>
      {str(data.quote) && (
        <blockquote className="my-4 rounded-r-xl border-l-[3px] border-accent bg-accent-soft/50 py-2 pr-3 pl-3.5 text-[15px] leading-snug text-fg italic">
          <Md text={data.quote} inline />
        </blockquote>
      )}
      <div className={cx('grid gap-x-6 gap-y-4', str(data.quote) ? '' : 'mt-4', side && '@xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]')}>
        {side && (
          <div className="min-w-0 space-y-4">
            {details.length > 0 && (
              <Section title={tr('About')}>
                <dl className="m-0">
                  {details.map((d, k) => (
                    // As in KeyValues: a long label wraps within 60% of the row and the value keeps at least 40%.
                    <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line/70 py-1.5 text-[13px] last:border-b-0">
                      <dt className="max-w-[60%] shrink-0 text-fg-3">{d.label}</dt>
                      <dd className="m-0 min-w-0 grow basis-[40%] text-right font-medium text-fg">{d.value}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}
            {scales.length > 0 && (
              <Section title={tr('Tendencies')}>
                <div className="space-y-3.5">
                  {scales.map((s, k) => (
                    <div key={k}>
                      <div className="mb-1 text-[12.5px] font-medium text-fg-2">{s.label}</div>
                      <div className="relative h-4" role="img" aria-label={`${s.label}: ${Math.round(s.share * 100)}%`}>
                        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-bg-3" />
                        <span className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-y-1/2 bg-line-2" aria-hidden />
                        <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel bg-accent shadow-sm" style={{ left: `${s.share * 100}%` }} />
                      </div>
                      {(s.low || s.high) && (
                        <div className="mt-0.5 flex justify-between gap-3 text-[11.5px] text-fg-3">
                          <span>{s.low}</span>
                          <span className="text-right">{s.high}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
        )}
        <div className="min-w-0 space-y-4">
          {str(data.bio) && <Md text={data.bio} className="text-[13.5px] text-fg-2" />}
          {parts.length > 0 && (
            <div className={cx('grid gap-2.5', parts.length > 1 && '@lg:grid-cols-2')}>
              {parts.map((p) => (
                <section key={p.key} className="min-w-0 rounded-xl bg-bg-1 p-3">
                  <h4 className={cx('aui-h4 mb-2 flex items-center gap-1.5', p.tone)}>
                    <p.Icon size={13} aria-hidden />
                    {p.title()}
                  </h4>
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {p.items.map((t, k) => (
                      <li key={k} className="flex items-start gap-2 text-[13px] leading-snug text-fg-2">
                        <span aria-hidden className={cx('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', p.dot)} />
                        <Md text={t} inline className="min-w-0" />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

// ---- inbox ---------------------------------------------------------------------------------------------------------------------

const LABEL_TONE: Record<string, Tone> = { urgent: 'bad', important: 'bad', reply: 'info', respond: 'info', action: 'info', meeting: 'accent', calendar: 'accent', fyi: 'neutral', later: 'neutral', newsletter: 'neutral', promo: 'neutral', spam: 'neutral' };
/** Messages nobody replies to: no reply button. */
const NO_REPLY = /^(newsletter|promo|promotion|spam|notification|digest|receipt)$/;

type Priority = 'high' | 'medium' | 'low' | '';
const priorityOf = (v: unknown): Priority => {
  const s = str(v).trim().toLowerCase();
  return /^(high|urgent|p0|p1|1)$/.test(s) ? 'high' : /^(medium|normal|p2|2)$/.test(s) ? 'medium' : /^(low|p3|p4|3)$/.test(s) ? 'low' : '';
};
const BAR: Record<Exclude<Priority, ''>, string> = { high: 'bg-err', medium: 'bg-warn', low: 'bg-line-2' };

interface Message {
  i: number;
  from: string;
  subject: string;
  time: string;
  snippet: string;
  label: string;
  priority: Priority;
  action: string;
  unread: boolean;
  url: string;
}

/** When a message came: the time if it was today, else the day; words ("Monday") as they are. */
function whenOf(v: unknown): string {
  const d = parseDate(v);
  if (!d) return str(v);
  const now = new Date();
  const today = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  return today && /T|\d:\d/.test(str(v)) ? fmtDate(d, 'time') : fmtDate(d, 'short');
}

function Inbox({ data, done }: { data: Data; done: boolean }) {
  const all: Message[] = arr(data.messages ?? data.emails ?? data.items)
    .map((m) => (isObj(m) ? m : { subject: str(m) }))
    .map((m, i) => ({
      i,
      from: textOf(m.from ?? m.sender, 'name', 'email'),
      subject: textOf(m, 'subject', 'title'),
      time: whenOf(m.time ?? m.date ?? m.received),
      snippet: str(m.snippet ?? m.preview ?? m.summary ?? m.body),
      label: str(m.label ?? m.category ?? m.type).trim().toLowerCase(),
      priority: priorityOf(m.priority),
      action: str(m.action ?? m.suggested_action ?? m.next_step),
      unread: yes(m.unread),
      url: str(m.url ?? m.link),
    }))
    .filter((m) => m.subject || m.from);
  const [label, setLabel] = useState('');
  const [handled, setHandled] = useKept<Record<number, boolean>>('handled', {});
  const labels = [...new Set(all.map((m) => m.label).filter(Boolean))];
  const shown = label && labels.includes(label) ? all.filter((m) => m.label === label) : all;
  const finished = (m: Message) => done && !!handled[m.i];
  const left = all.filter((m) => !finished(m)).length;
  const chip = (value: string, text: string, n: number) => (
    <button
      key={value}
      type="button"
      onClick={() => setLabel(value)}
      aria-pressed={label === value}
      className={cx('inline-flex min-h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium whitespace-nowrap transition-colors', label === value ? 'border-accent bg-accent-soft text-fg' : 'border-line text-fg-2 hover:border-line-2 hover:bg-bg-1')}
    >
      {text}
      <span className="text-[11.5px] text-fg-3 tabular-nums">{n}</span>
    </button>
  );
  return (
    <Card>
      <Head title={data.title} aside={all.length > 0 ? <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{left === all.length ? tr('{0} messages').replace('{0}', String(all.length)) : tr('{0} left of {1}').replace('{0}', String(left)).replace('{1}', String(all.length))}</span> : undefined} />
      {labels.length > 1 && (
        <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {chip('', tr('All'), all.length)}
          {labels.map((l) => chip(l, capital(l), all.filter((m) => m.label === l).length))}
        </div>
      )}
      <ul className="m-0 list-none space-y-2 p-0">
        {shown.map((m) => {
          const isDone = finished(m);
          const tone = LABEL_TONE[m.label] ?? 'neutral';
          return (
            <li key={m.i} className={cx('relative overflow-hidden rounded-xl border border-line transition-opacity', isDone && 'opacity-60')}>
              <span aria-hidden className={cx('absolute inset-y-0 left-0 w-1', m.priority ? BAR[m.priority] : 'bg-transparent')} />
              <div className="flex gap-3 py-3 pr-3 pl-4">
                <Avatar name={m.from || '?'} className="h-9 w-9 text-[12px]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    {m.unread && !isDone && <span aria-label={tr('Unread')} className="mt-[6px] h-2 w-2 shrink-0 self-start rounded-full bg-accent" />}
                    <span className={cx('min-w-0 flex-1 text-[13px] [overflow-wrap:anywhere]', m.unread ? 'font-semibold text-fg' : 'text-fg-2')}>{m.from}</span>
                    {m.time && <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{m.time}</span>}
                  </div>
                  <div className={cx('text-[13.5px] leading-snug', m.unread ? 'font-semibold text-fg' : 'font-medium text-fg', isDone && 'line-through decoration-line-2')}>
                    {m.url ? <NameLink url={m.url}>{m.subject}</NameLink> : m.subject}
                  </div>
                  {m.snippet && <Md text={m.snippet} inline className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-fg-3" />}
                  {(m.label || m.priority === 'high') && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {m.label && <Chip className="whitespace-normal!" tone={tone}>{capital(m.label)}</Chip>}
                      {m.priority === 'high' && <Chip tone="bad">{tr('High priority')}</Chip>}
                      {m.priority === 'medium' && <span className="text-[11.5px] text-fg-3">{tr('Medium priority')}</span>}
                    </div>
                  )}
                  {m.action && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-bg-1 px-2.5 py-1.5 text-[12.5px] leading-snug text-fg-2">
                      <Sparkles size={13} className="mt-[3px] shrink-0 text-accent" aria-hidden />
                      <span className="min-w-0">
                        <span className="font-medium text-fg-3">{tr('Suggested')}: </span>
                        {m.action}
                      </span>
                    </div>
                  )}
                  {(!NO_REPLY.test(m.label) || done) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {!NO_REPLY.test(m.label) && (
                        <Ask text={`${tr('Draft a reply to {0} about “{1}”.').replace('{0}', m.from || tr('this sender')).replace('{1}', plainLine(m.subject))}${m.action ? ` ${tr('Suggested next step: {0}').replace('{0}', plainLine(m.action))}.` : ''}`}>{tr('Draft a reply')}</Ask>
                      )}
                      {done && (
                        <button
                          type="button"
                          onClick={() => setHandled((h) => ({ ...h, [m.i]: !h[m.i] }))}
                          aria-pressed={isDone}
                          className={cx('inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors', isDone ? 'text-ok hover:bg-bg-2' : 'text-fg-3 hover:bg-bg-2 hover:text-fg')}
                        >
                          <Check size={14} />
                          {isDone ? tr('Done') : tr('Mark done')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export const WORK_PEOPLE_UIS: Record<string, AnswerUiView> = {
  persona: Persona,
  inbox: Inbox,
};
