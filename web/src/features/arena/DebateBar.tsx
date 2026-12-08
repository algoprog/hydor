// The compare page's Debate and Merge: the rounds to run and the model that writes the merge, what a debate is
// doing now (with Stop), and above the columns the strip of what the models agree on and still dispute.
import { useRef, useState } from 'react';
import { Check, CircleAlert, GitMerge, Swords } from 'lucide-react';
import { authors, DEBATE_ROUNDS_DEFAULT, DEBATE_ROUNDS_MAX, defaultMerger, type ArenaMatch, type ArenaState, type DebateRound } from '@shared/arena';
import { Button, OptionRow, Popover, Segmented, Throbber } from '../../components/ui';
import { enc, post } from '../../lib/api';
import { toastError } from '../../lib/store';
import { useContenderName } from './names';

/** Above the columns: Debate (one to three rounds) and Merge, or what is going on and Stop. */
export function DebateBar({ m, ready, board, onChanged }: { m: ArenaMatch; ready: boolean; board: ArenaState['board']; onChanged: (m: ArenaMatch) => void }) {
  const name = useContenderName();
  const [rounds, setRounds] = useState(DEBATE_ROUNDS_DEFAULT);
  const [pick, setPick] = useState(false);
  const [by, setBy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const deb = m.debate;
  const list = authors(m).filter((e) => !deb?.out.some((o) => o.key === e.key));
  const auto = list.length ? defaultMerger(list, board) : undefined;
  const merger = list.find((e) => e.key === by) ?? auto;
  const running = deb?.status === 'running' || m.merge?.status === 'running';
  const act = async (path: string, body?: object) => {
    setBusy(true);
    try {
      onChanged(await post<ArenaMatch>(`/api/arena/${enc(m.id)}/${path}`, body));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  if (authors(m).length < 2) return null;
  if (running) {
    const writing = m.merge?.status === 'running';
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg-1 px-3 py-2 text-[13px]">
        <Throbber size={16} />
        <span className="min-w-0 flex-1 text-fg-2">
          {writing
            ? `${m.merge ? name(m.merge.by) : 'A model'} is writing one answer from the best of each…`
            : deb?.working
              ? `Round ${deb.working} of ${deb.rounds}: each model is reading the others’ answers and revising its own…`
              : 'Waiting for every model’s first answer…'}
        </span>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act('stop')}>
          Stop
        </Button>
      </div>
    );
  }
  if (m.winner) return deb || m.merge ? <Summary m={m} /> : null;
  const canDebate = !m.merge && deb?.status !== 'done';
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg-1 px-3 py-2">
        {canDebate && (
          <>
            <Button size="sm" icon={<Swords size={14} />} disabled={!ready || busy} onClick={() => void act('debate', { rounds })} title={ready ? 'Each model reads the others’ answers, says where it disagrees and revises its own' : 'Every model needs to have answered first'}>
              {deb ? 'Debate again' : 'Debate'}
            </Button>
            <Segmented
              size="sm"
              value={String(rounds)}
              onChange={(v) => setRounds(Number(v))}
              options={Array.from({ length: DEBATE_ROUNDS_MAX }, (_, i) => ({ value: String(i + 1), label: i === 0 ? '1 round' : `${i + 1} rounds` }))}
            />
            <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
          </>
        )}
        <Button size="sm" variant={canDebate ? 'ghost' : 'primary'} icon={<GitMerge size={14} />} disabled={!ready || busy} onClick={() => void act('merge', { key: merger?.key })}>
          {m.merge ? 'Merge again' : 'Merge'}
        </Button>
        {merger && list.length > 1 && (
          <>
            <button type="button" ref={anchor} onClick={() => setPick(true)} className="text-[12.5px] text-fg-3 hover:text-fg">
              written by <span className="font-medium text-fg-2">{name(merger)}</span>
            </button>
            <Popover anchor={anchor} open={pick} onClose={() => setPick(false)} width={300} title="Who writes the merge">
              {list.map((e) => (
                <OptionRow key={e.key} label={name(e)} hint={e.key === auto?.key ? 'Rated highest in the arena' : undefined} selected={e.key === merger.key} onClick={() => (setBy(e.key), setPick(false))} />
              ))}
            </Popover>
          </>
        )}
        <span className="min-w-0 flex-1 basis-60 text-[12px] text-fg-3">Each round asks every model once more; a merge is one more session. Nothing is kept until you press Keep this one.</span>
      </div>
      {deb && <Summary m={m} />}
    </div>
  );
}

/** What a debate ended with, in a line: it stopped early, was stopped, or failed. */
function Summary({ m }: { m: ArenaMatch }) {
  const name = useContenderName();
  const deb = m.debate;
  if (!deb) return null;
  const out = deb.out.map((o) => `${name(m.entries.find((e) => e.key === o.key) ?? { agent: 'claude' })} (${o.why})`);
  const lines = [
    deb.early === 'agreed' ? `The debate ended after round ${deb.history.length}: no point was still disputed.` : '',
    deb.early === 'settled' ? `The debate ended after round ${deb.history.length}: no answer changed any more.` : '',
    deb.status === 'stopped' ? `The debate was stopped${deb.error ? `: ${deb.error}` : ''}.` : '',
    deb.status === 'failed' ? `The debate stopped: ${deb.error}` : '',
    out.length ? `Dropped out: ${out.join(', ')}.` : '',
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <ul className="space-y-0.5 px-1 text-[12px] text-fg-3">
      {lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  );
}

/** Above the columns, after a round: what the models agree on and what is still disputed. */
export function PointsStrip({ m, round }: { m: ArenaMatch; round: DebateRound }) {
  const name = useContenderName();
  const nameOf = (key: string) => name(m.entries.find((e) => e.key === key) ?? { agent: 'claude' });
  if (round.pointsError)
    return (
      <div className="rounded-xl border border-line bg-bg-1 px-3 py-2 text-[12.5px] text-fg-3">
        The helper model could not list the points after this round: <span translate="no">{round.pointsError}</span>
      </div>
    );
  return (
    <div className="grid gap-3 rounded-xl border border-line bg-bg-1 px-3 py-2.5 sm:grid-cols-2">
      <div className="min-w-0">
        <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold">
          <Check size={14} className="text-ok" /> Agreed
        </div>
        {round.agreed.length ? (
          <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-fg-2" translate="no">
            {round.agreed.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        ) : (
          <div className="text-[12.5px] text-fg-3">Nothing yet</div>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold">
          <CircleAlert size={14} className="text-warn" /> Still disputed
        </div>
        {round.disputed.length ? (
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-2">
            {round.disputed.map((p, i) => (
              <li key={i}>
                <span translate="no">{p.text}</span>
                {p.views?.map((v) => (
                  <div key={v.key} className="text-[12px] text-fg-3">
                    {nameOf(v.key)}: <span translate="no">{v.view}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-[12.5px] text-fg-3">Nothing</div>
        )}
      </div>
    </div>
  );
}
