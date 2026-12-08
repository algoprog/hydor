// Runs on → In the cloud on the start page: where the session runs (this computer, or a cloud box at a provider you have a
// key for), the provider and size with its price per hour, and the dialog that shows that price again, with what goes to
// the box and how its changes come back, before anything starts. Pressing Start there starts the box; the dialog follows
// its steps and opens the session on the box once it runs. Nothing starts anywhere without that dialog.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Cloud, KeyRound, Monitor } from 'lucide-react';
import { BOX_STEP_LABEL, perHour, type BoxView, type CloudProviderView, type CloudQuote, type CloudSize, type CloudStartBody } from '@shared/cloud';
import type { KeysCardView } from '@shared/keys';
import { tr } from '../../i18n/runtime';
import { api, ApiError, del, enc, post } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { machinePath } from '../../lib/machine';
import { go, sessionPath } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { Button, cx, Dialog, MenuLabel, MenuSep, OptionRow, Throbber } from '../../components/ui';
import { KeysCard } from '../connections/KeysCard';
import { Select } from '../settings/kit';
import { useCloud, type CloudPick } from './useCloud';

const hourly = (s: CloudSize) => tr(`${perHour(s.usdPerHour)} an hour`);

/** Billing and the longest a box lives, in a few words. */
export function billingWords(p: Pick<CloudProviderView, 'billing' | 'maxHours'>): string {
  const b = p.billing === 'hour' ? tr('billed by each hour begun') : tr('billed by the second');
  return p.maxHours ? tr(`${b}, ${p.maxHours} hours at most`) : b;
}

// ---- the keys card ----------------------------------------------------------------------------------------------------

/** A provider's keys card in a dialog: saved in the vault for Hydor's server alone. */
export function CloudKeysDialog({ provider, replace, onClose }: { provider: { id: string; name: string } | null; replace?: boolean; onClose: () => void }) {
  const [card, setCard] = useState<KeysCardView | null>(null);
  useEffect(() => {
    setCard(null);
    if (!provider) return;
    post<{ card: KeysCardView }>(`/api/cloud/providers/${enc(provider.id)}/keys`, { replace: !!replace }).then(
      (r) => setCard(r.card),
      (e) => (toastError(e), onClose()),
    );
  }, [provider?.id, replace]);
  if (!provider) return null;
  return (
    <Dialog open onClose={onClose} bare width={640} label={tr(`${provider.name} key`)}>
      {card ? (
        <KeysCard id={card.id} initial={card} embedded onClose={onClose} />
      ) : (
        <div className="flex justify-center py-14 text-fg-3">
          <Throbber size={24} />
        </div>
      )}
    </Dialog>
  );
}

// ---- Runs on: where -----------------------------------------------------------------------------------------------------

/** The rows under Runs on: this computer, or in the cloud (which opens the provider and size). */
function Where({ pick, onLocal, onCloud }: { pick: CloudPick | null; onLocal: () => void; onCloud: () => void }) {
  return (
    <>
      <MenuSep />
      <MenuLabel>Where it runs</MenuLabel>
      <OptionRow icon={<Monitor size={15} />} label="This computer" hint="Your folders and programs here" selected={!pick} onClick={onLocal} />
      <OptionRow
        icon={<Cloud size={15} />}
        label="In the cloud"
        hint={pick ? tr(`${pick.providerName} · ${pick.size.label} · ${hourly(pick.size)}`) : tr('A machine of its own at Hetzner Cloud, Modal or E2B, removed when done')}
        selected={!!pick}
        onClick={onCloud}
      />
    </>
  );
}

/** The provider and size, each with its price per hour; a provider without a key offers its keys card instead. */
function PickDialog({ open, pick, onPick, onClose }: { open: boolean; pick: CloudPick | null; onPick: (p: CloudPick) => void; onClose: () => void }) {
  const { v, error, reload } = useCloud(open);
  const [provider, setProvider] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [keysFor, setKeysFor] = useState<CloudProviderView | null>(null);
  const withKey = v?.providers.filter((p) => p.hasKey) ?? [];
  // What was picked before, else the provider used last, else the first with a key.
  useEffect(() => {
    if (!open || !v) return;
    const p = withKey.find((x) => x.id === (provider ?? pick?.provider ?? v.settings.provider)) ?? withKey[0];
    if (p && p.id !== provider) {
      setProvider(p.id);
      setSize(pick?.provider === p.id ? pick.size.id : (p.size ?? null));
    }
  }, [open, v]);
  const cur = withKey.find((p) => p.id === provider);
  const sz = cur?.sizes.find((s) => s.id === size) ?? cur?.sizes[0];
  const choose = (p: CloudProviderView) => (setProvider(p.id), setSize(p.size ?? p.sizes[0]?.id ?? null));
  const saveLocation = async (loc: string) => {
    try {
      await api('/api/cloud/settings', { method: 'PUT', body: { hetznerLocation: loc } });
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <>
      <Dialog
        open={open && !keysFor}
        onClose={onClose}
        title="In the cloud"
        width={560}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!cur || !sz} onClick={() => cur && sz && onPick({ provider: cur.id, providerName: cur.name, size: sz })}>
              {sz ? tr(`Use it · ${hourly(sz)}`) : 'Use it'}
            </Button>
          </>
        }
      >
        {!v ? (
          error ? <p className="text-[13px] text-err">{error}</p> : <Throbber className="text-fg-3" />
        ) : (
          <div className="space-y-4">
            <p className="text-[13px] leading-snug text-fg-3">
              The session runs on a machine of its own at your provider, with Hydor installed there. Its changes come back here as a branch or a patch, and the box is removed once the session has been idle for {v.settings.idleMinutes} minutes.
            </p>
            <div className="space-y-1.5" role="radiogroup" aria-label="Provider">
              {v.providers.map((p) => (
                <div key={p.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 ring-1', cur?.id === p.id ? 'bg-bg-2 ring-accent' : 'ring-line')} data-provider={p.id}>
                  <button type="button" role="radio" aria-checked={cur?.id === p.id} disabled={!p.hasKey} onClick={() => choose(p)} className="min-w-[min(100%,14rem)] flex-1 text-left disabled:cursor-default">
                    <span className="block text-[13.5px] font-medium text-fg">{p.name}</span>
                    <span className="block text-[12px] leading-snug text-fg-3">{p.about}</span>
                    {p.error && <span className="block text-[12px] text-warn">{p.error}</span>}
                  </button>
                  {!p.hasKey && (
                    <Button size="sm" variant="secondary" icon={<KeyRound size={14} />} onClick={() => setKeysFor(p)}>
                      Add key
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {cur && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-fg-2">Size and price</span>
                  <span className="text-[12px] text-fg-3">{billingWords(cur)}</span>
                </div>
                {cur.regions && cur.region && (
                  <div className="flex items-center gap-2 text-[12.5px] text-fg-3">
                    Location
                    <Select label="Location" value={cur.region} options={cur.regions.map((r) => ({ value: r.id, label: r.label }))} onChange={(x) => void saveLocation(x)} />
                  </div>
                )}
                <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Size">
                  {cur.sizes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={sz?.id === s.id}
                      onClick={() => setSize(s.id)}
                      className={cx('flex items-start justify-between gap-2 rounded-lg px-3 py-2 text-left ring-1 transition-colors hover:bg-bg-2', sz?.id === s.id ? 'bg-bg-2 ring-accent' : 'ring-line')}
                    >
                      <span className="min-w-0">
                        <span className="block text-[13px] text-fg">{s.label}</span>
                        <span className="block text-[11.5px] text-fg-3" translate="no">
                          {s.id}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="tnum block text-[13px] font-semibold text-fg">{perHour(s.usdPerHour)}</span>
                        <span className="block text-[11px] text-fg-3">{s.price && s.price.currency !== 'USD' ? tr(`${s.price.perHour.toFixed(4)} ${s.price.currency} an hour`) : 'an hour'}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!withKey.length && <p className="text-[13px] text-fg-3">Add a key for one provider to see its sizes and prices. It stays in the vault, for Hydor's server alone: no agent can use it.</p>}
          </div>
        )}
      </Dialog>
      <CloudKeysDialog provider={keysFor} onClose={() => (setKeysFor(null), reload())} />
    </>
  );
}

// ---- the start ----------------------------------------------------------------------------------------------------------

type Start = CloudStartBody['start'] & { attachments: number; onStarted: () => void };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-0.5 py-1.5 text-[13px] leading-snug max-sm:grid-cols-1">
      <span className="text-fg-3">{label}</span>
      <span className="min-w-0 text-fg-2">{children}</span>
    </div>
  );
}

/** What the start would send and cost, shown before anything starts; then the box's steps until its session opens. */
function StartDialog({ start, pick, onClose }: { start: Start | null; pick: CloudPick | null; onClose: () => void }) {
  const [quote, setQuote] = useState<CloudQuote | null>(null);
  const [error, setError] = useState('');
  const [box, setBox] = useState<BoxView | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const opened = useRef(false);
  const load = () => {
    if (!start || !pick) return;
    setQuote(null);
    setError('');
    post<{ quote: CloudQuote }>('/api/cloud/quote', { provider: pick.provider, size: pick.size.id, cwd: start.cwd, agent: start.agent, acpAgent: start.acpAgent }).then(
      (r) => setQuote(r.quote),
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  };
  useEffect(() => {
    setBox(null);
    opened.current = false;
    load();
  }, [start, pick?.provider, pick?.size.id]);
  // The box's steps, as the server says they change (and every few seconds, for the time on them).
  const follow = () => box && api<{ box: BoxView }>(`/api/cloud/boxes/${enc(box.id)}`).then((r) => setBox(r.box), () => {});
  useFeatureEvent('cloud', () => void follow());
  useEffect(() => {
    if (!box || box.state === 'removed') return;
    const t = setInterval(() => (setNow(Date.now()), void follow()), 3000);
    return () => clearInterval(t);
  }, [box?.id, box?.state]);
  useEffect(() => {
    if (box?.state === 'ready' && box.machine && box.session && !opened.current) {
      opened.current = true;
      start?.onStarted();
      location.href = machinePath(box.machine, sessionPath(box.session));
    }
  }, [box?.state]);
  if (!start || !pick) return null;
  const go1 = async () => {
    if (!quote) return;
    setBusy(true);
    setError('');
    try {
      const { attachments: _a, onStarted: _o, ...s } = start;
      const r = await post<{ box: BoxView }>('/api/cloud/boxes', { provider: quote.provider, size: quote.size.id, seenUsdPerHour: quote.size.usdPerHour, start: s } satisfies CloudStartBody);
      setBox(r.box);
    } catch (e) {
      // The price changed since it was shown: it is shown again, and nothing started.
      if (e instanceof ApiError && e.status === 409 && typeof e.data?.usdPerHour === 'number') load();
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (!box) return onClose();
    try {
      await del(`/api/cloud/boxes/${enc(box.id)}?discard=1`);
    } catch (e) {
      toastError(e);
    }
    onClose();
  };
  const f = quote?.folder;
  const back = !f ? 'Nothing: the session starts in an empty folder' : f.git ? tr(`As a branch in this repository, cloud/…, beside ${f.branch ?? 'its branch'}: your files here do not change`) : 'As a patch to download in Settings → Cloud: your files here do not change';
  const started = !!box;
  const failed = box?.state === 'removed';
  const stepAt = box ? box.steps.indexOf(box.step ?? box.steps[0]) : -1;
  return (
    <Dialog
      open
      onClose={onClose}
      title={started ? tr(`Starting on ${pick.providerName}`) : 'Start in the cloud'}
      width={540}
      footer={
        started ? (
          <>
            {!failed && (
              <Button variant="ghost" onClick={() => void stop()}>
                Stop and remove it
              </Button>
            )}
            <Button variant={failed ? 'primary' : 'secondary'} onClick={onClose}>
              Close
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!quote || busy || !!quote.budget || !!quote.folder?.tooBig} onClick={() => void go1()} data-cloud-start>
              {quote ? tr(`Start the box · ${hourly(quote.size)}`) : 'Start the box'}
            </Button>
          </>
        )
      }
    >
      {!started ? (
        !quote ? (
          error ? <p className="text-[13px] text-err">{error}</p> : <Throbber className="text-fg-3" />
        ) : (
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-bg-2 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[14px] font-medium text-fg">{quote.providerName}</span>
                <span className="block text-[12.5px] text-fg-3">{quote.size.label}</span>
              </span>
              <span className="text-right">
                <span className="tnum block text-[22px] font-semibold text-fg" data-price>
                  {perHour(quote.size.usdPerHour)}
                </span>
                <span className="block text-[12px] text-fg-3">{quote.size.price && quote.size.price.currency !== 'USD' ? tr(`an hour (${quote.size.price.perHour.toFixed(4)} ${quote.size.price.currency})`) : 'an hour'}</span>
              </span>
            </div>
            <Fact label="Removed">{quote.maxHours ? tr(`When its session has been idle for ${quote.idleMinutes} minutes, or after ${quote.maxHours} hours at most`) : tr(`When its session has been idle for ${quote.idleMinutes} minutes, or when you remove it`)}</Fact>
            <Fact label="Sends">
              {!f ? 'No folder: an empty one there' : f.git ? tr(`${f.branch ?? 'This repository'} at its last commit ${f.commit ?? ''}`) : f.tooBig ? 'This folder is more than 300 MB: pick a smaller one' : tr(`This folder (${f.mb ?? 0} MB, without node_modules and the like)`)}
              {f?.git && !!f.uncommitted && <span className="block text-warn">{f.uncommitted === 1 ? tr('1 change not committed stays here: commit it first to send it') : tr(`${f.uncommitted} changes not committed stay here: commit them first to send them`)}</span>}
              {start.attachments > 0 && <span className="block text-warn">Attached files stay here: the box gets your message only.</span>}
            </Fact>
            <Fact label="Comes back">{back}</Fact>
            <Fact label="Signs in">{quote.signIn && 'key' in quote.signIn ? (quote.signIn.key === 'OpenRouter' ? 'Custom gets your OpenRouter key from Settings → Models' : 'Claude Code gets your API key from Settings → Accounts, kept on the box for it alone') : (quote.signIn?.none ?? '')}</Fact>
            <Fact label="Counts">Its hours count toward your daily and monthly budgets.</Fact>
            {quote.budget && <p className="mt-2 text-[13px] text-err">{quote.budget}</p>}
            {error && <p className="mt-2 text-[13px] text-err">{error}</p>}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <ol className="space-y-1.5">
            {box.steps.map((s, i) => {
              const done = box.state === 'ready' || (!failed && i < stepAt);
              const on = !failed && box.state === 'starting' && i === stepAt;
              return (
                <li key={s} className={cx('flex items-start gap-2.5 text-[13.5px]', done ? 'text-fg-2' : on ? 'text-fg' : 'text-fg-3')} data-step={s}>
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">{done ? <Check size={14} className="text-ok" strokeWidth={2.5} /> : on ? <Throbber size={13} /> : <span className="size-1.5 rounded-full bg-fg-4" />}</span>
                  <span className="min-w-0">
                    <span className={cx('block', on && 'font-medium')}>{tr(BOX_STEP_LABEL[s])}</span>
                    {on && box.note && <span className="block truncate text-[12px] text-fg-3">{box.note}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          {failed ? (
            <p className="text-[13px] text-err">{box.error ?? 'It did not start'}. The box was removed.</p>
          ) : (
            <p className="text-[12.5px] leading-snug text-fg-3">
              {tr(`${Math.max(0, Math.round((now - box.createdAt) / 1000))} s so far.`)} The first box of a version takes several minutes while Hydor is installed. You can close this: the box keeps starting, and Settings → Cloud shows it.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

/**
 * The start page's part of cloud boxes: the rows under Runs on, a mark on its chip while In the cloud is picked, and the
 * dialogs. `begin` replaces the start on this computer while a box is picked.
 */
export function useCloudStart(enabled: boolean) {
  const [pick, setPick] = useState<CloudPick | null>(null);
  const [picking, setPicking] = useState(false);
  const [start, setStart] = useState<Start | null>(null);
  const on = enabled && !!pick;
  return useMemo(
    () => ({
      on,
      badge: on ? (
        <span className="inline-flex items-center gap-1 text-fg-2" title={tr(`In the cloud: ${pick!.providerName}, ${hourly(pick!.size)}`)} data-cloud-chip data-i18n="cloud">
          <Cloud size={12.5} />
          <span className="max-sm:hidden">Cloud</span>
        </span>
      ) : undefined,
      more: enabled ? (close: () => void) => <Where pick={pick} onLocal={() => (setPick(null), close())} onCloud={() => (close(), setPicking(true))} /> : undefined,
      begin: (s: Start) => setStart(s),
      dialogs: (
        <>
          <PickDialog open={picking} pick={pick} onPick={(p) => (setPick(p), setPicking(false))} onClose={() => setPicking(false)} />
          <StartDialog start={start} pick={pick} onClose={() => setStart(null)} />
        </>
      ),
    }),
    [on, enabled, pick, picking, start],
  );
}

/** Opens Settings → Cloud. */
export const openCloudSettings = () => go('/settings?s=cloud');
