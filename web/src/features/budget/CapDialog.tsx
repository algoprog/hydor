// The spending cap dialog (the session's menu → Spending cap, or the dock): what the session has spent, the most it may
// spend, and where it asks you short of that (checkpoints). Setting the cap above what is spent lets held messages go on.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { checkpointLabel, DEFAULT_CHECK_AT, parseCap, parseCheckAt, parseCheckpoint, usd, type BudgetState } from '@shared/budget';
import type { SessionSummary } from '@shared/types';
import { Button, cx, Dialog, inputCls } from '../../components/ui';
import { api, enc, put } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { useCapDialog } from './state';

const PICKS = [1, 5, 10, 25];
const SHARES = ['25%', '50%', '80%'];
const WINDOW_SHARES = ['w25', 'w50', 'w75'];

/** A checkpoint chip: the checkpoint, with a cross to take it off. */
function Chip({ at, window, onRemove }: { at: string; window?: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent-soft pr-1 pl-2.5 text-[12.5px] text-accent">
      <span className="tnum">{checkpointLabel(at, { window })}</span>
      <button type="button" aria-label="Remove" onClick={onRemove} className="grid size-5 place-items-center rounded-full hover:bg-accent/15">
        <X size={12} />
      </button>
    </span>
  );
}

export function CapDialog({ s }: { s: SessionSummary }) {
  const open = useCapDialog((x) => x.key === s.key);
  const close = useCapDialog((x) => x.close);
  const cap = typeof s.extra?.capUsd === 'number' ? s.extra.capUsd : undefined;
  const [st, setSt] = useState<BudgetState | null>(null);
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  // Where it asks: what the person set, else what it asks at by default; `touched` once they change the list.
  const [at, setAt] = useState<string[]>(DEFAULT_CHECK_AT);
  const [touched, setTouched] = useState(false);
  const [add, setAdd] = useState('');
  useEffect(() => {
    if (!open) return;
    setV(cap != null ? String(cap) : '');
    setTouched(false);
    setAdd('');
    api<BudgetState>(`/api/budget/${enc(s.key)}`)
      .then((x) => {
        setSt(x);
        setAt(x.checkAt);
      })
      .catch(() => {});
  }, [open, s.key]);
  const parsed = parseCap(v);
  const bad = v.trim() !== '' && !parsed;
  const typed = parseCheckpoint(add);
  const window = st?.plan?.label;
  const toggle = (a: string) => {
    setTouched(true);
    setAt((x) => (x.includes(a) ? x.filter((y) => y !== a) : (parseCheckAt([...x, a]) ?? x)));
  };
  const addTyped = () => {
    if (!typed) return;
    toggle(typed.at);
    setAdd('');
  };
  const save = async (capUsd: number | null | undefined) => {
    setBusy(true);
    try {
      const body: { capUsd?: number | null; checkAt?: string[] } = {};
      if (capUsd !== undefined) body.capUsd = capUsd;
      if (touched) body.checkAt = at;
      const next = await put<BudgetState>(`/api/budget/${enc(s.key)}`, body);
      close();
      toast(capUsd === null ? 'No spending cap now' : capUsd === undefined ? 'Checkpoints saved' : next.reached ? `Cap set to ${usd(capUsd)}: already spent ${usd(next.spentUsd)}, so it stays stopped` : `Spending cap: ${usd(capUsd)}`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const capValue = parsed?.cap != null ? parsed.cap : cap;
  const low = parsed?.cap != null && st ? parsed.cap <= st.spentUsd : false;
  const noCap = capValue == null;
  // Shares of a cap that is not set stand for nothing: only amounts and the plan's window work without one.
  const idle = noCap ? at.filter((a) => parseCheckpoint(a)?.kind === 'share') : [];
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Spending cap"
      width={460}
      footer={
        <>
          {cap != null && (
            <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => save(null)}>
              Remove the cap
            </Button>
          )}
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          {parsed?.cap != null ? (
            <Button variant="primary" disabled={busy} onClick={() => save(parsed.cap!)}>
              {cap != null ? 'Change' : 'Set the cap'}
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || !touched || bad} onClick={() => save(undefined)}>
              Save checkpoints
            </Button>
          )}
        </>
      }
    >
      <p className="text-[13px] leading-relaxed text-fg-3">
        The most this session may spend, at API prices (what its tokens would cost through the API, whatever plan you pay with). When it gets there the agent stops, and new
        messages wait until you raise or remove the cap. Subagents it starts count too.
      </p>
      {st && (
        <div className="mt-3 rounded-xl bg-bg-2 px-3 py-2 text-[13px]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-fg-2">Spent so far</span>
            <span className="tnum font-medium">{usd(st.spentUsd)}</span>
          </div>
          {st.childrenUsd > 0 && (
            <div className="mt-0.5 text-[12px] text-fg-3">
              This session {usd(st.ownUsd)}, its Hydor subagents {usd(st.childrenUsd)}
            </div>
          )}
          {st.unpriced && <div className="mt-0.5 text-[12px] text-fg-3">Some of its tokens have no known price, so it may have spent more.</div>}
          {st.parent && (
            <div className="mt-0.5 text-[12px] text-fg-3">
              It also counts against the cap of “{st.parent.title}”, which started it: {usd(st.parent.spentUsd)} of {usd(st.parent.capUsd)}.
            </div>
          )}
        </div>
      )}
      <label className="mt-4 mb-1.5 block text-[12.5px] font-medium text-fg-2" htmlFor="cap-input">
        Cap
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[14px] text-fg-3">$</span>
        <input
          id="cap-input"
          autoFocus
          inputMode="decimal"
          value={v}
          placeholder="5.00"
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && parsed?.cap != null) save(parsed.cap);
          }}
          className={cx(inputCls, 'pl-6', bad && 'border-err/60')}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PICKS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setV(String(n))}
            className={cx('h-7 rounded-full border px-2.5 text-[12.5px] transition-colors', parsed?.cap === n ? 'border-accent/50 bg-accent-soft text-accent' : 'border-line text-fg-2 hover:bg-bg-2')}
          >
            {usd(n)}
          </button>
        ))}
      </div>
      {(bad || low) && <p className={cx('mt-2 text-[12.5px]', bad ? 'text-err' : 'text-warn')}>{bad ? 'An amount in dollars, from $0.01.' : 'That is no more than it has spent: it stays stopped.'}</p>}

      <div className="mt-5 mb-1.5 text-[12.5px] font-medium text-fg-2">Ask me at</div>
      <p className="text-[12.5px] leading-relaxed text-fg-3">
        At each checkpoint the turn pauses and asks: keep going, raise the cap, switch to a cheaper model or stop. Each one asks once.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {at.length === 0 && <span className="text-[12.5px] text-fg-3">No checkpoints: it only stops at the cap.</span>}
        {at.map((a) => (
          <Chip key={a} at={a} window={window} onRemove={() => toggle(a)} />
        ))}
      </div>
      {idle.length > 0 && <p className="mt-2 text-[12.5px] text-warn">A share of the cap needs a cap: set one above, or use amounts.</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SHARES.filter((a) => !at.includes(a)).map((a) => (
          <button key={a} type="button" onClick={() => toggle(a)} className="h-7 rounded-full border border-line px-2.5 text-[12.5px] text-fg-2 transition-colors hover:bg-bg-2">
            + {checkpointLabel(a)}
          </button>
        ))}
        {st?.plan &&
          WINDOW_SHARES.filter((a) => !at.includes(a)).map((a) => (
            <button key={a} type="button" onClick={() => toggle(a)} className="h-7 rounded-full border border-line px-2.5 text-[12.5px] text-fg-2 transition-colors hover:bg-bg-2">
              + {checkpointLabel(a, { window: st.plan!.label })}
            </button>
          ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input
          value={add}
          onChange={(e) => setAdd(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addTyped()}
          placeholder="40% or $2.50"
          aria-label="Add a checkpoint"
          className={cx(inputCls, '!h-8 min-w-0 flex-1 text-[13px]', add.trim() && !typed && 'border-err/60')}
        />
        <Button size="sm" variant="secondary" disabled={!typed} onClick={addTyped}>
          Add
        </Button>
      </div>
      {st?.plan ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-fg-3">
          On your plan, a checkpoint can be a share of its {st.plan.label}: this session has used about {Math.round(st.plan.usedBySession)}% of it (the whole window is at {Math.round(st.plan.usedPercent)}%, counting every session). Type it like “w30”.
        </p>
      ) : (
        <p className="mt-2 text-[12.5px] leading-relaxed text-fg-3">A session on a plan (Claude, ChatGPT, Grok or Google) can also ask at a share of the plan’s usage window.</p>
      )}
      {st?.checkpoints.some((c) => c.unmeasured) && <p className="mt-1 text-[12.5px] text-warn">A plan checkpoint cannot be measured here: this session is not on a plan whose usage Hydor can read.</p>}
    </Dialog>
  );
}
