// Send later and repeat, from the message box's send button: an arrow beside it (on a phone also a long press on Send) opens
// the choices, and what was set waits under the queue as messages of their own (a scheduled task of kind message on the
// server: it posts the words as the person's own, exactly as written, at its time).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, CalendarDays, ChevronDown, Clock, CornerDownLeft, Pencil, Repeat, Sunrise, Sunset, X } from 'lucide-react';
import type { ScheduledMessage, SessionSummary } from '@shared/types';
import { enc, post } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { LOCALE } from '../../i18n/locale';
import { Button, cx, Dialog, inputCls, MenuItem, MenuLabel, Popover, Segmented } from '../../components/ui';
import { dayValue, endOfDay, firstOf, quickTimes, repeatOf, repeatSchedule, timeValue, type Every, type QuickTime, type Repeat as RepeatSpec } from './send-later';

const OPEN_EVENT = 'hydor:send-later';
/** Opens a session's Send later menu (a long press on its Send button). */
const openSendLater = (key: string) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { key } }));

/** A long press on the Send button of a phone opens Send later; the click that follows it sends nothing. */
export function useSendLaterPress(key: string, enabled: boolean) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  return {
    handlers: enabled
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            fired.current = false;
            if (e.pointerType !== 'touch') return;
            clear();
            timer.current = window.setTimeout(() => {
              fired.current = true;
              timer.current = null;
              navigator.vibrate?.(10);
              openSendLater(key);
            }, 450);
          },
          onPointerUp: clear,
          onPointerLeave: clear,
          onPointerCancel: clear,
          // The long press of a finger would also open the browser's own menu.
          onContextMenu: (e: React.MouseEvent) => {
            if (fired.current) e.preventDefault();
          },
        }
      : {},
    /** Whether the click just now ended a long press (which opened the menu, not sent): said once. */
    long: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
  };
}

const fmt = (ts: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, o).format(ts);
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
/** "Mon 09:00", or with the day and month for a time more than a week away. */
const whenText = (ts: number) => (ts - Date.now() < 6 * 86_400_000 ? fmt(ts, { weekday: 'short', ...TIME }) : fmt(ts, { weekday: 'short', day: 'numeric', month: 'short', ...TIME }));
const dayText = (ts: number) => fmt(ts, { day: 'numeric', month: 'short', year: 'numeric' });
const weekday = (d: number) => fmt(new Date(2026, 0, 4 + d, 12).getTime(), { weekday: 'long' });
const clock = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return fmt(new Date(2026, 0, 1, h, m).getTime(), TIME);
};

const QUICK: Record<QuickTime['id'], { icon: typeof Clock }> = {
  hour: { icon: Clock },
  evening: { icon: Sunset },
  tomorrow: { icon: Sunrise },
  monday: { icon: CalendarDays },
};

interface Choice {
  text?: string;
  /** What it is now (to edit one). */
  mode: 'once' | 'repeat';
  at?: number;
  repeat?: RepeatSpec;
  until?: number;
}

const ONCE: Choice = { mode: 'once' };
const REPEAT: Choice = { mode: 'repeat' };

const FREQ: { value: Every; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week on' },
  { value: 'monthly', label: 'Every month on' },
];

/** When to send, and for one being edited its words: a time of its own, or a repeat with an end date. */
function WhenDialog({ open, title, initial, withText, confirm, onClose, onSave }: { open: boolean; title: string; initial: Choice; withText?: boolean; confirm: string; onClose: () => void; onSave: (v: { text: string; schedule: object; until?: number }) => Promise<void> }) {
  const [text, setText] = useState(initial.text ?? '');
  const [mode, setMode] = useState<'once' | 'repeat'>(initial.mode);
  const [at, setAt] = useState(() => `${dayValue(initial.at ?? Date.now() + 3_600_000)}T${timeValue(initial.at ?? Date.now() + 3_600_000)}`);
  const [rep, setRep] = useState<RepeatSpec>(initial.repeat ?? { every: 'weekdays', time: '09:00', day: 1, date: 1 });
  const [until, setUntil] = useState(initial.until ? dayValue(initial.until) : '');
  const [busy, setBusy] = useState(false);
  // Opened again: its message's values as they are now (not changed again while it is open, whatever the page hears).
  const start = useRef(initial);
  start.current = initial;
  useEffect(() => {
    if (!open) return;
    const initial = start.current;
    const when = initial.at ?? Date.now() + 3_600_000;
    setText(initial.text ?? '');
    setMode(initial.mode);
    setAt(`${dayValue(when)}T${timeValue(when)}`);
    setRep(initial.repeat ?? { every: 'weekdays', time: '09:00', day: 1, date: 1 });
    setUntil(initial.until ? dayValue(initial.until) : '');
  }, [open]);
  const once = useMemo(() => {
    const t = new Date(at).getTime();
    return Number.isFinite(t) ? t : null;
  }, [at]);
  const schedule = mode === 'repeat' ? repeatSchedule(rep) : once ? { kind: 'once' as const, at: once } : null;
  const first = mode === 'repeat' ? firstOf(rep, new Date()) : once;
  const end = mode === 'repeat' && until ? endOfDay(until) : null;
  const problem = !schedule || !first ? 'Pick a time' : mode === 'once' && first <= Date.now() ? 'That time has passed' : end && first > end ? 'The end date comes before the first send' : withText && !text.trim() ? 'A message needs some text' : '';
  const save = async () => {
    if (problem || !schedule) return;
    setBusy(true);
    try {
      await onSave({ text, schedule, until: end ?? undefined });
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const label = 'mb-1 block text-[12px] text-fg-3';
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width={460}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={busy || !!problem}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {withText && (
          <div>
            <label className={label} htmlFor="later-text">
              Message
            </label>
            <textarea id="later-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} className={cx(inputCls, 'h-auto min-h-[84px] resize-y py-2 leading-snug')} translate="no" autoFocus />
          </div>
        )}
        <Segmented
          label="When"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'once', label: 'At a time', icon: <CalendarClock size={14} /> },
            { value: 'repeat', label: 'Repeat', icon: <Repeat size={14} /> },
          ]}
        />
        {mode === 'once' ? (
          <div>
            <label className={label} htmlFor="later-at">
              Send on
            </label>
            <input id="later-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={cx(inputCls, 'w-64 max-w-full')} />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className={label} htmlFor="later-every">
                  Repeat
                </label>
                <select id="later-every" value={rep.every} onChange={(e) => setRep({ ...rep, every: e.target.value as Every })} className={cx(inputCls, 'w-auto min-w-[10rem]')}>
                  {FREQ.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              {rep.every === 'weekly' && (
                <select aria-label="Day of the week" value={rep.day} onChange={(e) => setRep({ ...rep, day: Number(e.target.value) })} className={cx(inputCls, 'w-auto')} translate="no">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {weekday(d)}
                    </option>
                  ))}
                </select>
              )}
              {rep.every === 'monthly' && (
                <select aria-label="Date of the month" value={rep.date} onChange={(e) => setRep({ ...rep, date: Number(e.target.value) })} className={cx(inputCls, 'w-auto')} translate="no">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              )}
              <div>
                <label className={label} htmlFor="later-time">
                  At
                </label>
                <input id="later-time" type="time" value={rep.time} onChange={(e) => setRep({ ...rep, time: e.target.value })} className={cx(inputCls, 'w-32')} />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="later-until">
                Ends on (optional)
              </label>
              <div className="flex items-center gap-2">
                <input id="later-until" type="date" value={until} min={dayValue(Date.now())} onChange={(e) => setUntil(e.target.value)} className={cx(inputCls, 'w-44')} />
                {until && (
                  <Button size="sm" variant="ghost" onClick={() => setUntil('')}>
                    No end
                  </Button>
                )}
              </div>
            </div>
            {rep.every === 'monthly' && rep.date > 28 && <p className="text-[12px] text-fg-3">A month without that date is skipped.</p>}
          </>
        )}
        <p className={cx('text-[12.5px]', problem ? 'text-err' : 'text-fg-3')} aria-live="polite">
          {problem ? problem : first && <span>First send: {whenText(first)}</span>}
        </p>
      </div>
    </Dialog>
  );
}

/** The arrow beside Send: Send later, with the quick times, Pick a time… and Repeat…; the words stay in the box until one is chosen. */
export function SendLater({ s, text, files, onScheduled }: { s: SessionSummary; text: string; files: boolean; onScheduled: () => void }) {
  const key = s.key;
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'pick' | 'repeat' | null>(null);
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent<{ key: string }>).detail?.key === key && setOpen(true);
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, [key]);
  const words = text.trim();
  const off = !words || files;
  const quick = useMemo(() => (open ? quickTimes(new Date()) : []), [open]);
  const put = async (body: { schedule: object; until?: number }) => {
    await post(`/api/sessions/${enc(key)}/scheduled`, { text: words, ...body });
    onScheduled();
  };
  const at = async (when: number) => {
    setOpen(false);
    try {
      await put({ schedule: { kind: 'once', at: when } });
      toast(`Will send ${whenText(when)}`, 'ok');
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Send later or on a repeat"
        aria-label="Send later"
        aria-haspopup="menu"
        aria-expanded={open}
        className={cx('inline-flex h-9 w-6 shrink-0 items-center justify-center rounded-full text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg', open && 'bg-bg-2 text-fg')}
      >
        <ChevronDown size={14} />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={320} prefer="above" align="end" sheet title="Send later">
        {files ? <div className="px-2.5 py-2 text-[12.5px] text-fg-3">Attachments go only with Send now</div> : !words && <div className="px-2.5 py-2 text-[12.5px] text-fg-3">Write a message first</div>}
        {quick.map((q) => {
          const Icon = QUICK[q.id].icon;
          return (
            <MenuItem key={q.id} icon={<Icon size={15} />} disabled={off} hint={<span translate="no">{whenText(q.at)}</span>} onClick={() => void at(q.at)}>
              {q.id === 'hour' ? 'In an hour' : q.id === 'evening' ? 'This evening' : q.id === 'tomorrow' ? 'Tomorrow morning' : 'Next Monday morning'}
            </MenuItem>
          );
        })}
        <MenuLabel>Or</MenuLabel>
        <MenuItem icon={<CalendarClock size={15} />} disabled={off} onClick={() => (setOpen(false), setDialog('pick'))}>
          Pick a time…
        </MenuItem>
        <MenuItem icon={<Repeat size={15} />} disabled={off} onClick={() => (setOpen(false), setDialog('repeat'))}>
          Repeat…
        </MenuItem>
      </Popover>
      <WhenDialog
        open={dialog !== null}
        title="Send later"
        initial={dialog === 'repeat' ? REPEAT : ONCE}
        confirm="Schedule"
        onClose={() => setDialog(null)}
        onSave={async (v) => {
          await put(v);
          toast('Scheduled: it waits above the message box', 'ok');
        }}
      />
    </>
  );
}

/** Two lines of its words, then "more". */
function Clamped({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && !all) setOver(el.scrollHeight > el.clientHeight + 1);
  }, [text, all]);
  return (
    <div>
      <div ref={box} translate="no" className={cx('text-[13.5px] leading-snug whitespace-pre-wrap text-fg-2', !all && 'line-clamp-2')}>
        {text}
      </div>
      {(over || all) && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-0.5 text-[12px] text-accent hover:underline">
          {all ? 'less' : 'more'}
        </button>
      )}
    </div>
  );
}

/** When a message goes and how often, in a line. */
function Cadence({ m }: { m: ScheduledMessage }) {
  const r = repeatOf(m.schedule);
  const next = m.nextAt ? whenText(m.nextAt) : '';
  if (m.paused) return <span className="text-warn">{m.paused}</span>;
  if (!r) return <span>Sends {next}</span>;
  const time = clock(r.time);
  return (
    <>
      {r.every === 'daily' ? (
        <span>Every day at {time}</span>
      ) : r.every === 'weekdays' ? (
        <span>Every weekday at {time}</span>
      ) : r.every === 'weekly' ? (
        <span>Every {weekday(r.day)} at {time}</span>
      ) : (
        <span>Every month on day {r.date} at {time}</span>
      )}
      {next && <span> · next {next}</span>}
      {m.until && <span> · until {dayText(m.until)}</span>}
    </>
  );
}

function Row({ s, m }: { s: SessionSummary; m: ScheduledMessage }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const call = async (path: string) => {
    setBusy(true);
    try {
      await post(`/api/sessions/${enc(s.key)}/scheduled/${enc(m.id)}/${path}`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const r = repeatOf(m.schedule);
  const initial: Choice = useMemo(() => ({ text: m.text, mode: m.schedule.kind === 'once' ? 'once' : 'repeat', at: m.schedule.kind === 'once' ? m.schedule.at : m.nextAt, repeat: r ?? undefined, until: m.until }), [m, r]);
  const btn = 'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[12px] text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg disabled:opacity-50';
  return (
    <div className="flex items-start gap-2 rounded-xl border border-dashed border-line-2 bg-panel/60 py-2 pr-2 pl-2.5">
      {m.schedule.kind === 'once' ? <Clock size={14} className="mt-0.5 shrink-0 text-accent" /> : <Repeat size={14} className="mt-0.5 shrink-0 text-accent" />}
      <div className="min-w-0 flex-1">
        <Clamped text={m.text} />
        <div className="mt-0.5 text-[12px] text-fg-3">
          <Cadence m={m} />
        </div>
        <div className="mt-1 -ml-1.5 flex flex-wrap items-center gap-0.5">
          <button type="button" className={btn} disabled={busy} onClick={() => void call('send')} title="Send it now; a repeating message goes on as before">
            <CornerDownLeft size={12} /> Send now
          </button>
          <button type="button" className={btn} disabled={busy} onClick={() => setEditing(true)}>
            <Pencil size={12} /> Edit
          </button>
          <button type="button" className={cx(btn, 'hover:text-err')} disabled={busy} onClick={() => void call('delete')}>
            <X size={12} /> Cancel
          </button>
        </div>
      </div>
      <WhenDialog
        open={editing}
        title="Edit the message"
        initial={initial}
        withText
        confirm="Save"
        onClose={() => setEditing(false)}
        onSave={async (v) => {
          await post(`/api/sessions/${enc(s.key)}/scheduled/${enc(m.id)}/edit`, v);
        }}
      />
    </div>
  );
}

/** The messages set to send later, under the queue: each with its words, when, and Send now, Edit and Cancel. On every device (they come with the session). */
export function ScheduledList({ s }: { s: SessionSummary }) {
  const list = s.scheduled;
  if (!list?.length) return null;
  return (
    <div data-tip="scheduled" className="mb-2 space-y-1.5">
      {list.map((m) => (
        <Row key={m.id} s={s} m={m} />
      ))}
    </div>
  );
}
