// Settings → Usage → Budgets: what all sessions together may spend in a day and in a month, where each asks you, and what
// happens at its limit. A day runs to midnight and a month to the first of the next, on this computer's clock.
import { useCallback, useEffect, useState } from 'react';
import { checkpointLabel, LIMIT_ACTIONS, parseBudget, parseCheckAt, usd, type BudgetPeriod, type BudgetSettings, type BudgetStanding, type LimitAction } from '@shared/budget';
import type { Tier } from '@shared/tiers';
import { Segmented, Throbber, cx, inputCls } from '../../components/ui';
import { api, put } from '../../lib/api';
import { toastError } from '../../lib/store';
import { Group, Row, Stack } from '../settings/kit';

interface View {
  settings: BudgetSettings;
  budgets: BudgetStanding[];
}

const TIERS: { value: Tier; label: string }[] = [
  { value: 'quick', label: 'Quick' },
  { value: 'standard', label: 'Standard' },
  { value: 'best', label: 'Best' },
];

/** A box that keeps what is typed until it is left or Enter is pressed, then says it. */
function Typed({ value, placeholder, onSave, prefix, width = 110, label }: { value: string; placeholder: string; onSave: (v: string) => void; prefix?: string; width?: number; label: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <div className="relative" style={{ width }}>
      {prefix && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[13px] text-fg-3">{prefix}</span>}
      <input
        value={v}
        inputMode="decimal"
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== value && onSave(v)}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), v === value && onSave(v))}
        className={cx(inputCls, '!h-8 text-[13px]', prefix && 'pl-5')}
      />
    </div>
  );
}

/** What a budget has used, in a bar and a line. */
function Standing({ b }: { b: BudgetStanding }) {
  if (b.limitUsd == null) return <span>No budget: spending is only counted ({usd(b.spentUsd)} {b.period === 'daily' ? 'today' : 'this month'}).</span>;
  const share = Math.min(1, b.spentUsd / b.limitUsd);
  return (
    <span className="block">
      <span className="tnum text-fg-2">
        {usd(b.spentUsd)} of {usd(b.limitUsd)} {b.period === 'daily' ? 'today' : 'this month'}
      </span>
      {b.mode === 'asking' && <span className="text-warn"> · waiting for your answer in the Inbox</span>}
      {b.mode === 'stopped' && <span className="text-err"> · new turns wait</span>}
      {b.mode === 'cheaper' && <span className="text-warn"> · sessions move to a cheaper model</span>}
      <span className="mt-1.5 block h-1.5 max-w-60 overflow-hidden rounded-full bg-bg-3" aria-hidden>
        <span className={cx('block h-full rounded-full', b.reached ? 'bg-err' : share >= 0.8 ? 'bg-warn' : 'bg-accent')} style={{ width: `${Math.max(share * 100, b.spentUsd > 0 ? 2 : 0)}%` }} />
      </span>
      <span className="mt-1 block text-fg-3">Starts over {b.period === 'daily' ? 'at midnight' : 'on the first of the month'}</span>
    </span>
  );
}

export function BudgetsSettingsBody() {
  const [v, setV] = useState<View | null>(null);
  const load = useCallback(() => {
    api<View>('/api/budget/limits')
      .then(setV)
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 15_000);
    return () => clearInterval(t);
  }, [load]);
  const save = async (period: BudgetPeriod, patch: Record<string, unknown>) => {
    try {
      setV(await put<View>('/api/budget/limits', { [period]: patch }));
    } catch (e) {
      toastError(e);
      load();
    }
  };
  if (!v) return <Throbber className="text-fg-3" />;
  const one = (period: BudgetPeriod) => {
    const s = v.settings[period];
    const b = v.budgets.find((x) => x.period === period)!;
    const Word = period === 'daily' ? 'Daily' : 'Monthly';
    return (
      <Group
        key={period}
        title={`${Word} budget`}
        hint={
          period === 'daily'
            ? 'What all your sessions together may spend in a day, at API prices. It starts over at midnight.'
            : 'What all your sessions together may spend in a month, at API prices. It starts over on the first of the month.'
        }
      >
        {period === 'daily' ? (
          <Row
            label="Daily budget"
            hint={<Standing b={b} />}
            info="Every session counts, also scheduled tasks and apps. Empty means no budget. A session's own spending cap is separate and stops that session alone."
            control={<Typed label="Daily budget" prefix="$" placeholder="No budget" value={s.usd != null ? String(s.usd) : ''} onSave={(x) => (parseBudget(x) ? void save(period, { usd: parseBudget(x)!.cap }) : toastError(new Error('An amount in dollars, from $0.01')))} />}
          />
        ) : (
          <Row
            label="Monthly budget"
            hint={<Standing b={b} />}
            info="Every session counts, also scheduled tasks and apps. Empty means no budget. A session's own spending cap is separate and stops that session alone."
            control={<Typed label="Monthly budget" prefix="$" placeholder="No budget" value={s.usd != null ? String(s.usd) : ''} onSave={(x) => (parseBudget(x) ? void save(period, { usd: parseBudget(x)!.cap }) : toastError(new Error('An amount in dollars, from $0.01')))} />}
          />
        )}
        <Row
          label={period === 'daily' ? 'Daily checkpoints' : 'Monthly checkpoints'}
          hint={`Where it asks you: ${s.checkAt.map((a) => checkpointLabel(a, { of: 'the budget' })).join(', ') || 'nowhere, only at the limit'}`}
          info="Shares of the budget (50%) or amounts ($4), separated by commas. At a checkpoint a card in the Inbox, a notification and your chat apps ask: keep going, raise the budget, move to a cheaper model or stop new turns. Nothing is paused: sessions go on until the limit."
          control={
            <Typed
              label={period === 'daily' ? 'Daily checkpoints' : 'Monthly checkpoints'}
              placeholder="50%, 80%"
              width={150}
              value={s.checkAt.join(', ')}
              onSave={(x) => {
                const c = parseCheckAt(x);
                if (!c || c.some((a) => a.startsWith('w'))) return toastError(new Error('Shares of the budget (50%) or amounts ($4), separated by commas'));
                void save(period, { checkAt: c });
              }}
            />
          }
        />
        <Row
          label={period === 'daily' ? 'At the daily limit' : 'At the monthly limit'}
          hint={LIMIT_ACTIONS.find((a) => a.id === s.action)?.hint}
          control={<Segmented size="sm" value={s.action} options={LIMIT_ACTIONS.map((a) => ({ value: a.id, label: a.label }))} onChange={(action: LimitAction) => void save(period, { action })} />}
        />
        <Row
          label={period === 'daily' ? 'Cheaper model for the daily limit' : 'Cheaper model for the monthly limit'}
          hint="The tier a session moves to, when it is on a higher one (Settings → Models → Tiers says which model each is). An agent that keeps its own model stays as it is."
          control={<Segmented size="sm" value={s.tier} options={TIERS} onChange={(tier) => void save(period, { tier })} />}
        />
      </Group>
    );
  };
  return (
    <Stack>
      {one('daily')}
      {one('monthly')}
    </Stack>
  );
}
