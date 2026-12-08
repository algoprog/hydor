// Settings → Cloud: a key for each provider (kept in the vault for Hydor's server alone), Hetzner's location, how long an
// idle box is kept, whether a box's agent is signed in from here, and the boxes: those running, with what each has cost,
// and those removed, with why and where their changes came back.
import { useState } from 'react';
import { Cloud, KeyRound } from 'lucide-react';
import { IDLE_CHOICES, perHour, type BoxView, type CloudProviderView } from '@shared/cloud';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { del, enc, post, put } from '../../lib/api';
import { machinePath } from '../../lib/machine';
import { sessionPath } from '../../lib/nav';
import { toast, toastError } from '../../lib/store';
import { Button, cx, inputCls, MenuItem, Switch, Throbber, useConfirm } from '../../components/ui';
import { EmptyRow, Group, MoreMenu, Notice, Row, Select, Stack } from '../settings/kit';
import { billingWords, CloudKeysDialog } from './CloudStart';
import { useCloud } from './useCloud';

const money = (usd: number) => (usd < 0.01 ? tr('under $0.01') : `$${usd.toFixed(2)}`);
const time = (t: number) => new Date(t).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const mins = (ms: number) => Math.max(0, Math.round(ms / 60_000));

const STATE: Record<BoxView['state'], string> = {
  starting: 'Starting',
  ready: 'Running',
  bringing: 'Bringing the changes back',
  removing: 'Being removed',
  removed: 'Removed',
  failed: 'Did not start',
};
const WHY: Record<NonNullable<BoxView['end']>, string> = {
  idle: 'its session was idle',
  deleted: 'its session was deleted',
  asked: 'you removed it',
  unknown: 'this app no longer knew it',
  ended: 'its provider’s time was nearly up',
  failed: 'it did not start',
  restart: 'the app stopped while it was busy',
  gone: 'it could no longer be reached',
};

function Provider({ p, region, onKeys, onForget, onRegion }: { p: CloudProviderView; region?: string; onKeys: (replace: boolean) => void; onForget: () => void; onRegion: (r: string) => void }) {
  const cheapest = p.sizes.length ? Math.min(...p.sizes.map((s) => s.usdPerHour)) : null;
  return (
    <Row
      label={p.name}
      hint={
        <span className="block">
          <span className="block">{p.about}</span>
          {p.hasKey ? (
            cheapest != null && <span className="block text-fg-3">{tr(`${p.sizes.length} sizes, from ${perHour(cheapest)} an hour; ${billingWords(p)}`)}</span>
          ) : (
            <span className="block text-fg-3">No key: nothing is offered.</span>
          )}
          {p.error && <span className="block text-warn">{p.error}</span>}
        </span>
      }
      control={
        <span className="flex flex-wrap items-center gap-1.5" data-provider={p.id}>
          {p.hasKey && p.regions && region && <Select label="Location" value={region} options={p.regions.map((r) => ({ value: r.id, label: r.label }))} onChange={onRegion} width={240} />}
          {p.hasKey ? (
            <MoreMenu label={tr(`${p.name} key`)}>
              {(close) => (
                <>
                  <MenuItem icon={<KeyRound size={14} />} onClick={() => (close(), onKeys(true))}>
                    Replace key
                  </MenuItem>
                  <MenuItem danger onClick={() => (close(), onForget())}>
                    Forget key
                  </MenuItem>
                </>
              )}
            </MoreMenu>
          ) : (
            <Button size="sm" variant="secondary" icon={<KeyRound size={14} />} onClick={() => onKeys(false)}>
              Add key
            </Button>
          )}
        </span>
      }
    />
  );
}

function Box({ b, onBack, onRemove }: { b: BoxView; onBack: () => void; onRemove: (discard: boolean) => void }) {
  const live = b.state !== 'removed' && b.state !== 'failed';
  const idle = b.lastActive ? mins(Date.now() - b.lastActive) : 0;
  const back = b.back;
  return (
    <Row
      icon={<Cloud size={16} className={live ? 'text-accent' : 'text-fg-3'} />}
      label={<span translate="no">{b.name}</span>}
      hint={
        <span className="block" data-box={b.id} data-state={b.state}>
          <span className="block">
            {tr(`${b.providerName} · ${b.size.label} · ${perHour(b.size.usdPerHour)} an hour`)}
            {b.region ? ` · ${b.region}` : ''}
          </span>
          {live ? (
            <span className="block text-fg-3">
              {tr(STATE[b.state])}
              {b.state === 'starting' && b.note ? `: ${b.note}` : ''}
              {b.state === 'ready' ? tr(` · ${money(b.costUsd)} so far · idle ${idle} of ${b.idleMinutes} minutes`) : ''}
              {b.endsAt ? tr(` · its provider ends it ${time(b.endsAt)}`) : ''}
            </span>
          ) : (
            <span className="block text-fg-3">{tr(`Removed ${time(b.endedAt ?? b.createdAt)}: ${WHY[b.end ?? 'asked']} · cost ${money(b.costUsd)}`)}</span>
          )}
          {back?.kind === 'branch' && <span className="block text-fg-2">{tr(`Changes on the branch ${back.branch} (${back.commits} commits) in ${back.repo}`)}</span>}
          {back?.kind === 'patch' && (
            <span className="block text-fg-2">
              {tr(`Changes in a patch of ${back.files} files: `)}
              <a className="text-accent hover:underline" href={`/api/cloud/boxes/${enc(b.id)}/patch`} download>
                Download the patch
              </a>
            </span>
          )}
          {back?.kind === 'none' && <span className="block text-fg-3">{back.why}</span>}
          {b.error && <span className={cx('block', b.end === 'failed' || live ? 'text-warn' : 'text-fg-3')}>{b.error}</span>}
        </span>
      }
      control={
        live ? (
          <span className="flex items-center gap-1.5">
            {b.state === 'ready' && b.machine && b.session && (
              <Button size="sm" variant="secondary" onClick={() => (location.href = machinePath(b.machine!, sessionPath(b.session!)))}>
                Open
              </Button>
            )}
            <MoreMenu label={tr(`Box ${b.name}`)}>
              {(close) => (
                <>
                  {b.state === 'ready' && (
                    <MenuItem onClick={() => (close(), onBack())}>Bring the changes back now</MenuItem>
                  )}
                  <MenuItem onClick={() => (close(), onRemove(false))}>Bring the changes back and remove it</MenuItem>
                  <MenuItem danger onClick={() => (close(), onRemove(true))}>
                    Remove it without its changes
                  </MenuItem>
                </>
              )}
            </MoreMenu>
          </span>
        ) : undefined
      }
    />
  );
}

/** A euro in dollars, typed: kept as it is left or on Enter. */
function Rate({ value, onSave }: { value: number; onSave: (n: number) => void }) {
  const [v, setV] = useState(String(value));
  const save = () => {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n) && n !== value) onSave(n);
  };
  return <input aria-label="A euro in dollars" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={cx(inputCls, '!h-8 w-24 text-[13px]')} />;
}

export function CloudSettingsBody() {
  const { v, error, reload } = useCloud();
  const [keys, setKeys] = useState<{ p: CloudProviderView; replace: boolean } | null>(null);
  const [ask, confirmNode] = useConfirm();
  if (!v) return error ? <Notice tone="err">{error}</Notice> : <Throbber className="text-fg-3" />;
  const save = async (body: Record<string, unknown>) => {
    try {
      await put('/api/cloud/settings', body);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const forget = async (p: CloudProviderView) => {
    if (!(await ask({ title: tr(`Forget the ${p.name} key?`), body: 'It is removed from the vault. Nothing is offered there until you add a key again.', confirm: 'Forget it', danger: true }))) return;
    try {
      await del(`/api/cloud/providers/${enc(p.id)}/keys`);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const bringBack = async (b: BoxView) => {
    try {
      const r = await post<{ box: BoxView }>(`/api/cloud/boxes/${enc(b.id)}/back`);
      toast(r.box.back?.kind === 'branch' ? tr(`Changes on the branch ${r.box.back.branch}`) : r.box.back?.kind === 'patch' ? 'Changes in a patch: download it from the box’s line' : (r.box.back?.why ?? 'Nothing came back'), 'ok');
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const remove = async (b: BoxView, discard: boolean) => {
    if (discard && !(await ask({ title: tr(`Remove ${b.name} without its changes?`), body: 'The box is removed at once, with whatever its session changed there.', confirm: 'Remove it', danger: true }))) return;
    try {
      await del(`/api/cloud/boxes/${enc(b.id)}${discard ? '?discard=1' : ''}`);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const live = v.boxes.filter((b) => b.state !== 'removed' && b.state !== 'failed');
  const ended = v.boxes.filter((b) => b.state === 'removed' || b.state === 'failed');
  return (
    <Stack>
      <Group title="Providers" hint="Start a session on one with Runs on → In the cloud on the start page. Each key stays in the vault for Hydor's server alone: no agent can use it.">
        {v.providers.map((p) => (
          <Provider key={p.id} p={p} region={p.region} onKeys={(replace) => setKeys({ p, replace })} onForget={() => void forget(p)} onRegion={(r) => void save({ hetznerLocation: r })} />
        ))}
      </Group>
      <Group title="Boxes running" hint="Each is a machine in the sidebar and Settings → Machines while it runs.">
        {live.length ? live.map((b) => <Box key={b.id} b={b} onBack={() => void bringBack(b)} onRemove={(d) => void remove(b, d)} />) : <EmptyRow>No box is running.</EmptyRow>}
      </Group>
      <Group title="When a box goes">
        <Row
          label="Remove a box when its session has been idle for"
          hint="Its changes come back first. A box also goes when you delete its session, when you take its machine out of Settings → Machines, and when this app starts and finds a box of its own it no longer knows."
          control={<Select label="Remove a box when its session has been idle for" value={String(v.settings.idleMinutes)} options={IDLE_CHOICES.map((m) => ({ value: String(m), label: m < 60 ? tr(`${m} minutes`) : m === 60 ? '1 hour' : tr(`${m / 60} hours`) }))} onChange={(m) => void save({ idleMinutes: Number(m) })} width={200} />}
        />
        <Row
          label="Sign the box’s agent in from here"
          hint="Claude Code gets your API key from Settings → Accounts, and Custom your OpenRouter key, kept on the box for it alone. Off: you sign in on the box."
          control={<Switch label="Sign the box’s agent in from here" on={v.settings.signIn} onChange={(on) => void save({ signIn: on })} />}
        />
        <Row label="A euro in dollars" hint="Hetzner bills in euros: its prices are shown, and count toward your budgets, at this rate." control={<Rate value={v.settings.eurUsd} onSave={(n) => void save({ eurUsd: n })} />} />
      </Group>
      {!!ended.length && (
        <Group title="Removed boxes" hint="The last 40, with what each cost and where its changes came back.">
          {ended.map((b) => (
            <Box key={b.id} b={b} onBack={() => {}} onRemove={() => {}} />
          ))}
        </Group>
      )}
      <CloudKeysDialog provider={keys ? { id: keys.p.id, name: keys.p.name } : null} replace={keys?.replace} onClose={() => (setKeys(null), reload())} />
      {confirmNode}
    </Stack>
  );
}
