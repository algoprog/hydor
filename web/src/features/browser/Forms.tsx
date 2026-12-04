// Fill this form from my documents, in the column beside the page (the right-click menu's Fill this form, or the address
// bar's chip on a long form): the form's questions, what it will use (your profile, notes and a project's documents),
// what goes to which model before anything is sent, then each answer with where it came from, and what is left to you.
// Nothing is ever submitted. Never in a private tab.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { ChevronDown, ChevronRight, LocateFixed, PencilLine, RefreshCw } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { SHORT_FORM, UNSUPPORTED_WHY, NEVER_WHY, type FormAnswer, type FormPlan, type FormPoll, type FormQuestion, type FormRead, type FormResult, type FormSource, type FormSourcesHere, type FormSourcesPicked } from '@shared/page-forms';
import { api, enc, post, put } from '../../lib/api';
import { go, openFile } from '../../lib/nav';
import { toast, toastError } from '../../lib/store';
import { Button, cx, IconButton, Switch, Throbber } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { Group, Row as SettingsRow, Select } from '../settings/kit';
import { Note, Panel } from './Panel';
import { Chips } from './TranslationSettings';

/** The last press of Fill this form: which tab, and where on its page for a right-click. */
export const useFormsUI = create<{ at: number; tab: string; point?: { x: number; y: number } }>(() => ({ at: 0, tab: '' }));
export const pressForms = (tab: string, point?: { x: number; y: number }) => useFormsUI.setState((s) => ({ at: s.at + 1, tab, point }));

const BASE = '/api/browser/browsing/forms';
type Here = FormSourcesHere & { project: string };

/** The sites without the Fill this form chip, as the server keeps them (never anything of a private tab). */
export function useFormSites(want: boolean) {
  const [off, setOff] = useState<string[] | null>(null);
  useEffect(() => {
    if (!want) return;
    let live = true;
    api<{ off: string[] }>(`${BASE}/sites`).then((r) => live && setOff(r.off), () => {});
    return () => void (live = false);
  }, [want]);
  const set = (host: string, on: boolean, tab?: string) => put<{ off: string[] }>(`${BASE}/sites`, { host, on, ...(tab ? { tab } : {}) }).then((r) => setOff(r.off), toastError);
  return { off, set };
}

const formHost = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The padlock's switch for the tab's site: there when the page has a long form, or where you turned the chip off. */
export function useFormSite(tab: BrowserTab | undefined) {
  const { off, set } = useFormSites(!!tab);
  const host = tab ? formHost(tab.url) : '';
  const on = !off?.includes(host);
  return { shown: !!tab && !!host && !!off && (!on || !!tab.form), on, set: (v: boolean) => void set(host, v, tab?.id) };
}

const KIND: Record<FormQuestion['kind'], string> = {
  text: 'Text',
  textarea: 'Long text',
  number: 'Number',
  email: 'Email',
  tel: 'Phone',
  url: 'Web address',
  date: 'Date',
  select: 'List',
  radio: 'Choice',
  checkbox: 'Checkbox',
  checkboxes: 'Checkboxes',
  file: 'File',
  other: 'Field',
};

/** Why a question is yours before anything is asked. */
const yours = (q: FormQuestion) => (q.never ? NEVER_WHY[q.never] : q.unsupported ? UNSUPPORTED_WHY[q.unsupported] : null);

const Box = ({ on, onChange, children, disabled }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; disabled?: boolean }) => (
  <label className={cx('flex min-h-7 items-center gap-2.5 text-[13px] text-fg-2', disabled && 'opacity-50')}>
    <input type="checkbox" checked={on && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-[var(--accent)]" />
    <span className="min-w-0 flex-1">{children}</span>
  </label>
);

/** The mark a filled field has on the page, as the list shows it. */
function Mark({ a }: { a: FormAnswer }) {
  if (a.state === 'filled' && a.mark === 'drafted')
    return (
      <span title="Drafted from your things" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#d97706] text-white">
        <PencilLine size={10} />
      </span>
    );
  const look = a.state === 'filled' ? (a.mark === 'yours' ? 'bg-[#64748b]' : 'bg-[#2563eb]') : a.state === 'unverified' ? 'bg-[#7c3aed]' : a.state === 'needs' ? 'border border-dashed border-[#d97706]' : 'bg-fg/20';
  const name = a.state === 'filled' ? (a.mark === 'yours' ? 'Your answer' : 'From your things') : a.state === 'unverified' ? 'Unverified' : a.state === 'needs' ? 'Needs you' : '';
  return <span title={name || undefined} className={cx('h-2.5 w-2.5 shrink-0 rounded-full', look)} />;
}

/** "From your CV, page 2: “…”", and Open. */
function Source({ s }: { s: FormSource }) {
  const open = () => (s.from === 'profile' ? go('/settings?s=memory&find=Your%20profile') : s.from === 'note' ? go(`/settings?s=memory&note=${enc(s.ref)}`) : openFile(s.ref));
  const where = s.from === 'profile' ? tr('From your profile') : s.from === 'note' ? tr('From a note') : tr(`From ${[s.title, s.part].filter(Boolean).join(', ')}`);
  return (
    <div className="text-[12px] leading-snug text-fg-3">
      <span translate="no">
        {where}: “{s.quote}”
      </span>{' '}
      <button type="button" className="text-accent hover:underline" onClick={open}>
        Open
      </button>
    </div>
  );
}

/** The answer you write yourself in the column, typed into the field. */
function Change({ q, a, busy, onType, onCancel }: { q: FormQuestion; a?: FormAnswer; busy: boolean; onType: (v: string | string[]) => void; onCancel: () => void }) {
  const [text, setText] = useState(a?.value ?? '');
  const [many, setMany] = useState<string[]>(a?.values ?? []);
  const field = 'w-full min-w-0 rounded-lg bg-bg-2 px-2.5 py-1.5 text-[13px] text-fg ring-1 ring-line-2 ring-inset outline-none focus:ring-accent';
  const ready = q.kind === 'checkboxes' ? many.length > 0 : !!text.trim();
  return (
    <form
      className="mt-1.5 space-y-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onType(q.kind === 'checkboxes' ? many : text);
      }}
    >
      {q.kind === 'checkboxes' ? (
        <div translate="no">
          {q.options?.map((o) => (
            <Box key={o} on={many.includes(o)} onChange={(on) => setMany((m) => (on ? [...m, o] : m.filter((x) => x !== o)))}>
              {o}
            </Box>
          ))}
        </div>
      ) : q.kind === 'select' || q.kind === 'radio' || q.kind === 'checkbox' ? (
        <select aria-label={q.label} translate="no" value={text} onChange={(e) => setText(e.target.value)} className={field}>
          <option value="">…</option>
          {(q.kind === 'checkbox' ? ['yes', 'no'] : (q.options ?? [])).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : q.kind === 'textarea' ? (
        <textarea aria-label={q.label} translate="no" value={text} onChange={(e) => setText(e.target.value)} rows={4} className={field} />
      ) : (
        <input aria-label={q.label} translate="no" type={q.kind === 'date' ? 'date' : 'text'} value={text} onChange={(e) => setText(e.target.value)} className={field} />
      )}
      <div className="flex gap-1.5">
        <Button size="sm" variant="primary" type="submit" disabled={busy || !ready}>
          Type it in
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Row({ q, a, lit, busy, onShow, onAccept, onType, plan }: { q: FormQuestion; a?: FormAnswer; lit: boolean; busy: boolean; onShow: () => void; onAccept: () => void; onType: (v: string | string[]) => Promise<boolean>; plan?: FormPlan | null }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (lit) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [lit]);
  const own = yours(q);
  const note = a ? null : own ? own : q.filled ? 'It already holds something.' : plan?.left.includes(q.id) ? 'Left to you: the form is long.' : null;
  return (
    <li ref={ref} className={cx('group border-t border-line px-4 py-2.5 first:border-t-0', lit && 'bg-accent-soft')}>
      <div className="flex items-start gap-2">
        {a && (
          <span className="flex h-5 w-4 shrink-0 items-center justify-center">
            <Mark a={a} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div translate="no" className={cx('text-[13px] leading-snug break-words', note ? 'text-fg-3' : 'text-fg')}>
            {q.label}
            {q.required && <span aria-hidden> *</span>}
          </div>
          <div className="text-[11.5px] leading-snug text-fg-3">
            <span>{KIND[q.kind]}</span>
            {q.section && <span translate="no"> · {q.section}</span>}
          </div>
        </div>
        <IconButton size="sm" label="Show on the page" onClick={onShow} className="-mt-0.5 opacity-60 group-hover:opacity-100 focus-visible:opacity-100">
          <LocateFixed size={14} />
        </IconButton>
      </div>
      <div className={cx('mt-1 space-y-1', a && 'pl-6')}>
        {note && <div className="text-[12px] leading-snug text-fg-3">{note}</div>}
        {a?.value !== undefined && a.state !== 'needs' && (
          <div translate="no" className="text-[13px] leading-snug break-words whitespace-pre-wrap text-fg-2">
            {a.value}
          </div>
        )}
        {a?.state === 'unverified' && (
          <div className="text-[12px] leading-snug text-fg-2">
            <span className="font-medium">Unverified</span>
            {a.why && <span className="text-fg-3"> · {a.why}</span>}
          </div>
        )}
        {a?.state === 'needs' && (
          <>
            {a.value !== undefined && (
              <div translate="no" className="text-[13px] leading-snug break-words whitespace-pre-wrap text-fg-3">
                {a.value}
              </div>
            )}
            <div className="text-[12px] leading-snug text-fg-2">
              <span className="font-medium">Needs you</span>
              {a.why && <span className="text-fg-3"> · {a.why}</span>}
            </div>
          </>
        )}
        {a?.state === 'kept' && a.why && <div className="text-[12px] leading-snug text-fg-3">{a.why}</div>}
        {a?.source && <Source s={a.source} />}
        {a && !own && !editing && a.state !== 'waiting' && (
          <div className="flex gap-1.5 pt-0.5">
            {a.state === 'unverified' && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={onAccept}>
                Use it
              </Button>
            )}
            <Button size="sm" variant="ghost" className={a.state === 'unverified' ? undefined : '-ml-2.5'} disabled={busy} onClick={() => setEditing(true)}>
              {a.state === 'filled' || a.state === 'unverified' ? 'Change' : 'Write it'}
            </Button>
          </div>
        )}
        {editing && <Change q={q} a={a} busy={busy} onCancel={() => setEditing(false)} onType={(v) => void onType(v).then((ok) => ok && setEditing(false))} />}
      </div>
    </li>
  );
}

/** What goes where, said before anything is sent, with the exact text. */
function Goes({ plan }: { plan: FormPlan }) {
  const [open, setOpen] = useState(false);
  if (!plan.goes) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-[12.5px] leading-snug text-fg-2">
        {plan.model.local
          ? tr(`These questions and the parts of your profile, notes and documents that fit them go to ${plan.model.name} (on this computer). Nothing else on the page does.`)
          : tr(`These questions and the parts of your profile, notes and documents that fit them go to ${plan.model.name} (online). Nothing else on the page does.`)}
      </p>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-[12.5px] text-accent hover:underline">
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span>What goes</span>
      </button>
      {open && (
        <pre translate="no" className="max-h-64 overflow-auto rounded-lg bg-bg-2 p-2.5 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-fg-2 ring-1 ring-line ring-inset">
          {`${plan.goes.system}\n\n${plan.goes.prompt}`}
        </pre>
      )}
    </div>
  );
}

/** Browser settings → Forms: the sites without the Fill this form chip. */
export function FormsGroup() {
  const { off, set } = useFormSites(true);
  return (
    <Group title="Forms">
      <SettingsRow label="Sites without the Fill this form chip" hint="The chip never shows on these sites. Right-click a form to fill it anyway.">
        <Chips items={(off ?? []).map((h) => ({ id: h, text: h }))} label={(t) => tr(`Offer Fill this form on ${t} again`)} onRemove={(h) => void set(h, true)} none="No sites" />
      </SettingsRow>
    </Group>
  );
}

export function FormsPanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const press = useFormsUI();
  const [read, setRead] = useState<FormRead | null>(null);
  const [here, setHere] = useState<Here | null>(null);
  const [picked, setPicked] = useState<FormSourcesPicked | null>(null);
  const [replace, setReplace] = useState(false);
  const [quick, setQuick] = useState(false);
  const [plan, setPlan] = useState<FormPlan | null>(null);
  const [result, setResult] = useState<FormResult | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const [lit, setLit] = useState('');
  const turn = useRef(0);

  const readNow = useCallback(async (id: string, point?: { x: number; y: number }) => {
    const mine = ++turn.current;
    setReading(true);
    setError('');
    setRead(null);
    setPlan(null);
    setResult(null);
    setGone(false);
    setQuick(false);
    setReplace(false);
    try {
      const r = await post<{ read: FormRead; here: Here }>(`${BASE}/read`, { tab: id, ...(point ? { point } : {}) });
      if (mine !== turn.current) return;
      setRead(r.read);
      setHere(r.here);
      setPicked((p) => ({ profile: p?.profile ?? true, notes: p?.notes ?? true, documents: p?.documents ?? true, project: r.here.project }));
    } catch (e) {
      if (mine === turn.current) setError((e as Error).message);
    } finally {
      if (mine === turn.current) setReading(false);
    }
  }, []);

  useEffect(() => {
    if (press.tab) void readNow(press.tab, press.point);
  }, [press.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // The column closed: the marks on the page go.
  const readTab = useRef('');
  if (read) readTab.current = read.tab;
  useEffect(
    () => () => {
      if (readTab.current) void post(`${BASE}/done`, { tab: readTab.current }).catch(() => {});
    },
    [],
  );

  // What would be sent, worked out again whenever a tick changes. Nothing is sent by this.
  useEffect(() => {
    if (!read || !picked || result) return;
    let live = true;
    setPlanning(true);
    setPlan(null);
    post<FormPlan>(`${BASE}/plan`, { tab: read.tab, read: read.id, sources: picked, project: picked.project, quick, replace }).then(
      (p) => live && (setPlan(p), setPlanning(false)),
      (e) => live && (setError((e as Error).message), setPlanning(false)),
    );
    return () => {
      live = false;
    };
  }, [read?.id, picked, quick, replace, !!result]); // eslint-disable-line react-hooks/exhaustive-deps

  // While answers show: a mark pressed on the page scrolls to its row, and a page that moved on says so.
  useEffect(() => {
    if (!read || !result || gone) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      api<FormPoll>(`${BASE}/state?tab=${enc(read.tab)}&read=${enc(read.id)}`).then(
        (s) => {
          if (s.clicked) setLit(s.clicked);
          if (s.gone) setGone(true);
        },
        () => setGone(true),
      );
    }, 700);
    return () => clearInterval(timer);
  }, [read?.id, !!result, gone]); // eslint-disable-line react-hooks/exhaustive-deps

  const fill = async (more: { accept?: string[]; values?: Record<string, string | string[]> } = {}) => {
    if (!read || !plan) return false;
    const mine = turn.current;
    setBusy(true);
    try {
      const r = await post<FormResult>(`${BASE}/fill`, { tab: read.tab, planId: plan.id, ...more });
      if (mine === turn.current) setResult(r);
      return true;
    } catch (e) {
      toastError(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const show = (q: string) => read && void post(`${BASE}/show`, { tab: read.tab, read: read.id, q }).catch(toastError);
  const site = async (on: boolean) => {
    if (!read) return;
    try {
      await put(`${BASE}/sites`, { host: read.host, on, tab: read.tab });
      setRead({ ...read, chipOff: !on });
      toast(on ? tr(`The Fill this form chip shows on ${read.host} again`) : tr(`No Fill this form chip on ${read.host} from now on`), 'ok');
    } catch (e) {
      toastError(e);
    }
  };

  const other = !!tab && !!read && tab.id !== read.tab;
  const answers = new Map(result?.answers.map((a) => [a.q, a]));
  const count = (s: FormAnswer['state']) => result?.answers.filter((a) => a.state === s).length ?? 0;
  const filledAlready = read?.questions.some((q) => q.filled && !q.never && !q.unsupported);
  const left = plan?.left.length ?? 0;
  const toAsk = plan ? plan.asked.length + left : 0;

  const again = tab && !tab.private && (
    <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => void readNow(tab.id)}>
      {other ? 'Read this tab’s form' : 'Read the form again'}
    </Button>
  );

  return (
    <Panel title="Fill this form" onClose={onClose}>
      <div data-i18n="forms" className="flex min-h-full flex-col">
        {reading && (
          <div className="flex justify-center py-8">
            <Throbber size={22} />
          </div>
        )}
        {error && (
          <div className="space-y-3 px-4 py-4">
            <div role="alert" className="text-[13px] leading-snug text-fg-2">
              {error}
            </div>
            {again}
          </div>
        )}
        {!reading && !read && !error && (
          <div className="space-y-3 px-4 py-4">
            <div className="text-[13px] leading-snug text-fg-3">Right-click a form and pick Fill this form.</div>
            {again}
          </div>
        )}
        {read && !error && (
          <>
            {(other || gone) && (
              <div role="status" className="space-y-2 border-b border-line bg-warn/8 px-4 py-3">
                <div className="text-[12.5px] leading-snug text-fg-2">{other ? 'This is the form of another tab.' : 'The page changed since the form was read.'}</div>
                {again}
              </div>
            )}
            <div className="flex items-baseline gap-2 px-4 pt-3 pb-1">
              <div translate="no" className="min-w-0 flex-1 truncate text-[12.5px] text-fg-3">
                {read.host}
              </div>
              <div className="shrink-0 text-[12.5px] text-fg-3">{tr(`${read.questions.length} questions`)}</div>
            </div>
            {result && (
              <div role="status" className="px-4 pb-2 text-[13px] leading-snug text-fg">
                {tr(`${count('filled')} filled, ${count('unverified')} unverified, ${count('needs')} left to you.`)} <span className="text-fg-3">Nothing was submitted: read the page over before you send it.</span>
              </div>
            )}
            <ol className="border-y border-line">
              {read.questions.map((q) => (
                <Row key={`${read.id} ${q.id}`} q={q} a={answers.get(q.id)} plan={plan} lit={lit === q.id} busy={busy || gone} onShow={() => (setLit(q.id), show(q.id))} onAccept={() => void fill({ accept: [q.id] })} onType={(v) => fill({ values: { [q.id]: v } })} />
              ))}
            </ol>
            {read.more && <Note>This page has more fields than are read at once.</Note>}
            <div className="flex-1" />
            {!result && here && picked && (
              <div className="sticky bottom-0 space-y-2.5 border-t border-line bg-bg-1 px-4 py-3">
                <fieldset>
                  <legend className="mb-0.5 text-[13px] font-semibold">Sources</legend>
                  <Box on={picked.profile} disabled={!here.profile} onChange={(profile) => setPicked({ ...picked, profile })}>
                    Profile
                  </Box>
                  <Box on={picked.notes} disabled={!here.notes} onChange={(notes) => setPicked({ ...picked, notes })}>
                    Notes
                  </Box>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Box on={picked.documents} disabled={!here.projects.length} onChange={(documents) => setPicked({ ...picked, documents })}>
                        Documents
                      </Box>
                    </div>
                    {picked.documents && here.projects.length > 0 && (
                      <Select<string>
                        label="Documents of"
                        value={picked.project ?? ''}
                        onChange={(project) => setPicked({ ...picked, project })}
                        options={here.projects.map((p) => ({ value: p.id, label: p.id ? <span translate="no">{p.name}</span> : 'Shared documents', hint: tr(`${p.docs} documents`) }))}
                      />
                    )}
                  </div>
                </fieldset>
                {filledAlready && (
                  <label className="flex items-center gap-2.5 text-[13px] text-fg-2">
                    <span className="min-w-0 flex-1">Replace what is there</span>
                    <Switch on={replace} label="Replace what is there" onChange={setReplace} />
                  </label>
                )}
                {planning && (
                  <div className="flex items-center gap-2 text-[12.5px] text-fg-3">
                    <Throbber size={14} />
                    <span>Looking through your things…</span>
                  </div>
                )}
                {plan?.long && !quick && (
                  <>
                    <p className="text-[12.5px] leading-snug text-fg-2">This form is long. Answering all of it takes an agent session, which is not here yet.</p>
                    <Button size="sm" variant="secondary" className="w-full" onClick={() => setQuick(true)}>
                      {tr(`Use the quick model on the first ${Math.min(SHORT_FORM, toAsk)} questions`)}
                    </Button>
                  </>
                )}
                {plan && (!plan.long || plan.quick) && (
                  <>
                    {plan.quick && left > 0 && <p className="text-[12.5px] leading-snug text-fg-3">{tr(`The other ${left} are left to you.`)}</p>}
                    <Goes plan={plan} />
                    {!plan.goes && <p className="text-[12.5px] leading-snug text-fg-3">{plan.asked.length ? 'Nothing in what is ticked fits these questions, so nothing is sent.' : 'Every question here is yours to answer, so nothing is sent.'}</p>}
                    <Button size="sm" variant="primary" className="w-full" disabled={busy || !plan.goes || gone || other} icon={busy ? <Throbber size={14} /> : undefined} onClick={() => void fill()}>
                      Fill
                    </Button>
                  </>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <button type="button" className="text-[12.5px] text-fg-3 hover:text-fg hover:underline" onClick={() => void site(!!read.chipOff)}>
                {read.chipOff ? 'Show the chip on this site again' : 'Not on this site'}
              </button>
              <div className="flex-1" />
              {result && (
                <>
                  {again}
                  <Button size="sm" variant="primary" onClick={onClose}>
                    Done
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
