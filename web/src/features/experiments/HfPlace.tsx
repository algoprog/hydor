// A Hugging Face Jobs place in Where runs go: its namespace (a user or an organization that pays), the vault key that
// holds its token (saved from here when it is missing), the default flavor (Check lists them with their prices), the
// image, the setup before each command and the dataset repository that carries runs' code and outputs.
import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { HF_DEFAULTS, usd, type ClusterSpec } from '@shared/experiments';
import { api, enc, patch, post } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { Button, cx, inputCls } from '../../components/ui';
import { SecretInput } from '../connections/ConnectDialog';
import { useConn } from '../connections/store';
import { tr } from '../../i18n/runtime';
import { fill } from './tryWords';

/** A flavor as Check gives it. */
interface Flavor {
  name: string;
  pretty: string;
  gpus: number;
  what: string;
  perHour: number;
  availability?: string;
}

interface HfCheck {
  ok: boolean;
  text: string;
  flavors?: Flavor[];
  namespaces?: string[];
}

/** The hosts a Hugging Face token may go to. */
const HOSTS = 'huggingface.co, hf.co';

const mono = cx(inputCls, 'font-mono text-[12.5px]');

/** The token: in the vault already (it can be replaced), or a box to save it there. */
function TokenRow({ name, onSaved }: { name: string; onSaved: () => void }) {
  const secrets = useConn((s) => s.secrets);
  const [value, setValue] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!secrets) void useConn.getState().load();
  }, [secrets]);
  const saved = secrets?.find((s) => s.name === name);
  const save = async () => {
    setBusy(true);
    try {
      if (saved) await patch(`/api/connections/secrets/${enc(name)}`, { value: value.trim() });
      else await post('/api/connections/secrets', { name, value: value.trim(), domains: HOSTS, note: 'Hugging Face token for Experiments (Hugging Face Jobs)' });
      toast(`${name} is in the vault`, 'ok');
      setValue('');
      setReplace(false);
      await useConn.getState().load();
      onSaved();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  if (saved && !replace)
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-fg-3">
        <CheckCircle2 size={14} className="shrink-0 text-ok" />
        <span>{saved.domains.length ? fill(tr('{0} is in the vault, for {1}.'), name, saved.domains.join(', ')) : fill(tr('{0} is in the vault, for no host yet: add huggingface.co to it in Keys.'), name)}</span>
        <button type="button" className="text-accent hover:underline" onClick={() => setReplace(true)}>
          Replace it
        </button>
      </p>
    );
  return (
    <div className="space-y-1">
      <span className="block text-fg-2">Your Hugging Face token</span>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SecretInput value={value} onChange={setValue} placeholder="hf_…" label="Your Hugging Face token" onEnter={() => value.trim() && !busy && void save()} />
        </div>
        <Button size="sm" variant="secondary" onClick={save} disabled={!value.trim() || busy}>
          {busy ? 'Saving…' : 'Save to the vault'}
        </Button>
      </div>
      <span className="block text-fg-3">{fill(tr('One that may write (huggingface.co/settings/tokens): it runs jobs and keeps runs’ code in a private dataset. It goes to the vault as {0}, for {1}, and is never shown again.'), name, HOSTS)}</span>
    </div>
  );
}

export function HfPlaceForm({ name, onAdded, onCancel }: { name: string; onAdded: (c: ClusterSpec) => void; onCancel: () => void }) {
  const [namespace, setNamespace] = useState('');
  const [tokenKey, setTokenKey] = useState<string>(HF_DEFAULTS.tokenKey);
  const [flavor, setFlavor] = useState<string>(HF_DEFAULTS.flavor);
  const [image, setImage] = useState('');
  const [setup, setSetup] = useState<string>(HF_DEFAULTS.setup);
  const [repo, setRepo] = useState('');
  const [check, setCheck] = useState<HfCheck | null>(null);
  const [busy, setBusy] = useState<'check' | 'add' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = tokenKey.trim() || HF_DEFAULTS.tokenKey;
  const tryIt = async () => {
    setBusy('check');
    setCheck(null);
    try {
      const r = await post<HfCheck>('/api/experiments/clusters/check', { kind: 'hf', namespace: namespace.trim(), tokenKey: key, flavor: flavor.trim() });
      setCheck(r);
      // The token's own user, when no namespace was given yet.
      if (!namespace.trim() && r.namespaces?.length) setNamespace(r.namespaces[0]);
    } catch (e) {
      setCheck({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };
  const add = async () => {
    setBusy('add');
    setError(null);
    try {
      const r = await post<{ cluster: ClusterSpec }>('/api/experiments/clusters', { name, kind: 'hf', namespace: namespace.trim(), tokenKey: key, flavor: flavor.trim(), image: image.trim(), setup, repo: repo.trim() });
      if (check) await post('/api/experiments/clusters/check', { id: r.cluster.id }).catch(() => {});
      onAdded(r.cluster);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const listed = check?.flavors ?? [];
  return (
    <>
      <p className="leading-relaxed text-fg-3">
        Each run is one job on Hugging Face’s hardware, paid by the hour from the namespace’s account. Its code goes there from this computer’s git repository, its log and metrics come back as it runs, and what it writes in its own folder comes back when it ends.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-fg-2">Namespace</span>
          <input value={namespace} onChange={(e) => setNamespace(e.target.value.trim())} placeholder="your user name or organization" spellCheck={false} className={mono} />
        </label>
        <label className="block">
          <span className="mb-1 block text-fg-2">Token key</span>
          <input value={tokenKey} onChange={(e) => setTokenKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} spellCheck={false} className={mono} />
          <span className="mt-1 block text-fg-3">The name of the key in the vault that holds the token.</span>
        </label>
      </div>
      <TokenRow name={key} onSaved={() => void tryIt()} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-fg-2">Default flavor</span>
          {listed.length ? (
            <select value={flavor} onChange={(e) => setFlavor(e.target.value)} className={mono}>
              {!listed.some((f) => f.name === flavor) && <option value={flavor}>{flavor}</option>}
              {listed.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name} · {f.what} · {usd(f.perHour)}/h
                </option>
              ))}
            </select>
          ) : (
            <input value={flavor} onChange={(e) => setFlavor(e.target.value.trim())} placeholder={HF_DEFAULTS.flavor} spellCheck={false} className={mono} />
          )}
          <span className="mt-1 block text-fg-3">What a run gets unless it names another. Check lists them with their prices.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-fg-2">Repository</span>
          <input value={repo} onChange={(e) => setRepo(e.target.value.trim())} placeholder={`${namespace || 'namespace'}/hydor-runs`} spellCheck={false} className={mono} />
          <span className="mt-1 block text-fg-3">A private dataset for runs’ code and outputs, made when it is missing.</span>
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-fg-2">Docker image</span>
        <input value={image} onChange={(e) => setImage(e.target.value.trim())} placeholder={HF_DEFAULTS.image} spellCheck={false} className={mono} />
        <span className="mt-1 block text-fg-3">One with Python, which runs its code.</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-fg-2">Setup command</span>
        <textarea value={setup} onChange={(e) => setSetup(e.target.value)} rows={2} spellCheck={false} className={cx(inputCls, 'h-auto py-2 font-mono text-[12px]')} />
        <span className="mt-1 block text-fg-3">Run in the code’s folder before each run’s command.</span>
      </label>
      {check && (
        <div className={cx('space-y-1 rounded-lg px-3 py-2 leading-relaxed', check.ok ? 'bg-ok/10 text-ok' : 'bg-err/10 text-err')}>
          <p className="flex items-start gap-2">
            {check.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" /> : <XCircle size={15} className="mt-0.5 shrink-0" />}
            <span>{check.text.replace(/ Flavors: .*$/, '')}</span>
          </p>
          {listed.length > 0 && (
            <ul className="max-h-40 overflow-auto text-[12px] text-fg-2">
              {listed.map((f) => (
                <li key={f.name} className="flex gap-2">
                  <span translate="no" className="w-36 shrink-0 font-mono">
                    {f.name}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-fg-3">{f.what}</span>
                  <span className="shrink-0 tabular-nums">{usd(f.perHour)}/h</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && <p className="rounded-lg bg-err/10 px-3 py-2 leading-relaxed text-err">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="secondary" onClick={tryIt} disabled={!!busy}>
          {busy === 'check' ? 'Checking…' : 'Check'}
        </Button>
        <Button size="sm" variant="primary" onClick={add} disabled={!name.trim() || !namespace.trim() || !!busy}>
          {busy === 'add' ? 'Adding…' : 'Add'}
        </Button>
      </div>
    </>
  );
}

/** For hours given as typed: a number above 0, else none. */
const hoursOf = (s: string) => (Number(s) > 0 ? Number(s) : 0);

/**
 * New run's flavor and time limit on a Hugging Face Jobs place, with what the run may cost: at most its hours times
 * its flavor's price, or that price an hour until it ends.
 */
export function FlavorField({ place, flavor, onFlavor, hours, onHours, runs = 1 }: { place: ClusterSpec; flavor: string; onFlavor: (v: string) => void; hours: string; onHours: (v: string) => void; runs?: number }) {
  const [list, setList] = useState<{ of: string; flavors: Flavor[]; flavor: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setFailed(null);
    api<{ flavors: Flavor[]; flavor: string }>(`/api/experiments/clusters/${enc(place.id)}/flavors`)
      .then((r) => live && setList({ of: place.id, ...r }))
      .catch((e) => live && setFailed((e as Error).message));
    return () => {
      live = false;
    };
  }, [place.id]);
  const def = place.flavor ?? HF_DEFAULTS.flavor;
  const flavors = list?.of === place.id ? list.flavors : [];
  const chosen = flavor || def;
  const price = flavors.find((f) => f.name === chosen)?.perHour;
  const h = hoursOf(hours);
  const many = runs > 1;
  return (
    <div className="space-y-1.5">
      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <label className="block">
          <span className="mb-1 block text-fg-2">Flavor</span>
          {flavors.length ? (
            <select value={flavor} onChange={(e) => onFlavor(e.target.value)} className={cx(inputCls, 'pr-8 font-mono text-[12.5px]')}>
              <option value="">
                {def} (the place’s)
              </option>
              {flavor && !flavors.some((f) => f.name === flavor) && <option value={flavor}>{flavor}</option>}
              {flavors.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name} · {f.what} · {usd(f.perHour)}/h
                </option>
              ))}
            </select>
          ) : (
            <input value={flavor} onChange={(e) => onFlavor(e.target.value.trim())} placeholder={def} spellCheck={false} className={mono} />
          )}
        </label>
        <label className="block">
          <span className="mb-1 block text-fg-2">Time limit (hours)</span>
          <input value={hours} onChange={(e) => onHours(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={cx(inputCls, 'tnum')} />
        </label>
      </div>
      <p className="text-[12px] leading-relaxed text-fg-3">
        {price === undefined
          ? failed
            ? fill(tr('Its price could not be read now: {0}'), failed)
            : tr('Paid by the hour from your Hugging Face account.')
          : h
            ? many
              ? fill(tr('At most {0} ({1} runs × {2} h at {3} an hour).'), usd(price * h * runs), runs, h, usd(price))
              : fill(tr('At most {0} ({1} h at {2} an hour).'), usd(price * h), h, usd(price))
            : fill(tr(many ? 'No time limit: about {0} an hour each until they end. Give one: it is the most a run can cost.' : 'No time limit: about {0} an hour until it ends. Give one: it is the most a run can cost.'), usd(price))}
      </p>
    </div>
  );
}
