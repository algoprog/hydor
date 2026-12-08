import { useEffect, useState } from 'react';
import { Brain, Check, ChevronRight, Cpu, Download, ExternalLink, Eye, HardDrive, KeyRound, Lock, MemoryStick, Pencil, Play, Plug, Plus, Search, Square, Trash2, Wrench, X } from 'lucide-react';
import type { EndpointModelCaps, HfInspect, HfModel, HfSort, LocalModel, ModelFit, ModelsState, OpenRouterModel, OpenRouterSort } from '@shared/types';
import type { LocalPickView } from '@shared/model-picks';
import { api, post, put } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { go } from '../../lib/nav';
import { live } from '../../lib/ws';
import { Button, cx, Dialog, IconButton, inputCls, MenuItem, Throbber, useConfirm } from '../../components/ui';
import { EffortLevels } from './EffortLevels';
import { EmptyRow, Group, MoreMenu, Row, Select, Stack } from './kit';
import { HelperModel } from './HelperModel';
import { TiersSection } from './TiersSection';
import { LOCALE } from '../../i18n/locale';

const GiB = 1024 ** 3;
export const size = (b: number) => (b >= 10 * GiB ? `${Math.round(b / GiB)} GB` : b >= 0.1 * GiB ? `${(b / GiB).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const params = (n?: number) => (n ? (n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B parameters` : `${Math.round(n / 1e6)}M parameters`) : '');

/** The Custom agent's models, kept current: providers, what is on this machine, downloads. */
export function useModels(): ModelsState | null {
  const [st, setSt] = useState<ModelsState | null>(null);
  useEffect(() => {
    api<ModelsState>('/api/models').then(setSt, toastError);
    return live.on((e) => e.t === 'models' && setSt(e.state));
  }, []);
  return st;
}

/** The Custom agent’s models: providers and keys, models on this machine, and adding more from Hugging Face. */
export function ModelsSettings() {
  const st = useModels();
  const loading = (title: string) => (
    <Group title={title}>
      <Row label="Looking…" control={<Throbber className="text-fg-3" />} />
    </Group>
  );
  return (
    <Stack>
      <HelperModel />
      <TiersSection />
      {st ? (
        <>
          <Subscriptions st={st} />
          <LocalModels st={st} />
          <AddFromHf st={st} />
          <OpenRouterBody st={st} />
          <Runtimes st={st} />
        </>
      ) : (
        <>
          {loading('Your subscriptions')}
          {loading('On this machine')}
          {loading('Add a model from Hugging Face')}
          {loading('OpenRouter')}
          {loading('Runtimes and endpoints')}
        </>
      )}
    </Stack>
  );
}

/** The plans whose models Custom borrows through the sign-ins of Claude Code, Codex and Grok Build. */
function Subscriptions({ st }: { st: ModelsState }) {
  // An older server does not send them.
  const list = st.subscriptions ?? [];
  if (!list.length) return null;
  return (
    <Group
      title="Your subscriptions"
      info="Custom can use the models of your Claude, ChatGPT and Grok plans through the sign-ins of Claude Code, Codex and Grok Build on this computer. They use your plan’s usage instead of an API key. Claude and Grok answer through their own programs one step at a time, with Custom’s tools described in the instructions. Google does not allow this for Google AI plans: use Antigravity CLI in a session. A confidential session never uses any of them."
    >
      {list.map((p) => (
        <Row
          key={p.provider}
          label={<span translate="no">{p.program}</span>}
          hint={
            p.notSetUp ? (
              'Not linked yet: sign in to use its models'
            ) : !p.installed ? (
              'Not installed on this computer'
            ) : p.signedIn ? (
              <span translate="no">{p.models.map((m) => m.label).join(', ')}</span>
            ) : (
              'Signed out: sign in again to use these models'
            )
          }
          control={
            p.notSetUp || (p.installed && !p.signedIn) ? (
              <Button size="sm" variant="secondary" onClick={() => go('/settings?s=accounts')}>
                Accounts
              </Button>
            ) : undefined
          }
        />
      ))}
    </Group>
  );
}

function Verdict({ fit }: { fit: ModelFit }) {
  const label =
    fit.verdict === 'good' ? `Runs well on GPU ${fit.gpu}` : fit.verdict === 'slow' ? 'Runs on the CPU, slowly' : fit.verdict === 'tight' ? 'Runs on the CPU, very slowly' : 'Too big for this machine';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-px text-[11.5px] font-medium',
        fit.verdict === 'good' ? 'bg-ok/12 text-ok' : fit.verdict === 'no' ? 'bg-err/12 text-err' : 'bg-warn/12 text-warn',
      )}
    >
      {fit.verdict === 'good' && <Check size={11} strokeWidth={3} />}
      {label}
    </span>
  );
}

function FitLine({ fit }: { fit: ModelFit }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-fg-3">
      <Verdict fit={fit} />
      <span>needs {size(fit.needBytes)}</span>
      {fit.tokensPerSec ? <span>· about {fit.tokensPerSec} tokens/s</span> : null}
      <span>· download {size(fit.downloadBytes)}</span>
    </div>
  );
}

// ---- on this machine -------------------------------------------------------------------------------

function LocalModels({ st }: { st: ModelsState }) {
  const [confirm, confirmNode] = useConfirm();
  const remove = async (m: LocalModel) => {
    if (!(await confirm({ title: `Remove ${m.repo}?`, body: <>Its files ({size(m.sizeBytes)}) are deleted from this machine. You can install it again later.</>, confirm: 'Remove', danger: true })))
      return;
    post('/api/models/remove', { id: m.id }).then(() => toast(`Removed ${m.repo}`, 'ok'), toastError);
  };
  const running = st.downloads.filter((d) => d.status !== 'done');
  return (
    <Group title="On this machine">
      {confirmNode}
      <MachineRows st={st} />
      {running.map((d) => (
        <Row
          key={d.key}
          icon={<Download size={16} />}
          label={<span translate="no">{d.name.replace(/^hf\.co\//, '')}</span>}
          hint={d.status === 'running' ? undefined : <span className={d.status === 'failed' ? 'text-err' : undefined}>{d.status === 'failed' ? d.error : 'Cancelled'}</span>}
          control={
            <Button size="sm" variant="secondary" onClick={() => post('/api/models/cancel', { key: d.key }).catch(toastError)}>
              {d.status === 'running' ? 'Cancel' : 'Dismiss'}
            </Button>
          }
        >
          {d.status === 'running' && (
            <>
              <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
                <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${d.totalBytes ? Math.min(100, (d.doneBytes / d.totalBytes) * 100) : 5}%` }} />
              </div>
              <div className="tnum mt-1 text-[12px] text-fg-3">
                {size(d.doneBytes)} of {d.totalBytes ? size(d.totalBytes) : '…'} · {d.target === 'ollama' ? 'with Ollama' : 'for vLLM'}
              </div>
            </>
          )}
        </Row>
      ))}
      {!st.local.length && !running.length && <EmptyRow>No models here yet: add one from Hugging Face below.</EmptyRow>}
      <Limited
        items={st.local.map((m) => (
          <Row
            key={m.id}
            icon={<Cpu size={16} />}
            label={<span translate="no">{m.repo}</span>}
            hint={
              <>
                {m.runtime === 'ollama' ? 'Ollama' : 'vLLM'} · {size(m.sizeBytes)}
                {m.detail ? ` · ${m.detail}` : ''}
                {m.vision ? ' · sees images' : ''}
                {m.server?.state === 'ready' && (m.server.gpus?.length ? ` · running on GPUs ${m.server.gpus.join(', ')}` : m.server.gpu < 0 ? ' · running' : ` · running on GPU ${m.server.gpu}`)}
                {m.server?.state === 'starting' && ' · starting…'}
                {m.supported === false && m.reason ? ` · ${m.reason}` : ''}
              </>
            }
            control={
              <>
                {m.runtime === 'vllm' &&
                  m.supported &&
                  (m.server && m.server.state !== 'failed' ? (
                    <Button size="sm" variant="secondary" icon={<Square size={12} />} onClick={() => post('/api/models/stop', { repo: m.repo }).catch(toastError)}>
                      Stop
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" icon={<Play size={12} />} onClick={() => post('/api/models/start', { repo: m.repo }).catch(toastError)}>
                      Start
                    </Button>
                  ))}
                <MoreMenu width={190}>
                  {(close) => (
                    <MenuItem
                      icon={<Trash2 size={14} />}
                      danger
                      onClick={() => {
                        close();
                        void remove(m);
                      }}
                    >
                      Remove
                    </MenuItem>
                  )}
                </MoreMenu>
              </>
            }
          >
            {m.server?.state === 'failed' && <div className="line-clamp-3 font-mono text-[11px] text-err">{m.server.error}</div>}
          </Row>
        ))}
      />
    </Group>
  );
}

/** The first few of a long list, then a row that shows all of it. */
function Limited({ items, limit = 6 }: { items: React.ReactNode[]; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      {shown}
      {shown.length < items.length && <Row label={`Show all ${items.length}`} onClick={() => setAll(true)} />}
    </>
  );
}

// ---- shared: search box, filters, order, rows ----------------------------------------------------

/** 1M, 164K… tokens */
export const tokens = (n: number) => (n >= 1_000_000 ? `${+(n / 1_048_576).toFixed(1)}M` : `${Math.round(n / 1000)}K`);
/** $0.15, $3, $0.021… per million tokens. */
export const dollars = (n: number) => `$${n >= 10 ? Math.round(n) : n >= 1 ? n.toFixed(2).replace(/\.00$/, '') : n >= 0.1 ? n.toFixed(2) : +n.toPrecision(2)}`;
/** 12.8M, 3.4K, 512 */
export const count = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}K` : String(n));
/** 14.8B, 600M */
export const paramsShort = (n: number) => (n >= 1e9 ? `${+(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B` : `${Math.round(n / 1e6)}M`);
const month = (ms: number) => new Date(ms).toLocaleDateString(LOCALE, { month: 'short', year: 'numeric' });
const DAY = 86_400_000;

/** A maker's initial on a tile of its own colour. */
function OrgMark({ name }: { name: string }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className="org-mark flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[13px] font-semibold" style={{ '--h': h } as React.CSSProperties} title={name} aria-hidden>
      {name.replace(/^~/, '').charAt(0).toUpperCase()}
    </span>
  );
}

function Tag({ tone = 'plain', icon, children, title }: { tone?: 'plain' | 'accent' | 'ok' | 'warn' | 'err'; icon?: React.ReactNode; children?: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-px text-[11px] leading-[17px] font-medium whitespace-nowrap',
        tone === 'plain' && 'bg-bg-2 text-fg-2 ring-1 ring-line',
        tone === 'accent' && 'bg-accent-soft text-accent',
        tone === 'ok' && 'bg-ok/12 text-ok',
        tone === 'warn' && 'bg-warn/12 text-warn',
        tone === 'err' && 'bg-err/12 text-err',
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** The search box: a magnifier, the words, a throbber while it looks, and a way to clear it. */
function SearchBox({ value, onChange, placeholder, busy, onEnter }: { value: string; onChange: (v: string) => void; placeholder: string; busy?: boolean; onEnter?: () => void }) {
  return (
    <div className="relative">
      <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-3" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
        placeholder={placeholder}
        spellCheck={false}
        className={cx(inputCls, 'w-full pr-9 pl-9')}
      />
      {busy ? (
        <Throbber className="absolute top-1/2 right-3 -translate-y-1/2 text-fg-3" />
      ) : (
        value && (
          <button type="button" aria-label="Clear" onClick={() => onChange('')} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-fg-3 hover:bg-bg-2 hover:text-fg">
            <X size={13} />
          </button>
        )
      )}
    </div>
  );
}

/** Filters as toggles; they wrap rather than run off the edge. */
function FilterChips({ items, on, toggle }: { items: { id: string; label: string; icon?: React.ReactNode }[]; on: string[]; toggle: (id: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map((f) => {
        const sel = on.includes(f.id);
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={sel}
            onClick={() => toggle(f.id)}
            className={cx(
              'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium whitespace-nowrap ring-1 transition-colors',
              sel ? 'bg-accent-soft text-accent ring-accent/40' : 'bg-bg-2 text-fg-2 ring-line hover:bg-bg-3 hover:text-fg',
            )}
          >
            {f.icon}
            {f.label}
          </button>
        );
      })}
    </div>
  );
}

/** Before anything is typed: words to try, and a way to just look around. */
function Starters({ words, onWord, browse, onBrowse, note }: { words: string[]; onWord: (w: string) => void; browse: string; onBrowse: () => void; note?: string }) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-3">
      {note && <span className="w-full text-fg-2">{note}</span>}
      Try
      {words.map((w) => (
        <button
          key={w}
          type="button"
          onClick={() => onWord(w)}
          className="rounded-md bg-bg-2 px-1.5 py-0.5 font-mono text-[11.5px] text-fg-2 ring-1 ring-line transition-colors hover:bg-bg-3 hover:text-fg"
        >
          {w}
        </button>
      ))}
      <span className="whitespace-nowrap">
        or{' '}
        <button type="button" onClick={onBrowse} className="text-accent hover:underline">
          {browse}
        </button>
      </span>
    </div>
  );
}

/** "42 models", and their order. */
function ResultsHead({ n, limit, order, value, onChange }: { n: number; limit: number; order: { id: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 text-[12.5px] text-fg-3">
      <span>{n ? `${n === limit ? `First ${limit}` : n} model${n === 1 ? '' : 's'}` : 'No model matches'}</span>
      <span className="flex-1" />
      <Select label="Order" value={value} onChange={onChange} width={200} options={order.map((o) => ({ value: o.id, label: o.label }))} />
    </div>
  );
}

// ---- this computer ---------------------------------------------------------------------------------

export const shortGpu = (name: string) => name.replace(/^NVIDIA\s+/i, '').replace(/^GeForce\s+/i, '');
/** Parameters that roughly fit in this much memory at 4-bit, with room for the context. */
export function aboutParams(free: number): number {
  const b = free / (0.61 * 1.5 * 1e9);
  return b >= 20 ? Math.floor(b / 10) * 10 : b >= 10 ? Math.floor(b / 5) * 5 : Math.max(1, Math.floor(b));
}

function RuntimePill({ name, version, install }: { name: string; version?: string; install: string }) {
  if (version)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-ok/10 px-2.5 py-1 text-[12px] font-medium text-ok">
        <span className="h-1.5 w-1.5 rounded-full bg-ok" />
        {name} {version}
      </span>
    );
  return /^https?:/.test(install) ? (
    <a href={install} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-bg-2 px-2.5 py-1 text-[12px] text-fg-2 ring-1 ring-line hover:text-fg">
      <span className="h-1.5 w-1.5 rounded-full bg-line-2" />
      {name}: install <ExternalLink size={11} />
    </a>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-2 px-2.5 py-1 text-[12px] text-fg-3 ring-1 ring-line" title={install}>
      <span className="h-1.5 w-1.5 rounded-full bg-line-2" />
      {name}: not found
    </span>
  );
}

/** This computer at a glance, as rows: graphics, memory and disk, the runtimes, and how big a model fits. */
function MachineRows({ st }: { st: ModelsState }) {
  const m = st.machine;
  const kinds = new Map<string, number>();
  for (const g of m.gpus) kinds.set(shortGpu(g.name), (kinds.get(shortGpu(g.name)) ?? 0) + 1);
  const gpus = [...kinds].map(([n, k]) => `${k > 1 ? `${k} × ` : ''}${n}`).join(' + ');
  const mem = m.gpus.map((g) => g.totalBytes);
  const lo = Math.min(...mem);
  const hi = Math.max(...mem);
  const best = [...m.gpus].sort((a, b) => b.freeBytes - a.freeBytes)[0];
  const per = hi - lo > 1.5 * GiB ? `${size(lo)}–${size(hi)}` : size(hi);
  const sub = m.gpus.length > 1 ? `${per} each` : m.gpus.length ? per : m.apple ? 'shares the memory with its graphics' : 'models run on the processor';
  return (
    <>
      <Row
        icon={<Cpu size={16} />}
        label="Graphics"
        hint={
          <>
            <div>
              <span translate="no">{gpus || m.apple?.chip || 'No GPU'}</span> · {sub}
            </div>
            {best ? (
              <div className="mt-0.5">Fits about {aboutParams(best.freeBytes)}B parameters at 4-bit on one GPU</div>
            ) : m.apple ? (
              <div className="mt-0.5">Fits about {aboutParams(m.ramBytes * 0.7)}B parameters at 4-bit</div>
            ) : null}
          </>
        }
      />
      <Row
        icon={<MemoryStick size={16} />}
        label="Memory and disk"
        hint={
          <>
            <div>
              {size(m.ramBytes)} memory · {size(m.ramFreeBytes)} free
            </div>
            <div className="mt-0.5">
              {size(st.storage.freeBytes)} disk free · {st.storage.usedBytes ? `models take ${size(st.storage.usedBytes)}` : 'for downloads'}
            </div>
          </>
        }
      />
      <Row
        icon={<HardDrive size={16} />}
        label="Runs with"
        control={
          <>
            <RuntimePill name="Ollama" version={st.ollama.version} install="https://ollama.com/download" />
            <RuntimePill name="vLLM" version={st.vllm.path ? (st.vllm.version ?? 'found') : undefined} install="pip install vllm (NVIDIA GPUs)" />
          </>
        }
      />
    </>
  );
}

// ---- from Hugging Face -----------------------------------------------------------------------------

function AddFromHf({ st }: { st: ModelsState }) {
  return (
    <Group title="Add a model from Hugging Face" hint="Suggested for this computer, or search all of it">
      <SuggestedLocal st={st} />
      <HfSearch st={st} />
    </Group>
  );
}

/** How a suggested model would run here, in a few words: where, and with what. */
function runsWith(p: LocalPickView): string {
  const how = p.install && 'ollama' in p.install ? 'Ollama' : p.fit.fp8 ? 'vLLM at 8-bit' : 'vLLM';
  if (p.fit.gpus?.length) return `${how}, split across ${p.fit.gpus.length} GPUs`;
  if (p.fit.where === 'gpu' && p.fit.gpu != null) return `${how}, on GPU ${p.fit.gpu}`;
  if (p.fit.where === 'gpu') return `${how}, on Apple silicon`;
  return `${how}, on the processor`;
}

/** The models suggested for this computer (the tour shows them too): those that run well here, a click to install. */
function SuggestedLocal({ st }: { st: ModelsState }) {
  const [picks, setPicks] = useState<LocalPickView[] | null>(null);
  const [more, setMore] = useState(false);
  const sig = [st.local.map((m) => m.id).join(), st.downloads.map((d) => `${d.key}:${d.status}`).join(), st.vllm.path ?? '', st.ollama.version ?? ''].join('|');
  useEffect(() => {
    let alive = true;
    api<{ picks: LocalPickView[] }>('/api/models/picks').then(
      (r) => alive && setPicks(r.picks),
      () => alive && setPicks([]),
    );
    return () => {
      alive = false;
    };
  }, [sig]);
  if (!picks?.length) return null;
  const shown = picks.filter((p) => p.runs || more);
  const hidden = picks.length - picks.filter((p) => p.runs).length;
  return (
    <>
      {shown.map((p) => {
        const d = p.coming ? st.downloads.find((x) => x.key === p.coming) : undefined;
        const pct = d?.totalBytes ? Math.min(100, (d.doneBytes / d.totalBytes) * 100) : 0;
        return (
          <Row
            key={p.repo}
            className={cx(!p.runs && 'opacity-60')}
            icon={<OrgMark name={p.maker} />}
            label={
              <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <a href={`https://huggingface.co/${p.repo}`} target="_blank" rel="noreferrer" className="hover:underline" translate="no">
                  {p.name}
                </a>
                {p.best && <Tag tone="accent">Best here</Tag>}
                {p.vision && (
                  <Tag icon={<Eye size={11} />} title="Sees images">
                    <span className="max-sm:hidden">Images</span>
                  </Tag>
                )}
              </span>
            }
            hint={
              <>
                <div>{p.blurb}</div>
                <div className="tnum mt-0.5">
                  {p.runs ? (
                    <>
                      <span className={p.fit.verdict === 'good' ? 'text-ok' : 'text-warn'}>{p.fit.verdict === 'good' ? 'Runs well' : 'Runs slowly'}</span>
                      {` · ${runsWith(p)} · ${size(p.sizeBytes)}`}
                      {!p.ready && <span className="text-warn">{p.install && 'ollama' in p.install ? ' · Ollama is not running' : ' · vLLM is not set up (Runtimes, below)'}</span>}
                    </>
                  ) : (
                    `Needs ${p.needs ? p.needs[0].toLowerCase() + p.needs.slice(1) : 'more than this computer has'}`
                  )}
                </div>
              </>
            }
            control={
              p.have ? (
                <span className="flex items-center gap-1 px-1 text-[12.5px] font-medium text-ok">
                  <Check size={14} /> Installed
                </span>
              ) : d ? (
                <Button size="sm" variant="secondary" onClick={() => post('/api/models/cancel', { key: d.key }).catch(toastError)}>
                  Cancel
                </Button>
              ) : p.runs && p.install ? (
                <Button size="sm" variant={p.best ? 'primary' : 'secondary'} icon={<Download size={13} />} onClick={() => post('/api/models/install', p.install).catch(toastError)}>
                  Install
                </Button>
              ) : undefined
            }
          >
            {d && (
              <div className="flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
                  <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct || 3}%` }} />
                </div>
                <span className="tnum text-[11.5px] text-fg-3">{d.totalBytes ? `${Math.floor(pct)}%` : size(d.doneBytes)}</span>
              </div>
            )}
          </Row>
        );
      })}
      {hidden > 0 && <Row label={more ? 'Only those that run here' : `${hidden} more for bigger computers`} onClick={() => setMore((x) => !x)} />}
    </>
  );
}

/** A first guess at how a model runs here, from its size (Check gives the exact answer); a model too big
 * for vLLM as stored may still run at 4-bit with Ollama. */
function FitPill({ fit, gguf, kind }: { fit: ModelFit; gguf?: ModelFit; kind: HfModel['kind'] }) {
  const viaGguf = fit.verdict !== 'good' && gguf && (gguf.verdict === 'good' || (fit.verdict === 'no' && gguf.verdict !== 'no'));
  const f = viaGguf ? gguf! : fit;
  const tone = f.verdict === 'good' ? 'ok' : f.verdict === 'no' ? 'err' : 'warn';
  const how =
    f.verdict === 'good'
      ? `Runs well${viaGguf ? '' : f.where === 'gpu' && kind === 'safetensors' ? ' with vLLM' : ' with Ollama'}${f.tokensPerSec ? ` · about ${f.tokensPerSec} tokens/s` : ''}`
      : f.verdict === 'slow'
        ? 'On the processor, slowly'
        : f.verdict === 'tight'
          ? 'On the processor, very slowly'
          : 'Too big for this computer';
  return (
    <Tag tone={tone} icon={f.verdict === 'good' ? <Check size={11} strokeWidth={3} /> : undefined} title={f.notes.join(' ')}>
      {viaGguf ? `At 4-bit with Ollama: ${how.charAt(0).toLowerCase()}${how.slice(1)}` : how}
    </Tag>
  );
}

/** What Check found: each GGUF size and how it runs here (Install with Ollama), or the vLLM download. */
function InspectPanel({ info, st, onCheck, onInstalled }: { info: HfInspect; st: ModelsState; onCheck: (repo: string) => void; onInstalled: () => void }) {
  const install = (body: { repo?: string; ollama?: string }) =>
    post('/api/models/install', body).then(() => {
      toast('Downloading: it shows with the models on this computer', 'ok');
      onInstalled();
    }, toastError);
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <a href={`https://huggingface.co/${info.repo}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-fg hover:underline">
          {info.repo} <ExternalLink size={11} />
        </a>
        <span className="text-[12px] text-fg-3">
          {[params(info.params), info.contextLength ? `${Math.round(info.contextLength / 1000)}K context` : '', info.vision ? 'sees images' : '', info.arch].filter(Boolean).join(' · ')}
        </span>
      </div>
      {info.gated && <div className="mt-1 text-[12px] text-warn">Gated: accept its terms on Hugging Face and add a token in Settings → Models first.</div>}
      {info.kind === 'gguf' && (
        <div className="mt-2">
          <div className="text-[12px] text-fg-3">
            Runs with Ollama
            {st.ollama.version ? '' : ', which is not running here'}. Smaller files trade a little quality for speed and memory.
          </div>
          {info.quants.map((x) => (
            <div key={x.tag} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2">
              <div className="min-w-0 flex-1">
                <span className="font-mono text-[12.5px] text-fg">{x.tag}</span>
                <FitLine fit={x.fit} />
              </div>
              <Button size="sm" variant={x.fit.verdict === 'good' ? 'primary' : 'secondary'} disabled={!st.ollama.version || x.fit.verdict === 'no'} onClick={() => install({ ollama: x.ollamaName })}>
                Install
              </Button>
            </div>
          ))}
        </div>
      )}
      {info.kind === 'safetensors' && info.vllm && (
        <div className="mt-2">
          {info.vllm.supported === false || info.vllm.supported === null ? (
            <div className="text-[12.5px] text-fg-2">
              {info.vllm.supported === null ? 'vLLM is not installed here (it runs these weights).' : info.vllm.reason}
              {info.ggufRepo && (
                <>
                  {' '}
                  The GGUF version runs with Ollama:{' '}
                  <button className="text-accent hover:underline" onClick={() => onCheck(info.ggufRepo!)}>
                    check {info.ggufRepo}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-fg-3">Runs with vLLM, which starts it on a GPU when a session uses it.</div>
                <FitLine fit={info.vllm.fit} />
              </div>
              <Button size="sm" variant="primary" disabled={info.vllm.fit.verdict === 'no'} onClick={() => install({ repo: info.repo })}>
                Download
              </Button>
            </div>
          )}
          {info.vllm.supported !== false && <div className="mt-1.5 text-[11.5px] text-fg-3">{info.vllm.fit.notes.join(' ')}</div>}
        </div>
      )}
      {info.kind === 'other' && <div className="mt-2 text-[12.5px] text-fg-3">No weights this app can run (safetensors for vLLM, GGUF for Ollama).</div>}
    </div>
  );
}

/** One model on Hugging Face: its maker and name, format, size, popularity, and how it would run here. */
function HfModelRow({ m, open, onCheck, children }: { m: HfModel; open: boolean; onCheck: () => void; children?: React.ReactNode }) {
  const [org, name] = m.id.split('/');
  return (
    <Row
      className={cx(open && 'bg-bg-1/60')}
      icon={<OrgMark name={org} />}
      label={
        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1" translate="no">
          <span className="break-all">
            <span className="text-fg-3">{org}/</span>
            <span className="font-medium">{name}</span>
          </span>
          {m.kind !== 'other' && <Tag title={m.kind === 'gguf' ? 'GGUF weights: they run with Ollama' : 'Safetensors weights: they run with vLLM'}>{m.kind === 'gguf' ? 'GGUF' : 'vLLM'}</Tag>}
          {m.vision && (
            <Tag icon={<Eye size={11} />} title="Sees images">
              <span className="max-sm:hidden">Images</span>
            </Tag>
          )}
          {m.gated && (
            <Tag tone="warn" icon={<Lock size={10} />} title="Accept its terms on Hugging Face, and add a token, first">
              Gated
            </Tag>
          )}
        </span>
      }
      hint={
        <span className="tnum flex flex-wrap gap-x-3 gap-y-0.5">
          {m.params ? <span className="text-fg-2">{paramsShort(m.params)} parameters</span> : null}
          {m.downloads ? <span title="Downloads in the last 30 days">{count(m.downloads)} downloads</span> : null}
          {m.likes ? <span>{count(m.likes)} likes</span> : null}
          {m.updated ? <span>{month(m.updated)}</span> : null}
        </span>
      }
      control={
        <Button size="sm" variant="secondary" onClick={onCheck} aria-expanded={open}>
          {open ? 'Close' : 'Check'}
        </Button>
      }
    >
      {m.fit && <FitPill fit={m.fit} gguf={m.fitGguf} kind={m.kind} />}
      {open && <div className={cx(m.fit && 'mt-2.5')}>{children}</div>}
    </Row>
  );
}

const HF_FILTERS = [
  { id: 'fits', label: 'Runs well here', icon: <Check size={12} /> },
  { id: 'gguf', label: 'GGUF · Ollama' },
  { id: 'safetensors', label: 'vLLM' },
  { id: 'vision', label: 'Sees images', icon: <Eye size={12} /> },
];
const HF_ORDER: { id: HfSort; label: string }[] = [
  { id: 'downloads', label: 'Most downloaded' },
  { id: 'trending', label: 'Trending' },
  { id: 'likes', label: 'Most liked' },
  { id: 'new', label: 'Newest' },
];
const HF_STARTERS = ['qwen3', 'gemma', 'llama', 'gpt-oss', 'mistral', 'phi'];

/** "org/name" from that, a huggingface.co address or hf.co/… (as the server reads it). */
export function repoOf(input: string): string | null {
  const s = input
    .trim()
    .replace(/^https?:\/\/(www\.)?(huggingface\.co|hf\.co)\//, '')
    .replace(/^hf\.co\//, '')
    .replace(/\/(tree|blob|resolve)\/.*$/, '')
    .replace(/[:?#].*$/, '')
    .replace(/\/+$/, '');
  return /^[\w.-]+\/[\w.-]+$/.test(s) ? s : null;
}

/** Hugging Face, searched by name (or a model given as org/name): each result's fit here, Check, Install. */
export function HfSearch({ st }: { st: ModelsState }) {
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<string[]>([]);
  const [sort, setSort] = useState<HfSort>('downloads');
  const [browse, setBrowse] = useState(false);
  const [hits, setHits] = useState<HfModel[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, HfInspect | 'busy' | { error: string }>>({});
  const words = q.trim();
  const direct = repoOf(words);
  const browsing = !!words || filters.length > 0 || browse;
  useEffect(() => {
    if (!browsing) return setHits(null);
    let alive = true;
    const p = new URLSearchParams({ q: direct ?? words, sort });
    if (filters.length) p.set('f', filters.join(','));
    setBusy(true);
    const t = setTimeout(
      () =>
        api<{ models: HfModel[] }>(`/api/models/hf?${p}`)
          .then((r) => alive && setHits(r.models), toastError)
          .finally(() => alive && setBusy(false)),
      300,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [words, direct, filters, sort, browsing]);
  const check = async (repo: string) => {
    setOpen(repo);
    const had = checks[repo];
    if (had && had !== 'busy' && !('error' in had)) return;
    setChecks((c) => ({ ...c, [repo]: 'busy' }));
    try {
      const info = await post<HfInspect>('/api/models/inspect', { input: repo });
      setChecks((c) => ({ ...c, [repo]: info }));
    } catch (e) {
      setChecks((c) => ({ ...c, [repo]: { error: (e as Error).message } }));
    }
  };
  const detail = (repo: string) => {
    const c = checks[repo];
    if (!c || c === 'busy')
      return (
        <div className="flex items-center gap-2 py-1 text-[12px] text-fg-3">
          <Throbber /> Checking how it runs here…
        </div>
      );
    if ('error' in c) return <div className="text-[12px] text-err">{c.error}</div>;
    return <InspectPanel info={c} st={st} onCheck={(r) => void check(r)} onInstalled={() => setOpen(null)} />;
  };
  const list = hits ?? [];
  // A model named in full is offered first, even when the search does not list it.
  const named = direct && !list.some((m) => m.id.toLowerCase() === direct.toLowerCase()) ? direct : null;
  const toggle = (f: string) => setFilters((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]));
  const items = [
    ...(named
      ? [
          <HfModelRow key={named} m={{ id: named, kind: 'other' }} open={open === named} onCheck={() => (open === named ? setOpen(null) : void check(named))}>
            {open === named && detail(named)}
          </HfModelRow>,
        ]
      : []),
    ...list.map((m) => (
      <HfModelRow key={m.id} m={m} open={open === m.id} onCheck={() => (open === m.id ? setOpen(null) : void check(m.id))}>
        {open === m.id && detail(m.id)}
      </HfModelRow>
    )),
  ];
  return (
    <>
      <div className="px-4 py-3">
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setOpen(null);
          }}
          placeholder="Search Hugging Face, or paste org/name"
          busy={busy}
          onEnter={() => direct && void check(direct)}
        />
        <FilterChips items={HF_FILTERS} on={filters} toggle={toggle} />
        {!browsing && <Starters words={HF_STARTERS} onWord={setQ} browse="see the most downloaded" onBrowse={() => setBrowse(true)} />}
      </div>
      {browsing && (hits || named) && (
        <>
          <ResultsHead n={list.length} limit={40} order={HF_ORDER} value={sort} onChange={(v) => setSort(v as HfSort)} />
          <Limited key={`${words}|${filters.join()}|${sort}`} items={items} limit={8} />
        </>
      )}
    </>
  );
}

// ---- OpenRouter ------------------------------------------------------------------------------------

/** One key or token typed in a dialog (a password field, and where to get it). */
function KeyDialog({
  open,
  onClose,
  title,
  placeholder,
  note,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  placeholder: string;
  note: React.ReactNode;
  onSave: (key: string) => Promise<unknown>;
}) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setKey('');
  }, [open]);
  const save = async () => {
    if (!key.trim() || busy) return;
    setBusy(true);
    try {
      await onSave(key);
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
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
          <Button variant="primary" onClick={save} disabled={!key.trim() || busy}>
            Save
          </Button>
        </>
      }
    >
      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input autoFocus type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={placeholder} autoComplete="off" className={cx(inputCls, 'w-full font-mono text-[12.5px]')} />
        <p className="text-[12px] leading-snug text-fg-3">{note}</p>
      </form>
    </Dialog>
  );
}

/** Words to search the catalog by, for a first model. */
const STARTERS = ['deepseek', 'qwen', 'glm', 'kimi', 'gpt-oss', 'mistral'];

const FILTERS: { id: string; label: string; icon?: React.ReactNode }[] = [
  { id: 'tools', label: 'Tool calls', icon: <Wrench size={12} /> },
  { id: 'vision', label: 'Sees images', icon: <Eye size={12} /> },
  { id: 'reasoning', label: 'Reasoning', icon: <Brain size={12} /> },
  { id: 'free', label: 'Free' },
];
const SORTS: { id: OpenRouterSort; label: string }[] = [
  { id: 'match', label: 'Best match' },
  { id: 'new', label: 'Newest' },
  { id: 'price', label: 'Cheapest' },
  { id: 'context', label: 'Longest context' },
];

/** One model: its maker, name and what it can do, then context, longest reply, price and age (and, unless
 * compact, what it is and its id). */
function OrModelRow({ m, action, compact, note }: { m: OpenRouterModel; action: React.ReactNode; compact?: boolean; note?: string }) {
  const slug = m.detail ?? m.id.replace(/^openrouter\//, '');
  const latest = slug.startsWith('~');
  const free = !!m.price && m.price.input === 0 && m.price.output === 0;
  const fresh = !!m.created && Date.now() - m.created < 21 * DAY;
  return (
    <Row
      icon={<OrgMark name={m.org ?? slug.split('/')[0]} />}
      label={
        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span translate="no">{m.label}</span>
          {note && <Tag tone="accent">{note}</Tag>}
          {latest && (
            <Tag tone="accent" title="Always the maker’s latest version">
              Latest
            </Tag>
          )}
          {fresh && !latest && <Tag tone="accent">New</Tag>}
          {free && <Tag tone="ok">Free</Tag>}
          {m.reasoning && (
            <Tag icon={<Brain size={11} />} title="Thinks before it answers">
              <span className="max-sm:hidden">Reasoning</span>
            </Tag>
          )}
          {m.vision && (
            <Tag icon={<Eye size={11} />} title="Sees images">
              <span className="max-sm:hidden">Images</span>
            </Tag>
          )}
          {m.tools && m.tools !== 'native' && (
            <Tag tone="warn" title="Custom tells it about its tools in the prompt and reads its calls from the text">
              No native tools
            </Tag>
          )}
        </span>
      }
      hint={
        <span className="tnum flex flex-wrap gap-x-3 gap-y-0.5">
          {m.org && !compact && (
            <span className="text-fg-2" translate="no">
              {m.org}
            </span>
          )}
          {m.contextLength ? <span title="How much it reads at once">{tokens(m.contextLength)} context</span> : null}
          {m.maxOutput ? <span title="Its longest reply">{tokens(m.maxOutput)} out</span> : null}
          {m.price && !free && (
            <span title="Per million tokens">
              {dollars(m.price.input)} in · {dollars(m.price.output)} out
            </span>
          )}
          {m.created && !compact && <span>{month(m.created)}</span>}
        </span>
      }
      control={action}
    >
      {!compact && (m.description || slug) && (
        <div className="space-y-1 text-[12px] leading-snug text-fg-3" translate="no">
          {m.description && (
            <p className="line-clamp-2" title={m.description}>
              {m.description}
            </p>
          )}
          <div className="truncate font-mono text-[11px] text-fg-3/80">{slug}</div>
        </div>
      )}
    </Row>
  );
}

/** The OpenRouter models suggested for Custom, from fast and cheap to the best: Add puts one in the pickers. */
function OrSuggested({ pinned, onPin }: { pinned: Set<string>; onPin: (id: string) => void }) {
  const [list, setList] = useState<(OpenRouterModel & { note: string })[] | null>(null);
  useEffect(() => {
    api<{ models: (OpenRouterModel & { note: string })[] }>('/api/models/openrouter/picks').then(
      (r) => setList(r.models),
      () => setList([]),
    );
  }, []);
  if (!list?.length) return null;
  return (
    <>
      <div className="px-4 pt-3 pb-1 text-[12px] font-medium text-fg-2">Suggested</div>
      {list.map((m) => (
        <OrModelRow
          key={m.id}
          m={m}
          compact
          note={m.note}
          action={
            pinned.has(m.id) ? (
              <span className="flex items-center gap-1 px-1 text-[12.5px] font-medium text-ok">
                <Check size={14} /> Added
              </span>
            ) : (
              <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => onPin(m.id)} aria-label={`Add ${m.label}`}>
                <span className="max-sm:hidden">Add</span>
              </Button>
            )
          }
        />
      ))}
    </>
  );
}

/** The OpenRouter key, and the models it brings into the pickers: the suggested ones, or search by name, filter, order. */
export function OpenRouterBody({ st }: { st: ModelsState }) {
  const [keyDialog, setKeyDialog] = useState(false);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<string[]>([]);
  const [sort, setSort] = useState<OpenRouterSort | ''>('');
  const [hits, setHits] = useState<OpenRouterModel[] | null>(null);
  const [busy, setBusy] = useState(false);
  const words = q.trim();
  const browsing = !!words || filters.length > 0 || !!sort;
  useEffect(() => {
    if (!browsing || !st.openrouter.keyHint) return setHits(null);
    let alive = true;
    const p = new URLSearchParams({ q: words });
    if (sort) p.set('sort', sort);
    if (filters.length) p.set('f', filters.join(','));
    setBusy(true);
    const t = setTimeout(
      () =>
        api<{ models: OpenRouterModel[] }>(`/api/models/openrouter?${p}`)
          .then((r) => alive && setHits(r.models), toastError)
          .finally(() => alive && setBusy(false)),
      220,
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [words, filters, sort, browsing, st.openrouter.keyHint]);
  const pinned = new Set(st.openrouter.pinned.map((p) => p.id));
  const save = (body: Record<string, unknown>) => put('/api/models', body).catch(toastError);
  const toggle = (f: string) => setFilters((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]));
  const added = (
    <span className="flex items-center gap-1 px-1 text-[12.5px] font-medium text-ok">
      <Check size={14} /> Added
    </span>
  );
  return (
    <>
      <Group title="OpenRouter">
        {!st.openrouter.keyHint ? (
          <Row
            icon={<KeyRound size={16} />}
            label="Your OpenRouter key"
            hint="One key for hundreds of models, paid per token"
            control={
              <Button size="sm" variant="primary" onClick={() => setKeyDialog(true)}>
                Add key
              </Button>
            }
          />
        ) : (
          <Row
            icon={<Check size={16} className="text-ok" />}
            label="Connected to OpenRouter"
            hint={
              <span className="font-mono text-[11.5px]" translate="no">
                {st.openrouter.keyHint}
              </span>
            }
            control={
              <MoreMenu width={190}>
                {(close) => (
                  <MenuItem
                    icon={<Trash2 size={14} />}
                    danger
                    onClick={() => {
                      close();
                      void save({ openrouterKey: null });
                    }}
                  >
                    Remove key
                  </MenuItem>
                )}
              </MoreMenu>
            }
          />
        )}
      </Group>
      <KeyDialog
        open={keyDialog}
        onClose={() => setKeyDialog(false)}
        title="Your OpenRouter key"
        placeholder="Your OpenRouter key: sk-or-…"
        note={
          <>
            One key for hundreds of models, paid per token.{' '}
            <a className="inline-flex items-center gap-0.5 text-accent hover:underline" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
              Get one at openrouter.ai <ExternalLink size={11} />
            </a>
          </>
        }
        onSave={(key) => put('/api/models', { openrouterKey: key })}
      />
      {st.openrouter.keyHint && (
        <>
          <Group title="Your OpenRouter models" hint="In the model pickers">
            {st.openrouter.pinned.length === 0 && <EmptyRow>Add at least one model to use OpenRouter.</EmptyRow>}
            <Limited
              items={st.openrouter.pinned.map((m) => (
                <OrModelRow
                  key={m.id}
                  m={m}
                  compact
                  action={
                    <IconButton size="sm" label={`Remove ${m.label}`} onClick={() => save({ unpin: m.id })}>
                      <X size={14} />
                    </IconButton>
                  }
                />
              ))}
            />
          </Group>
          <Group title="Add OpenRouter models" hint="Suggested ones, or search the catalog">
            <div className="px-4 py-3">
              <SearchBox value={q} onChange={setQ} placeholder="Search OpenRouter: deepseek, qwen, claude…" busy={busy} />
              <FilterChips items={FILTERS} on={filters} toggle={toggle} />
              {!browsing && <Starters words={STARTERS} onWord={setQ} browse="see the newest" onBrowse={() => setSort('new')} />}
            </div>
            {!browsing && <OrSuggested pinned={pinned} onPin={(id) => void save({ pin: id })} />}
            {hits && (
              <>
                <ResultsHead
                  n={hits.length}
                  limit={50}
                  order={SORTS.filter((x) => words || x.id !== 'match')}
                  value={sort || (words ? 'match' : 'new')}
                  onChange={(v) => setSort(v as OpenRouterSort)}
                />
                <Limited
                  key={`${words}|${filters.join()}|${sort}`}
                  limit={8}
                  items={hits.map((m) => (
                    <OrModelRow
                      key={m.id}
                      m={m}
                      action={
                        pinned.has(m.id) ? (
                          added
                        ) : (
                          <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => save({ pin: m.id })} aria-label={`Add ${m.label}`}>
                            <span className="max-sm:hidden">Add</span>
                          </Button>
                        )
                      }
                    />
                  ))}
                />
              </>
            )}
          </Group>
        </>
      )}
    </>
  );
}

// ---- Ollama, vLLM, other endpoints, Hugging Face token ------------------------------------------------

type Setting = 'auto' | 'yes' | 'no';
const settingOf = (v?: boolean): Setting => (v === undefined ? 'auto' : v ? 'yes' : 'no');

/** An endpoint's models, each with what Custom does with it: sees images, reasons (and the effort levels then offered). Automatic follows what the endpoint says. */
function EndpointModels({ endpoint: e, save }: { endpoint: ModelsState['endpoints'][number]; save: (body: Record<string, unknown>) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const set = (model: string, field: 'vision' | 'reasoning', v: Setting) => save({ endpointModel: { endpoint: e.id, model, [field]: v === 'auto' ? null : v === 'yes' } });
  const options = (said: boolean | undefined): { value: Setting; label: string; hint?: string }[] => [
    said === undefined
      ? { value: 'auto', label: 'Automatic (no)', hint: 'The endpoint does not say' }
      : said
        ? { value: 'auto', label: 'Automatic (yes)', hint: 'The endpoint says yes' }
        : { value: 'auto', label: 'Automatic (no)', hint: 'The endpoint says no' },
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ];
  const pick = (model: string, c: EndpointModelCaps, field: 'vision' | 'reasoning', label: string) => (
    <label className="flex items-center gap-2 text-[12px] whitespace-nowrap text-fg-3">
      <span>{label}</span>
      <Select width={240} label={`${label}: ${model}`} value={settingOf(c.set[field])} options={options(c.endpoint[field])} onChange={(v) => void set(model, field, v)} />
    </label>
  );
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
        <ChevronRight size={13} className={cx('transition-transform duration-200', open && 'rotate-90')} />
        {open ? 'Hide what each model can do' : 'Set what each model can do'}
      </button>
      {open && (
        <div className="mt-2 max-h-80 divide-y divide-line-2 overflow-y-auto rounded-lg ring-1 ring-line-2 ring-inset">
          {e.models.map((m) => {
            const c = e.modelCaps[m];
            return (
              <div key={m} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2">
                <span className="min-w-[min(100%,10rem)] flex-1 basis-full truncate font-mono text-[12px] text-fg sm:basis-0" title={m} translate="no">
                  {m}
                </span>
                {c && pick(m, c, 'vision', 'Sees images')}
                {c && pick(m, c, 'reasoning', 'Reasoning effort')}
                {c?.reasoning && <EffortLevels model={m} levels={c.efforts} custom={!!c.set.efforts} onChange={(efforts) => void save({ endpointModel: { endpoint: e.id, model: m, efforts } })} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Runtimes({ st }: { st: ModelsState }) {
  const [ollama, setOllama] = useState(st.ollama.url);
  const [vllm, setVllm] = useState(st.vllm.command ?? '');
  // `id`: an endpoint being changed (its key is kept unless a new one is typed; its proxy shows without its password).
  const [ep, setEp] = useState<{ id?: string; name: string; baseUrl: string; apiKey: string; proxy: string; keyHint?: string } | null>(null);
  const [tokenDialog, setTokenDialog] = useState(false);
  const save = (body: Record<string, unknown>) => put('/api/models', body).then(() => toast('Saved', 'ok'), toastError);
  const addEndpoint = async () => {
    if (!ep) return;
    const { keyHint: _hint, apiKey, ...rest } = ep;
    await save({ endpoint: { ...rest, ...(ep.id && !apiKey ? {} : { apiKey }) } });
    setEp(null);
  };
  return (
    <Group
      title="Runtimes and endpoints"
      info="Ollama and vLLM run models on this computer; any other program or service that answers the way OpenAI’s API does (LM Studio, llama.cpp’s server…) can be added as an endpoint. Its models show in Custom’s list as “model (name)”."
      actions={
        <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setEp({ name: '', baseUrl: '', apiKey: '', proxy: '' })}>
          Add endpoint
        </Button>
      }
    >
      <Row
        label="Ollama"
        hint={
          st.ollama.version ? (
            <span className="text-ok">{`running, ${st.ollama.version}`}</span>
          ) : (
            <>
              not running at this address ·{' '}
              <a className="text-accent hover:underline" href="https://ollama.com/download" target="_blank" rel="noreferrer">
                Install Ollama
              </a>
            </>
          )
        }
      >
        <div className="flex gap-2">
          <input value={ollama} onChange={(e) => setOllama(e.target.value)} aria-label="Ollama address" className={cx(inputCls, 'min-w-0 flex-1 font-mono text-[12.5px]')} />
          {ollama !== st.ollama.url && (
            <Button size="sm" variant="secondary" onClick={() => save({ ollamaUrl: ollama })}>
              Save
            </Button>
          )}
        </div>
      </Row>
      <Row label="vLLM" hint={st.vllm.path ? <span className="text-ok break-all">{`${st.vllm.version} · ${st.vllm.path}`}</span> : 'not found (pip install vllm), or give its command'}>
        <div className="flex gap-2">
          <input
            value={vllm}
            onChange={(e) => setVllm(e.target.value)}
            aria-label="vLLM command"
            placeholder="found by itself: on the PATH or in a conda or venv environment"
            className={cx(inputCls, 'min-w-0 flex-1 font-mono text-[12.5px]')}
          />
          {vllm !== (st.vllm.command ?? '') && (
            <Button size="sm" variant="secondary" onClick={() => save({ vllmCommand: vllm || null })}>
              Save
            </Button>
          )}
        </div>
      </Row>
      {st.endpoints.map((e) => (
        <Row
          key={e.id}
          icon={<Plug size={16} />}
          label={<span translate="no">{e.name}</span>}
          hint={
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-mono text-[11.5px]" title={e.baseUrl} translate="no">
                {e.baseUrl}
              </span>
              <span className="shrink-0">· {e.models.length} models</span>
              {e.proxy && (
                <span className="shrink-0" title={e.proxy}>
                  · via a proxy
                </span>
              )}
            </span>
          }
          control={
            <>
              <IconButton size="sm" label={`Change ${e.name}`} onClick={() => setEp({ id: e.id, name: e.name, baseUrl: e.baseUrl, apiKey: '', proxy: e.proxy ?? '', keyHint: e.keyHint })}>
                <Pencil size={14} />
              </IconButton>
              <IconButton size="sm" label={`Remove ${e.name}`} onClick={() => save({ endpoint: { id: e.id, remove: true } })}>
                <X size={14} />
              </IconButton>
            </>
          }
        >
          {e.models.length > 0 && <EndpointModels endpoint={e} save={save} />}
        </Row>
      ))}
      <Row
        label="Hugging Face token"
        hint={
          st.hfTokenHint ? (
            <span className="font-mono text-[11.5px]" translate="no">
              {st.hfTokenHint}
            </span>
          ) : (
            'Only for gated or private models'
          )
        }
        control={
          st.hfTokenHint ? (
            <MoreMenu width={190}>
              {(close) => (
                <MenuItem
                  icon={<Trash2 size={14} />}
                  danger
                  onClick={() => {
                    close();
                    void save({ hfToken: null });
                  }}
                >
                  Remove token
                </MenuItem>
              )}
            </MoreMenu>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setTokenDialog(true)}>
              Add token
            </Button>
          )
        }
      />
      <KeyDialog
        open={tokenDialog}
        onClose={() => setTokenDialog(false)}
        title="Hugging Face token"
        placeholder="hf_…"
        note="Only for gated or private models."
        onSave={(key) => put('/api/models', { hfToken: key }).then(() => toast('Saved', 'ok'))}
      />
      <Dialog
        open={!!ep}
        onClose={() => setEp(null)}
        title={ep?.id ? 'Change the endpoint' : 'Add an endpoint'}
        width={460}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEp(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void addEndpoint()} disabled={!ep?.name.trim() || !ep?.baseUrl.trim()}>
              {ep?.id ? 'Save' : 'Add'}
            </Button>
          </>
        }
      >
        {ep && (
          <form
            className="space-y-3 text-[13px]"
            onSubmit={(e) => {
              e.preventDefault();
              if (ep.name.trim() && ep.baseUrl.trim()) void addEndpoint();
            }}
          >
            <p className="text-[12px] leading-snug text-fg-3">Any OpenAI-compatible endpoint: LM Studio, llama.cpp’s server, other providers.</p>
            <input value={ep.name} onChange={(e) => setEp({ ...ep, name: e.target.value })} placeholder="Name" aria-label="Name" autoFocus className={inputCls} />
            <input
              value={ep.baseUrl}
              onChange={(e) => setEp({ ...ep, baseUrl: e.target.value })}
              placeholder="http://localhost:1234/v1"
              aria-label="Address"
              className={cx(inputCls, 'font-mono text-[12.5px]')}
            />
            <input
              type="password"
              value={ep.apiKey}
              onChange={(e) => setEp({ ...ep, apiKey: e.target.value })}
              placeholder={ep.id ? 'Key (leave empty to keep the saved one)' : 'Key (optional)'}
              aria-label="Key (optional)"
              autoComplete="off"
              className={inputCls}
            />
            <label className="block">
              <span className="mb-1 block text-fg-2">Proxy (optional)</span>
              <input
                value={ep.proxy}
                onChange={(e) => setEp({ ...ep, proxy: e.target.value })}
                placeholder="http://localhost:7890"
                autoComplete="off"
                spellCheck={false}
                translate="no"
                className={cx(inputCls, 'font-mono text-[12.5px]')}
              />
            </label>
            <p className="text-[12px] leading-snug text-fg-3">The address of a proxy, http or https, that this endpoint’s requests go through when it can only be reached that way.</p>
          </form>
        )}
      </Dialog>
    </Group>
  );
}
