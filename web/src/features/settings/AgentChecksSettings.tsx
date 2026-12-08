// Settings → Agents → Check agents: runs every agent program installed here through the same short checks in a scratch Hydor,
// shows what a run costs before it starts, and puts the result in a table with every difference from what Hydor expects marked.
// Once a week it can run by itself and tell the Inbox what changed.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Play, Square } from 'lucide-react';
import {
  CHECKS,
  CHECK_PROGRAMS,
  CHECK_SHORT,
  DECLARED,
  OUTCOME_MARK,
  checkInfo,
  tally,
  type CheckId,
  type CheckProgram,
  type CheckRun,
  type CheckSettings,
  type CheckState,
  type Difference,
  type ProgramResult,
} from '@shared/agent-checks';
import { api, enc, post, put } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { toastError } from '../../lib/store';
import { Badge, Button, cx, Throbber, Switch, inputCls } from '../../components/ui';
import { EmptyRow, Group, Row, Select, Stack } from './kit';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nameOf = (id: string) => CHECK_PROGRAMS.find((p) => p.id === id)?.name ?? id;
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const usd = (n: number) => (n >= 0.1 ? `$${n.toFixed(2)}` : `$${n.toFixed(3)}`);

const STATE_TEXT: Record<Exclude<ProgramResult['state'], 'done'>, string> = {
  'not-installed': 'Not installed',
  'not-signed-in': 'Not signed in',
  'not-set-up': 'Not set up',
  'timed-out': 'Ran out of time',
  error: 'Stopped by an error',
};

const KIND_LABEL: Record<Difference['kind'], string> = { broken: 'Does not work', lacks: 'Not there', more: 'Works beyond what Hydor offers' };

/** One cell of the table: how the check came out, ringed when it differs from what Hydor expects. */
function Cell({ outcome, differs, picked, onPick, label }: { outcome?: string; differs: boolean; picked: boolean; onPick: () => void; label: string }) {
  const tone = outcome === 'pass' ? 'text-ok' : outcome === 'fail' ? 'text-err' : 'text-fg-3';
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={picked}
      onClick={onPick}
      className={cx(
        'mx-auto flex h-7 w-8 items-center justify-center rounded-md text-[14px] font-semibold transition-colors hover:bg-bg-3',
        tone,
        differs && 'bg-warn/10 ring-1 ring-warn',
        picked && 'bg-bg-3 ring-1 ring-fg-3',
      )}
    >
      {OUTCOME_MARK[(outcome ?? 'skipped') as keyof typeof OUTCOME_MARK]}
    </button>
  );
}

function ResultTable({ run }: { run: CheckRun }) {
  const [pick, setPick] = useState<{ program: CheckProgram; check: CheckId } | null>(null);
  const diff = (p: CheckProgram, c: CheckId) => run.differences.find((d) => d.program === p && d.check === c);
  const picked = pick && run.programs.find((p) => p.id === pick.program);
  const result = picked?.checks[pick!.check];
  const declared = pick ? DECLARED[pick.program][pick.check] : null;
  const d = pick ? diff(pick.program, pick.check) : undefined;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-[12.5px]">
          <thead>
            <tr className="text-fg-3">
              <th className="sticky left-0 z-10 bg-panel py-2 pr-2 pl-3 text-left font-medium">Program</th>
              {CHECKS.map((c) => (
                <th key={c.id} title={c.what} className="px-0.5 py-2 text-center font-medium">
                  {CHECK_SHORT[c.id]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {run.programs.map((p) => {
              const t = tally(p);
              return (
                <tr key={p.id} className="border-t border-line">
                  <th scope="row" className="sticky left-0 z-10 bg-panel py-1.5 pr-2 pl-3 text-left font-normal text-fg">
                    <div className="whitespace-nowrap" translate="no">
                      {nameOf(p.id)}
                    </div>
                    <div className="text-[11.5px] text-fg-3" translate="no">
                      {p.state === 'done' ? [p.version, p.model].filter(Boolean).join(' · ') || `${t.passed} passed` : p.note && p.state !== 'not-installed' ? p.note : ''}
                    </div>
                  </th>
                  {p.state !== 'done' ? (
                    <td colSpan={CHECKS.length} className="px-2 text-[12.5px] text-fg-3">
                      {STATE_TEXT[p.state]}
                    </td>
                  ) : (
                    CHECKS.map((c) => (
                      <td key={c.id} className="px-0.5 py-1">
                        <Cell
                          outcome={p.checks[c.id]?.outcome}
                          differs={!!diff(p.id, c.id)}
                          picked={pick?.program === p.id && pick.check === c.id}
                          onPick={() => setPick(pick?.program === p.id && pick.check === c.id ? null : { program: p.id, check: c.id })}
                          label={`${nameOf(p.id)}, ${c.label}: ${p.checks[c.id]?.outcome ?? 'not tried'}${diff(p.id, c.id) ? ', differs from what Hydor expects' : ''}`}
                        />
                      </td>
                    ))
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-3 py-2 text-[12px] text-fg-3">
        <span>
          <span className="font-semibold text-ok">{OUTCOME_MARK.pass}</span> works
        </span>
        <span>
          <span className="font-semibold text-err">{OUTCOME_MARK.fail}</span> does not work
        </span>
        <span>
          <span className="font-semibold">{OUTCOME_MARK.unsupported}</span> not there
        </span>
        <span>
          <span className="font-semibold">{OUTCOME_MARK.skipped}</span> not tried
        </span>
        <span>
          <span className="rounded bg-warn/10 px-1 text-warn ring-1 ring-warn">ringed</span> differs from what Hydor expects
        </span>
      </div>
      {pick && declared && (
        <div className="space-y-1 border-t border-line px-3 py-2.5 text-[12.5px] leading-snug">
          <div className="font-medium text-fg">
            <span translate="no">{nameOf(pick.program)}</span> · {checkInfo(pick.check)?.label}
          </div>
          <div className="text-fg-2">{checkInfo(pick.check)?.what}</div>
          <div className="text-fg-2">
            {result ? (
              <>
                Came out: <span className="font-medium text-fg">{{ pass: 'it works', fail: 'it does not work', unsupported: 'not there', skipped: 'not tried' }[result.outcome]}</span>
                {result.note ? <span translate="no"> — {result.note}</span> : null}
              </>
            ) : (
              'Not tried.'
            )}
          </div>
          <div className="text-fg-3">
            Hydor says: {declared.says === 'yes' ? 'it works' : declared.says === 'no' ? 'not offered' : 'works when the program offers it'} — {declared.why}
          </div>
          {d && <div className="text-warn">{KIND_LABEL[d.kind]}: this is not what Hydor expects.</div>}
        </div>
      )}
    </>
  );
}

export function AgentChecksSettings() {
  const [st, setSt] = useState<CheckState | null>(null);
  const [shown, setShown] = useState<CheckRun | null>(null);
  const [off, setOff] = useState<Set<CheckProgram>>(new Set());
  const [busy, setBusy] = useState(false);
  const load = useCallback((programs?: CheckProgram[]) => api<CheckState>(`/api/agent-checks${programs ? `?programs=${programs.join(',')}` : ''}`).then(setSt).catch(toastError), []);
  useEffect(() => {
    load();
  }, [load]);
  useFeatureEvent('agentchecks', (e) => {
    const s = e.data as CheckState;
    // What a run is doing shows at once; the estimate follows the choice made here.
    setSt((was) => (was && off.size ? { ...s, estimate: was.estimate } : s));
    setShown(null);
  });
  const run = shown ?? st?.last ?? null;
  const settings = st?.settings;
  const chosen = useMemo(() => (st ? st.estimate.programs.filter((p) => p.installed && !off.has(p.id)).map((p) => p.id) : []), [st, off]);
  const change = (patch: Partial<CheckSettings>) => put<CheckState>('/api/agent-checks/settings', patch).then(setSt, toastError);
  const toggle = (id: CheckProgram) => {
    const next = new Set(off);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOff(next);
    load(st!.estimate.programs.filter((p) => p.installed && !next.has(p.id)).map((p) => p.id));
  };
  const start = async () => {
    setBusy(true);
    try {
      setSt(await post<CheckState>('/api/agent-checks/run', { programs: chosen }));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const stop = () => post<CheckState>('/api/agent-checks/stop').then(setSt, toastError);
  const open = (id: string) => api<CheckRun>(`/api/agent-checks/runs/${enc(id)}`).then(setShown, toastError);
  if (!st) return <Row label="Looking for your agent programs…" control={<Throbber className="text-fg-3" />} />;
  const est = st.estimate;
  const installed = est.programs.filter((p) => p.installed);
  const running = st.running;
  const sel = est.programs.filter((p) => p.installed && !off.has(p.id));
  const totalUsd = sel.reduce((n, p) => n + (p.usd ?? 0), 0);
  const unpriced = sel.some((p) => p.usd === null || p.usd === undefined);
  const turns = sel.reduce((n, p) => n + p.turns, 0);
  const tIn = sel.reduce((n, p) => n + p.tokensIn, 0);
  const tOut = sel.reduce((n, p) => n + p.tokensOut, 0);
  const mins = est.minutes;
  const measured = sel.filter((p) => p.measuredAt);
  // What the weekly run reads each time: the programs it does not leave out.
  const weeklyIn = est.programs.filter((p) => p.installed && !settings?.skip.includes(p.id)).reduce((n, p) => n + p.tokensIn, 0);
  return (
    <Stack>
      <Group
        title="Check your agents"
        hint="Each agent program here goes through the same short checks in a scratch copy of Hydor, on its cheapest model. Nothing of it stays in your sessions."
        info="The checks: it starts and answers, uses one of Hydor’s tools, asks before writing a file and leaves it unwritten when you say no, reads a picture, stops mid-turn, picks up again after a restart, forks, reports what it used, and switches model and effort. What comes out is compared with what Hydor’s code says each program does, and every difference is marked."
      >
        {!installed.length ? (
          <EmptyRow>No agent program is installed here yet. Add one in Settings → Accounts or More agents.</EmptyRow>
        ) : (
          <>
            <div className="space-y-2 px-3 py-3">
              <div className="text-[12.5px] font-medium text-fg-2">What this run costs, before it starts</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  [String(turns), 'model calls'],
                  [`${Math.round(tIn / 1000)}k`, 'tokens read'],
                  [`${(tOut / 1000).toFixed(1)}k`, 'tokens written'],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-lg bg-bg-2 px-2 py-2">
                    <div className="text-[16px] font-semibold text-fg">{v}</div>
                    <div className="text-[11.5px] text-fg-3">{l}</div>
                  </div>
                ))}
              </div>
              <div className="text-[12.5px] leading-snug text-fg-2">
                {totalUsd > 0 ? (
                  <>
                    About <span className="font-semibold text-fg">{usd(totalUsd)}</span> at API prices{unpriced ? ' for the models that have a price' : ''}.{' '}
                  </>
                ) : (
                  <>No price is known before the run. </>
                )}
                Claude Code, Codex, Grok Build and Antigravity draw on their plans instead. It may take up to {mins} minutes.
              </div>
              <div className="text-[12px] leading-snug text-fg-3">
                <div>Tokens read include the cached ones: every call reads the program’s own instructions and Hydor’s tools again.</div>
                {measured.length > 0 && (
                  <div>For {measured.map((p) => nameOf(p.id)).join(', ')} they are what its last run used.</div>
                )}
              </div>
            </div>
            <div className="divide-y divide-line border-t border-line">
              {est.programs.map((p) => (
                <label key={p.id} className={cx('flex min-h-9 items-center gap-2.5 px-3 py-1.5 text-[13px]', p.installed ? 'cursor-pointer text-fg' : 'text-fg-3')}>
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" disabled={!p.installed || !!running} checked={p.installed && !off.has(p.id)} onChange={() => toggle(p.id)} />
                  <span className="min-w-0 flex-1 truncate" translate="no">
                    {nameOf(p.id)}
                  </span>
                  {!p.installed ? (
                    <span className="text-[12px]">Not installed</span>
                  ) : (
                    <span className="shrink-0 text-[12px] text-fg-3">
                      <span translate="no">{p.model ? `${p.model} · ` : ''}</span>
                      {p.usd === null || p.usd === undefined ? 'no price known' : usd(p.usd)}
                      {p.plan ? ' · plan' : ''}
                    </span>
                  )}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line px-3 py-2.5">
              {running ? (
                <>
                  <Throbber className="text-fg-3" />
                  <div className="min-w-0 flex-1 text-[13px] text-fg-2">
                    <span translate="no">{running.program ? nameOf(running.program) : 'Starting'}</span>
                    {running.check ? <> · {checkInfo(running.check)?.label}</> : null}
                    <span className="text-fg-3">
                      {' '}
                      · {running.done} of {running.total}
                    </span>
                  </div>
                  <Button size="sm" variant="secondary" icon={<Square size={13} />} onClick={stop}>
                    Stop
                  </Button>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1 text-[12.5px] text-fg-3">The run starts when you press the button, and ends every program it started.</div>
                  <Button size="sm" variant="primary" icon={<Play size={13} />} disabled={busy || !chosen.length} onClick={start}>
                    Run the checks
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </Group>

      {run && (
        <Group
          title={
            <span className="flex flex-wrap items-center gap-2">
              Result
              {run.differences.length ? (
                <Badge tone="warn">
                  {run.differences.length} {run.differences.length === 1 ? 'difference' : 'differences'}
                </Badge>
              ) : (
                <Badge tone="ok">As Hydor expects</Badge>
              )}
              {run.stopped && <Badge>Stopped</Badge>}
            </span>
          }
          hint={`${when(run.startedAt)} · ${{ manual: 'run by you', weekly: 'weekly run', cli: 'npm run bench:agents' }[run.trigger]}${run.app ? ` · Hydor ${run.app}` : ''}${shown ? '' : ''}`}
        >
          <ResultTable run={run} />
          {run.differences.length > 0 && (
            <div className="divide-y divide-line border-t border-line">
              {run.differences.map((d) => (
                <div key={`${d.program}${d.check}`} className="flex gap-2.5 px-3 py-2.5">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warn" />
                  <div className="min-w-0 text-[12.5px] leading-snug text-fg-2">
                    <div className="mb-0.5">
                      <Badge tone={d.kind === 'broken' ? 'err' : d.kind === 'more' ? 'info' : 'warn'}>{KIND_LABEL[d.kind]}</Badge>
                    </div>
                    <span translate="no">{d.text}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!run.differences.length && (
            <div className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-[12.5px] text-fg-2">
              <CheckCircle2 size={15} className="text-ok" /> Every program does what Hydor expects of it.
            </div>
          )}
          {(() => {
            const used = run.programs.filter((p) => p.tokens);
            if (!used.length) return null;
            const sum = run.programs.reduce((n, p) => n + (p.costUsd ?? 0), 0);
            return (
              <div className="border-t border-line px-3 py-2 text-[12px] leading-snug text-fg-3">
                Used {used.reduce((n, p) => n + p.tokens!.in + p.tokens!.cached, 0).toLocaleString()} tokens read and {used.reduce((n, p) => n + p.tokens!.out, 0).toLocaleString()} written{sum > 0 ? `, ${usd(sum)} at API prices where a model has a price` : ''}.
              </div>
            );
          })()}
        </Group>
      )}

      <Group title="Every week" hint="Run by itself, and tell the Inbox what changed since the run before. It uses your plans, so it is off until you turn it on.">
        <Row label="Check every week" control={<Switch on={settings!.weekly} label="Check every week" onChange={(weekly) => change({ weekly })} />}>
          {settings!.weekly && st.nextAt && <div className="text-[12.5px] text-fg-3">Next: {when(st.nextAt)}</div>}
          <div className="text-[12.5px] text-fg-3">Each run reads about {(weeklyIn / 1e6).toFixed(1)} million tokens from your plans, the cached ones included.</div>
        </Row>
        {settings!.weekly && (
          <>
            <Row
              label="Day and time"
              control={
                <div className="flex items-center gap-2">
                  <span className="shrink-0">
                    <Select label="Day of the week" value={String(settings!.day)} options={DAYS.map((d, i) => ({ value: String(i), label: d }))} onChange={(v) => change({ day: Number(v) })} width={180} />
                  </span>
                  <input aria-label="Time" type="time" className={cx(inputCls, 'h-8 w-28')} value={settings!.time} onChange={(e) => e.target.value && change({ time: e.target.value })} />
                </div>
              }
            />
            <Row label="Only after a program updates" hint="A week with no new version of Hydor or of a program is skipped" control={<Switch on={settings!.onlyUpdated} label="Only after a program updates" onChange={(onlyUpdated) => change({ onlyUpdated })} />} />
            <Row label="Leave out" hint="Programs the weekly run and the button skip">
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CHECK_PROGRAMS.map((p) => {
                  const out = settings!.skip.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={out}
                      translate="no"
                      onClick={() => change({ skip: out ? settings!.skip.filter((x) => x !== p.id) : [...settings!.skip, p.id] })}
                      className={cx('h-7 rounded-lg px-2.5 text-[12.5px] ring-1 ring-inset transition-colors', out ? 'bg-bg-3 text-fg-3 line-through ring-line-2' : 'text-fg-2 ring-line hover:bg-bg-2')}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </Row>
          </>
        )}
      </Group>

      {st.history.length > 0 && (
        <Group title="Earlier runs" hint="Open one to see its table">
          {[...(st.last ? [{ id: st.last.id, startedAt: st.last.startedAt, trigger: st.last.trigger, differences: st.last.differences.length, passed: st.last.programs.reduce((n, p) => n + tally(p).passed, 0), tried: st.last.programs.reduce((n, p) => n + tally(p).passed + tally(p).failed + tally(p).unsupported, 0) }] : []), ...st.history].map((h) => (
            <Row
              key={h.id}
              label={when(h.startedAt)}
              hint={`${{ manual: 'run by you', weekly: 'weekly run', cli: 'npm run bench:agents' }[h.trigger]} · ${h.passed} of ${h.tried} checks work`}
              control={<Badge tone={h.differences ? 'warn' : 'ok'}>{h.differences ? `${h.differences} ${h.differences === 1 ? 'difference' : 'differences'}` : 'As expected'}</Badge>}
              onClick={() => (h.id === st.last?.id ? setShown(null) : open(h.id))}
            />
          ))}
        </Group>
      )}
    </Stack>
  );
}
