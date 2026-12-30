// Connecting a service: what to do, in numbered steps, with only what the person has to do in them. Most services need
// one button (their own page opens, the person signs in there); a key has two steps (get it, paste it); a service that
// lets in only an app made there has its own steps from the catalog, its page opening filled in where it can
// (shared/connect-steps.ts). What only a technical person asks about is under Details. The same form is in a dialog
// (anywhere that offers to connect a service) and on the service's own page (ServicePage.tsx).
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, CircleAlert, ExternalLink, Eye, EyeOff, Info, LockKeyhole, TriangleAlert } from 'lucide-react';
import { callbackAddress, callbackRefused, connectSteps, hasSetup, otherFields, type ConnectStep, type StepInput } from '@shared/connect-steps';
import type { CatalogApp, CatalogField, ConnectionView } from '@shared/connections';
import { api, ApiError, enc, post } from '../../lib/api';
import { toast } from '../../lib/store';
import { CopyButton } from '../../components/Markdown';
import { Button, cx, Dialog, inputCls, Throbber } from '../../components/ui';
import { tr, trWith } from '../../i18n/runtime';
import { MailConnectDialog } from './MailConnect';
import { useSignInWindow } from './signInWindow';
import { AppIcon, serverLine, serviceName, shortServiceName, useConn } from './store';

export { FLOW_KEY } from './signInWindow';

export function SecretInput({ value, onChange, placeholder, autoFocus, onEnter, label, describedBy, invalid }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; onEnter?: () => void; label?: string; describedBy?: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        data-1p-ignore
        className={cx(inputCls, 'pr-10 font-mono text-[16px] sm:text-[13.5px]', invalid && 'border-err/70 focus:border-err focus:ring-err/15')}
      />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide' : 'Show'} className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-fg-3 hover:bg-bg-2 hover:text-fg">
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

/** A sentence of the catalog's, in the app's language, with what the service's own page says in bold. */
export function Marked({ text }: { text: string }) {
  return (
    <span translate="no">
      {tr(text)
        .split('**')
        .map((part, i) => (i % 2 ? <b key={i} className="font-semibold text-fg">{part}</b> : part))}
    </span>
  );
}

/** What a field takes, by what the person has to type in it: hidden, several lines, or one. `bare`: its step's title has said what it is. */
function Entry({ i, value, onChange, saved, onEnter, bare }: { i: StepInput; value: string; onChange: (v: string) => void; saved?: string | true; onEnter?: () => void; bare?: boolean }) {
  const lines = /one per line/i.test(i.help ?? '');
  const kept = saved === true ? 'Saved: leave empty to keep it' : saved ? `Saved (${saved}): leave empty to keep it` : undefined;
  const placeholder = i.placeholder ?? i.field?.default ?? (bare ? 'Paste it here' : undefined);
  return (
    <label className="block text-[13px]">
      <span className={bare ? 'sr-only' : 'mb-1 flex items-baseline gap-2 text-fg-2'}>
        <span>{i.label}</span>
        {i.optional && <span className="text-[11.5px] text-fg-3">optional</span>}
        {i.field?.url && !i.secret && (
          <a href={i.field.url} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
            Get one <ExternalLink size={11} />
          </a>
        )}
      </span>
      {i.secret ? (
        <SecretInput value={value} onChange={onChange} placeholder={kept ?? placeholder} onEnter={onEnter} />
      ) : lines ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} className={cx(inputCls, 'h-auto py-2 font-mono text-[16px] sm:text-[13px]')} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter?.()} placeholder={placeholder} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} className={cx(inputCls, 'text-[16px] sm:text-[14px]')} />
      )}
      {i.help && <span className="mt-1 block text-[12px] leading-snug text-fg-3">{i.help}</span>}
    </label>
  );
}

const inputOf = (f: CatalogField): StepInput => ({ name: f.name, label: f.label, secret: !!f.secret, optional: f.optional, placeholder: f.placeholder, help: f.help, field: f });

/** An address to give the service, with Copy. */
function CopyLine({ text, label }: { text: string; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-line-2 bg-code-bg py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-fg-2" title={text}>{text}</code>
      <CopyButton text={text} label={label} />
    </div>
  );
}

/** The steps, numbered: what to do, how, the page it is done on, and what is typed here afterwards. `children` is the last one. */
function Steps({ steps, children }: { steps: { do: string; body: ReactNode }[]; children?: ReactNode }) {
  return (
    <ol className="space-y-0">
      {steps.map((s, i) => (
        <li key={i} className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 pb-5 last:pb-1">
          {(i < steps.length - 1 || children) && <span aria-hidden className="absolute top-8 bottom-1 left-[13.5px] w-px bg-line-2" />}
          <span aria-hidden className="tnum grid size-7 place-items-center rounded-full bg-accent/15 text-[13px] font-semibold text-accent">{i + 1}</span>
          <div className="min-w-0 space-y-2.5 pt-0.5">
            <h4 className="text-[14.5px] leading-snug font-semibold">{s.do}</h4>
            {s.body}
          </div>
        </li>
      ))}
      {children}
    </ol>
  );
}

const linkButton = 'press inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-bg-2 px-4 text-[13.5px] font-medium text-fg ring-1 ring-line-2 ring-inset transition hover:bg-bg-3';

/** What a step has under its title. */
function StepBody({ s, values, set, saved, onEnter }: { s: ConnectStep; values: Record<string, string>; set: (name: string, v: string) => void; saved: (name: string) => string | true | undefined; onEnter: () => void }) {
  return (
    <>
      {s.text && (
        <p className="text-[13px] leading-relaxed text-fg-2">
          <Marked text={s.text} />
        </p>
      )}
      {s.copy && <CopyLine text={s.copy} label="Copy the address" />}
      {s.open && (
        <a href={s.open.url} target="_blank" rel="noreferrer" className={linkButton}>
          <span>{s.open.label}</span>
          <ExternalLink size={14} aria-hidden />
        </a>
      )}
      {s.inputs.map((i) => (
        <Entry key={i.name} i={i} bare={s.inputs.length === 1 && !i.optional} value={values[i.name] ?? ''} saved={saved(i.name)} onChange={(v) => set(i.name, v)} onEnter={onEnter} />
      ))}
    </>
  );
}

/** What pressing the button does, for a service that needs only that (nothing to say where a key is typed first). */
function whatHappens(a: CatalogApp, place: 'window' | 'tab' | 'browser'): string {
  const name = shortServiceName(a);
  if (a.auth.type === 'api_key') return '';
  if (a.auth.type !== 'oauth') return a.server.transport === 'stdio' ? tr('It runs on this computer, and needs no account.') : tr('It needs no account and no key.');
  if (place === 'tab') return trWith('{0} opens. Sign in there and allow Hydor, and you come back here.', name);
  if (place === 'browser') return trWith('{0} opens in your browser. Sign in there and allow Hydor, then come back here.', name);
  return trWith('{0} opens in a small window. Sign in there and allow Hydor.', name);
}

/** Connecting `a`: what to do (`body`), the button that does it, and `cancel` to give up a sign-in under way. */
export function useConnect(a: CatalogApp, onConnected: (c: ConnectionView) => void, inPage?: boolean): { body: ReactNode; button: ReactNode; cancel: () => void } {
  const conn = useConn((s) => s.connections?.find((c) => c.id === a.id));
  const oauth = a.auth.type === 'oauth';
  const setup = oauth && hasSetup(a);
  const remoteKey = a.auth.type === 'api_key' && a.server.transport !== 'stdio';
  const name = shortServiceName(a);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries((a.fields ?? []).filter((f) => !f.secret).map((f) => [f.name, conn?.fields[f.name] ?? f.default ?? ''])));
  const set = (n: string, v: string) => setValues((x) => ({ ...x, [n]: v }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [details, setDetails] = useState(false);
  // An app made at the service before is kept for it (and for its other services): only the sign-in is left then.
  const [client, setClient] = useState<{ callback: string; own: boolean } | null>(null);
  const [afresh, setAfresh] = useState(false);
  useEffect(() => {
    if (!oauth) return;
    api<{ callback: string; own: boolean }>(`/api/connections/${enc(a.id)}/client?origin=${enc(location.origin)}`).then(setClient, () => setClient({ callback: callbackAddress(a, location.origin), own: false }));
  }, [a, oauth]);

  const connected = async (c?: ConnectionView) => {
    toast(trWith('{0} is connected', serviceName(a)), 'ok');
    await useConn.getState().load();
    const now = c ?? useConn.getState().connections?.find((x) => x.id === a.id);
    if (now) onConnected(now);
  };
  const signin = useSignInWindow({ onDone: () => connected(), onFail: setError });

  const callback = client?.callback ?? callbackAddress(a, location.origin);
  const kept = setup && !!client?.own && !afresh;
  const steps = kept ? [] : connectSteps(a, callback);
  const rest = otherFields(a, steps);
  const refused = setup && !kept && callbackRefused(callback);
  const saved = (n: string): string | true | undefined => (n === 'key' ? conn?.hint : conn?.secretFields.includes(n) ? true : undefined);
  // A key the steps do not ask for (its entry names no page to get one from) has a field of its own.
  const key: StepInput | null = remoteKey && !steps.some((s) => s.inputs.some((i) => i.name === 'key')) ? { name: 'key', label: 'Key', secret: true, placeholder: 'Paste the key' } : null;
  const extra = [...rest.map(inputOf), ...(key ? [key] : [])];
  // Everything shown is needed, unless it is optional or saved from before.
  const missing = [...steps.flatMap((s) => s.inputs), ...extra].find((i) => !i.optional && !values[i.name]?.trim() && !(i.secret && saved(i.name)));
  const canGo = !busy && !signin.waiting && !missing;

  const go = async () => {
    if (!canGo) return;
    setBusy(true);
    setError('');
    const fields = Object.fromEntries((a.fields ?? []).map((f) => [f.name, values[f.name] ?? '']));
    try {
      if (!oauth) {
        const r = await post<{ connection: ConnectionView }>(`/api/connections/${enc(a.id)}`, { fields, ...(remoteKey ? { key: values.key ?? '' } : {}), test: a.server.transport === 'stdio' });
        await connected(r.connection);
        return;
      }
      const clientId = values.clientId?.trim();
      const r = await signin.start((outside) =>
        post<{ url?: string; flow?: string; connection?: ConnectionView }>(`/api/connections/${enc(a.id)}/oauth`, { fields, ...(outside ? { outside } : {}), ...(clientId ? { clientId, clientSecret: values.clientSecret?.trim() ?? '' } : {}) }),
      );
      if (r.connection) await connected(r.connection);
    } catch (e) {
      // The service does not let programs in by themselves: the client ID it wants goes under Details.
      if (e instanceof ApiError && e.status === 409) {
        if (kept) setAfresh(true);
        else if (!steps.length) setDetails(true);
      }
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const loading = setup && !client;
  const why = a.auth.type === 'oauth' && !kept ? a.auth.setup?.why : undefined;
  const help = a.auth.type !== 'none' && !hasSetup(a) && !steps.length ? a.auth.help : undefined;
  const button = oauth ? (conn && !setup ? 'Sign in again' : steps.length ? trWith('Sign in to {0}', name) : trWith('Continue to {0}', name)) : conn ? 'Save' : 'Connect';
  const plain = !steps.length && !kept;

  const body = (
    <div className="space-y-4 text-[13.5px]">
      {plain && !inPage && <p className="leading-relaxed text-fg-2">{a.description}</p>}
      {why && (
        <p className="leading-relaxed text-fg-2">
          <Marked text={why} />
        </p>
      )}
      {refused && (
        <div className="flex gap-2.5 rounded-xl border border-warn/30 bg-warn/8 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warn" />
          <p>
            <span translate="no">{trWith('{0} does not send people back to the address you have Hydor open at. Connect it on the computer Hydor runs on, or open Hydor at an https address first.', name)}</span>{' '}
            <a href="/guide/devices#reach-the-app-from-another-device" target="_blank" rel="noreferrer" className="text-accent hover:underline">
              How to get one
            </a>
          </p>
        </div>
      )}
      {loading ? (
        <Throbber className="text-fg-3" />
      ) : kept ? (
        <div className="flex gap-2.5 rounded-xl border border-line bg-bg-1 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <Info size={15} className="mt-0.5 shrink-0 text-info" />
          <div>
            <p translate="no">{trWith('Hydor still has what you made at {0}, so only the sign-in is left.', name)}</p>
            <button type="button" onClick={() => setAfresh(true)} className="mt-0.5 text-accent hover:underline">
              Set it up again
            </button>
          </div>
        </div>
      ) : steps.length > 0 ? (
        <Steps steps={steps.map((s) => ({ do: s.do, body: <StepBody s={s} values={values} set={set} saved={saved} onEnter={go} /> }))}>
          {oauth && (
            <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3">
              <span aria-hidden className="tnum grid size-7 place-items-center rounded-full bg-accent/15 text-[13px] font-semibold text-accent">{steps.length + 1}</span>
              <div className="min-w-0 space-y-1 pt-0.5">
                <h4 className="text-[14.5px] leading-snug font-semibold">Sign in</h4>
                <p className="text-[13px] leading-relaxed text-fg-2">Press the button below and allow Hydor.</p>
              </div>
            </li>
          )}
        </Steps>
      ) : (
        whatHappens(a, signin.place) && <p className="leading-relaxed text-fg-2">{whatHappens(a, signin.place)}</p>
      )}

      {extra.map((i) => (
        <Entry key={i.name} i={i} value={values[i.name] ?? ''} saved={saved(i.name)} onChange={(v) => set(i.name, v)} onEnter={go} />
      ))}
      {help && <p className="text-[12.5px] leading-snug text-fg-3">{help}</p>}

      {a.notes && (
        <p className="flex gap-2.5 rounded-xl border border-line bg-bg-1 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
          <Info size={15} className="mt-0.5 shrink-0 text-info" />
          <span>{a.notes}</span>
        </p>
      )}

      {signin.waiting && (
        <div className="flex items-center gap-2.5 rounded-xl bg-bg-2 px-3 py-2.5 text-[13px] text-fg-2">
          <Throbber className="shrink-0" />
          <span className="min-w-0 flex-1">Waiting for you to finish signing in…</span>
          <button type="button" onClick={signin.reopen} className="shrink-0 font-medium text-accent hover:underline">
            Open it again
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="flex gap-2 rounded-xl border border-err/30 bg-err/8 px-3 py-2 text-[13px] leading-snug text-err">
          <CircleAlert size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{error}</span>
        </p>
      )}
      {a.auth.type !== 'none' && (
        <p className="flex gap-2 text-[12.5px] leading-snug text-fg-3">
          <LockKeyhole size={14} className="mt-px shrink-0" />
          <span>{oauth ? 'Your sign-in stays encrypted on this computer, and agents never see it.' : 'The key stays encrypted on this computer, and agents never see it.'}</span>
        </p>
      )}

      <div className="border-t border-line">
        <button type="button" aria-expanded={details} onClick={() => setDetails((d) => !d)} className="flex w-full items-center gap-1.5 pt-3 text-left text-[12.5px] font-medium text-fg-3 hover:text-fg">
          <ChevronDown size={14} className={cx('transition-transform', details || '-rotate-90')} />
          <span>Details</span>
        </button>
        {details && (
          <div className="space-y-3 pt-3">
            <ServiceFacts a={a} />
            {oauth && !setup && (
              <div className="space-y-3 rounded-xl border border-line px-3 py-3">
                <p className="text-[12.5px] leading-snug text-fg-3">Some services want a client ID of your own. Make an app in their developer settings with this callback address, and enter its client ID here.</p>
                <CopyLine text={callback} label="Copy the address" />
                <Entry i={{ name: 'clientId', label: 'Client ID', secret: false, optional: true }} value={values.clientId ?? ''} onChange={(v) => set('clientId', v)} />
                <Entry i={{ name: 'clientSecret', label: 'Client secret', secret: true, optional: true }} value={values.clientSecret ?? ''} onChange={(v) => set('clientSecret', v)} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
  return {
    body,
    cancel: signin.cancel,
    button: (
      <Button variant="primary" onClick={go} disabled={!canGo || loading} title={missing ? tr(`Still needed: ${tr(missing.label)}`) : undefined}>
        {busy ? (oauth ? 'Opening…' : 'Connecting…') : button}
      </Button>
    ),
  };
}

function ServiceDialog({ a, onClose, onConnected }: { a: CatalogApp; onClose: () => void; onConnected?: (c: ConnectionView) => void }) {
  const { body, button, cancel } = useConnect(a, (c) => {
    onConnected?.(c);
    onClose();
  });
  const close = () => (cancel(), onClose());
  return (
    <Dialog
      open
      onClose={close}
      width={540}
      title={
        <span className="flex items-center gap-3">
          <AppIcon app={a} size={34} />
          <span translate="no" className="truncate">{trWith('Connect {0}', shortServiceName(a))}</span>
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          {button}
        </>
      }
    >
      {body}
    </Dialog>
  );
}

/** What the technically minded ask: what runs or answers, what agents call it, and who checked it. */
export function ServiceFacts({ a }: { a: CatalogApp }) {
  const row = 'grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px] leading-relaxed';
  return (
    <dl className="space-y-1">
      <div className={row}>
        <dt className="text-fg-3">{a.server.transport === 'stdio' ? 'Command' : 'Server'}</dt>
        <dd translate={a.server.transport === 'builtin' ? undefined : 'no'} className="min-w-0 font-mono break-all text-fg-2">{serverLine(a)}</dd>
      </div>
      <div className={row}>
        <dt className="text-fg-3">For agents</dt>
        <dd className="text-fg-2">
          <span>the MCP server</span> <code translate="no" className="font-mono">{a.id}</code>
        </dd>
      </div>
      <div className={row}>
        <dt className="text-fg-3">Checked</dt>
        <dd className="text-fg-2">{a.verified ? <span translate="no">{a.verified.date}</span> : 'Not checked yet'}</dd>
      </div>
      <div className={row}>
        <dt className="text-fg-3">Read more</dt>
        <dd className="flex flex-wrap gap-x-4">
          <a href={a.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
            <span>Website</span> <ExternalLink size={11} />
          </a>
          {a.docs && (
            <a href={a.docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
              <span>Documentation</span> <ExternalLink size={11} />
            </a>
          )}
        </dd>
      </div>
    </dl>
  );
}

export function ConnectDialog({ app, open, onClose, onConnected }: { app: CatalogApp | null; open: boolean; onClose: () => void; onConnected?: (c: ConnectionView) => void }) {
  if (!app || !open) return null;
  // Email has a form of its own: its accounts, an address and an app password each.
  if (app.server.transport === 'builtin') return <MailConnectDialog app={app} onClose={onClose} onConnected={onConnected} />;
  return <ServiceDialog key={app.id} a={app} onClose={onClose} onConnected={onConnected} />;
}
