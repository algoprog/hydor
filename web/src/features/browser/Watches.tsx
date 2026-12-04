// Tell me when…: watches of your own browsing. The panel beside the page (and the page a phone gets) lists them, with
// what each part says now, when it was checked and what state it is in; setting one up starts from a page's right-click
// menu and shows the picked part with a ring round it on the page, the condition you type with how it will be read, how
// often and until when, and where it will be checked. Yours alone: agents never see them.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BellRing, ChevronsDownUp, ChevronsUpDown, Ellipsis, ExternalLink, Pause, Pencil, Play, RefreshCw, Trash2 } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { formatMoney } from '@shared/money';
import { fiveUnder } from '@shared/prices';
import { parseCondition } from '@shared/watch-rules';
import { conditionLine, readingOf } from '@shared/watch-words';
import type { Watch, WatchCheck, WatchMode, WatchTrial, WatchUntil } from '@shared/watch';
import { Button, cx, Empty, IconButton, inputCls, MenuItem, MenuSep, Popover, Segmented, Throbber } from '../../components/ui';
import { ago } from '../../lib/format';
import { PageHeader } from '../layout/PageHeader';
import { newTab, ownBrowserHere } from './browsing';
import { Note, Panel } from './Panel';
import { changeWatch, checkWatch, clearPick, createWatch, deleteWatch, endForm, loadWatches, pauseWatch, pickPart, seeWatch, tryWatch, useWatches, watchDetail, type Picked, type WatchDraft } from './watchesState';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const bare = (url: string) => url.split('#')[0];

const EVERY: [number, string][] = [
  [15, 'Every 15 minutes'],
  [30, 'Every 30 minutes'],
  [60, 'Every hour'],
  [180, 'Every 3 hours'],
  [360, 'Every 6 hours'],
  [720, 'Every 12 hours'],
  [1440, 'Once a day'],
];

/** A day some days from now, as a date box writes it. */
const dayAfter = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv');

function hostOf(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Opens a watched page: in a new tab of your browser, or (on a phone) in the phone's own. */
function openPage(url: string) {
  if (ownBrowserHere()) void newTab(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[12.5px] font-medium text-fg-2">{label}</div>
      {children}
    </div>
  );
}

/** What is watched, as its words. */
function PartText({ whole, text }: { whole: boolean; text: string }) {
  return (
    <Field label={whole ? 'The whole page' : 'Watched part'}>
      <div translate="no" className={cx('overflow-y-auto rounded-[10px] border border-line bg-bg-2 px-3 py-2 text-[13px] leading-relaxed break-words whitespace-pre-line', whole ? 'max-h-24 text-fg-3' : 'max-h-44')}>
        {text.length > 1500 ? `${text.slice(0, 1500)}…` : text}
      </div>
    </Field>
  );
}

function Steps({ pick, busy, step }: { pick: Picked; busy: boolean; step: (how: 'wider' | 'narrower') => void }) {
  if (pick.locator.kind !== 'part' && pick.locator.kind !== 'quote') return null;
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="secondary" icon={<ChevronsUpDown size={14} />} disabled={busy || !pick.wider} onClick={() => step('wider')}>
        Wider
      </Button>
      <Button size="sm" variant="secondary" icon={<ChevronsDownUp size={14} />} disabled={busy || !pick.narrower} onClick={() => step('narrower')}>
        Narrower
      </Button>
    </div>
  );
}

interface Choices {
  condition: string;
  every: number;
  until: WatchUntil;
}

/** Tell me when, how often, until when. */
function ChoiceFields({ value, onChange }: { value: Choices; onChange: (v: Choices) => void }) {
  const rule = useMemo(() => parseCondition(value.condition).rule, [value.condition]);
  return (
    <>
      <Field label="Tell me when">
        <input value={value.condition} maxLength={500} onChange={(e) => onChange({ ...value, condition: e.target.value })} placeholder="price under €300, when January slots open…" aria-label="Tell me when" className={cx(inputCls, 'text-[13.5px]')} />
        <div className="mt-1 text-[12px] text-fg-3">{readingOf(rule)}</div>
        {rule.kind === 'words' && <div className="mt-0.5 text-[12px] text-fg-3">When the part changes, the helper model reads its old and new text to judge this, at most 6 times a day.</div>}
      </Field>
      <Field label="How often">
        <select value={value.every} onChange={(e) => onChange({ ...value, every: Number(e.target.value) })} aria-label="How often" className={cx(inputCls, 'text-[13.5px]')}>
          {!EVERY.some(([m]) => m === value.every) && <option value={value.every}>{`${value.every} min`}</option>}
          {EVERY.map(([m, label]) => (
            <option key={m} value={m}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Until">
        <Segmented
          size="sm"
          value={value.until.kind}
          onChange={(k) => onChange({ ...value, until: k === 'date' ? { kind: 'date', date: dayAfter(14) } : { kind: k } })}
          options={[
            { value: 'once', label: 'It tells me once' },
            { value: 'always', label: 'Keep watching' },
            { value: 'date', label: 'A date' },
          ]}
        />
        {value.until.kind === 'date' && (
          <input type="date" value={value.until.date} min={dayAfter(0)} onChange={(e) => e.target.value && onChange({ ...value, until: { kind: 'date', date: e.target.value } })} aria-label="The last day it checks" className={cx(inputCls, 'mt-2 text-[13.5px]')} />
        )}
      </Field>
    </>
  );
}

/** One trial check of the picked part, a moment after the pick or the condition stops changing. */
function useTrial(pick: Picked | null, condition: string) {
  const [state, setState] = useState<{ trial?: WatchTrial; error?: string; busy: boolean }>({ busy: false });
  const [again, setAgain] = useState(0);
  const rule = parseCondition(condition).rule;
  const asked = rule.kind === 'any' || rule.kind === 'words' ? '' : JSON.stringify(rule);
  const key = pick ? JSON.stringify([pick.url, pick.locator, pick.text]) : '';
  useEffect(() => {
    if (!pick) return setState({ busy: false });
    let live = true;
    setState((s) => ({ ...s, busy: true, error: undefined }));
    const t = setTimeout(() => {
      tryWatch({ url: pick.url, title: pick.title, locator: pick.locator, seen: pick.text, condition }).then(
        (trial) => live && setState({ trial, busy: false }),
        (e) => live && setState({ error: message(e), busy: false }),
      );
    }, 900);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, asked, again]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, retry: () => setAgain((n) => n + 1) };
}

const WHERE: Record<WatchMode, string> = {
  fetch: 'Checked on Hydor’s server, also while this window is closed.',
  own: 'Checked only while this app is open: the page is loaded here, with your own sign-ins.',
};

/** Where it will be checked, from the trial. */
function Where({ t, mode, onMode }: { t: ReturnType<typeof useTrial>; mode: WatchMode; onMode: (m: WatchMode) => void }) {
  if (t.busy)
    return (
      <div className="flex items-center gap-2 text-[12.5px] text-fg-3">
        <Throbber size={13} /> Checking how Hydor reads it…
      </div>
    );
  if (t.error)
    return (
      <div role="alert" className="rounded-[10px] bg-err/10 px-3 py-2 text-[12.5px] text-err">
        {t.error}
        <Button size="sm" variant="ghost" className="mt-1" onClick={t.retry}>
          Try again
        </Button>
      </div>
    );
  const trial = t.trial;
  if (!trial) return null;
  return (
    <div className="rounded-[10px] border border-line px-3 py-2 text-[12.5px] leading-relaxed text-fg-2">
      <div>{WHERE[mode]}</div>
      {trial.note && mode === trial.mode && <div className="mt-1 text-fg-3">{trial.note}</div>}
      {trial.holds && <div className="mt-1 text-warn">That holds already: you will hear the next time it starts to.</div>}
      {trial.modes.length > 1 && (
        <button type="button" className="mt-1 font-medium text-accent hover:underline" onClick={() => onMode(mode === 'own' ? 'fetch' : 'own')}>
          {mode === 'own' ? 'Check on the server instead' : 'Check in this app instead, with your sign-ins'}
        </button>
      )}
    </div>
  );
}

const PRIVACY = 'A note is one sentence, which may quote the page. To your phone it goes encrypted for that device.';

/** A part picked in a tab, step by step. */
function usePicking(target: string | undefined, first: WatchDraft | null) {
  const [pick, setPick] = useState<Picked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (p: Promise<Picked>) => {
    setBusy(true);
    setError(null);
    p.then(
      (x) => setPick(x),
      (e) => setError(message(e)),
    ).finally(() => setBusy(false));
  };
  useEffect(() => {
    if (!first) return;
    setPick(null);
    run(pickPart({ target: first.target, how: first.how, x: first.x, y: first.y }));
  }, [first?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // The ring goes when the form does.
  useEffect(() => (target ? () => clearPick(target) : undefined), [target]);
  return { pick, error, busy, run };
}

type What = 'price' | 'stock' | 'words';

/** On a product page: watch its price or its stock as the shop publishes them, or the page's words. */
function useProductChoice(picked: Picked | null, condition: string, setCondition: (c: string) => void) {
  const product = picked?.locator.kind === 'page' ? picked.product : undefined;
  const [chosen, setWhat] = useState<What | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const choice = product ? (product.choices[index ?? product.main] ?? product.choices[0]) : undefined;
  const offered: What[] = choice ? [...(choice.price !== undefined ? ['price' as const] : []), ...(choice.availability ? ['stock' as const] : []), 'words' as const] : ['words'];
  const what: What = chosen && offered.includes(chosen) ? chosen : offered[0];
  // The condition each starts with, put in the box unless you wrote your own.
  const suggested =
    choice && what === 'price' ? `price below ${formatMoney(fiveUnder(choice.price!), choice.currency)}` : choice && what === 'stock' ? (outOfStock(choice.availability) ? 'back in stock' : 'sold out') : '';
  const last = useRef('');
  useEffect(() => {
    if (condition === last.current) setCondition(suggested);
    last.current = suggested;
  }, [suggested]); // eslint-disable-line react-hooks/exhaustive-deps
  let target = picked;
  let note: string | null = null;
  if (picked && product && choice && what !== 'words') {
    target = { ...picked, title: product.name, locator: { kind: 'product', key: product.key, field: what, ...(choice.offer ? { offer: choice.offer } : {}) }, text: choice.value };
  } else if (picked?.product && picked.locator.kind !== 'page' && parseCondition(condition).rule.kind === 'price') {
    // A price you pointed at: the shop's own data when it says the same, else what you see.
    const p = picked.product;
    const same = p.matched === undefined ? undefined : p.choices[p.matched];
    if (same) {
      target = { ...picked, title: p.name, locator: { kind: 'product', key: p.key, field: 'price', ...(same.offer ? { offer: same.offer } : {}) }, text: same.value };
      note = 'This is the price in the shop’s own data, which is what gets watched: it holds when the page is redrawn.';
    } else if (p.shown && p.choices[p.main]?.price !== undefined) {
      note = `The shop’s data says ${formatMoney(p.choices[p.main].price!, p.choices[p.main].currency)}, the page shows ${formatMoney(p.shown.value, p.shown.currency)}: watching what you see on the page.`;
    }
  }
  const fields = product && choice && (
    <>
      <Field label="Alert me about">
        <Segmented
          size="sm"
          value={what}
          onChange={setWhat}
          options={offered.map((w) => ({ value: w, label: w === 'price' ? 'The price' : w === 'stock' ? 'The stock' : 'The page’s words' }))}
        />
      </Field>
      {what !== 'words' && product.choices.length > 1 && (
        <Field label="Which price?">
          <select value={index ?? product.main} onChange={(e) => setIndex(Number(e.target.value))} aria-label="Which price?" translate="no" className={cx(inputCls, 'text-[13.5px]')}>
            {product.choices.map((c, i) => (
              <option key={i} value={i}>
                {[c.label, c.value].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  );
  return { target, note, fields };
}

const outOfStock = (a?: string) => !!a && !/^(?:InStock|LimitedAvailability|OnlineOnly|InStoreOnly)$/.test(a);

function NewWatch({ draft }: { draft: WatchDraft }) {
  const { pick, error, busy, run } = usePicking(draft.target, draft);
  const [choices, setChoices] = useState<Choices>({ condition: '', every: 60, until: { kind: 'once' } });
  const product = useProductChoice(pick, choices.condition, (condition) => setChoices((c) => ({ ...c, condition })));
  const trial = useTrial(product.target, choices.condition);
  const [chosen, setMode] = useState<WatchMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const mode: WatchMode = chosen && trial.trial?.modes.includes(chosen) ? chosen : (trial.trial?.mode ?? 'fetch');
  const ready = !!pick && !!trial.trial && !trial.busy && !trial.error;
  const save = async () => {
    const t = trial.trial;
    if (!t || !ready) return;
    setSaving(true);
    setFailed(null);
    try {
      const w = await createWatch({ url: t.url, title: t.title, locator: t.locator, ...choices, mode, value: t.value });
      useWatches.setState({ draft: null, marked: w.id });
    } catch (e) {
      setFailed(message(e));
      setSaving(false);
    }
  };
  return (
    <form
      className="space-y-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {error && (
        <div role="alert" className="rounded-[10px] bg-err/10 px-3 py-2 text-[12.5px] text-err">
          {error}
        </div>
      )}
      {!pick && !error && <Throbber size={16} />}
      {pick && (
        <>
          <div translate="no" className="truncate text-[12.5px] text-fg-3" title={pick.url}>
            {pick.title || hostOf(pick.url)}
          </div>
          {product.fields}
          {product.target?.locator.kind === 'product' ? (
            <Field label="The shop’s own data">
              <div translate="no" className="rounded-[10px] border border-line bg-bg-2 px-3 py-2 text-[13px]">
                {product.target.text}
              </div>
            </Field>
          ) : (
            <PartText whole={pick.locator.kind === 'page'} text={pick.text} />
          )}
          <Steps pick={pick} busy={busy} step={(how) => run(pickPart({ target: draft.target, how }))} />
          <ChoiceFields value={choices} onChange={setChoices} />
          {product.note && <div className="text-[12px] leading-relaxed text-fg-3">{product.note}</div>}
          <Where t={trial} mode={mode} onMode={setMode} />
          <div className="text-[12px] leading-relaxed text-fg-3">{PRIVACY}</div>
          {failed && (
            <div role="alert" className="text-[12.5px] text-err">
              {failed}
            </div>
          )}
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={endForm}>
          Cancel
        </Button>
        <Button type="submit" size="sm" variant="primary" icon={<BellRing size={14} />} disabled={!ready || saving}>
          Start watching
        </Button>
      </div>
    </form>
  );
}

function EditWatch({ w, tab }: { w: Watch; tab?: BrowserTab }) {
  // The page it watches, when it is the tab you are on: its part can be shown and picked again there.
  const here = tab && !tab.private && bare(tab.url) === bare(w.url) ? tab : undefined;
  const picking = usePicking(here?.id, null);
  const [choices, setChoices] = useState<Choices>({ condition: w.condition.text, every: w.every, until: w.until });
  const trial = useTrial(picking.pick, choices.condition);
  const app = useWatches((s) => s.app);
  const [mode, setMode] = useState<WatchMode>(w.mode);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pick = picking.pick;
  useEffect(() => {
    if (trial.trial) setMode(trial.trial.mode);
  }, [trial.trial]);
  const ready = !pick || (!!trial.trial && !trial.busy && !trial.error);
  const save = async () => {
    if (!ready) return;
    setSaving(true);
    setFailed(null);
    const t = pick ? trial.trial : undefined;
    // A date that has passed is left as it is unless you change it.
    const until = JSON.stringify(choices.until) === JSON.stringify(w.until) ? undefined : choices.until;
    try {
      await changeWatch(w.id, { condition: choices.condition, every: choices.every, until, mode, ...(t ? { locator: t.locator, value: t.value } : {}) });
      useWatches.setState({ editing: null, marked: w.id });
    } catch (e) {
      setFailed(message(e));
      setSaving(false);
    }
  };
  const part = w.locator.kind === 'part' || w.locator.kind === 'quote';
  return (
    <form
      className="space-y-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div translate="no" className="truncate text-[12.5px] text-fg-3" title={w.url}>
        {w.title || hostOf(w.url)}
      </div>
      <PartText whole={(pick?.locator ?? w.locator).kind === 'page'} text={pick?.text ?? w.value} />
      {ownBrowserHere() && w.locator.kind !== 'product' && (
        <div className="flex flex-wrap items-center gap-2">
          {pick && <Steps pick={pick} busy={picking.busy} step={(how) => here && picking.run(pickPart({ target: here.id, how }))} />}
          {here ? (
            <>
              {part && !pick && (
                <Button type="button" size="sm" variant="secondary" disabled={picking.busy} onClick={() => picking.run(pickPart({ target: here.id, how: 'again', locator: w.locator }))}>
                  Show it on the page
                </Button>
              )}
              <Button type="button" size="sm" variant="secondary" disabled={picking.busy} onClick={() => picking.run(pickPart({ target: here.id, how: 'selection' }))}>
                Use the selected words
              </Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="secondary" icon={<ExternalLink size={14} />} onClick={() => openPage(w.url)}>
              Open the page to pick again
            </Button>
          )}
        </div>
      )}
      {picking.error && (
        <div role="alert" className="text-[12.5px] text-err">
          {picking.error}
        </div>
      )}
      <ChoiceFields value={choices} onChange={setChoices} />
      {pick ? (
        <Where t={trial} mode={mode} onMode={setMode} />
      ) : (
        <div className="rounded-[10px] border border-line px-3 py-2 text-[12.5px] leading-relaxed text-fg-2">
          <div>{WHERE[mode]}</div>
          {(app || w.mode === 'own') && (
            <button type="button" className="mt-1 font-medium text-accent hover:underline" onClick={() => setMode(mode === 'own' ? 'fetch' : 'own')}>
              {mode === 'own' ? 'Check on the server instead' : 'Check in this app instead, with your sign-ins'}
            </button>
          )}
        </div>
      )}
      {failed && (
        <div role="alert" className="text-[12.5px] text-err">
          {failed}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={endForm}>
          Cancel
        </Button>
        <Button type="submit" size="sm" variant="primary" disabled={!ready || saving}>
          Save
        </Button>
      </div>
    </form>
  );
}

function StateLine({ w }: { w: Watch }) {
  const dot = w.state === 'watching' ? (w.failures || w.reason ? 'bg-warn' : 'bg-ok') : w.state === 'waiting' || (w.state === 'paused' && w.pausedBy !== 'you') ? 'bg-warn' : 'bg-fg-3';
  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[12px] text-fg-3">
      <span className={cx('h-1.5 w-1.5 shrink-0 self-center rounded-full', dot)} aria-hidden />
      <span className="font-medium text-fg-2">{w.state === 'watching' ? 'Watching' : w.state === 'waiting' ? 'Waits for the app' : w.state === 'paused' ? 'Paused' : 'Done'}</span>
      {w.state === 'waiting' && w.waitingSince && <span>{`since ${ago(w.waitingSince)}`}</span>}
      <span>·</span>
      <span>{w.checkedAt ? `checked ${ago(w.checkedAt)}` : 'not checked yet'}</span>
      {w.reason && w.state !== 'waiting' && <span className="w-full text-warn">{w.reason}</span>}
    </div>
  );
}

function Log({ id, at }: { id: string; at?: number }) {
  const [checks, setChecks] = useState<WatchCheck[] | null>(null);
  useEffect(() => {
    let live = true;
    watchDetail(id).then(
      (d) => live && setChecks(d.checks),
      () => live && setChecks([]),
    );
    return () => {
      live = false;
    };
  }, [id, at]);
  if (!checks) return <Throbber size={13} />;
  if (!checks.length) return <div className="text-[12px] text-fg-3">No checks yet.</div>;
  return (
    <ul className="space-y-1">
      {checks.slice(0, 20).map((c, i) => (
        <li key={`${c.at}-${i}`} className="flex gap-2 text-[12px]">
          <span className="w-14 shrink-0 text-fg-3">{ago(c.at)}</span>
          <span className={cx('min-w-0 flex-1 break-words', !c.ok ? 'text-warn' : c.fired ? 'font-medium text-fg' : 'text-fg-3')}>{c.note || 'No change'}</span>
        </li>
      ))}
    </ul>
  );
}

function Row({ w }: { w: Watch }) {
  const marked = useWatches((s) => s.marked === w.id);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!marked) return;
    row.current?.scrollIntoView({ block: 'nearest' });
    if (w.unseen) void seeWatch(w.id);
  }, [marked]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = () => useWatches.setState({ editing: w.id, draft: null });
  const act = (fn: () => void) => () => (setMenu(false), fn());
  const check = async () => {
    setChecking(true);
    await checkWatch(w.id);
    setChecking(false);
  };
  return (
    <li ref={row} className={cx('rounded-xl border px-3 py-2.5 transition-colors', marked ? 'border-accent/60 bg-accent-soft' : 'border-line bg-panel')} aria-current={marked || undefined}>
      <div className="flex items-start gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o);
            if (w.unseen) void seeWatch(w.id);
          }}
        >
          <div className="flex items-center gap-1.5">
            {w.unseen && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" title="New" />}
            <span translate="no" className="min-w-0 truncate text-[13.5px] font-medium">
              {w.title || hostOf(w.url)}
            </span>
          </div>
          <div translate="no" className="truncate text-[11.5px] text-fg-3">
            {hostOf(w.url)}
          </div>
          {w.value && (
            <div translate="no" className="mt-1 line-clamp-2 text-[12.5px] break-words text-fg-2">
              {w.value.slice(0, 300)}
            </div>
          )}
          <div className="mt-1 text-[12px] text-fg-3">{w.condition.rule.kind === 'words' ? <span translate="no">{w.condition.text}</span> : conditionLine(w.condition.rule, w.condition.text)}</div>
          <StateLine w={w} />
        </button>
        <IconButton ref={button} label="More" size="sm" active={menu} onClick={() => setMenu((m) => !m)}>
          {checking ? <Throbber size={14} /> : <Ellipsis size={16} />}
        </IconButton>
      </div>
      {w.firedNote && (
        <div className="mt-2 rounded-lg bg-bg-2 px-2.5 py-1.5 text-[12.5px]">
          <span className="break-words">{w.firedNote}</span>
          <span className="ml-1.5 text-fg-3">{ago(w.firedAt)}</span>
        </div>
      )}
      {w.noisy && (
        <div className="mt-2 text-[12px] text-warn">
          It changes every time, with nothing steady in it.
          <button type="button" className="ml-1.5 font-medium text-accent hover:underline" onClick={edit}>
            Narrow it
          </button>
        </div>
      )}
      {open && (
        <div className="mt-2 border-t border-line pt-2">
          <Log id={w.id} at={w.checkedAt} />
        </div>
      )}
      <Popover anchor={button} open={menu} onClose={() => setMenu(false)} align="end" width={210}>
        <MenuItem icon={<RefreshCw size={14} />} disabled={checking} onClick={act(() => void check())}>
          Check now
        </MenuItem>
        <MenuItem icon={<Pencil size={14} />} onClick={act(edit)}>
          Edit
        </MenuItem>
        {w.state === 'paused' || w.state === 'done' ? (
          <MenuItem icon={<Play size={14} />} onClick={act(() => void pauseWatch(w.id, false))}>
            {w.state === 'done' ? 'Watch again' : 'Resume'}
          </MenuItem>
        ) : (
          <MenuItem icon={<Pause size={14} />} onClick={act(() => void pauseWatch(w.id, true))}>
            Pause
          </MenuItem>
        )}
        <MenuItem icon={<ExternalLink size={14} />} onClick={act(() => (openPage(w.url), w.unseen && void seeWatch(w.id)))}>
          Open page
        </MenuItem>
        <MenuSep />
        <MenuItem icon={<Trash2 size={14} />} danger onClick={act(() => void deleteWatch(w.id))}>
          Delete
        </MenuItem>
      </Popover>
    </li>
  );
}

function List() {
  const list = useWatches((s) => s.list);
  const loaded = useWatches((s) => s.loaded);
  const failed = useWatches((s) => s.failed);
  if (!loaded)
    return failed ? (
      <Note>{failed}</Note>
    ) : (
      <div className="p-4">
        <Throbber size={16} />
      </div>
    );
  if (!list.length)
    return (
      <Empty icon={<BellRing size={20} />} title="Nothing watched yet">
        In Hydor’s desktop browser, right-click a page and choose Watch this page…, or select some words and choose Watch this part…. You hear when it changes the way you say.
      </Empty>
    );
  return (
    <ul className="space-y-2 p-3">
      {list.map((w) => (
        <Row key={w.id} w={w} />
      ))}
    </ul>
  );
}

/** The form being filled in, else the list. */
function Body({ tab }: { tab?: BrowserTab }) {
  const draft = useWatches((s) => s.draft);
  const editing = useWatches((s) => (s.editing ? s.list.find((w) => w.id === s.editing) : undefined));
  useEffect(() => void loadWatches(), []);
  if (draft) return <NewWatch key={draft.n} draft={draft} />;
  if (editing) return <EditWatch key={editing.id} w={editing} tab={tab} />;
  return <List />;
}

export function WatchesPanel({ tab, onClose }: { tab?: BrowserTab; onClose: () => void }) {
  const draft = useWatches((s) => !!s.draft);
  const editing = useWatches((s) => !!s.editing);
  return (
    <Panel title={draft ? 'Tell me when…' : editing ? 'Edit watch' : 'Watches'} onClose={() => (endForm(), onClose())}>
      <Body tab={tab} />
    </Panel>
  );
}

/** Where your own browser is not (a phone, a web page): your watches, which Hydor's server checks. */
export function WatchesPage() {
  const editing = useWatches((s) => !!s.editing);
  return (
    <div data-i18n="browser" className="flex h-full min-h-0 flex-col">
      <PageHeader title={editing ? 'Edit watch' : 'Watches'} sub="From your own browser" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl">
          <Body />
        </div>
      </div>
    </div>
  );
}
