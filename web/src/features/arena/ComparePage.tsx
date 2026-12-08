// A match's answers side by side: each model's latest reply as it comes, and Keep this one. The kept one
// wins and stays; the others are archived (still there to look at). Before keeping, the models can debate (each
// reads the others' answers and revises its own: the columns show each round, with what changed marked, and a
// strip lists what is agreed and what is still disputed) and one can merge them into a single answer, which is
// one more entry that can be kept like the others. Usage → Arena shows the board.
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowUpRight, Check, GitMerge, Swords } from 'lucide-react';
import { authors, markChanges, nameSources, splitMerged, type ArenaEntry, type ArenaMatch, type ArenaState, type DebateReply } from '@shared/arena';
import { joinedNews } from '@shared/children';
import type { TimelineItem } from '@shared/types';
import { AgentIcon } from '../../components/AgentIcon';
import { ReplyMarkdown } from '../../components/Markdown';
import { Badge, Button, cx, Tabs, Throbber } from '../../components/ui';
import { activityOf, isBusy, isWorking } from '../../lib/activity';
import { api, enc, post } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { go, openSession } from '../../lib/nav';
import { toastError, useSessions, useTimeline } from '../../lib/store';
import { tr } from '../../i18n/runtime';
import { live } from '../../lib/ws';
import { PageHeader } from '../layout/PageHeader';
import { DebateBar, PointsStrip } from './DebateBar';
import { useContenderName } from './names';

/** The latest turn's reply: the agent's texts after the last message of yours. */
function lastReply(items: TimelineItem[] | undefined): string {
  if (!items?.length) return '';
  let i = items.length - 1;
  while (i >= 0 && (items[i].kind !== 'user' || joinedNews(items[i]))) i--;
  return items
    .slice(i + 1)
    .filter((it): it is Extract<TimelineItem, { kind: 'assistant' }> => it.kind === 'assistant')
    .map((it) => it.text)
    .join('\n\n')
    .trim();
}

/** What each of a match's sessions has answered so far, and whether any is still at work: loaded and followed live. */
function useReplies(keys: string[]) {
  const sessions = useSessions((x) => x.byKey);
  const timelines = useTimeline((x) => x.byKey);
  const joined = keys.join(',');
  useEffect(() => {
    const ks = joined ? joined.split(',') : [];
    ks.forEach((k) => void useTimeline.getState().load(k));
    const offs = ks.map((k) => live.sub(k));
    return () => offs.forEach((off) => off());
  }, [joined]);
  return useMemo(() => {
    const replies: Record<string, { reply: string; busy: boolean; working: boolean; loaded: boolean; acpName?: string }> = {};
    for (const k of keys) {
      const act = activityOf(sessions[k]);
      replies[k] = { reply: lastReply(timelines[k]?.items), busy: isBusy(act), working: isWorking(act), loaded: !!timelines[k]?.items, acpName: sessions[k]?.acpName };
    }
    return replies;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, timelines, joined]);
}

/** An answer with the parts that are new since the round before marked at their side. */
function Marked({ before, text }: { before: string | undefined; text: string }) {
  const parts = markChanges(before, text);
  return (
    <div className="space-y-1">
      {parts.map((p, i) => (
        <div key={i} className={cx(p.changed && '-ml-2.5 rounded-r-md border-l-2 border-accent bg-accent/[0.07] pl-2')}>
          <ReplyMarkdown text={p.text} />
        </div>
      ))}
    </div>
  );
}

function Column({
  e,
  m,
  now,
  round,
  onKeep,
}: {
  e: ArenaEntry;
  m: ArenaMatch;
  now: { reply: string; busy: boolean; working: boolean; loaded: boolean; acpName?: string };
  /** What the debate has for it at the round shown: its reply (none before the debate, or for a model out of it) and the answer before that round's. */
  round?: { text: string; before?: string; reply?: DebateReply; out?: string };
  onKeep: () => void;
}) {
  const name = useContenderName();
  const merged = !!e.merged;
  const kept = m.winner === e.key;
  const split = merged ? splitMerged(now.reply) : null;
  // A source mark names the model, not its program: "Opus 5.5", not "Claude Code · Opus 5.5".
  const authorsNames = authors(m).map((x) => name(x).split(' · ').pop()!);
  const text = round ? round.text : merged ? nameSources(split!.body, authorsNames, { from: tr('from'), new: tr('new'), all: tr('All').toLowerCase() }) : now.reply;
  const deb = m.debate;
  const byName = (key: string) => name(m.entries.find((x) => x.key === key) ?? e);
  return (
    <section className={cx('flex min-h-0 min-w-0 flex-col rounded-xl border bg-panel', kept ? 'border-accent/60' : 'border-line')}>
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        {merged ? <GitMerge size={15} className="shrink-0 text-fg-3" /> : <AgentIcon agent={e.agent} size={15} name={e.acpAgent === 'console' ? 'Custom' : now.acpName} spinning={now.busy} />}
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{merged ? 'Merged' : name(e)}</span>
        {merged && m.merge && <span className="min-w-0 max-w-[45%] truncate text-[11.5px] text-fg-3">written by {name(m.merge.by)}</span>}
        {round?.out ? <Badge tone="warn">Out</Badge> : kept ? <Badge tone="ok">Kept</Badge> : m.winner ? <Badge>Archived</Badge> : now.working && !round ? <span className="text-[11.5px] text-fg-3">working…</span> : null}
      </header>
      {round?.out && <div className="border-b border-line px-3 py-1.5 text-[12px] text-fg-3">Dropped out of the debate: {round.out}</div>}
      {round?.reply?.failed && !round.out && <div className="border-b border-line px-3 py-1.5 text-[12px] text-fg-3">No reply this round: {round.reply.failed}</div>}
      <div className="min-h-[160px] flex-1 overflow-y-auto px-3 py-2 md:max-h-[calc(100dvh-230px)]">
        {round?.reply?.disagrees && (
          <details className="mb-2 rounded-lg border border-line bg-bg-1 px-2.5 py-1.5 text-[12.5px]">
            <summary className="cursor-pointer font-medium text-fg-2">Where it disagrees</summary>
            <div className="pt-1.5">
              <ReplyMarkdown text={round.reply.disagrees} />
            </div>
          </details>
        )}
        {!!round?.reply?.comments?.length && (
          <div className="mb-2 rounded-lg border border-line bg-bg-1 px-2.5 py-1.5 text-[12.5px]">
            <div className="pb-1 font-medium text-fg-2">Review comments</div>
            <ul className="space-y-1">
              {round.reply.comments.map((c, i) => (
                <li key={i} className="min-w-0">
                  <span className="text-fg-3">{byName(c.on)} · </span>
                  <code className="rounded bg-bg-2 px-1 text-[12px]">
                    {c.file}
                    {c.line ? `:${c.line}` : ''}
                  </code>{' '}
                  <span className="text-fg-2" translate="no">
                    {c.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {text ? (
          round ? (
            <Marked before={round.before} text={text} />
          ) : (
            <ReplyMarkdown text={text} />
          )
        ) : (
          <div className="flex h-24 items-center justify-center text-fg-3">{merged && m.merge?.status === 'failed' ? m.merge.error : now.busy || !now.loaded ? <Throbber size={20} /> : 'No answer yet'}</div>
        )}
        {merged && !!split?.disputed.length && (
          <div className="mt-3 rounded-lg border border-line bg-bg-1 px-2.5 py-1.5 text-[12.5px]">
            <div className="pb-1 font-medium text-fg-2">Still disputed</div>
            <ul className="list-disc space-y-0.5 pl-4 text-fg-2" translate="no">
              {split.disputed.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <footer className="flex items-center gap-2 border-t border-line px-3 py-2">
        {!m.winner && (
          <Button size="sm" icon={<Check size={14} />} disabled={!now.reply || (merged && m.merge?.status === 'running') || deb?.status === 'running'} onClick={onKeep}>
            Keep this one
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<ArrowUpRight size={14} />} onClick={() => openSession(e.key)}>
          {kept ? 'Go on here' : 'Open'}
        </Button>
      </footer>
    </section>
  );
}

export function ComparePage() {
  const [loc] = useLocation();
  const id = /^\/arena\/([a-z0-9]+)$/.exec(loc)?.[1] ?? '';
  const [m, setM] = useState<ArenaMatch | null>(null);
  const [board, setBoard] = useState<ArenaState['board']>([]);
  const [view, setView] = useState<number | null>(null);
  const load = () => void api<ArenaMatch>(`/api/arena/${enc(id)}`).then(setM, toastError);
  useEffect(load, [id]);
  useEffect(() => void api<ArenaState>('/api/arena').then((s) => setBoard(s.board), () => {}), [id]);
  useFeatureEvent('arena', (e) => (e.data as { changed?: string })?.changed === id && load());
  const replies = useReplies(m?.entries.map((e) => e.key) ?? []);
  const keep = async (key: string) => {
    try {
      setM(await post<ArenaMatch>(`/api/arena/${enc(id)}/winner`, { key }));
    } catch (e) {
      toastError(e);
    }
  };
  const list = m ? authors(m) : [];
  const mergedEntry = m?.entries.find((e) => e.merged);
  const deb = m?.debate;
  const done = deb?.history ?? [];
  // The debate's rounds, once it has its first answers: 0 is how they began, then each round. The latest shows until another is picked.
  const debated = !!deb?.start.length;
  const shown = debated ? Math.min(view ?? done.length, done.length) : 0;
  const roundOf = (e: ArenaEntry, n: number): string => {
    if (n === 0) return deb?.start.find((s) => s.key === e.key)?.text ?? '';
    for (let i = n - 1; i >= 0; i--) {
      const r = done[i].replies.find((x) => x.key === e.key && !x.failed);
      if (r) return r.text;
    }
    return deb?.start.find((s) => s.key === e.key)?.text ?? '';
  };
  const ready = list.length >= 2 && list.every((e) => !!replies[e.key]?.reply && !replies[e.key]?.working);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Compare the answers"
        sub={m ? m.prompt.replace(/\s+/g, ' ').slice(0, 160) : 'Arena'}
        actions={
          <Button size="sm" variant="ghost" icon={<Swords size={14} />} onClick={() => go('/arena')}>
            <span className="max-sm:hidden">Which models win</span>
            <span className="sm:hidden" data-i18n="arena">Board</span>
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!m ? (
          <div className="flex justify-center py-10 text-fg-3">
            <Throbber size={28} />
          </div>
        ) : (
          <div className={cx('mx-auto space-y-3 px-3 py-4 sm:px-6', list.length >= 3 ? 'max-w-[1500px]' : 'max-w-[1100px]')}>
            <DebateBar m={m} ready={ready} board={board} onChanged={setM} />
            {debated && done.length > 0 && (
              <Tabs
                dense
                value={String(shown)}
                onChange={(v) => setView(Number(v))}
                options={[{ value: '0', label: 'First answers' }, ...done.map((r) => ({ value: String(r.n), label: `Round ${r.n}` }))]}
              />
            )}
            {debated && shown > 0 && <PointsStrip m={m} round={done[shown - 1]} />}
            {debated && shown > 0 && <div className="text-[12px] text-fg-3">The marked parts are new or changed since the round before.</div>}
            <div className={cx('grid gap-3', list.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
              {list.map((e) => {
                // A model that dropped out has nothing in the rounds from then on.
                const why = deb?.out.find((o) => o.key === e.key)?.why;
                const present = shown === 0 ? !!deb?.start.some((s) => s.key === e.key) : done[shown - 1].replies.some((r) => r.key === e.key);
                return (
                  <Column
                    key={e.key}
                    e={e}
                    m={m}
                    now={replies[e.key] ?? { reply: '', busy: false, working: false, loaded: false }}
                    round={debated ? { text: roundOf(e, shown), before: shown > 0 ? roundOf(e, shown - 1) : undefined, reply: shown > 0 ? done[shown - 1].replies.find((r) => r.key === e.key) : undefined, out: present ? undefined : why } : undefined}
                    onKeep={() => void keep(e.key)}
                  />
                );
              })}
            </div>
            {mergedEntry && (
              <div className="mx-auto max-w-[760px]">
                <Column e={mergedEntry} m={m} now={replies[mergedEntry.key] ?? { reply: '', busy: false, working: false, loaded: false }} onKeep={() => void keep(mergedEntry.key)} />
              </div>
            )}
            {m.merge?.status === 'failed' && !mergedEntry && <div className="text-[12.5px] text-fg-3">The merge could not be written: {m.merge.error}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
