import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, BarChart3, ChevronRight, CircleDollarSign, FileDiff, Gauge, MessageSquare, Minus, Plus, SquareTerminal, Table2, TextCursorInput, Users, X } from 'lucide-react';
import type { SpaceView } from '@shared/spaces';
import type { ProjectUsage, StatsGranularity, StatsResponse, StatsTotals } from '@shared/types';
import { api } from '../../lib/api';
import { useCountUp } from '../../lib/motion';
import { AT_API_PRICES, compact, usd } from '../../lib/format';
import { go } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { AgentIcon } from '../../components/AgentIcon';
import { Count } from '../../components/Count';
import { Columns, DivergingColumns, Legend, StackedColumns } from '../../components/charts';
import { cx, Throbber, Segmented, useIsMobile } from '../../components/ui';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { SpaceMark } from '../spaces/parts';
import { useSpaces } from '../spaces/state';
import { ModelPricesDialog } from './ModelPrices';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
/** What the charts and the per-period table cover. */
const WINDOW: Record<StatsGranularity, string> = { day: 'Last 30 days', week: 'Last 26 weeks', month: 'Last 12 months', year: 'By year' };
/** What the tiles and the tables under the charts count: the period that holds now, so far. */
const NOW: Record<StatsGranularity, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' };
/** What their arrows compare it with. */
const SAME_POINT: Record<StatsGranularity, string> = {
  day: 'compared with yesterday up to the same hour',
  week: 'compared with last week up to the same day and hour',
  month: 'compared with last month up to the same day and hour',
  year: 'compared with last year up to the same day and hour',
};

/** A period's dates in the app's language: "Wed, Nov 18", "Nov 16 – 22", "November 2026", "2026". */
function periodDates(g: StatsGranularity, key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (g === 'year' || !m) return String(y);
  const start = Date.UTC(y, m - 1, d || 1);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { ...o, timeZone: 'UTC' });
  if (g === 'month') return f({ month: 'long', year: 'numeric' }).format(start);
  if (g === 'day') return f({ weekday: 'short', month: 'short', day: 'numeric' }).format(start);
  return f({ month: 'short', day: 'numeric' }).formatRange(start, start + 6 * 86400_000);
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev) return null;
  const d = (cur - prev) / prev;
  if (!Number.isFinite(d)) return null;
  const Icon = d > 0.005 ? ArrowUp : d < -0.005 ? ArrowDown : Minus;
  // Activity has no good or bad direction, so the change stays neutral.
  return (
    <span className="inline-flex items-center gap-0.5 text-[11.5px] text-fg-3">
      <Icon size={11} />
      {Math.abs(d) >= 10 ? `${Math.round(d)}×` : `${Math.round(Math.abs(d) * 100)}%`}
    </span>
  );
}

// Integers as the tiles show them, while they count.
const whole = (n: number) => compact(Math.round(n));

function Tile({
  icon,
  label,
  sub,
  cur,
  prev,
  format,
  i = 0,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  cur: number;
  prev?: number;
  /** How the number reads; it counts up to `cur` when it arrives or changes. */
  format: (n: number) => string;
  /** Its place, so the tiles come in one after another. */
  i?: number;
}) {
  const shown = useCountUp(cur);
  return (
    <div className="rounded-2xl border border-line bg-panel px-4 py-3" style={{ '--i': i } as React.CSSProperties}>
      <div className="flex items-center gap-1.5 text-[12px] text-fg-3">
        {icon}
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="tnum text-[22px] leading-tight font-semibold tracking-tight">{format(shown)}</span>
        {prev != null && <Delta cur={cur} prev={prev} />}
      </div>
      {sub && <div className="truncate text-[11.5px] text-fg-3">{sub}</div>}
    </div>
  );
}

function Card({ title, sub, children, className }: { title: string; sub?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl border border-line bg-panel p-4', className)}>
      <header className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[13px] font-semibold">{title}</h2>
        {sub && <div className="text-[12px] text-fg-3">{sub}</div>}
      </header>
      {children}
    </section>
  );
}

const num = (n: number) => n.toLocaleString();

/** A period's name in the language the app is shown in ("10月31日", "31 Οκτ"); in English, the server's ("Oct 31"). */
function periodLabel(g: StatsGranularity, key: string, label: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!LOCALE || g === 'year' || !y || !m) return label;
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString(LOCALE, g === 'month' ? { month: 'short', year: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Average output throughput (tokens/sec) over a bucket's reply-generation time. */
const tps = (t: { tokensOut: number; genMs: number }) => (t.genMs > 0 ? Math.round(t.tokensOut / (t.genMs / 1000)) : 0);

function totalsRow(t: StatsTotals) {
  return [t.sessions, t.prompts, t.commands, t.fileEdits, t.linesAdded, t.linesRemoved, t.tokensIn, t.tokensCached, t.tokensOut, tps(t)];
}

const COLS = ['Sessions', 'Prompts', 'Commands', 'File edits', 'Lines +', 'Lines −', 'Input', 'Cached input', 'Output', 'Tok/s'];

/** Daily to yearly activity: filters, totals, charts and tables. Scrolls with its page. */
export function StatsBody({ project: projectProp = null }: { project?: string | null }) {
  const spaces = useSpaces();
  const [g, setG] = useState<StatsGranularity>(() => {
    try {
      return (localStorage.getItem('wa.stats.g') as StatsGranularity) || 'day';
    } catch {
      return 'day';
    }
  });
  // All agents or one: claude, codex, or an ACP agent by id ("acp:console" is Custom); all models or one.
  const [agent, setAgent] = useState<string>('all');
  const [model, setModel] = useState<string | null>(null);
  // All projects or one ("none": the sessions in no project), from the address (?project=) and the table's links.
  const [project, setProject] = useState<string | null>(projectProp);
  useEffect(() => setProject(projectProp), [projectProp]);
  // The projects whose models show under them in By project (the one shown alone is open).
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [allProjects, setAllProjects] = useState(false);
  // The agents that have activity, from the last look at all of them (the filter offers those).
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem('wa.stats.g', g);
    } catch {}
    setLoading(true);
    // The tiles and the tables count the period that holds now; the charts, the window.
    api<StatsResponse>(`/api/stats?granularity=${g}&period=current&agent=${encodeURIComponent(agent)}&tz=${encodeURIComponent(TZ)}${model ? `&model=${encodeURIComponent(model)}` : ''}${project ? `&project=${encodeURIComponent(project)}` : ''}`)
      .then((r) => {
        setData(r);
        if (agent === 'all' && !model && !project) setAgents((r.windowAgents ?? r.agents).map(({ id, name }) => ({ id, name })));
      })
      .catch(toastError)
      .finally(() => setLoading(false));
  }, [g, agent, model, project, rev]);

  const sz = useIsMobile() ? 'sm' : 'md';
  const t = data?.totals;
  const p = data?.previous;
  const hasPrev = !!p && (p.prompts > 0 || p.tokensOut > 0);
  const b = (data?.buckets ?? []).map((x) => ({ ...x, label: periodLabel(g, x.key, x.label) }));
  // The whole window, for the per-period table's total (an older server sends only totals, for the window).
  const w = data?.window ?? t;
  // While another granularity loads, the period shown is still the old one's.
  const shownG = data?.granularity ?? g;
  // The projects with work (the sessions in no project last), the first twelve and the one with no project, until all are asked for.
  const byProject = data?.byProject ?? [];
  const projects = byProject.filter((x) => x.id != null);
  const none = byProject.find((x) => x.id == null);
  const shownProjects = [...(allProjects ? projects : projects.slice(0, PROJECTS_SHOWN)), ...(none ? [none] : [])];

  return (
    <div>
      <ModelPricesDialog open={pricing} models={data?.byModel ?? []} onClose={() => setPricing(false)} onSaved={() => setRev((r) => r + 1)} />
      <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Segmented<StatsGranularity>
            size={sz}
            value={g}
            onChange={setG}
            options={[
              { value: 'day', label: 'Daily' },
              { value: 'week', label: 'Weekly' },
              { value: 'month', label: 'Monthly' },
              { value: 'year', label: 'Yearly' },
            ]}
          />
          {/* Every agent that did something: on a narrow screen they scroll sideways rather than wrap. */}
          <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
            <div className="w-max">
              <Segmented
                size={sz}
                value={agent}
                onChange={setAgent}
                options={[
                  { value: 'all', label: 'All' },
                  ...(agents.length ? agents : [{ id: 'claude', name: 'Claude' }, { id: 'codex', name: 'Codex' }]).map((a) => ({
                    value: a.id,
                    label: a.id === 'claude' ? 'Claude' : a.name,
                    icon: <AgentIcon agent={a.id.startsWith('acp') ? 'acp' : (a.id as 'claude' | 'codex')} name={a.name} size={12} />,
                  })),
                ]}
              />
            </div>
          </div>
          {model && (
            <button onClick={() => setModel(null)} title="Show every model" className="inline-flex h-8 max-w-[260px] items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12.5px] text-accent">
              <span className="truncate font-mono">{model}</span>
              <X size={13} className="shrink-0" />
            </button>
          )}
          {project && <ProjectChip id={project} name={data?.byProject?.find((x) => (x.id ?? 'none') === project)?.name} spaces={spaces} onClear={() => { setProject(null); go('/stats', true); }} />}
          <Segmented
            size={sz}
            value={view}
            onChange={setView}
            options={[
              { value: 'chart', label: 'Charts', icon: <BarChart3 size={13} /> },
              { value: 'table', label: 'Table', icon: <Table2 size={13} /> },
            ]}
          />
          <span className="text-[12px] text-fg-3 sm:ml-auto">
            {g === 'month' && b.length > 0 && b.length < 12 ? `Since ${b[0].label}` : WINDOW[g]} · {TZ}
          </span>
        </div>

        {!data ? (
          <div className="flex justify-center py-20 text-fg-3">
            <Throbber size={28} />
          </div>
        ) : (
          <div className={cx('space-y-4 transition-opacity', loading && 'opacity-60')}>
            <div>
              {data.period && (
                <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px] text-fg-3">
                  <h2 className="text-[14px] font-semibold text-fg">{NOW[shownG]}</h2>
                  <span>{periodDates(shownG, data.period.key)}</span>
                  {hasPrev && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{SAME_POINT[shownG]}</span>
                    </>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Tile i={0} icon={<Plus size={13} />} label="Lines added" format={whole} cur={t!.linesAdded} prev={hasPrev ? p!.linesAdded : undefined} />
                <Tile i={1} icon={<Minus size={13} />} label="Lines removed" format={whole} cur={t!.linesRemoved} prev={hasPrev ? p!.linesRemoved : undefined} />
                <Tile
                  i={2}
                  icon={<TextCursorInput size={13} />}
                  label="Input tokens"
                  format={whole}
                  sub={`${compact(t!.tokensIn)} fresh · ${compact(t!.tokensCached)} cached`}
                  cur={t!.tokensIn + t!.tokensCached}
                  prev={hasPrev ? p!.tokensIn + p!.tokensCached : undefined}
                />
                <Tile i={3} icon={<MessageSquare size={13} />} label="Output tokens" format={whole} cur={t!.tokensOut} prev={hasPrev ? p!.tokensOut : undefined} />
                <Tile
                  i={4}
                  icon={<Gauge size={13} />}
                  label="Output speed"
                  format={(n) => `${num(Math.round(n))} tok/s`}
                  sub="avg over reply generation"
                  cur={tps(t!)}
                  prev={hasPrev ? tps(p!) : undefined}
                />
                <Tile i={5} icon={<CircleDollarSign size={13} />} label="API cost (est.)" format={dollars} sub="the same tokens at API prices" cur={t!.cost ?? 0} prev={hasPrev ? (p!.cost ?? 0) : undefined} />
                <Tile i={6} icon={<TextCursorInput size={13} />} label="Prompts" format={whole} sub={`${compact(t!.turns)} turns`} cur={t!.prompts} prev={hasPrev ? p!.prompts : undefined} />
                <Tile i={7} icon={<Users size={13} />} label="Sessions" format={whole} cur={t!.sessions} prev={hasPrev ? p!.sessions : undefined} />
                <Tile i={8} icon={<SquareTerminal size={13} />} label="Commands" format={whole} sub={`${compact(t!.toolCalls)} tool calls`} cur={t!.commands} prev={hasPrev ? p!.commands : undefined} />
                <Tile i={9} icon={<FileDiff size={13} />} label="File edits" format={whole} cur={t!.fileEdits} prev={hasPrev ? p!.fileEdits : undefined} />
              </div>
            </div>

            {view === 'table' ? (
              <Card title="Per period" sub={`${b.length} periods, newest first`}>
                <div className="overflow-x-auto">
                  <table className="tnum w-full text-[12.5px]">
                    <thead>
                      <tr className="text-left text-[11px] text-fg-3">
                        <th className="py-1.5 pr-4 font-medium">Period</th>
                        {COLS.map((c) => (
                          <th key={c} className="py-1.5 pr-4 text-right font-medium whitespace-nowrap">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[...b].reverse().map((r) => (
                        <tr key={r.key} className="border-t border-line">
                          <td className="py-1.5 pr-4 whitespace-nowrap">{r.label}</td>
                          {totalsRow(r).map((v, i) => (
                            <td key={i} className={cx('py-1.5 pr-4 text-right', i === 4 && v ? 'text-add' : i === 5 && v ? 'text-del' : !v && 'text-fg-3')}>
                              {num(v)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr className="border-t border-line-2 font-semibold">
                        <td className="py-1.5 pr-4">Total</td>
                        {totalsRow(w!).map((v, i) => (
                          <td key={i} className="py-1.5 pr-4 text-right">
                            {num(v)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : (
              <>
                <Card
                  title="Lines changed"
                  sub={
                    <Legend
                      shape="rect"
                      items={[
                        { label: 'Added', color: 'var(--add)', value: `+${compact(t!.linesAdded)}` },
                        { label: 'Removed', color: 'var(--del)', value: `−${compact(t!.linesRemoved)}` },
                      ]}
                    />
                  }
                >
                  <DivergingColumns
                    data={b.map((x) => ({ key: x.key, label: x.label, up: x.linesAdded, down: x.linesRemoved }))}
                    format={(v) => compact(v)}
                    up={{ label: 'added', color: 'var(--add)' }}
                    down={{ label: 'removed', color: 'var(--del)' }}
                  />
                </Card>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card
                    title="Input tokens"
                    sub={
                      <Legend
                        shape="rect"
                        items={[
                          { label: 'Fresh', color: 'var(--viz-1)', value: compact(t!.tokensIn) },
                          { label: 'Cached', color: 'var(--viz-2)', value: compact(t!.tokensCached) },
                        ]}
                      />
                    }
                  >
                    <StackedColumns
                      data={b.map((x) => ({ key: x.key, label: x.label, values: [x.tokensIn, x.tokensCached] }))}
                      series={[
                        { label: 'fresh', color: 'var(--viz-1)' },
                        { label: 'cached', color: 'var(--viz-2)' },
                      ]}
                      format={(v) => compact(v)}
                    />
                  </Card>
                  <Card title="Output tokens" sub={compact(t!.tokensOut)}>
                    <Columns label="Output tokens" data={b.map((x) => ({ key: x.key, value: x.tokensOut, label: x.label }))} format={(v) => compact(v)} height={170} />
                  </Card>
                </div>
                <Card title="Output throughput" sub={`${num(tps(t!))} tok/s avg`}>
                  <Columns label="Output throughput (tokens/sec)" data={b.map((x) => ({ key: x.key, value: tps(x), label: x.label }))} format={(v) => `${num(v)} tok/s`} axisFormat={(v) => num(v)} height={150} />
                </Card>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {(
                    [
                      ['Prompts', 'prompts'],
                      ['Sessions', 'sessions'],
                      ['Commands', 'commands'],
                      ['File edits', 'fileEdits'],
                    ] as const
                  ).map(([label, k]) => (
                    <Card key={k} title={label} sub={compact(t![k])}>
                      <Columns label={label} data={b.map((x) => ({ key: x.key, value: x[k], label: x.label }))} format={(v) => compact(v)} height={120} />
                    </Card>
                  ))}
                </div>
              </>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="By agent" sub={NOW[shownG]}>
                <div className="overflow-x-auto">
                <table className="tnum w-full text-[12.5px]">
                  <thead>
                    <tr className="text-left text-[11px] text-fg-3">
                      <th className="py-1.5 pr-3 font-medium">Agent</th>
                      <th className="py-1.5 pr-3 text-right font-medium">Sessions</th>
                      <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Prompts</th>
                      <th className="py-1.5 pr-3 text-right font-medium">Lines</th>
                      <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Input</th>
                      <th className="py-1.5 text-right font-medium">Output</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.agents.map((v) => {
                      const a = v.id;
                      return (
                        <tr key={a} className="border-t border-line">
                          <td className="py-1.5 pr-3">
                            <span className="flex items-center gap-1.5 whitespace-nowrap">
                              <AgentIcon agent={a.startsWith('acp') ? 'acp' : (a as 'claude' | 'codex')} name={v.name} size={13} /> {v.name}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3 text-right">{num(v.sessions)}</td>
                          <td className="hidden py-1.5 pr-3 text-right sm:table-cell">{num(v.prompts)}</td>
                          <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                            <span className="text-add">+{compact(v.linesAdded)}</span> <span className="text-del">−{compact(v.linesRemoved)}</span>
                          </td>
                          <td className="hidden py-1.5 pr-3 text-right sm:table-cell">{compact(v.tokensIn + v.tokensCached)}</td>
                          <td className="py-1.5 text-right">{compact(v.tokensOut)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </Card>
              <Card
                title="By project"
                sub={
                  <>
                    <span>{NOW[shownG]}</span>
                    <span aria-hidden> · </span>
                    <span>Click a project for its models</span>
                  </>
                }
              >
                <div className="overflow-x-auto">
                  <table className="tnum w-full table-fixed text-[12.5px] sm:table-auto">
                    <thead>
                      <tr className="text-left text-[11px] text-fg-3">
                        <th className="py-1.5 pr-3 font-medium">Project</th>
                        <th className="w-[64px] py-1.5 pr-3 text-right font-medium sm:w-auto">Sessions</th>
                        <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Lines</th>
                        <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Input</th>
                        <th className="w-[64px] py-1.5 pr-3 text-right font-medium sm:w-auto">Output</th>
                        <th className="w-[84px] py-1.5 text-right font-medium sm:w-auto">API cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownProjects.map((pr) => {
                        const key = pr.id ?? 'none';
                        const isOpen = project === key || open.has(key);
                        return (
                          <ProjectRows
                            key={key}
                            pr={pr}
                            open={isOpen}
                            alone={project === key}
                            spaces={spaces}
                            onToggle={() =>
                              setOpen((o) => {
                                const n = new Set(o);
                                if (n.has(key)) n.delete(key);
                                else n.add(key);
                                return n;
                              })
                            }
                            onAlone={() => {
                              setProject(key);
                              go(`/stats?project=${encodeURIComponent(key)}`, true);
                            }}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {projects.length > PROJECTS_SHOWN && (
                  <button onClick={() => setAllProjects((x) => !x)} className="mt-2 text-[12px] text-accent hover:underline">
                    {allProjects ? 'Show fewer' : tr(`Show all ${projects.length}`)}
                  </button>
                )}
              </Card>
              <Card
                className="lg:col-span-2"
                title="By model"
                sub={
                  <span>
                    <span>{NOW[shownG]}</span>
                    <span aria-hidden> · </span>
                    {model ? 'Showing one model · ' : 'Click a model to see it alone · '}
                    <button onClick={() => setPricing(true)} className="text-accent hover:underline">
                      Model prices
                    </button>
                  </span>
                }
              >
                <div className="overflow-x-auto">
                <table className="tnum w-full table-fixed text-[12.5px] sm:table-auto">
                  <thead>
                    <tr className="text-left text-[11px] text-fg-3">
                      <th className="py-1.5 pr-3 font-medium">Model</th>
                      <th className="w-[64px] py-1.5 pr-3 text-right font-medium sm:w-auto">Sessions</th>
                      <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Prompts</th>
                      <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Input</th>
                      <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Cached</th>
                      <th className="w-[64px] py-1.5 pr-3 text-right font-medium sm:w-auto">Output</th>
                      <th className="w-[84px] py-1.5 text-right font-medium sm:w-auto">API cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byModel.slice(0, 12).map((m) => (
                      <tr key={m.model} className="border-t border-line">
                        <td className="truncate py-1.5 pr-3 font-mono text-[12px] sm:max-w-[220px]" title={m.price ? `$${m.price.input}/M in · $${m.price.output}/M out (${m.price.source === 'custom' ? 'your price' : 'public price table'})` : 'No price known'}>
                          {/* A model opens the page for it alone. */}
                          <button onClick={() => setModel(model === m.model ? null : m.model)} className="max-w-full truncate text-left hover:text-accent">
                            {m.model}
                          </button>
                        </td>
                        <td className="py-1.5 pr-3 text-right">{num(m.sessions ?? 0)}</td>
                        <td className="hidden py-1.5 pr-3 text-right sm:table-cell">{num(m.prompts ?? 0)}</td>
                        <td className="hidden py-1.5 pr-3 text-right sm:table-cell">{compact(m.tokensIn)}</td>
                        <td className="hidden py-1.5 pr-3 text-right sm:table-cell">{compact(m.tokensCached)}</td>
                        <td className="py-1.5 pr-3 text-right">{compact(m.tokensOut)}</td>
                        <td className="py-1.5 text-right">
                          {m.cost != null ? (
                            dollars(m.cost)
                          ) : m.model.startsWith('openrouter/') ? (
                            <span className="text-fg-3">—</span>
                          ) : (
                            <button onClick={() => setPricing(true)} className="text-fg-3 hover:text-accent">
                              set a price
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** How many projects By project lists before "Show all". */
const PROJECTS_SHOWN = 12;

/** The chip for the one project shown, as the model's: its mark and name, and the way back to every project. */
function ProjectChip({ id, name, spaces, onClear }: { id: string; name?: string; spaces: SpaceView[] | null; onClear: () => void }) {
  const space = id === 'none' ? undefined : spaces?.find((x) => x.id === id);
  const shown = space?.name ?? name ?? id;
  return (
    <button onClick={onClear} title="Show every project" className="inline-flex h-8 max-w-[260px] items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12.5px] text-accent">
      {id === 'none' ? (
        <span className="truncate">Not in a project</span>
      ) : (
        <>
          <SpaceMark s={space ?? { name: shown, color: 'blue' }} size={14} />
          <span translate="no" className="truncate">
            {shown}
          </span>
        </>
      )}
      <X size={13} className="shrink-0" />
    </button>
  );
}

/** A project's row in By project, and under it, while it is open, its models and the way to show it alone. */
function ProjectRows({ pr, open, alone, spaces, onToggle, onAlone }: { pr: ProjectUsage; open: boolean; alone: boolean; spaces: SpaceView[] | null; onToggle: () => void; onAlone: () => void }) {
  const none = pr.id == null;
  const space = none ? undefined : spaces?.find((x) => x.id === pr.id);
  const name = space?.name ?? pr.name ?? pr.id ?? '';
  const priced = pr.models.some((m) => m.cost != null);
  const input = pr.tokensIn + pr.tokensCached;
  const inputTitle = tr(`${compact(pr.tokensIn)} fresh · ${compact(pr.tokensCached)} cached`);
  return (
    <>
      <tr className="border-t border-line">
        <td className="py-1.5 pr-3">
          <button onClick={onToggle} aria-expanded={open} className="flex w-full min-w-0 items-center gap-1.5 text-left hover:text-accent">
            <ChevronRight size={12} className={cx('shrink-0 text-fg-3 transition-transform', open && 'rotate-90')} />
            {none ? (
              <span className="truncate text-fg-3">Not in a project</span>
            ) : (
              <>
                <SpaceMark s={space ?? { name, color: 'blue' }} size={16} />
                <span translate="no" className="truncate">
                  {name}
                </span>
              </>
            )}
          </button>
        </td>
        <td className="py-1.5 pr-3 text-right">{num(pr.sessions)}</td>
        <td className="hidden py-1.5 pr-3 text-right whitespace-nowrap sm:table-cell">
          <span className="text-add">+{compact(pr.linesAdded)}</span> <span className="text-del">−{compact(pr.linesRemoved)}</span>
        </td>
        <td className="hidden py-1.5 pr-3 text-right sm:table-cell" title={inputTitle}>
          {compact(input)}
        </td>
        <td className="py-1.5 pr-3 text-right">{compact(pr.tokensOut)}</td>
        <td className="py-1.5 text-right">{priced ? dollars(pr.cost ?? 0) : <span className="text-fg-3">—</span>}</td>
      </tr>
      {open && (
        <>
          {pr.models.map((m) => (
            <tr key={m.model}>
              <td className="truncate py-1 pr-3 pl-[18px] font-mono text-[12px] text-fg-2" title={m.price ? `$${m.price.input}/M in · $${m.price.output}/M out (${m.price.source === 'custom' ? 'your price' : 'public price table'})` : 'No price known'}>
                {m.model}
              </td>
              <td className="py-1 pr-3 text-right text-fg-2">{num(m.sessions ?? 0)}</td>
              <td className="hidden sm:table-cell" />
              <td className="hidden py-1 pr-3 text-right text-fg-2 sm:table-cell" title={tr(`${compact(m.tokensIn)} fresh · ${compact(m.tokensCached)} cached`)}>
                {compact(m.tokensIn + m.tokensCached)}
              </td>
              <td className="py-1 pr-3 text-right text-fg-2">{compact(m.tokensOut)}</td>
              <td className="py-1 text-right text-fg-2">{m.cost != null ? dollars(m.cost) : <span className="text-fg-3">—</span>}</td>
            </tr>
          ))}
          {/* Not while it is shown alone: the chip at the top is the way back. In the table's own cells, not one spanning
              them: a span of six where a phone shows four made two more columns there. */}
          {!alone && (
            <tr>
              <td className="py-1 pr-3 pl-[18px] text-[12px] whitespace-nowrap">
                <button onClick={onAlone} className="text-accent hover:underline">
                  {none ? 'Show these sessions alone' : 'Show this project alone'}
                </button>
              </td>
              <td />
              <td className="hidden sm:table-cell" />
              <td className="hidden sm:table-cell" />
              <td />
              <td />
            </tr>
          )}
        </>
      )}
    </>
  );
}

/** "$0.42", "$12.30", "$1,284". */
function dollars(v: number): string {
  return v >= 1000 ? `$${Math.round(v).toLocaleString()}` : `$${v.toFixed(2)}`;
}

/**
 * Today in a line, in plain words: "Today · 7 sessions · 12 file edits · $0.84" (a part that is zero left out). The
 * cost is Activity's API cost (est.): what the tokens cost at API prices, which on a plan is not what you pay, as its
 * hover says with the lines, tokens and prompts.
 */
export function TodayStrip() {
  const [r, setR] = useState<StatsResponse | null>(null);
  useEffect(() => {
    const load = () =>
      api<StatsResponse>(`/api/stats?granularity=day&count=1&tz=${encodeURIComponent(TZ)}`)
        .then(setR)
        .catch(() => {});
    void load();
    // Kept current while the page is open: its numbers count to the new ones.
    const every = window.setInterval(() => document.visibilityState === 'visible' && void load(), 60_000);
    return () => window.clearInterval(every);
  }, []);
  const t = r?.totals;
  if (!t || (!t.prompts && !t.tokensOut)) return null;
  const cost = t.cost && t.cost >= 0.005 ? t.cost : 0;
  // Claude Code and Codex ran today: on a plan, the cost is not what you pay.
  const plan = !!r && ((r.byAgent?.claude?.tokensOut ?? 0) > 0 || (r.byAgent?.codex?.tokensOut ?? 0) > 0);
  // The numbers count to their new values (Count); a single one reads as a word ("1 session").
  const parts: { key: string; text: ReactNode }[] = [];
  if (t.sessions) parts.push({ key: 'sessions', text: t.sessions === 1 ? '1 session' : <Count value={t.sessions} format={(n) => `${Math.round(n)} sessions`} /> });
  if (t.fileEdits) parts.push({ key: 'edits', text: t.fileEdits === 1 ? '1 file edit' : <Count value={t.fileEdits} format={(n) => `${Math.round(n)} file edits`} /> });
  if (cost) parts.push({ key: 'cost', text: <Count value={cost} format={usd} /> });
  const hint = [
    cost && plan ? AT_API_PRICES : cost ? 'At each model’s price' : null,
    t.linesAdded || t.linesRemoved ? `+${t.linesAdded.toLocaleString(LOCALE)} −${t.linesRemoved.toLocaleString(LOCALE)} lines` : null,
    `${compact(t.tokensIn + t.tokensCached)} tokens in · ${compact(t.tokensOut)} out`,
    t.prompts === 1 ? '1 prompt' : `${t.prompts} prompts`,
    'Click for Activity',
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <button onClick={() => go('/stats')} title={hint} className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-md text-[12.5px] text-fg-2 hover:text-fg">
      <span className="font-medium text-fg">Today</span>
      {parts.map((p) => (
        <span key={p.key} className="flex items-center gap-x-1.5">
          <span className="text-fg-3" aria-hidden>
            ·
          </span>
          <span className="tnum">{p.text}</span>
        </span>
      ))}
    </button>
  );
}
