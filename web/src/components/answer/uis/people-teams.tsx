// The team maker (people.tsx's `teams`): names split into random teams by number or size, balanced by skill, keeping
// some together or apart, with who is away left out; reshuffled with a tap, copied, or sent back. The split is made in
// teams-math.ts with the browser's own random numbers.
import { useEffect, useState } from 'react';
import { Link2, Minus, Plus, Send, Shuffle, Split, TriangleAlert, UserMinus, UsersRound } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Copy, fmtNum, Head, isObj, Md, num, Seg, SentNote, seriesColor, str, textOf, useAsk, useAui, useKept, words, type Composed, type Data } from '../kit';
import { makeTeams, signature, teamCount, type Member } from './teams-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

/** A number from 0 up to 1 from the browser's cryptographic random numbers. */
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

interface Settings {
  by: 'teams' | 'size';
  n: number;
  balance: boolean;
  /** Names left out. */
  away: string[];
}
interface Kept extends Settings {
  /** Each team's names. */
  teams: string[][];
}

function membersOf(data: Data): (Member & { note: string })[] {
  const given = data.people ?? data.players ?? data.members ?? data.names_list;
  const seen = new Map<string, number>();
  return arr(typeof given === 'string' ? words(given) : given)
    .map((p) => (isObj(p) ? p : { name: str(p) }))
    .map((p) => ({ name: textOf(p, 'name', 'label'), skill: num(p.skill ?? p.level ?? p.rating), note: str(p.note) }))
    .filter((p) => p.name)
    .slice(0, 200)
    .map((p) => {
      // Two of a name are told apart.
      const k = (seen.get(p.name) ?? 0) + 1;
      seen.set(p.name, k);
      return k > 1 ? { ...p, name: `${p.name} (${k})` } : p;
    });
}

const groupsOf = (v: unknown): string[][] => {
  const list = arr(v);
  // One group written as a list of names: ["Ana", "Ben"].
  const flat = list.length > 0 && list.every((x) => typeof x === 'string' && !/[,+&/]/.test(x));
  return (flat ? [list] : list).map((g) => (Array.isArray(g) ? g.map((x) => textOf(x)) : str(g).split(/\s*[,+&/]\s*/)).filter(Boolean)).filter((g) => g.length > 1);
};

export function Teams({ data, done }: { data: Data; done: boolean }) {
  const people = membersOf(data);
  const together = groupsOf(data.together ?? data.keep_together);
  const apart = groupsOf(data.apart ?? data.keep_apart ?? data.separate);
  const teamNames = (Array.isArray(data.names) ? data.names : words(data.names ?? data.team_names)).map((x) => textOf(x));
  const teams = num(Array.isArray(data.teams) ? data.teams.length : data.teams);
  const size = num(data.size ?? data.team_size);
  const skilled = people.some((p) => p.skill !== null);
  const by: Settings['by'] = teams === null && size !== null ? 'size' : 'teams';
  const defaults: Settings = { by, n: Math.max(1, Math.round((by === 'size' ? size! : (teams ?? 2)) || 2)), balance: skilled, away: [] };
  const { demo } = useAui();
  const [kept, setKept] = useKept<Kept | null>('split', null);
  const [sent, setSent] = useState<Composed | undefined>(undefined);
  const ask = useAsk();
  const settings: Settings = kept ?? defaults;
  const here = people.filter((p) => !settings.away.includes(p.name));
  const count = teamCount(here.length, settings.by === 'teams' ? settings.n : null, settings.by === 'size' ? settings.n : null);
  // A kept split stands while it is of the very people who are here.
  const valid = !!kept && kept.teams.flat().sort().join('\n') === here.map((p) => p.name).sort().join('\n') && (kept.teams.length === count || !here.length);

  const draw = (next: Settings) => {
    const present = people.filter((p) => !next.away.includes(p.name));
    const k = teamCount(present.length, next.by === 'teams' ? next.n : null, next.by === 'size' ? next.n : null);
    const was = kept ? signature(kept.teams.map((t) => t.map((name) => present.findIndex((p) => p.name === name)))) : '';
    const split = makeTeams(present, { teams: k, balance: next.balance, together, apart }, random, was);
    setSent(undefined);
    setKept({ ...next, teams: present.length ? split.teams.map((t) => t.map((i) => present[i].name)) : [] });
  };
  const change = (patch: Partial<Settings>) => done && draw({ by: settings.by, n: settings.n, balance: settings.balance, away: settings.away, ...patch });
  const stale = done && people.length > 0 && !valid;
  useEffect(() => {
    if (stale) draw(settings);
    // Drawn once the names are all here, and again when they are not the ones the kept split was made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale]);

  const nameOf = (i: number) => teamNames[i] || fill(tr('Team {0}'), i + 1);
  const member = (name: string) => people.find((p) => p.name === name);
  // The strongest first in each team, when skills are given.
  const split = (valid ? kept!.teams : []).map((t) => (skilled ? [...t].sort((a, b) => (member(b)?.skill ?? 0) - (member(a)?.skill ?? 0)) : t));
  const text = () => split.map((t, i) => `${nameOf(i)}: ${t.join(', ')}`).join('\n');
  const teamOfName = (name: string) => split.findIndex((t) => t.includes(name));
  const known = (g: string[]) => g.map((x) => people.find((p) => p.name.toLowerCase() === x.toLowerCase())?.name).filter((x): x is string => !!x);
  const broken = [
    ...together.map(known).filter((g) => new Set(g.map(teamOfName).filter((t) => t >= 0)).size > 1).map((g) => fill(tr('{0} could not be kept together.'), g.join(', '))),
    ...apart
      .map(known)
      .filter((g) => {
        const t = g.map(teamOfName).filter((x) => x >= 0);
        return new Set(t).size < t.length;
      })
      .map((g) => fill(tr('{0} could not all be kept apart.'), g.join(', '))),
  ];
  const totals = split.map((t) => t.reduce((a, name) => a + (member(name)?.skill ?? 0), 0));
  const most = Math.max(2, here.length);
  const bump = (d: number) => change({ n: Math.max(1, Math.min(most, settings.n + d)) });

  return (
    <Card>
      <Head title={data.title} sub={data.note} />
      {people.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Seg
              size="sm"
              value={settings.by}
              onChange={(v) => v !== settings.by && change({ by: v, n: v === 'size' ? Math.max(1, Math.ceil(here.length / Math.max(1, count))) : count })}
              options={[
                { value: 'teams', label: tr('Teams') },
                { value: 'size', label: tr('Per team') },
              ]}
            />
            <span className="inline-flex items-center gap-1">
              <Btn icon={<Minus size={14} />} title={tr('Fewer')} disabled={!done || settings.n <= 1} onClick={() => bump(-1)} />
              <span className="w-7 text-center text-[15px] font-semibold tabular-nums" role="status">
                {settings.n}
              </span>
              <Btn icon={<Plus size={14} />} title={tr('More')} disabled={!done || settings.n >= most} onClick={() => bump(1)} />
            </span>
          </div>
          {skilled && (
            <label className="flex min-h-8 items-center gap-2 text-[13px]">
              <input type="checkbox" checked={settings.balance} disabled={!done} onChange={(e) => change({ balance: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
              {tr('Balance by skill')}
            </label>
          )}
          <Btn primary className="ml-auto" icon={<Shuffle size={14} />} disabled={!done || !here.length} onClick={() => draw(settings)}>
            {tr('Shuffle')}
          </Btn>
        </div>
      )}

      {split.length > 0 ? (
        <ul className="m-0 grid list-none gap-2.5 p-0 @md:grid-cols-2 @2xl:grid-cols-3" aria-live="polite">
          {split.map((t, i) => (
            <li key={i} className="min-w-0 overflow-hidden rounded-xl border border-line">
              <div className="flex items-center gap-2 border-b border-line bg-bg-1 px-3 py-2" style={{ boxShadow: `inset 3px 0 0 ${seriesColor(i % 8)}` }}>
                <UsersRound size={15} className="shrink-0" style={{ color: seriesColor(i % 8) }} />
                <span className="min-w-0 flex-1 text-[13.5px] leading-snug font-semibold">{nameOf(i)}</span>
                <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{t.length}</span>
              </div>
              <ul className="m-0 list-none space-y-1 px-3 py-2 p-0">
                {t.map((name) => {
                  const m = member(name);
                  return (
                    <li key={name} className="flex items-baseline gap-2 text-[13.5px]">
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {name}
                        {m?.note && <span className="block text-[12px] text-fg-3">{m.note}</span>}
                      </span>
                      {skilled && m?.skill !== null && m?.skill !== undefined && (
                        <span className="shrink-0 rounded bg-bg-2 px-1.5 text-[11.5px] text-fg-2 tabular-nums" title={tr('Skill')} aria-label={fill(tr('skill {0}'), fmtNum(m.skill))}>
                          {fmtNum(m.skill)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {skilled && <div className="border-t border-line/70 px-3 py-1.5 text-[11.5px] text-fg-3 tabular-nums">{fill(tr('Skill {0} · average {1}'), fmtNum(totals[i]), fmtNum(t.length ? totals[i] / t.length : 0, { maximumFractionDigits: 1 }))}</div>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <span key={p.name} className="rounded-full bg-bg-2 px-2.5 py-1 text-[12.5px]">
              {p.name}
            </span>
          ))}
        </div>
      )}

      {broken.map((b, i) => (
        <div key={i} className="mt-2 flex items-start gap-1.5 text-[12.5px] text-warn">
          <TriangleAlert size={13} className="mt-[3px] shrink-0" />
          {b}
        </div>
      ))}
      {(together.length > 0 || apart.length > 0) && (
        <ul className="m-0 mt-2.5 list-none space-y-0.5 p-0 text-[12px] text-fg-3">
          {together.map((g, i) => (
            <li key={`t${i}`} className="flex items-start gap-1.5">
              <Link2 size={12} className="mt-[3px] shrink-0" />
              <span>{fill(tr('Together: {0}'), g.join(' + '))}</span>
            </li>
          ))}
          {apart.map((g, i) => (
            <li key={`a${i}`} className="flex items-start gap-1.5">
              <Split size={12} className="mt-[3px] shrink-0" />
              <span>{fill(tr('Apart: {0}'), g.join(' / '))}</span>
            </li>
          ))}
        </ul>
      )}

      {done && people.length > 2 && (
        <details className="mt-3">
          <summary className="flex min-h-7 cursor-pointer items-center gap-1.5 text-[12.5px] font-medium text-fg-2 select-none">
            <UserMinus size={13} />
            {fill(tr('Who is here: {0} of {1}'), here.length, people.length)}
          </summary>
          <div className="mt-1.5 text-[12px] text-fg-3">{tr('Tap a name to leave them out.')}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {people.map((p) => {
              const gone = settings.away.includes(p.name);
              return (
                <button key={p.name} type="button" aria-pressed={!gone} onClick={() => change({ away: gone ? settings.away.filter((x) => x !== p.name) : [...settings.away, p.name] })} className={cx('inline-flex min-h-7 max-w-full items-center rounded-full border px-2.5 py-0.5 text-left text-[12.5px] transition-colors', gone ? 'border-dashed border-line text-fg-3 line-through' : 'border-accent/40 bg-accent-soft')}>
                  {p.name}
                </button>
              );
            })}
          </div>
        </details>
      )}

      {done && split.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <SentNote how={sent} />
          <Copy text={text} label={tr('Copy the teams')} />
          {!demo && (
            <Btn icon={<Send size={14} />} onClick={() => setSent(ask(`${str(data.title) || tr('Teams')}:\n${text()}`, { send: true }))}>
              {tr('Send these teams')}
            </Btn>
          )}
        </div>
      )}
    </Card>
  );
}
