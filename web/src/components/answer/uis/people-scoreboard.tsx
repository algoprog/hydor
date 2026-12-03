// The score keeper (people.tsx's `scoreboard`): players or teams by rounds, points added with − and + or typed and
// kept, running totals, the leader and the gaps, a target that announces the winner, lowest-wins, undo and a new game.
// The sums are in scoreboard-math.ts.
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, Copy, fmtNum, Head, isObj, Md, Meter, num, seriesColor, str, textOf, useKept, words, yes, type Data } from '../kit';
import { addPoints, addRound, fitGame, outcome, setScore, standings, startGame, started, step, totalsOf, undo, type Game, type History } from './scoreboard-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

export function Scoreboard({ data, done }: { data: Data; done: boolean }) {
  const players = arr(data.players ?? data.teams)
    .map((p) => (isObj(p) ? p : { name: str(p) }))
    .map((p, i) => ({ name: textOf(p, 'name', 'player', 'team') || fill(tr('Player {0}'), i + 1), scores: arr<unknown>(p.scores ?? p.rounds).map(num) }))
    .slice(0, 24);
  const n = players.length;
  const named = Array.isArray(data.rounds) ? data.rounds.map((r) => textOf(r)) : [];
  const count = Array.isArray(data.rounds) ? data.rounds.length : (num(data.rounds) ?? 0);
  const target = num(data.target);
  const lowest = yes(data.lowest ?? data.lowest_wins) || /^(low|lowest)/i.test(str(data.wins));
  const unit = str(data.unit);
  const steps = [...new Set((Array.isArray(data.steps) ? data.steps : words(data.steps)).map(num).filter((v): v is number => v !== null && v > 0))].slice(0, 3);
  if (!steps.length) steps.push(1);
  const [kept, setKept] = useKept<History | null>('game', null);
  const fresh: History = { now: startGame(players.map((p) => p.scores), count), past: [], last: '' };
  const history = kept ? { ...kept, now: fitGame(kept.now, n) } : fresh;
  const game = history.now;
  const [chosen, setRound] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ cell: string; text: string } | null>(null);
  // The round being scored: the one chosen, else the first that is not complete.
  const open = game.rounds.findIndex((r) => r.some((v) => v === null));
  const round = Math.min(chosen ?? (open >= 0 ? open : game.rounds.length - 1), game.rounds.length - 1);
  const totals = totalsOf(game, n);
  const places = standings(totals, lowest);
  const result = outcome(game, n, { target, lowest, length: count > 0 ? count : null });
  const on = started(game);
  const change = (next: Game, tag = '') => done && setKept((k) => step(k ? { ...k, now: fitGame(k.now, n) } : fresh, next, tag));
  const roundName = (r: number) => named[r] || fill(tr('Round {0}'), r + 1);
  // A long round name gets a line of its own, above the buttons that move between rounds.
  const longName = (named[round]?.length ?? 0) > 22;
  const goTo = (r: number) => {
    setDraft(null);
    setRound(r);
  };
  const amount = (v: number) => fmtNum(v, { maximumFractionDigits: 3 });
  const sheet = () =>
    [
      ['', ...players.map((p) => p.name)].join('\t'),
      ...game.rounds.map((r, i) => [roundName(i), ...r.map((v) => (v === null ? '' : String(v)))].join('\t')),
      [tr('Total'), ...totals.map(String)].join('\t'),
    ].join('\n');

  return (
    <Card>
      <Head
        title={data.title}
        aside={
          done && n > 0 ? (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Btn
                icon={<Undo2 size={13} />}
                disabled={!history.past.length}
                onClick={() => {
                  setDraft(null);
                  setKept((k) => (k ? undo(k) : k));
                }}
              >
                {tr('Undo')}
              </Btn>
              <Btn
                icon={<RotateCcw size={13} />}
                disabled={!on}
                onClick={() => {
                  change(startGame(players.map(() => []), count));
                  goTo(0);
                }}
              >
                {tr('New game')}
              </Btn>
            </div>
          ) : undefined
        }
      />
      {str(data.rules) && <Md text={data.rules} className="mb-2.5 text-[13px] text-fg-2" />}
      {(target !== null || lowest) && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {target !== null && <Chip tone="info">{lowest ? fill(tr('The game ends at {0}'), amount(target)) : fill(tr('First to {0} wins'), amount(target))}</Chip>}
          {lowest && <Chip tone="info">{tr('Lowest total wins')}</Chip>}
        </div>
      )}
      {done && result.over && (
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft p-3" role="status">
          <Trophy size={26} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <div className="text-[16px] leading-snug font-semibold">{result.winners.length > 1 ? fill(tr('A tie: {0}'), result.winners.map((i) => players[i].name).join(', ')) : fill(tr('{0} wins!'), players[result.winners[0]].name)}</div>
            <div className="text-[12.5px] text-fg-2 tabular-nums">{`${amount(totals[result.winners[0]])}${unit ? ` ${unit}` : ''}`}</div>
          </div>
        </div>
      )}

      {n > 0 && (
        <div className={cx('mb-2 flex items-center gap-1.5', longName && 'flex-wrap justify-center')}>
          <Btn icon={<ChevronLeft size={15} />} title={tr('Previous round')} disabled={round <= 0} onClick={() => goTo(round - 1)} />
          <div className={cx('min-w-0 text-center', longName ? 'order-first basis-full' : 'flex-1')}>
            <div className="text-[13.5px] leading-snug font-semibold">{roundName(round)}</div>
            <div className="text-[11.5px] text-fg-3 tabular-nums">{named[round] ? fill(tr('Round {0} of {1}'), round + 1, game.rounds.length) : fill(tr('of {0}'), game.rounds.length)}</div>
          </div>
          <Btn icon={<ChevronRight size={15} />} title={tr('Next round')} disabled={round >= game.rounds.length - 1} onClick={() => goTo(round + 1)} />
          <Btn
            icon={<Plus size={13} />}
            disabled={!done || game.rounds.length >= 200}
            onClick={() => {
              change(addRound(game, n));
              goTo(game.rounds.length);
            }}
          >
            {tr('Round')}
          </Btn>
        </div>
      )}

      <ul className="m-0 grid list-none gap-2 p-0 @xl:grid-cols-2">
        {players.map((p, i) => {
          const place = places[i];
          const leads = on && place?.rank === 1;
          const cell = `${round}:${i}`;
          const value = game.rounds[round]?.[i] ?? null;
          const name = fill(tr('{0}, {1}'), p.name, roundName(round));
          const add = (by: number) => {
            setDraft(null);
            change(addPoints(game, round, i, by));
          };
          const stepper = (by: number) => (
            <button
              key={by}
              type="button"
              disabled={!done}
              onClick={() => add(by)}
              aria-label={fill(by > 0 ? tr('Add {0} for {1}') : tr('Take {0} from {1}'), amount(Math.abs(by)), p.name)}
              className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-panel px-1.5 text-[13px] font-semibold tabular-nums transition-colors hover:bg-bg-2 active:bg-bg-3 disabled:opacity-50"
            >
              {Math.abs(by) === 1 ? by > 0 ? <Plus size={15} /> : <Minus size={15} /> : `${by > 0 ? '+' : '−'}${amount(Math.abs(by))}`}
            </button>
          );
          return (
            <li key={i} className={cx('min-w-0 rounded-xl border p-2.5', leads ? 'border-accent/50 bg-accent-soft' : 'border-line')}>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold text-fg tabular-nums" style={{ boxShadow: `inset 0 0 0 2px ${seriesColor(i % 8)}` }}>
                  {on ? place.rank : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] leading-snug font-semibold">{p.name}</div>
                  <div className="flex items-center gap-1 text-[12px] text-fg-3">
                    {leads ? (
                      <>
                        <Trophy size={11} className="shrink-0 text-accent" />
                        <span className="font-medium text-accent">{places.filter((x) => x.rank === 1).length > 1 ? tr('Level in the lead') : tr('In the lead')}</span>
                      </>
                    ) : on ? (
                      <span className="tabular-nums">{lowest ? fill(tr('{0} behind the leader'), amount(place.gap)) : fill(tr('{0} behind'), amount(place.gap))}</span>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[24px] leading-none font-semibold tabular-nums">{amount(totals[i])}</div>
                  {unit && <div className="text-[11px] text-fg-3">{unit}</div>}
                </div>
              </div>
              {target !== null && target > 0 && <Meter value={Math.max(0, totals[i])} max={target} color={seriesColor(i % 8)} thin className="mt-1.5" />}
              <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
                {[...steps].reverse().map((s) => stepper(-s))}
                <input
                  inputMode="numeric"
                  value={draft?.cell === cell ? draft.text : value === null ? '' : String(value)}
                  placeholder="–"
                  aria-label={name}
                  disabled={!done}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const text = e.target.value.replace(/[^\d.,+\-−]/g, '').slice(0, 9);
                    setDraft({ cell, text });
                    const v = num(text.replace(',', '.'));
                    if (v !== null || !text) change(setScore(game, round, i, v), cell);
                  }}
                  onBlur={() => {
                    setDraft(null);
                    // The next time into this cell is a step of its own.
                    if (done) setKept((k) => (k ? { ...k, last: '' } : k));
                  }}
                  className="h-9 w-16 min-w-0 rounded-lg border border-line bg-bg-1 text-center text-[15px] font-semibold tabular-nums outline-none placeholder:text-fg-3 focus:border-accent"
                />
                {steps.map(stepper)}
              </div>
            </li>
          );
        })}
      </ul>

      {n > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h4 className="aui-h4">{tr('Score sheet')}</h4>
            {done && <Copy text={sheet} label={tr('Copy the scores')} />}
          </div>
          <div className="isolate max-h-80 overflow-auto rounded-xl border border-line">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr>
                  <th className="sticky top-0 left-0 z-20 min-w-24 bg-bg-1 px-2 py-1.5 text-left font-medium text-fg-3">{tr('Round')}</th>
                  {players.map((p, i) => (
                    <th key={i} className="sticky top-0 z-10 max-w-32 min-w-24 bg-bg-1 px-2 py-1.5 align-bottom text-[11.5px] leading-tight font-semibold break-words" style={{ boxShadow: `inset 0 -2px 0 ${seriesColor(i % 8)}` }}>
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {game.rounds.map((r, k) => (
                  <tr key={k} className={cx('border-t border-line/70', k === round && 'bg-accent-soft')}>
                    <th scope="row" className={cx('sticky left-0 z-10 max-w-32 min-w-24 p-0 text-left font-medium', k === round ? 'bg-bg-2' : 'bg-panel')}>
                      <button type="button" aria-current={k === round || undefined} onClick={() => goTo(k)} className="block min-h-7 w-full px-2 py-1 text-left break-words text-fg-2 hover:text-fg">
                        {named[k] || k + 1}
                      </button>
                    </th>
                    {r.map((v, i) => (
                      <td key={i} className="p-0 text-center tabular-nums">
                        <button type="button" tabIndex={-1} aria-label={`${players[i].name}, ${roundName(k)}: ${v === null ? tr('no score') : amount(v)}`} onClick={() => goTo(k)} className={cx('block min-h-7 w-full px-2 py-1', v === null && 'text-fg-3')}>
                          {v === null ? '–' : amount(v)}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line">
                  <th scope="row" className="sticky bottom-0 left-0 z-20 bg-bg-1 px-2 py-1.5 text-left font-semibold">
                    {tr('Total')}
                  </th>
                  {totals.map((t, i) => (
                    <td key={i} className="sticky bottom-0 z-10 bg-bg-1 px-2 py-1.5 text-center font-semibold tabular-nums">
                      {amount(t)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
