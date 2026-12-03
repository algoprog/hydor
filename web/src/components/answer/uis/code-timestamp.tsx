// The timestamp converter (code.tsx's `timestamp`): a Unix time or a date-time written in text, turned into the other
// forms, the same moment in several time zones, and "3 days ago"; several timestamps listed in order with the gaps
// between them (timestamp-math.ts).
import { useId, useMemo, type ReactNode } from 'react';
import { Clock } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fill } from './data-math';
import { dayOfYear, inZone, isoIn, isoUtc, isoWeek, offsetText, parseStamp, relativeParts, rfc2822, spanText, toMs, unixIn, type Stamp, type Unit } from './timestamp-math';
import { arr, Btn, Card, Chip, Copy, Head, isObj, Md, str, textOf, useKept, useNow, type Data } from '../kit';

const UNIT_NAME: Record<Unit, () => string> = {
  s: () => tr('Unix seconds'),
  ms: () => tr('Unix milliseconds'),
  us: () => tr('Unix microseconds'),
  ns: () => tr('Unix nanoseconds'),
  text: () => tr('a date and time'),
};

function Row({ label, children, copy, strong }: { label: ReactNode; children: ReactNode; copy?: string; strong?: boolean }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line/60 py-1.5 last:border-b-0', strong && 'bg-bg-1/70')}>
      <div className="w-36 shrink-0 text-[12.5px] leading-tight text-fg-3">{label}</div>
      <div className="min-w-0 grow basis-48 font-mono text-[13px] leading-snug break-all [overflow-wrap:anywhere]" translate="no">
        {children}
      </div>
      {copy !== undefined && <Copy text={copy} label={tr('Copy')} />}
    </div>
  );
}

const localZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const dayName = (ms: number, zone: string) => {
  try {
    return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: zone }).format(new Date(ms));
  } catch {
    return '';
  }
};

const relativeText = (ms: number, now: number) => {
  const d = ms - now;
  if (Math.abs(d) < 1500) return tr('now');
  const { value, unit } = relativeParts(d);
  try {
    return new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }).format(value, unit);
  } catch {
    return `${value} ${unit}`;
  }
};

function Converted({ stamp, zones }: { stamp: Stamp; zones: string[] }) {
  const ms = toMs(stamp.ns);
  const now = useNow(stamp && Math.abs(ms - Date.now()) < 3_600_000 ? 1000 : 15_000);
  const local = localZone();
  const utc = inZone(ms, 'UTC')!;
  const digits = stamp.digits;
  const week = isoWeek(utc.year, utc.month, utc.day);
  const zoneRows = [local, ...zones.filter((z) => z !== local && z !== 'UTC'), 'UTC']
    .filter((z, i, a) => a.indexOf(z) === i)
    .map((z) => ({ z, at: inZone(ms, z) }))
    .filter((r): r is { z: string; at: NonNullable<ReturnType<typeof inZone>> } => !!r.at);
  const localAt = inZone(ms, local);
  return (
    <div>
      {(['s', 'ms', 'us', 'ns'] as const).map((u) => (
        <Row key={u} label={UNIT_NAME[u]()} copy={unixIn(stamp.ns, u)} strong={stamp.unit === u}>
          {unixIn(stamp.ns, u)}
          {stamp.unit === u && <span className="ml-2 font-sans text-[11.5px] text-accent">← {tr('as written')}</span>}
        </Row>
      ))}
      <Row label="ISO 8601 (UTC)" copy={isoUtc(stamp.ns, digits)}>
        {isoUtc(stamp.ns, digits)}
      </Row>
      {localAt && local !== 'UTC' && (
        <Row label={`ISO 8601 (${tr('your zone')})`} copy={isoIn(localAt, stamp.ns, digits)}>
          {isoIn(localAt, stamp.ns, digits)}
        </Row>
      )}
      <Row label="RFC 2822" copy={rfc2822(utc)}>
        {rfc2822(utc)}
      </Row>
      <Row label={tr('Relative to now')}>
        <span className="font-sans" translate="no">
          {relativeText(ms, now)}
        </span>
      </Row>
      <Row label={tr('Weekday (UTC)')}>
        <span className="font-sans">{dayName(ms, 'UTC')}</span>
      </Row>
      <Row label={tr('Day of the year (UTC)')}>{dayOfYear(utc.year, utc.month, utc.day)}</Row>
      <Row label={tr('ISO week (UTC)')}>{`${week.year}-W${String(week.week).padStart(2, '0')}`}</Row>
      <div className="mt-3 mb-1 text-[12px] font-semibold tracking-wide text-fg-3 uppercase">{tr('Time zones')}</div>
      {zoneRows.map(({ z, at }) => (
        <Row key={z} label={<span translate="no">{z === local && z !== 'UTC' ? `${z} · ${tr('yours')}` : z}</span>} copy={isoIn(at, stamp.ns, digits)}>
          {`${String(at.year).padStart(4, '0')}-${String(at.month).padStart(2, '0')}-${String(at.day).padStart(2, '0')} ${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}:${String(at.second).padStart(2, '0')}${digits ? isoUtc(stamp.ns, digits).slice(19, 20 + digits) : ''}`}{' '}
          <span className="text-fg-3">{offsetText(at.offset)}</span>
          <span className="ml-2 font-sans text-[12px] text-fg-3">
            <span className="whitespace-nowrap">{dayName(ms, z)}</span>
            {at.abbr && !/^GMT[+-]/.test(at.abbr) && at.abbr !== z ? <span className="whitespace-nowrap"> · {at.abbr}</span> : null}
          </span>
        </Row>
      ))}
    </div>
  );
}

export function Timestamp({ data }: { data: Data }) {
  const id = useId();
  const listed = useMemo(
    () =>
      arr(data.values ?? data.timestamps)
        .map((v) => (isObj(v) ? v : { value: v }))
        .slice(0, 40)
        .map((v, i) => {
          const raw = isObj(v) ? (v as Data).value ?? (v as Data).timestamp ?? (v as Data).time : v;
          return { raw: str(raw), label: textOf(v, 'label', 'name', 'event', 'note'), stamp: parseStamp(raw), i };
        }),
    [data.values, data.timestamps],
  );
  const first = str(data.value ?? data.timestamp) || listed[0]?.raw || '';
  const [text, setText] = useKept<string>('input', first);
  const stamp = useMemo(() => parseStamp(text), [text]);
  const zones = useMemo(() => arr(data.zones ?? data.timezones).map(str).filter(Boolean).slice(0, 6), [data.zones, data.timezones]);
  const sorted = useMemo(() => [...listed].filter((l) => l.stamp).sort((a, b) => (a.stamp!.ns < b.stamp!.ns ? -1 : a.stamp!.ns > b.stamp!.ns ? 1 : a.i - b.i)), [listed]);
  const unreadable = listed.filter((l) => !l.stamp);
  const now = useNow(listed.length ? 30_000 : 60_000);
  const bad = text.trim() !== '' && !stamp;
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.sub} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 grow basis-56">
          <label htmlFor={id} className="mb-0.5 block text-[12px] text-fg-3">
            {tr('Unix time or date')}
          </label>
          <input id={id} type="text" spellCheck={false} autoComplete="off" value={text} aria-invalid={bad} onChange={(e) => setText(e.target.value)} placeholder="1700000000 · 2026-11-24T10:00:00Z" className={cx('h-9 w-full rounded-lg border bg-bg-1 px-3 font-mono text-[13.5px] outline-none focus:border-accent', bad ? 'border-err' : 'border-line')} />
        </div>
        <Btn icon={<Clock size={14} />} onClick={() => setText(String(Date.now()))}>
          {tr('Now')}
        </Btn>
      </div>
      <div className="mt-2 min-h-6 text-[12.5px]" aria-live="polite">
        {stamp ? (
          <Chip tone="info">{stamp.unit === 'text' ? tr('Read as a date and time (UTC if no zone is given)') : fill(tr('Read as {0}'), UNIT_NAME[stamp.unit]().toLowerCase())}</Chip>
        ) : bad ? (
          <span className="text-err">{tr('Not a Unix time or a date I can read. Try 1700000000, 1700000000000 or 2026-11-24T10:00:00Z.')}</span>
        ) : null}
      </div>
      {stamp && (
        <div className="mt-1">
          <Converted stamp={stamp} zones={zones} />
        </div>
      )}
      {sorted.length > 1 && (
        <div className="mt-4">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[12px] font-semibold tracking-wide text-fg-3 uppercase">
            <span>{tr('In order')}</span>
            <span className="font-normal tracking-normal normal-case">{fill(tr('spanning {0}'), spanText(toMs(sorted[sorted.length - 1].stamp!.ns - sorted[0].stamp!.ns)))}</span>
          </div>
          <ol className="m-0 list-none p-0">
            {sorted.map((l, n) => {
              const prev = n > 0 ? sorted[n - 1] : null;
              const gap = prev ? toMs(l.stamp!.ns) - toMs(prev.stamp!.ns) : 0;
              const active = parseStamp(text)?.ns === l.stamp!.ns;
              return (
                <li key={l.i}>
                  {prev && (
                    <div className="ml-3 flex items-center gap-2 border-l-2 border-dashed border-line py-1 pl-3 text-[12px] text-fg-3 tabular-nums">
                      +{gap === 0 ? '0 ms' : spanText(gap)}
                    </div>
                  )}
                  <button type="button" onClick={() => setText(l.raw)} aria-pressed={active} className={cx('flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-bg-1', active && 'bg-bg-1')}>
                    <span className="min-w-0 grow basis-40 text-[13px] font-medium break-words" translate="no">
                      {l.label || l.raw}
                    </span>
                    <span className="font-mono text-[12.5px] text-fg-2" translate="no">
                      {isoUtc(l.stamp!.ns, l.stamp!.digits)}
                    </span>
                    <span className="text-[12px] text-fg-3">{relativeText(toMs(l.stamp!.ns), now)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {unreadable.length > 0 && (
            <div className="mt-1 text-[12px] text-warn" translate="no">
              {tr('Not read')}: {unreadable.map((u) => u.raw).join(', ')}
            </div>
          )}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
