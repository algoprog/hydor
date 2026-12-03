// The answer UI "content-calendar": posts planned across days and platforms, each with its time (in its zone and the reader's),
// text with its length against the platform's limit, media to attach and a link; a list by day or a week grid, a filter by
// platform and a tick for posted (shared/answer-ui/plans.ts has what it takes).
import { useMemo, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Lightbulb, Paperclip, PenLine } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Card, Chip, Copy, fmtDate, Head, isObj, LinkOut, Md, Meter, Seg, seriesColor, str, textOf, TONE, useKept, useNow, type AnswerUiView, type Data, type Tone } from '../kit';
import { countLength, inZone, nextDue, platformOf, weekStarts, whenOf, type Platform, type When } from './content-math';
import { keyOfNum, todayNum, validZone } from './plans-logic';

type Status = 'idea' | 'draft' | 'scheduled' | 'posted';
const STATUS_TONE: Record<Status, Tone> = { idea: 'neutral', draft: 'info', scheduled: 'warn', posted: 'good' };
const STATUS_LABEL: Record<Status, () => string> = { idea: () => tr('Idea'), draft: () => tr('Draft'), scheduled: () => tr('Scheduled'), posted: () => tr('Posted') };

function statusOf(v: unknown, hasText: boolean): Status {
  const t = str(v).toLowerCase();
  if (/(post|publish|live|sent|done|out)/.test(t)) return 'posted';
  if (/(sched|queue|plann|ready|approved)/.test(t)) return 'scheduled';
  if (/draft|writ|review/.test(t)) return 'draft';
  if (/idea|todo|backlog|concept/.test(t)) return 'idea';
  return hasText ? 'draft' : 'idea';
}

interface Post {
  /** Its place in the agent's list: what a tick is kept by. */
  i: number;
  platform: Platform;
  status: Status;
  title: string;
  text: string;
  media: { name: string; url: unknown }[];
  link: unknown;
  note: string;
  when: When;
  zone: string;
}

const readerZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

function read(data: Data, reader: string): Post[] {
  const own = validZone(str(data.timezone ?? data.time_zone ?? data.tz).trim()) ? str(data.timezone ?? data.time_zone ?? data.tz).trim() : reader;
  const posts = arr(data.posts ?? data.items ?? data.schedule)
    .filter(isObj)
    .map((o, i): Post => {
      const text = str(o.text ?? o.copy ?? o.body ?? o.caption);
      const zone = validZone(str(o.timezone ?? o.tz).trim()) ? str(o.timezone ?? o.tz).trim() : own;
      return {
        i,
        platform: platformOf(o.platform ?? o.channel ?? o.network),
        status: statusOf(o.status, !!text),
        title: str(o.title ?? o.topic),
        text,
        media: arr(o.media ?? o.attachments ?? o.files ?? o.images).map((m) => (isObj(m) ? { name: textOf(m, 'name', 'file', 'title', 'url'), url: m.url } : { name: str(m), url: /^https?:\/\//.test(str(m)) ? m : undefined })).filter((m) => m.name),
        link: o.link ?? o.url,
        note: str(o.note ?? o.notes),
        when: whenOf(o.date ?? o.day, o.time, zone, reader),
        zone,
      };
    });
  return posts.sort((a, b) => (a.when.ms ?? Infinity) - (b.when.ms ?? Infinity) || a.i - b.i);
}

const rtf = (ms: number): string => {
  const s = Math.round(ms / 60000);
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] = Math.abs(s) < 60 ? [s, 'minute'] : Math.abs(s) < 1440 ? [Math.round(s / 60), 'hour'] : [Math.round(s / 1440), 'day'];
  try {
    return new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }).format(n, unit);
  } catch {
    return `${n} ${unit}`;
  }
};
const clockText = (minute: number) => fmtDate(new Date(2000, 0, 1, Math.floor(minute / 60), minute % 60), 'time');
const dayLabel = (day: number) => fmtDate(keyOfNum(day), 'dayMonth');
const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

function Badge({ p, hue, small }: { p: Platform; hue: string; small?: boolean }) {
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-md font-bold', small ? 'h-[18px] w-[18px] text-[10px]' : 'h-7 w-7 text-[10.5px]')} style={{ background: mix(hue, 22), border: `1px solid ${mix(hue, 55, 'var(--line)')}` }} title={p.label} translate="no">
      {p.abbr}
    </span>
  );
}

const STATUS_ICON: Record<Status, typeof Check> = { idea: Lightbulb, draft: PenLine, scheduled: CalendarClock, posted: Check };

function PostCard({ p, hue, posted, onPosted, next, overdue, reader, done }: { p: Post; hue: string; posted: boolean; onPosted: (v: boolean) => void; next: boolean; overdue: boolean; reader: string; done: boolean }) {
  const [open, setOpen] = useState(false);
  const status: Status = posted ? 'posted' : p.status === 'posted' ? 'scheduled' : p.status;
  const n = p.text ? countLength(p.text, p.platform.id) : 0;
  const limit = p.platform.limit;
  const over = limit !== null && n > limit;
  const long = p.text.length > 320;
  const there = p.when.ms !== null && p.when.minute !== null && p.zone !== reader ? inZone(p.when.ms, reader) : null;
  const Icon = STATUS_ICON[status];
  return (
    <li className={cx('rounded-xl border p-3', next ? 'border-accent ring-1 ring-accent' : 'border-line')}>
      <div className="flex items-start gap-2.5">
        <Badge p={p.platform} hue={hue} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13.5px] font-semibold" translate="no">
              {p.platform.label}
            </span>
            {p.when.minute !== null && (
              <span className="text-[12.5px] text-fg-2 tabular-nums">
                {clockText(p.when.minute)}
                {p.zone !== reader && <span className="text-fg-3" translate="no">{` ${p.zone.replace(/^.*\//, '').replace(/_/g, ' ')}`}</span>}
              </span>
            )}
            {there && p.when.day !== null && (
              <span className="text-[12px] text-fg-3 tabular-nums">
                {`(${there.day !== p.when.day ? `${fmtDate(keyOfNum(there.day), 'short')}, ` : ''}${clockText(there.minute)} ${tr('your time')})`}
              </span>
            )}
            <Chip tone={STATUS_TONE[status]}>
              <Icon size={11} />
              {STATUS_LABEL[status]()}
            </Chip>
            {next && !posted && <Chip tone="accent">{`${tr('Next')} · ${rtf((p.when.end ?? 0) - Date.now())}`}</Chip>}
            {overdue && !posted && <Chip tone="bad">{tr('Overdue')}</Chip>}
          </div>
          {p.title && <div className="mt-1 text-[13px] font-medium break-words">{p.title}</div>}
        </div>
        <label className="inline-flex min-h-6 shrink-0 cursor-pointer items-center gap-1.5 text-[12px] text-fg-2">
          <input type="checkbox" checked={posted} disabled={!done} onChange={(e) => onPosted(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          {tr('Posted')}
        </label>
      </div>
      {p.text && (
        <div className="mt-2 rounded-lg bg-bg-1 p-2.5">
          <div className={cx('text-[13px] break-words whitespace-pre-wrap', long && !open && 'line-clamp-6')} translate="no">
            {p.text}
          </div>
          {long && (
            <button type="button" onClick={() => setOpen(!open)} className="mt-1 inline-flex min-h-6 items-center gap-1 text-[12px] font-medium text-fg-3 hover:text-fg">
              <ChevronDown size={13} className={open ? 'rotate-180' : ''} />
              {open ? tr('Show less') : tr('Show all')}
            </button>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Copy text={p.text} />
            <span className={cx('text-[12px] tabular-nums', over ? 'font-semibold text-err' : 'text-fg-3')}>{limit !== null ? `${n} / ${limit}` : tr('{0} characters').replace('{0}', String(n))}</span>
            {limit !== null && <Meter value={Math.min(n, limit)} max={limit} thin tone={over ? 'bad' : n > limit * 0.9 ? 'warn' : undefined} className="w-24" />}
            {over && <span className="text-[12px] font-medium text-err">{tr('{0} over').replace('{0}', String(n - (limit as number)))}</span>}
          </div>
        </div>
      )}
      {(p.media.length > 0 || str(p.link)) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {p.media.map((m, k) => (
            <span key={k} className={cx('inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-2 py-0.5 text-[12px]', TONE.neutral)} title={tr('To attach')}>
              <Paperclip size={11} className="shrink-0" />
              {m.url ? (
                <LinkOut url={m.url} icon={false}>
                  {m.name}
                </LinkOut>
              ) : (
                <span className="[overflow-wrap:anywhere]" translate="no">
                  {m.name}
                </span>
              )}
            </span>
          ))}
          {str(p.link) && <LinkOut url={p.link} className="text-[12px]" />}
        </div>
      )}
      {p.note && <Md text={p.note} className="mt-2 text-[12.5px] text-fg-3" />}
    </li>
  );
}

function ContentCalendar({ data, done }: { data: Data; done: boolean }) {
  const reader = useMemo(readerZone, []);
  const posts = useMemo(() => read(data, reader), [data, reader]);
  const [ticks, setTicks] = useKept<Record<string, boolean>>('posted', {});
  const [mode, setMode] = useKept<'' | 'list' | 'week'>('view', '');
  const [only, setOnly] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const now = useNow(60000);
  const kept = isObj(ticks) ? (ticks as Record<string, boolean>) : {};
  const isPosted = (p: Post) => kept[p.i] ?? p.status === 'posted';
  const platforms = [...new Map(posts.map((p) => [p.platform.id, p.platform])).values()];
  const hue = (p: Platform) => seriesColor(platforms.findIndex((x) => x.id === p.id));
  const shown = posts.filter((p) => only === null || p.platform.id === only);
  const nextAt = nextDue(shown.map((p) => ({ end: p.when.end, posted: isPosted(p) })), now);
  const next = nextAt >= 0 ? shown[nextAt].i : -1;
  const postedN = posts.filter(isPosted).length;
  // The week grid only when its seven columns leave a post's title room for a few words a line (about 90px each).
  const wide = width >= 640;
  const view = mode || (wide ? 'week' : 'list');
  const dated = shown.filter((p) => p.when.day !== null);
  const days = [...new Set(dated.map((p) => p.when.day as number))].sort((a, b) => a - b);
  const today = todayNum(now);
  const card = (p: Post) => <PostCard key={p.i} p={p} hue={hue(p.platform)} posted={isPosted(p)} onPosted={(v) => setTicks({ ...kept, [p.i]: v })} next={p.i === next} overdue={!isPosted(p) && p.when.end !== null && p.when.end < now} reader={reader} done={done} />;
  const label = (d: number) => (d === today ? tr('Today') : d === today + 1 ? tr('Tomorrow') : d === today - 1 ? tr('Yesterday') : '');
  const undated = shown.filter((p) => p.when.day === null);
  const weeks = weekStarts(days);
  const sel = at !== null ? shown.find((p) => p.i === at) : undefined;
  const weekdays = Array.from({ length: 7 }, (_, k) => fmtDate(keyOfNum(weekStarts([today])[0] + k), 'weekday'));
  return (
    <Card>
      <Head
        title={data.title}
        sub={data.subtitle ?? (posts.length ? tr('{0} of {1} posted').replace('{0}', String(postedN)).replace('{1}', String(posts.length)) : undefined)}
        aside={
          wide && days.length > 1 ? (
            <Seg
              size="sm"
              value={view}
              onChange={setMode}
              options={[
                { value: 'week', label: tr('Week') },
                { value: 'list', label: tr('List') },
              ]}
            />
          ) : undefined
        }
      />
      <div ref={ref}>
        {platforms.length > 1 && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={tr('Platform')}>
            <button type="button" aria-pressed={only === null} onClick={() => setOnly(null)} className={cx('min-h-6 rounded-full border px-2.5 text-[12px] font-medium transition-colors', only === null ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
              {`${tr('All')} ${posts.length}`}
            </button>
            {platforms.map((p) => (
              <button key={p.id} type="button" aria-pressed={only === p.id} onClick={() => setOnly(only === p.id ? null : p.id)} className={cx('inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 text-[12px] font-medium transition-colors', only === p.id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
                <Badge p={p} hue={hue(p)} small />
                <span translate="no">{p.label}</span>
                <span className="text-fg-3 tabular-nums">{posts.filter((x) => x.platform.id === p.id).length}</span>
              </button>
            ))}
          </div>
        )}
        {view === 'week' && wide ? (
          <div className="space-y-3">
            {weeks.map((w) => (
              <div key={w} className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
                {weekdays.map((wd, k) => {
                  const d = w + k;
                  const list = dated.filter((p) => p.when.day === d);
                  return (
                    <div key={k} className={cx('flex min-h-24 min-w-0 flex-col gap-1 p-1', d === today ? 'bg-accent-soft' : 'bg-panel')}>
                      <div className="flex items-baseline justify-between gap-1 text-[11px] text-fg-3">
                        <span>{wd}</span>
                        <span className={cx('tabular-nums', d === today && 'font-bold text-accent')}>{fmtDate(keyOfNum(d), 'day')}</span>
                      </div>
                      {list.map((p) => {
                        const Icon = STATUS_ICON[isPosted(p) ? 'posted' : p.status === 'posted' ? 'scheduled' : p.status];
                        return (
                          <button key={p.i} type="button" aria-pressed={at === p.i} onClick={() => setAt(at === p.i ? null : p.i)} className={cx('flex min-w-0 flex-col gap-0.5 rounded-md border px-1 py-1 text-left transition-colors', at === p.i ? 'border-accent bg-accent-soft' : 'border-line bg-bg-1 hover:bg-bg-2', p.i === next && 'ring-1 ring-accent')}>
                            <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                              <Badge p={p.platform} hue={hue(p.platform)} small />
                              <span className="text-[11px] whitespace-nowrap tabular-nums">{p.when.minute !== null ? clockText(p.when.minute) : ''}</span>
                            </span>
                            {/* The status starts the title's first line, so the title has the whole width of the column. */}
                            <span className="line-clamp-3 min-w-0 text-[11px] leading-tight break-words text-fg-2">
                              <Icon size={11} className={cx('mr-1 inline-block align-[-1px]', isPosted(p) ? 'text-ok' : 'text-fg-3')} aria-label={STATUS_LABEL[isPosted(p) ? 'posted' : p.status]()} />
                              <span translate="no">{p.title || p.text}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
            {sel && <ul className="m-0 list-none p-0">{card(sel)}</ul>}
            {!sel && days.length > 0 && <div className="text-[12px] text-fg-3">{tr('Tap a post to see its text.')}</div>}
          </div>
        ) : (
          <div className="space-y-4">
            {days.map((d) => (
              <section key={d}>
                <h4 className="aui-h4 mb-2 flex flex-wrap items-baseline gap-x-2">
                  <span>{dayLabel(d)}</span>
                  {label(d) && <span className="text-[11.5px] font-semibold text-accent">{label(d)}</span>}
                </h4>
                <ul className="m-0 list-none space-y-2 p-0">{dated.filter((p) => p.when.day === d).map(card)}</ul>
              </section>
            ))}
            {undated.length > 0 && (
              <section>
                <h4 className="aui-h4 mb-2">{tr('No date yet')}</h4>
                <ul className="m-0 list-none space-y-2 p-0">{undated.map(card)}</ul>
              </section>
            )}
          </div>
        )}
        {view === 'week' && wide && undated.length > 0 && (
          <section className="mt-4">
            <h4 className="aui-h4 mb-2">{tr('No date yet')}</h4>
            <ul className="m-0 list-none space-y-2 p-0">{undated.map(card)}</ul>
          </section>
        )}
      </div>
    </Card>
  );
}

export const PLANS_CONTENT_UIS: Record<string, AnswerUiView> = {
  'content-calendar': ContentCalendar,
};
