// The git graph (code.tsx's `git-graph`): commits as dots on branch lanes laid out from their parents (git-layout.ts), with
// branch and tag labels, HEAD, and optional steps that show a command's before and after with what changed.
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, GitBranch, GitMerge, Tag } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { diffSteps, layoutCommits, resolve } from './git-layout';
import { useWidth } from '../charts';
import { arr, Btn, Card, Chip, Copy, fmtDate, Head, isObj, Md, seriesColor, str, textOf, useKept, words, yes, type Data } from '../kit';

interface Commit {
  id: string;
  parents: string[];
  message: string;
  body: string;
  author: string;
  date: string;
  branches: string[];
  tags: string[];
  head: boolean;
}

function commitsOf(list: unknown): Commit[] {
  const raw = arr(list).filter(isObj);
  const linear = raw.length > 0 && raw.every((c) => c.parents === undefined && c.parent === undefined);
  return raw.slice(0, 60).map((c, i) => {
    const p = c.parents ?? c.parent;
    const labels = words(c.labels);
    const branches = [...words(c.branches ?? c.branch), ...labels.filter((l) => !/^tag:/i.test(l))];
    const tags = [...words(c.tags ?? c.tag), ...labels.filter((l) => /^tag:/i.test(l)).map((l) => l.replace(/^tag:\s*/i, ''))];
    return {
      id: textOf(c, 'id', 'hash', 'sha', 'commit') || `c${i}`,
      parents: linear ? (raw[i + 1] ? [textOf(raw[i + 1], 'id', 'hash', 'sha', 'commit') || `c${i + 1}`] : []) : Array.isArray(p) ? p.map((x) => str(x)).filter(Boolean) : str(p) ? [str(p)] : [],
      message: textOf(c, 'message', 'subject', 'title', 'msg'),
      body: str(c.body ?? c.description),
      author: textOf(c, 'author', 'name'),
      date: str(c.date),
      branches: [...new Set(branches)],
      tags: [...new Set(tags)],
      head: yes(c.head),
    };
  });
}

const short = (id: string) => (/^[0-9a-f]{8,}$/i.test(id) ? id.slice(0, 7) : id);

/** Which commit HEAD is on: the one a branch named `head` labels, else the one with that id, else one marked head. */
function headOf(commits: Commit[], head: string): { index: number; branch: string } {
  if (head) {
    const b = commits.findIndex((c) => c.branches.includes(head.replace(/^refs\/heads\//, '')));
    if (b >= 0) return { index: b, branch: head.replace(/^refs\/heads\//, '') };
    const i = resolve(commits.map((c) => c.id), head);
    if (i >= 0) return { index: i, branch: '' };
  }
  return { index: commits.findIndex((c) => c.head), branch: '' };
}

const LABEL_H = 52;

function Graph({ commits, head, step }: { commits: Commit[]; head: string; step: { added: Set<string>; moved: Set<string> } | null }) {
  const layout = useMemo(() => layoutCommits(commits.map((c) => ({ id: c.id, parents: c.parents }))), [commits]);
  const [open, setOpen] = useState<string | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const lw = Math.max(11, Math.min(18, Math.floor(Math.min(120, (width || 300) * 0.34) / layout.laneCount)));
  const gw = layout.laneCount * lw;
  const h = headOf(commits, head);
  const x = (lane: number) => lane * lw + lw / 2;
  // The lines each row draws, in the row's own box (0 to 100 tall, stretched to fit its text).
  const segs = useMemo(() => {
    const rows: { d: string; lane: number }[][] = commits.map(() => []);
    for (const e of layout.edges) {
      const bendStart = e.fromLane !== e.lane;
      const bendEnd = e.toLane !== e.lane;
      // the child's row: from its dot to the bottom edge
      rows[e.from].push({ lane: e.lane, d: bendStart ? `M${x(e.fromLane)} 50C${x(e.fromLane)} 75 ${x(e.lane)} 75 ${x(e.lane)} 100` : `M${x(e.lane)} 50L${x(e.lane)} 100` });
      for (let r = e.from + 1; r < e.to; r++) rows[r].push({ lane: e.lane, d: `M${x(e.lane)} 0L${x(e.lane)} 100` });
      if (e.to > e.from) rows[e.to].push({ lane: e.lane, d: bendEnd ? `M${x(e.lane)} 0C${x(e.lane)} 25 ${x(e.toLane)} 25 ${x(e.toLane)} 50` : `M${x(e.lane)} 0L${x(e.toLane)} 50` });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, lw, commits]);

  return (
    <div ref={ref}>
      {layout.order.map((ci, r) => {
        const c = commits[ci];
        const lane = layout.lanes[r];
        const color = seriesColor(lane);
        const merge = c.parents.length > 1;
        const isHead = h.index === ci;
        const isNew = step?.added.has(c.id);
        const isOpen = open === c.id;
        return (
          <div key={c.id + r} className="flex items-stretch">
            <div className="relative shrink-0" style={{ width: gw, minHeight: LABEL_H }} aria-hidden>
              <svg width={gw} height="100%" viewBox={`0 0 ${gw} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                {segs[r].map((s, i) => (
                  <path key={i} d={s.d} fill="none" stroke={seriesColor(s.lane)} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                ))}
              </svg>
              <span
                className={cx('absolute top-1/2 box-border h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full', merge ? 'border-2 bg-panel' : 'border-2 border-panel')}
                style={{ left: x(lane), background: merge ? undefined : color, borderColor: merge ? color : undefined, boxShadow: isNew ? `0 0 0 3px var(--accent-soft, var(--accent)), 0 0 0 4.5px var(--accent)` : isHead ? `0 0 0 2.5px var(--fg)` : undefined }}
              />
            </div>
            <div className="min-w-0 flex-1 border-b border-line/50 py-1.5 pl-2">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                {isHead && !h.branch && <Chip tone="info">HEAD</Chip>}
                {c.branches.map((b) => (
                  <Chip key={b} tone={isHead && h.branch === b ? 'info' : 'accent'} className={cx('whitespace-normal! break-all', step?.moved.has(`${c.id}\u0000${b}`) && 'ring-1 ring-accent')}>
                    <GitBranch size={11} aria-hidden />
                    <span translate="no">{isHead && h.branch === b ? `HEAD → ${b}` : b}</span>
                  </Chip>
                ))}
                {c.tags.map((t) => (
                  <Chip key={t} tone="warn" className={cx('whitespace-normal! break-all', step?.moved.has(`${c.id}\u0000${t}`) && 'ring-1 ring-accent')}>
                    <Tag size={11} aria-hidden />
                    <span translate="no">{t}</span>
                  </Chip>
                ))}
                {isNew && <Chip tone="accent">{tr('New')}</Chip>}
              </div>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="mt-0.5 block w-full min-w-0 rounded text-left">
                <span className="flex items-start gap-1.5 text-[13.5px] leading-snug font-medium break-words" translate="no">
                  {merge && <GitMerge size={13} className="mt-[3px] shrink-0 text-fg-3" aria-label={tr('Merge commit')} />}
                  <span className="min-w-0">{c.message || short(c.id)}</span>
                </span>
              </button>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-fg-3">
                <span className="inline-flex items-center gap-0.5 font-mono" translate="no">
                  {short(c.id)}
                  <Copy text={c.id} label={tr('Copy the hash')} />
                </span>
                {(c.author || c.date) && (
                  <span className="min-w-0 break-words" translate="no">
                    {c.author}
                    {c.author && c.date ? ' · ' : ''}
                    {c.date ? fmtDate(c.date) : ''}
                  </span>
                )}
              </div>
              {isOpen && (
                <div className="mt-1.5 space-y-1 rounded-lg bg-bg-1 px-3 py-2 text-[12.5px] text-fg-2">
                  {c.body && (
                    <div className="break-words whitespace-pre-wrap" translate="no">
                      {c.body}
                    </div>
                  )}
                  <div className="font-mono break-all" translate="no">
                    {c.id}
                  </div>
                  <div translate="no">
                    {c.parents.length === 0 ? tr('The first commit: it has no parent.') : `${c.parents.length > 1 ? tr('Parents') : tr('Parent')}: ${c.parents.map(short).join(', ')}`}
                  </div>
                  {c.date && <div translate="no">{fmtDate(c.date, 'long')}</div>}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function GitGraph({ data }: { data: Data }) {
  const steps = useMemo(
    () =>
      arr(data.steps ?? data.states)
        .filter(isObj)
        .slice(0, 8)
        .map((s, i) => ({ title: textOf(s, 'title', 'label', 'name') || (i === 0 ? '' : ''), command: str(s.command ?? s.cmd), note: str(s.note ?? s.description), head: str(s.head), commits: commitsOf(s.commits) })),
    [data.steps, data.states],
  );
  const base = useMemo(() => commitsOf(data.commits), [data.commits]);
  const [at, setAt] = useKept<number>('step', 0);
  const stepped = steps.length > 0;
  const i = Math.max(0, Math.min(steps.length - 1, at));
  const commits = stepped ? steps[i].commits : base;
  const head = stepped ? steps[i].head || str(data.head) : str(data.head);
  const diff = useMemo(() => {
    if (!stepped || i === 0) return null;
    const lab = (cs: Commit[]) => cs.map((c) => ({ id: c.id, parents: c.parents, labels: [...c.branches, ...c.tags] }));
    return diffSteps(lab(steps[i - 1].commits), lab(steps[i].commits));
  }, [steps, i, stepped]);
  const gone = diff ? diff.removed.map((id) => steps[i - 1].commits.find((c) => c.id === id)).filter((c): c is Commit => !!c) : [];
  const stepName = (n: number) => steps[n].title || (n === 0 ? tr('Before') : `${n}`);

  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.sub} />
      {stepped && (
        <div className="mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <Btn icon={<ChevronLeft size={14} />} title={tr('Previous step')} disabled={i === 0} onClick={() => setAt(i - 1)} />
            <div className="min-w-0 grow basis-40 text-[12.5px] text-fg-3">
              {tr('Step')} {i + 1} {tr('of')} {steps.length}
              {steps[i].title ? ` · ${steps[i].title}` : i === 0 ? ` · ${tr('Before')}` : ''}
            </div>
            <Btn icon={<ChevronRight size={14} />} title={tr('Next step')} disabled={i >= steps.length - 1} onClick={() => setAt(i + 1)} />
          </div>
          {steps.length <= 6 && <div className="mt-2 flex flex-wrap gap-1.5">{steps.map((_, n) => <button key={n} type="button" onClick={() => setAt(n)} aria-label={`${tr('Step')} ${n + 1}`} aria-current={n === i} className={cx('min-h-6 min-w-6 max-w-full rounded-full px-2 py-0.5 text-[12px] leading-snug break-words font-medium tabular-nums transition-colors', n === i ? 'bg-accent text-accent-fg' : 'bg-bg-2 text-fg-3 hover:text-fg')}>{stepName(n)}</button>)}</div>}
          {steps[i].command && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-line bg-code-bg py-1.5 pr-1.5 pl-3 font-mono text-[12.5px] leading-[1.6]">
              <span className="shrink-0 text-fg-3 select-none">$</span>
              <span className="min-w-0 flex-1 break-words whitespace-pre-wrap [overflow-wrap:anywhere]" translate="no">
                {steps[i].command}
              </span>
              <Copy text={steps[i].command} />
            </div>
          )}
          {steps[i].note && <Md text={steps[i].note} className="mt-1.5 text-[13px] text-fg-2" />}
        </div>
      )}
      {commits.length > 0 && <Graph key={stepped ? i : 0} commits={commits} head={head} step={diff} />}
      {gone.length > 0 && (
        <div className="mt-2 rounded-lg bg-bg-1 px-3 py-2 text-[12.5px] text-fg-3">
          <div className="mb-0.5 font-medium">{tr('No longer on any branch')}</div>
          {gone.map((c) => (
            <div key={c.id} className="break-words" translate="no">
              <span className="font-mono line-through">{short(c.id)}</span> {c.message}
            </div>
          ))}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
