// Move a schedule to another machine (Settings → Machines): after the move it runs only there. Pick the machine and Hydor says
// what the schedule needs and whether it is there (the project it works in, the agent it starts as, what runs it, the accounts
// and keys its words name, what it watches, its time zone), asks for what is missing (a project or folder, an agent) and moves it
// when you press Move: made there paused, taken away here, then turned on, so it never runs on both. MoveHost.tsx opens it from anywhere.
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Check, CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import type { MoveCheck, MovePlan, Moved } from '@shared/schedule-move';
import { Button, cx, Dialog, inputCls, Throbber } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { api, enc, post } from '../../lib/api';
import { untilText } from '../../lib/format';
import { machineId, machinePath } from '../../lib/machine';
import { useMachines } from '../../lib/machines';
import { go } from '../../lib/nav';
import { useMoveTargets } from './moveTargets';

/** One of a few exclusive choices, as a row with a round mark (the machine to move it to). The look of Send's. */
function Choice({ on, off, label, hint, dot, onClick }: { on: boolean; off?: boolean; label: React.ReactNode; hint?: React.ReactNode; dot?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={off}
      onClick={onClick}
      className={cx(
        'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-50',
        on ? 'border-accent/50 bg-accent-soft' : 'border-line bg-bg-1 hover:border-line-2 disabled:hover:border-line',
      )}
    >
      <span className={cx('mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', on ? 'border-accent bg-accent text-accent-fg' : 'border-line-2')}>{on && <Check size={11} strokeWidth={3} />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px] font-medium">
          {dot && <span className={cx('h-2 w-2 shrink-0 rounded-full', dot)} aria-hidden />}
          <span className="min-w-0 truncate">{label}</span>
        </span>
        {hint && <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-3">{hint}</span>}
      </span>
    </button>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 text-[12px] font-medium text-fg-3">{children}</div>;

const Problem = ({ children }: { children: string }) => (
  <div className="flex items-start gap-2 rounded-xl border border-err/30 bg-err/10 px-3 py-2.5 text-[13px] leading-snug text-err">
    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
    <span translate="no">{tr(children)}</span>
  </div>
);

/** A check's name is a thing's own (a project, an account); these few are the app's words. */
const WORDS = new Set(['No agent', 'Its command', 'Its address']);

const MARK = {
  ok: { icon: CircleCheck, cls: 'text-ok' },
  warn: { icon: TriangleAlert, cls: 'text-warn' },
  stop: { icon: CircleX, cls: 'text-err' },
} as const;

/** What it needs there, one row for each check; all well reads as one line. */
function Needs({ checks }: { checks: MoveCheck[] }) {
  if (checks.every((c) => c.state === 'ok'))
    return (
      <div className="flex items-center gap-2 text-[13.5px]">
        <CircleCheck size={15} className="shrink-0 text-ok" />
        <span>{tr('Everything it needs is there')}</span>
      </div>
    );
  return (
    <ul className="space-y-1.5">
      {checks.map((c, i) => {
        const M = MARK[c.state];
        return (
          <li key={`${c.need}${c.name}${i}`} className="flex items-start gap-2 text-[13.5px] leading-snug">
            <M.icon size={15} className={cx('mt-0.5 shrink-0', M.cls)} aria-label={c.state === 'ok' ? tr('There') : c.state === 'warn' ? tr('Worth knowing') : tr('Stops it')} />
            <span className="min-w-0 flex-1">
              <span translate="no" className="font-medium">
                {WORDS.has(c.name) ? tr(c.name) : c.name}
              </span>
              {c.why && (
                <span translate="no" className={cx('block text-[12.5px]', c.state === 'stop' ? 'text-err' : 'text-fg-3')}>
                  {tr(c.why)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const matchWords = (m: 'linked' | 'folder' | 'name') => (m === 'linked' ? tr('Kept in sync with this one') : m === 'folder' ? tr('The same folder') : tr('The same name'));

export function MoveDialog({ task, onClose }: { task: { id: string; name: string }; onClose: () => void }) {
  const self = useMachines((s) => s.self);
  const list = useMachines((s) => s.list);
  const loaded = useMachines((s) => s.loaded);
  const targets = useMoveTargets();
  useEffect(() => {
    if (!loaded) useMachines.getState().load().catch(() => {});
  }, [loaded]);
  // The machine it is on: what the hub calls '' is its own, so a page of another machine reads from that one.
  const from = machineId ?? '';
  const fromName = machineId ? (list.find((m) => m.id === machineId)?.name ?? machineId) : (self?.host ?? tr('this machine'));

  const [to, setTo] = useState<string | null>(null);
  const target = targets.find((t) => t.ref === to);
  // The first machine that is up, until one is picked.
  useEffect(() => {
    if (to === null || !targets.some((t) => t.ref === to)) setTo(targets.find((t) => !t.off)?.ref ?? null);
  }, [targets, to]);

  // What the person picked there: a project, a folder, an agent (null: what the plan says). A change plans again.
  const [project, setProject] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  // A folder typed is asked about once it has rested a moment.
  const [folderAsked, setFolderAsked] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setFolderAsked(folder), 450);
    return () => clearTimeout(t);
  }, [folder]);
  useEffect(() => {
    setProject(null);
    setFolder(null);
    setFolderAsked(null);
    setAgent(null);
  }, [to]);

  const [plan, setPlan] = useState<MovePlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState('');
  // A newer question's answer is the only one that lands.
  const asked = useRef(0);
  useEffect(() => {
    if (to === null) return;
    const mine = ++asked.current;
    setPlanning(true);
    setError('');
    const q = new URLSearchParams({ from, task: task.id, to });
    if (project !== null) q.set('project', project);
    if (folderAsked !== null && project === null) q.set('folder', folderAsked);
    if (agent !== null) q.set('agent', agent);
    api<MovePlan>(`/api/machines/schedules/plan?${q}`)
      .then((r) => {
        if (mine !== asked.current) return;
        setPlan(r);
      })
      .catch((e) => {
        if (mine !== asked.current) return;
        setPlan(null);
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => mine === asked.current && setPlanning(false));
    return () => {
      // Leaving the question for another: this one's answer is not wanted.
      if (asked.current === mine) asked.current++;
    };
  }, [from, task.id, to, project, folderAsked, agent]);

  const [moving, setMoving] = useState(false);
  const [moved, setMoved] = useState<Moved | null>(null);
  const [moveError, setMoveError] = useState('');
  const start = async () => {
    if (to === null || !plan) return;
    setMoving(true);
    setMoveError('');
    try {
      const r = await post<Moved>('/api/machines/schedules/move', {
        from,
        task: task.id,
        to,
        ...(plan.place.project ? { project: plan.place.project } : { folder: folder ?? plan.place.folder }),
        ...(plan.agent !== undefined ? { agent: plan.agent } : {}),
      });
      setMoved(r);
      // The lists of schedules show it where it is now.
      window.dispatchEvent(new Event('wa:tasks'));
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : String(e));
    } finally {
      setMoving(false);
    }
  };
  const openThere = () => {
    if (!moved) return;
    const at = moved.machine || null;
    const p = `/settings?s=tasks&task=${enc(moved.task.id)}`;
    if (at === machineId) {
      onClose();
      go(p);
    } else location.href = machinePath(at, p);
  };

  const isProject = !!plan?.checks.some((c) => c.need === 'project');
  const place = plan?.place;
  const picked = project ?? place?.project ?? '';
  const choosing = plan?.projects.find((p) => p.id === picked);
  const agentValue = agent ?? plan?.agent;
  const toName = plan?.to.name ?? target?.name ?? '';

  const footer = moved ? (
    <>
      <Button variant="ghost" onClick={onClose}>
        Close
      </Button>
      <Button variant="primary" icon={<ArrowUpRight size={14} />} onClick={openThere}>
        Open it there
      </Button>
    </>
  ) : (
    <>
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="primary" disabled={moving || planning || !plan || !plan.can || to === null} onClick={() => void start()}>
        {moving && <Throbber size={14} />}
        Move
      </Button>
    </>
  );

  return (
    <Dialog open onClose={onClose} title={<span translate="no">{tr(`Move “${task.name}” to another machine`)}</span>} width={560} footer={footer}>
      {moved ? (
        <div className="space-y-3 text-[13.5px]">
          <div className="flex items-start gap-2.5">
            <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', moved.task.enabled ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn')}>
              {moved.task.enabled ? <Check size={13} strokeWidth={3} /> : <TriangleAlert size={12} />}
            </span>
            <div className="min-w-0">
              <div className="font-medium" translate="no">
                {moved.task.enabled ? tr(`“${moved.task.name}” runs on ${moved.machineName} now`) : tr(`“${moved.task.name}” is on ${moved.machineName}, paused`)}
              </div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-fg-3">
                {moved.task.enabled ? (moved.task.nextAt ? tr(`It runs next ${untilText(moved.task.nextAt)}.`) : tr('It runs when what it waits for happens.')) : <span translate="no">{moved.why && tr(moved.why)}</span>}
              </div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-fg-3" translate="no">
                {tr(`It no longer runs on ${fromName}.`)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-[13.5px]">
          {!loaded ? (
            <Throbber className="text-fg-3" />
          ) : !targets.length ? (
            <p className="leading-relaxed text-fg-3">No other machines yet. Add one in Settings → Machines.</p>
          ) : (
            <>
              <div>
                <Label>To</Label>
                <div role="radiogroup" aria-label={tr('To')} className="space-y-1.5">
                  {targets.map((t) => (
                    <Choice key={t.ref || 'own'} on={to === t.ref} off={!!t.off} label={<span translate="no">{t.name}</span>} hint={t.off} dot={t.dot} onClick={() => setTo(t.ref)} />
                  ))}
                </div>
              </div>
              {planning && !plan ? (
                <div className="flex items-center gap-2 text-fg-3">
                  <Throbber size={16} /> Looking at what it needs…
                </div>
              ) : error ? (
                <Problem>{error}</Problem>
              ) : plan ? (
                <div className={cx('space-y-4 transition-opacity', planning && 'opacity-60')}>
                  {isProject ? (
                    <div>
                      <Label>Where it works there</Label>
                      <select aria-label={tr('Where it works there')} value={picked} onChange={(e) => setProject(e.target.value)} className={cx(inputCls, 'text-[13.5px]')} translate="no">
                        {!choosing && (
                          <option value="" disabled>
                            {tr('Pick a project…')}
                          </option>
                        )}
                        {plan.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      {choosing && (
                        <p className="mt-1 text-[12.5px] leading-snug text-fg-3">
                          {choosing.match ? `${matchWords(choosing.match)} · ` : ''}
                          <span translate="no">{choosing.folder}</span>
                        </p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <Label>Where it works there</Label>
                      <input
                        value={folder ?? place?.folder ?? ''}
                        onChange={(e) => setFolder(e.target.value)}
                        aria-label={tr('Where it works there')}
                        spellCheck={false}
                        translate="no"
                        className={cx(inputCls, 'font-mono text-[13px]')}
                      />
                    </div>
                  )}
                  {plan.agents && (
                    <div>
                      <Label>Starts as</Label>
                      <select aria-label={tr('Starts as')} value={agentValue ?? '__none'} onChange={(e) => setAgent(e.target.value)} className={cx(inputCls, 'text-[13.5px]')} translate="no">
                        {agentValue === undefined && (
                          <option value="__none" disabled>
                            {tr('Pick an agent…')}
                          </option>
                        )}
                        <option value="">{tr('No agent')}</option>
                        {plan.agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <Label>What it needs</Label>
                    <Needs checks={plan.checks} />
                  </div>
                  <p className="text-[12.5px] leading-snug text-fg-3" translate="no">
                    {tr(`It stops here and runs only on ${toName}. What it remembers between runs and its past results go along; the sessions it started stay here.`)}
                    {!plan.task.enabled && ` ${tr('It is paused now, so it stays paused there.')}`}
                  </p>
                </div>
              ) : null}
              {moveError && <Problem>{moveError}</Problem>}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
