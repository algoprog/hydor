// The pull-requests overview (code.tsx's `pull-requests`): several pull or merge requests at a glance with their status,
// checks (the failed ones named and linked), size, reviewers, labels and age, and a verdict for each (ready to merge,
// needs work, blocked, waiting) with the reasons, worked out in pr-logic.ts.
import { useMemo } from 'react';
import { CircleCheck, CircleDashed, CircleMinus, CircleX, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, MessageSquare, Clock } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fill } from './data-math';
import { parseStamp, toMs } from './timestamp-math';
import { ageDays, ageShort, barWidth, checkStateOf, countChecks, judge, reviewStateOf, sizeName, statusFrom, statusOf, VERDICT_ORDER, type CheckState, type PrIn, type ReasonKey, type ReviewState, type Status, type Verdict } from './pr-logic';
import { arr, Avatar, Card, Chip, fmtNum, Head, isObj, LinkOut, Md, More, NameLink, num, Seg, str, textOf, TONE_FILL, useKept, webLink, words, yes, type Data, type Tone } from '../kit';

interface Pr {
  i: number;
  title: string;
  number: string;
  url: string;
  author: string;
  avatar: string;
  head: string;
  base: string;
  created: string;
  days: number | null;
  additions: number | null;
  deletions: number | null;
  files: number | null;
  failing: { name: string; url: string }[];
  running: { name: string; url: string }[];
  counts: ReturnType<typeof countChecks>;
  reviewers: { name: string; avatar: string; state: ReviewState }[];
  labels: string[];
  status: Status;
  judged: ReturnType<typeof judge>;
}

const VERDICT_UI: Record<Verdict, { tone: Tone; word: () => string; icon: typeof CircleCheck }> = {
  ready: { tone: 'good', word: () => tr('Ready to merge'), icon: CircleCheck },
  waiting: { tone: 'info', word: () => tr('Waiting'), icon: Clock },
  'needs-work': { tone: 'warn', word: () => tr('Needs work'), icon: CircleX },
  blocked: { tone: 'bad', word: () => tr('Blocked'), icon: CircleMinus },
  done: { tone: 'neutral', word: () => tr('Done'), icon: CircleDashed },
};
const STATUS_UI: Record<Status, { tone: Tone; word: () => string; icon: typeof GitPullRequest }> = {
  draft: { tone: 'neutral', word: () => tr('Draft'), icon: GitPullRequestDraft },
  open: { tone: 'good', word: () => tr('Open'), icon: GitPullRequest },
  approved: { tone: 'good', word: () => tr('Approved'), icon: GitPullRequest },
  changes: { tone: 'warn', word: () => tr('Changes requested'), icon: GitPullRequest },
  merged: { tone: 'accent', word: () => tr('Merged'), icon: GitMerge },
  closed: { tone: 'bad', word: () => tr('Closed'), icon: GitPullRequestClosed },
};
const REVIEW_ICON: Record<ReviewState, { icon: typeof CircleCheck; tone: Tone; word: () => string }> = {
  approved: { icon: CircleCheck, tone: 'good', word: () => tr('approved') },
  changes: { icon: CircleX, tone: 'warn', word: () => tr('requested changes') },
  commented: { icon: MessageSquare, tone: 'neutral', word: () => tr('commented') },
  pending: { icon: Clock, tone: 'neutral', word: () => tr('review requested') },
};

const reasonText = (r: { key: ReasonKey; n?: number }): string => {
  const n = String(r.n ?? 1);
  switch (r.key) {
    case 'merged':
      return tr('Already merged.');
    case 'closed':
      return tr('Closed without merging.');
    case 'draft':
      return tr('It is still a draft.');
    case 'blocked':
      return tr('Something outside it is holding it.');
    case 'blocked-label':
      return tr('A label says to hold it.');
    case 'conflicts':
      return tr('It has merge conflicts.');
    case 'checks-failed':
      return r.n === 1 ? tr('1 check failed.') : fill(tr('{0} checks failed.'), n);
    case 'checks-running':
      return r.n === 1 ? tr('1 check is still running.') : fill(tr('{0} checks are still running.'), n);
    case 'changes':
      return tr('A reviewer asked for changes.');
    case 'no-review':
      return tr('Nobody has reviewed it yet.');
    case 'more-approvals':
      return r.n === 1 ? tr('It needs 1 more approval.') : fill(tr('It needs {0} more approvals.'), n);
    case 'ready':
      return tr('Approved, checks passed, no conflicts.');
  }
};

function prsOf(data: Data): Pr[] {
  const required = Math.max(1, num(data.required_approvals ?? data.approvals_needed) ?? 1);
  const now = Date.now();
  return arr(data.pulls ?? data.pull_requests ?? data.requests ?? data.items)
    .filter(isObj)
    .slice(0, 40)
    .map((p, i): Pr => {
      const a = isObj(p.author) ? p.author : { name: p.author, avatar: p.avatar ?? p.author_avatar };
      const rawChecks = p.checks;
      const list = Array.isArray(rawChecks) ? rawChecks.filter(isObj).map((c) => ({ name: textOf(c, 'name', 'title'), url: webLink(c.url ?? c.link), state: checkStateOf(c.state ?? c.status ?? c.conclusion) })) : [];
      const sum = isObj(rawChecks) ? rawChecks : {};
      const failingGiven = arr(sum.failing ?? sum.failed_checks)
        .map((c) => (isObj(c) ? c : { name: c }))
        .map((c) => ({ name: textOf(c, 'name', 'title'), url: webLink(c.url ?? c.link) }));
      const states: (CheckState | null)[] = list.map((c) => c.state);
      const counts = list.length
        ? countChecks(states)
        : (() => {
            const c = { passed: Math.max(0, num(sum.passed) ?? 0), failed: Math.max(0, num(sum.failed) ?? failingGiven.length), running: Math.max(0, num(sum.running ?? sum.pending) ?? 0), skipped: Math.max(0, num(sum.skipped) ?? 0) };
            return { ...c, overall: (c.failed ? 'failed' : c.running ? 'running' : c.passed ? 'passed' : 'none') as 'failed' | 'running' | 'passed' | 'none' };
          })();
      const reviewers = arr(p.reviewers ?? p.reviews)
        .map((r) => (isObj(r) ? r : { name: r }))
        .map((r) => ({ name: textOf(r, 'name', 'login', 'user'), avatar: str(r.avatar), state: reviewStateOf(r.state ?? r.status) }))
        .filter((r) => r.name);
      const created = str(p.created ?? p.opened ?? p.date);
      const stamp = parseStamp(created);
      const labels = words(p.labels);
      const status = statusOf(p.status ?? p.state);
      const inn: PrIn = { status: status === 'merged' || status === 'closed' || status === 'draft' ? status : yes(p.merged) ? 'merged' : status, draft: yes(p.draft), checks: counts, reviews: reviewers.map((r) => r.state), required, conflicts: yes(p.conflicts), blockedBy: str(p.blocked_by) || (yes(p.blocked) ? tr('blocked') : ''), labels };
      return {
        i,
        title: textOf(p, 'title', 'name') || `${tr('Pull request')} ${i + 1}`,
        number: str(p.number ?? p.id).replace(/^[#!]/, ''),
        url: webLink(p.url ?? p.link),
        author: textOf(a, 'name', 'login'),
        avatar: str(a.avatar ?? a.image),
        head: str(p.branch ?? p.head ?? p.from),
        base: str(p.base ?? p.target ?? p.into),
        created,
        days: stamp ? ageDays(toMs(stamp.ns), now) : null,
        additions: num(p.additions ?? p.added),
        deletions: num(p.deletions ?? p.removed),
        files: num(p.files ?? p.files_changed),
        failing: list.length ? list.filter((c) => c.state === 'failed').map((c) => ({ name: c.name, url: c.url })) : failingGiven,
        running: list.filter((c) => c.state === 'running').map((c) => ({ name: c.name, url: c.url })),
        counts,
        reviewers,
        labels,
        status: statusFrom(inn),
        judged: judge(inn),
      };
    });
}

export function PullRequests({ data }: { data: Data }) {
  const prs = useMemo(() => prsOf(data), [data.pulls, data.pull_requests, data.requests, data.items, data.required_approvals, data.approvals_needed]);
  const [filter, setFilter] = useKept<Status | 'all'>('filter', 'all');
  const [order, setOrder] = useKept<'readiness' | 'oldest' | 'newest' | 'size'>('order', 'readiness');
  const present = (['draft', 'open', 'approved', 'changes', 'merged', 'closed'] as Status[]).filter((s) => prs.some((p) => p.status === s));
  const f = filter === 'all' || present.includes(filter) ? filter : 'all';
  const maxSize = Math.max(0, ...prs.map((p) => (p.additions ?? 0) + (p.deletions ?? 0)));
  const shown = useMemo(() => {
    const list = prs.filter((p) => f === 'all' || p.status === f);
    const size = (p: Pr) => (p.additions ?? 0) + (p.deletions ?? 0);
    return [...list].sort((a, b) => (order === 'readiness' ? VERDICT_ORDER.indexOf(a.judged.verdict) - VERDICT_ORDER.indexOf(b.judged.verdict) || (b.days ?? 0) - (a.days ?? 0) : order === 'oldest' ? (b.days ?? 0) - (a.days ?? 0) : order === 'newest' ? (a.days ?? 1e9) - (b.days ?? 1e9) : size(a) - size(b)) || a.i - b.i);
  }, [prs, f, order]);
  const tally = VERDICT_ORDER.map((v) => ({ v, n: prs.filter((p) => p.judged.verdict === v).length })).filter((t) => t.n > 0);

  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.repo} />
      {prs.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {tally.map(({ v, n }) => (
            <Chip key={v} tone={VERDICT_UI[v].tone}>
              {fmtNum(n)} {VERDICT_UI[v].word().toLowerCase()}
            </Chip>
          ))}
        </div>
      )}
      {prs.length > 1 && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {present.length > 1 ? (
            <Seg size="sm" options={[{ value: 'all' as const, label: `${tr('All')} ${prs.length}` }, ...present.map((s) => ({ value: s, label: `${STATUS_UI[s].word()} ${prs.filter((p) => p.status === s).length}` }))]} value={f} onChange={setFilter} />
          ) : (
            <span />
          )}
          <Seg
            size="sm"
            options={[
              { value: 'readiness', label: tr('Readiness') },
              { value: 'oldest', label: tr('Oldest') },
              { value: 'newest', label: tr('Newest') },
              { value: 'size', label: tr('Smallest') },
            ]}
            value={order}
            onChange={setOrder}
          />
        </div>
      )}
      <More
        items={shown}
        n={8}
        className="divide-y divide-line/70"
        render={(p) => {
          const v = VERDICT_UI[p.judged.verdict];
          const VIcon = v.icon;
          const s = STATUS_UI[p.status];
          const SIcon = s.icon;
          const changed = (p.additions ?? 0) + (p.deletions ?? 0);
          const age = p.days === null ? null : ageShort(p.days);
          const w = barWidth(changed, maxSize);
          const addShare = changed ? (p.additions ?? 0) / changed : 0;
          return (
            <div key={p.i} className="py-3">
              <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                <div className="min-w-0 grow basis-56">
                  <div className="text-[14px] leading-snug font-semibold break-words" translate="no">
                    {p.url ? <NameLink url={p.url}>{p.title}</NameLink> : p.title}
                    {p.number && <span className="ml-1.5 font-normal text-fg-3 tabular-nums">#{p.number}</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-3">
                    {p.author && (
                      <span className="inline-flex items-center gap-1.5 text-fg-2" translate="no">
                        <Avatar name={p.author} image={p.avatar || undefined} className="h-6 w-6 text-[10px]" />
                        {p.author}
                      </span>
                    )}
                    {age && (
                      <span>
                        {age.n}
                        {age.unit === 'd' ? tr('d') : age.unit === 'w' ? tr('w') : age.unit === 'mo' ? tr('mo') : tr('y')} {tr('old')}
                      </span>
                    )}
                    {(p.head || p.base) && (
                      <span className="font-mono break-all" translate="no">
                        {p.head}
                        {p.head && p.base ? ' → ' : ''}
                        {p.base}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Chip tone={s.tone}>
                    <SIcon size={12} aria-hidden /> {s.word()}
                  </Chip>
                </div>
              </div>
              <div className="mt-2 rounded-lg px-3 py-2" style={{ background: `color-mix(in oklab, ${TONE_FILL[v.tone]} 10%, transparent)` }}>
                <div className="flex items-center gap-1.5 text-[13.5px] font-semibold" style={{ color: TONE_FILL[v.tone] }}>
                  <VIcon size={15} aria-hidden /> <span className="text-fg">{v.word()}</span>
                </div>
                <div className="mt-0.5 text-[12.5px] text-fg-2">{p.judged.reasons.map(reasonText).join(' ')}</div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
                {p.counts.overall !== 'none' && (
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {p.counts.overall === 'failed' ? <CircleX size={14} className="text-err" aria-hidden /> : p.counts.overall === 'running' ? <Clock size={14} className="text-warn" aria-hidden /> : <CircleCheck size={14} className="text-ok" aria-hidden />}
                    <span className="text-fg-2 tabular-nums">
                      {[p.counts.passed ? fill(tr('{0} passed'), String(p.counts.passed)) : '', p.counts.failed ? fill(tr('{0} failed'), String(p.counts.failed)) : '', p.counts.running ? fill(tr('{0} running'), String(p.counts.running)) : '', p.counts.skipped ? fill(tr('{0} skipped'), String(p.counts.skipped)) : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                )}
                {changed > 0 && (
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span className="font-semibold text-ok">+{fmtNum(p.additions ?? 0)}</span>
                    <span className="font-semibold text-err">−{fmtNum(p.deletions ?? 0)}</span>
                    <span className="flex h-1.5 w-20 overflow-hidden rounded-full bg-bg-2" aria-hidden>
                      <span className="flex h-full" style={{ width: `${w * 100}%` }}>
                        <span className="h-full" style={{ width: `${addShare * 100}%`, background: 'var(--ok)' }} />
                        <span className="h-full flex-1" style={{ background: 'var(--err)' }} />
                      </span>
                    </span>
                    <span className="text-fg-3">
                      {sizeName(changed)}
                      {p.files !== null ? ` · ${p.files === 1 ? tr('1 file') : fill(tr('{0} files'), fmtNum(p.files))}` : ''}
                    </span>
                  </span>
                )}
              </div>
              {p.failing.length > 0 && (
                <div className="mt-1.5 text-[12.5px]">
                  <span className="text-fg-3">{tr('Failed')}: </span>
                  {p.failing.map((c, k) => (
                    <span key={k} translate="no">
                      {k > 0 && ' · '}
                      {c.url ? <LinkOut url={c.url}>{c.name || undefined}</LinkOut> : c.name}
                    </span>
                  ))}
                </div>
              )}
              {(p.reviewers.length > 0 || p.labels.length > 0) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {p.reviewers.map((r, k) => {
                    const ri = REVIEW_ICON[r.state];
                    const RIcon = ri.icon;
                    return (
                      <Chip key={k} tone={ri.tone} className="whitespace-normal! break-words">
                        <RIcon size={12} aria-hidden />
                        <span translate="no">{r.name}</span> <span className="font-normal opacity-80">{ri.word()}</span>
                      </Chip>
                    );
                  })}
                  {p.labels.map((l) => (
                    <span key={l} className="inline-flex max-w-full rounded-full border border-line px-2 py-0.5 text-[11.5px] break-words text-fg-3" translate="no">
                      {l}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        }}
      />
      {prs.length > 0 && shown.length === 0 && <div className="py-3 text-[13px] text-fg-3">{tr('Nothing matches this filter.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
