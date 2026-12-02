// A project's token usage on its Overview: what its sessions' tokens would cost at API prices over the last 30 days or
// all time, and its models. Null while the project has no sessions; its card is the page's (as RecentFiles', to not
// import the page back).
import { useEffect, useState } from 'react';
import type { Space } from '@shared/spaces';
import type { StatsResponse } from '@shared/types';
import { Meter } from '../../components/charts';
import { Segmented, Throbber } from '../../components/ui';
import { api } from '../../lib/api';
import { AT_API_PRICES, compact, usd } from '../../lib/format';
import { go } from '../../lib/nav';
import { tr } from '../../i18n/runtime';

const KEY = 'wa.project.usage';
type Period = '30' | 'all';
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
/** How many models the card lists before "+N more models". */
const MODELS = 5;

function readPeriod(): Period {
  try {
    return localStorage.getItem(KEY) === 'all' ? 'all' : '30';
  } catch {
    return '30';
  }
}

/** The project's usage as a card's body, with a period toggle as its action; null while it has no sessions. */
export function ProjectUsage({ s, sessions, card }: { s: Space; sessions: number; card: (action: React.ReactNode, body: React.ReactNode) => React.ReactNode }) {
  const [period, setPeriodState] = useState<Period>(readPeriod);
  const [data, setData] = useState<{ id: string; period: Period; r: StatsResponse } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const setPeriod = (p: Period) => {
    setPeriodState(p);
    try {
      localStorage.setItem(KEY, p);
    } catch {}
  };
  useEffect(() => {
    if (!sessions) return;
    let live = true;
    setLoading(true);
    setFailed(false);
    const range = period === '30' ? 'granularity=day&count=30' : 'granularity=year';
    api<StatsResponse>(`/api/stats?${range}&project=${encodeURIComponent(s.id)}&tz=${encodeURIComponent(TZ)}`)
      .then((r) => live && setData({ id: s.id, period, r }))
      .catch(() => live && setFailed(true))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [s.id, period, sessions]);
  if (!sessions) return null;

  // Another project's numbers are not shown while this one's load.
  const r = data?.id === s.id ? data.r : null;
  const mine = r?.byProject?.find((x) => x.id === s.id);
  const t = r?.totals;
  const tokensIn = t ? t.tokensIn + t.tokensCached : 0;
  const empty = !!t && !t.tokensIn && !t.tokensCached && !t.tokensOut;
  const models = r?.byModel ?? mine?.models ?? [];
  const costs = models.some((m) => m.cost != null);
  const total = costs ? models.reduce((n, m) => n + (m.cost ?? 0), 0) : models.reduce((n, m) => n + m.tokensIn + m.tokensCached + m.tokensOut, 0);
  const share = (m: (typeof models)[number]) => (total > 0 ? ((costs ? (m.cost ?? 0) : m.tokensIn + m.tokensCached + m.tokensOut) / total) * 100 : 0);
  const action = (
    <Segmented<Period>
      size="sm"
      value={period}
      onChange={setPeriod}
      options={[
        { value: '30', label: '30 days' },
        { value: 'all', label: 'All time' },
      ]}
    />
  );
  const body = failed && !r ? (
    <div className="border-t border-line px-4 pt-3 pb-4 text-[13px] text-fg-3">Its usage could not be read just now</div>
  ) : !r || !t ? (
    <div className="flex justify-center border-t border-line py-6 text-fg-3">
      <Throbber size={22} />
    </div>
  ) : empty ? (
    <div className="border-t border-line px-4 pt-3 pb-4 text-[13px] text-fg-3">{period === '30' ? 'No tokens used in the last 30 days' : 'No tokens used yet'}</div>
  ) : (
    <div className={`border-t border-line px-4 pt-3 pb-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-baseline gap-x-2" title={AT_API_PRICES}>
        <span className="tnum text-[22px] leading-tight font-semibold tracking-tight">{usd(t.cost ?? 0)}</span>
        <span className="text-[12px] text-fg-3">API cost (est.)</span>
      </div>
      <div className="tnum mt-0.5 text-[12.5px] text-fg-3" title={tr(`${compact(t.tokensIn)} fresh · ${compact(t.tokensCached)} cached`)}>
        {tr(`${compact(tokensIn)} tokens in · ${compact(t.tokensOut)} out`)}
      </div>
      {models.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {models.slice(0, MODELS).map((m) => (
            <li key={m.model} className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span translate="no" className="min-w-0 flex-1 truncate font-mono text-[12px]">
                  {m.model}
                </span>
                <span className="tnum shrink-0 text-[12px]">{m.cost != null ? usd(m.cost) : <span className="text-fg-3">—</span>}</span>
              </div>
              <Meter percent={share(m)} color="var(--viz-1)" height={4} className="mt-1" />
              <div className="tnum mt-0.5 text-[11.5px] text-fg-3">{tr(`${compact(m.tokensIn + m.tokensCached)} in · ${compact(m.tokensOut)} out`)}</div>
            </li>
          ))}
        </ul>
      )}
      {models.length > MODELS && <div className="mt-2 text-[12px] text-fg-3">{tr(`+${models.length - MODELS} more models`)}</div>}
      <button type="button" onClick={() => go(`/stats?project=${encodeURIComponent(s.id)}`)} className="mt-3 rounded-md text-[12.5px] font-medium text-fg-3 hover:text-fg">
        See it in Activity
      </button>
    </div>
  );
  return card(action, body);
}
