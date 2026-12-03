// The lineup (people.tsx's `lineup`): a team's starters on their pitch or court by formation, with numbers, names and
// the captain, substitutes and coach below, two teams facing each other; a tap on a player shows their note. The places
// are worked out in lineup-math.ts.
import { useState } from 'react';
import { X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Avatar, Btn, Card, Chip, Head, initials, isObj, Md, num, obj, Seg, seriesColor, str, textOf, yes, type Data } from '../kit';
import { contrast, parseColor, toHex } from './contrast-math';
import { clipped, heightFor, labelWidths, placePlayers, shortName, sportOf, spread, type Spot, type Sport } from './lineup-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Player {
  name: string;
  short: string;
  number: string;
  position: string;
  captain: boolean;
  note: string;
  image: string;
  x: number | null;
  y: number | null;
}
interface Team {
  name: string;
  formation: string;
  color: string;
  ink: string;
  players: Player[];
  subs: Player[];
  coach: string;
}

function playerOf(v: unknown): Player | null {
  const o = isObj(v) ? v : { name: str(v) };
  const name = textOf(o, 'name', 'player');
  if (!name && !str(o.number)) return null;
  return {
    name,
    short: str(o.short ?? o.short_name),
    number: str(o.number ?? o.shirt ?? o.no),
    position: str(o.position ?? o.pos ?? o.role),
    captain: yes(o.captain) || yes(o.c),
    note: str(o.note),
    image: str(o.image ?? o.photo),
    x: num(o.x),
    y: num(o.y),
  };
}

function teamOf(v: unknown, i: number): Team {
  const o = obj(v);
  const people = (x: unknown) => arr(x).map(playerOf).filter((p): p is Player => !!p);
  const given = parseColor(str(o.color ?? o.colour));
  const ink = given ? (contrast(given.rgb, [255, 255, 255]) >= contrast(given.rgb, [0, 0, 0]) ? '#fff' : '#000') : 'var(--bg)';
  const captain = str(o.captain).trim().toLowerCase();
  const players = people(o.players ?? o.starters ?? o.starting ?? o.lineup);
  if (captain) players.forEach((p) => p.name.toLowerCase() === captain && (p.captain = true));
  return {
    name: textOf(o, 'name', 'team'),
    formation: str(o.formation ?? o.shape),
    color: given ? toHex(given.rgb) : seriesColor(i),
    ink,
    players,
    subs: people(o.subs ?? o.substitutes ?? o.bench),
    coach: str(o.coach ?? o.manager),
  };
}

// ---- the pitches ------------------------------------------------------------------------------------------------------

/** A pitch's height for its width, drawn whole. */
const SHAPE: Record<Sport, number> = { football: 1.45, 'field-hockey': 1.55, rugby: 1.45, hockey: 1.9, basketball: 1.7, volleyball: 1.75 };
const surface: Record<Sport, string> = {
  football: 'color-mix(in oklab, var(--ok) 17%, var(--panel))',
  'field-hockey': 'color-mix(in oklab, var(--info) 15%, var(--panel))',
  rugby: 'color-mix(in oklab, var(--ok) 17%, var(--panel))',
  hockey: 'color-mix(in oklab, var(--info) 7%, var(--panel))',
  basketball: 'color-mix(in oklab, var(--warn) 14%, var(--panel))',
  volleyball: 'color-mix(in oklab, var(--warn) 14%, var(--panel))',
};

/** The markings, for a pitch of `w` by `h` pixels; `half` for one team's basketball or volleyball court. */
function Markings({ sport, w, h, half }: { sport: Sport; w: number; h: number; half: boolean }) {
  const m = 6;
  const W = w - m * 2;
  const H = h - m * 2;
  const cx0 = w / 2;
  const cy0 = h / 2;
  const line = { stroke: 'var(--fg)', strokeOpacity: 0.26, strokeWidth: 1.5, fill: 'none' } as const;
  const dot = (x: number, y: number) => <circle cx={x} cy={y} r={2.2} fill="var(--fg)" fillOpacity={0.35} />;
  /** The same at both ends: `d` is 1 at the top, −1 at the bottom, `y` the end's line. */
  const ends = (draw: (y: number, d: 1 | -1) => React.ReactNode) => (
    <>
      <g>{draw(m, 1)}</g>
      <g>{draw(h - m, -1)}</g>
    </>
  );
  const box = (y: number, d: number, bw: number, bh: number) => <path d={`M${cx0 - bw / 2} ${y}v${d * bh}h${bw}v${-d * bh}`} {...line} />;
  let art: React.ReactNode;
  if (sport === 'basketball' || sport === 'volleyball') {
    if (sport === 'volleyball') {
      const net = half ? m : cy0;
      const side = half ? H : H / 2;
      art = (
        <>
          <rect x={m} y={m} width={W} height={H} {...line} />
          <line x1={m - 4} x2={w - m + 4} y1={net} y2={net} stroke="var(--fg)" strokeOpacity={0.65} strokeWidth={3.5} strokeDasharray="6 2" />
          <line x1={m} x2={w - m} y1={net + side / 3} y2={net + side / 3} {...line} />
          {!half && <line x1={m} x2={w - m} y1={net - side / 3} y2={net - side / 3} {...line} />}
        </>
      );
    } else {
      const long = half ? H * 2 : H;
      const key = (y: number, d: 1 | -1) => (
        <>
          {box(y, d, W * 0.32, long * 0.2)}
          <circle cx={cx0} cy={y + d * long * 0.2} r={W * 0.12} {...line} />
          <path d={`M${m + W * 0.06} ${y}v${d * long * 0.15}A${W * 0.44} ${long * 0.16} 0 0 ${d === 1 ? 0 : 1} ${w - m - W * 0.06} ${y + d * long * 0.15}v${-d * long * 0.15}`} {...line} />
          <line x1={cx0 - W * 0.06} x2={cx0 + W * 0.06} y1={y + d * long * 0.043} y2={y + d * long * 0.043} {...line} />
          <circle cx={cx0} cy={y + d * long * 0.056} r={W * 0.017 + 1} {...line} />
        </>
      );
      art = (
        <>
          <rect x={m} y={m} width={W} height={H} {...line} />
          {half ? (
            <>
              {key(h - m, -1)}
              <path d={`M${cx0 - W * 0.12} ${m}a${W * 0.12} ${W * 0.12} 0 0 0 ${W * 0.24} 0`} {...line} />
            </>
          ) : (
            <>
              <line x1={m} x2={w - m} y1={cy0} y2={cy0} {...line} />
              <circle cx={cx0} cy={cy0} r={W * 0.12} {...line} />
              {ends(key)}
            </>
          )}
        </>
      );
    }
  } else if (sport === 'hockey') {
    const r = W * 0.24;
    art = (
      <>
        <rect x={m} y={m} width={W} height={H} rx={r} {...line} />
        <line x1={m} x2={w - m} y1={cy0} y2={cy0} stroke="var(--err)" strokeOpacity={0.6} strokeWidth={2.5} />
        <circle cx={cx0} cy={cy0} r={W * 0.17} {...line} />
        {dot(cx0, cy0)}
        {ends((y, d) => (
          <>
            <line x1={m} x2={w - m} y1={y + d * H * 0.36} y2={y + d * H * 0.36} stroke="var(--info)" strokeOpacity={0.65} strokeWidth={3} />
            <line x1={m + r * 0.28} x2={w - m - r * 0.28} y1={y + d * H * 0.07} y2={y + d * H * 0.07} stroke="var(--err)" strokeOpacity={0.5} strokeWidth={1.5} />
            <path d={`M${cx0 - W * 0.09} ${y + d * H * 0.07}a${W * 0.09} ${W * 0.09} 0 0 ${d === 1 ? 0 : 1} ${W * 0.18} 0`} {...line} />
            {[-1, 1].map((s) => (
              <g key={s}>
                <circle cx={cx0 + s * W * 0.26} cy={y + d * H * 0.17} r={W * 0.15} {...line} />
                {dot(cx0 + s * W * 0.26, y + d * H * 0.17)}
              </g>
            ))}
          </>
        ))}
      </>
    );
  } else if (sport === 'rugby') {
    const dead = H * 0.07;
    const play = H - dead * 2;
    art = (
      <>
        <rect x={m} y={m} width={W} height={H} {...line} />
        <line x1={m} x2={w - m} y1={cy0} y2={cy0} {...line} />
        {ends((y, d) => (
          <>
            <line x1={m} x2={w - m} y1={y + d * dead} y2={y + d * dead} stroke="var(--fg)" strokeOpacity={0.45} strokeWidth={2} />
            <line x1={m} x2={w - m} y1={y + d * (dead + play * 0.22)} y2={y + d * (dead + play * 0.22)} {...line} />
            <line x1={m} x2={w - m} y1={y + d * (dead + play * 0.4)} y2={y + d * (dead + play * 0.4)} {...line} strokeDasharray="7 6" />
            <path d={`M${cx0 - W * 0.045} ${y + d * dead * 0.2}v${d * dead * 0.8}M${cx0 + W * 0.045} ${y + d * dead * 0.2}v${d * dead * 0.8}M${cx0 - W * 0.045} ${y + d * dead * 0.65}h${W * 0.09}`} stroke="var(--fg)" strokeOpacity={0.55} strokeWidth={2} fill="none" />
          </>
        ))}
      </>
    );
  } else if (sport === 'field-hockey') {
    art = (
      <>
        <rect x={m} y={m} width={W} height={H} {...line} />
        <line x1={m} x2={w - m} y1={cy0} y2={cy0} {...line} />
        {ends((y, d) => (
          <>
            <line x1={m} x2={w - m} y1={y + d * H * 0.25} y2={y + d * H * 0.25} {...line} />
            <path d={`M${cx0 - W * 0.3} ${y}C${cx0 - W * 0.3} ${y + d * H * 0.1} ${cx0 - W * 0.19} ${y + d * H * 0.16} ${cx0 - W * 0.04} ${y + d * H * 0.16}h${W * 0.08}C${cx0 + W * 0.19} ${y + d * H * 0.16} ${cx0 + W * 0.3} ${y + d * H * 0.1} ${cx0 + W * 0.3} ${y}`} {...line} />
            {dot(cx0, y + d * H * 0.07)}
            {box(y, -d, W * 0.07, 4)}
          </>
        ))}
      </>
    );
  } else {
    const r = W * 0.135;
    art = (
      <>
        <rect x={m} y={m} width={W} height={H} {...line} />
        <line x1={m} x2={w - m} y1={cy0} y2={cy0} {...line} />
        <circle cx={cx0} cy={cy0} r={r} {...line} />
        {dot(cx0, cy0)}
        {ends((y, d) => (
          <>
            {box(y, d, W * 0.59, H * 0.157)}
            {box(y, d, W * 0.27, H * 0.052)}
            {dot(cx0, y + d * H * 0.105)}
            <path d={`M${cx0 - W * 0.108} ${y + d * H * 0.157}A${r} ${r} 0 0 ${d === 1 ? 0 : 1} ${cx0 + W * 0.108} ${y + d * H * 0.157}`} {...line} />
            <path d={`M${cx0 < 0 ? 0 : m} ${y + d * 7}a7 7 0 0 ${d === 1 ? 0 : 1} 7 ${-d * 7}M${w - m} ${y + d * 7}a7 7 0 0 ${d === 1 ? 1 : 0} -7 ${-d * 7}`} {...line} />
          </>
        ))}
      </>
    );
  }
  return (
    <svg width={w} height={h} className="absolute inset-0" aria-hidden>
      {art}
    </svg>
  );
}

// ---- the players on it -------------------------------------------------------------------------------------------------

interface Placed {
  key: string;
  team: Team;
  player: Player;
  x: number;
  y: number;
}

function Pitch({ sport, teams, spots, width, sel, pick }: { sport: Sport; teams: { team: Team; i: number }[]; spots: Spot[][]; width: number; sel: string | null; pick: (k: string) => void }) {
  const two = teams.length === 2;
  const half = !two && (sport === 'basketball' || sport === 'volleyball');
  const w = width;
  // A marker is 30 px with up to two lines of name under it: rows need this much room.
  const row = 48;
  const top = 21;
  const bottom = 45;
  const natural = Math.min(two ? 720 : 620, w * (half ? SHAPE[sport] / 1.8 : SHAPE[sport]));
  const needs = spots.map((s) => heightFor(s, row));
  const h = Math.round(Math.max(natural, two ? Math.max(...needs.map((n) => n + 56)) * 2 : Math.max(...needs) + top + bottom, 280));
  const edge = 19;
  const placed: Placed[] = teams.flatMap(({ team, i }, n) =>
    team.players.map((player, k) => {
      const s = spots[n][k];
      const away = two && i === 1;
      const across = away ? 100 - s.x : s.x;
      const x = edge + (across / 100) * (w - edge * 2);
      let y: number;
      // Two teams: each in its half, away from the top, names clear of the half-way line.
      if (!two) y = top + (1 - s.y / 100) * (h - top - bottom);
      else if (away) y = top + (s.y / 100) * (h / 2 - top - 42);
      else y = h - bottom - (s.y / 100) * (h / 2 - bottom - 23);
      return { key: `${i}:${k}`, team, player, x, y };
    }),
  );
  const apart = spread(placed, 38, 44, w);
  const widths = labelWidths(apart, 44, w);
  return (
    <div className="relative mx-auto overflow-hidden rounded-xl border border-line" style={{ width: w, height: h, background: surface[sport] }}>
      <Markings sport={sport} w={w} h={h} half={half} />
      {apart.map((p, k) => {
        const on = sel === p.key;
        const { player, team } = p;
        const label = player.short || shortName(player.name);
        return (
          <button
            key={p.key}
            type="button"
            aria-pressed={on}
            aria-label={[player.number, player.name, player.position, player.captain ? tr('Captain') : '', two ? team.name : ''].filter(Boolean).join(', ')}
            title={player.name}
            onClick={() => pick(p.key)}
            className="group absolute flex flex-col items-center"
            style={{ left: p.x - widths[k] / 2, top: p.y - 15, width: widths[k] }}
          >
            <span className="relative">
              <span className={cx('grid h-[30px] w-[30px] place-items-center rounded-full border-2 text-[12px] leading-none font-bold tabular-nums shadow-sm transition-transform group-hover:scale-110', on ? 'border-fg ring-2 ring-fg/40' : 'border-panel')} style={{ background: team.color, color: team.ink }}>
                {player.number || initials(player.name)}
              </span>
              {player.captain && <span className="absolute -top-1 -right-2 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#f2c230] text-[10px] leading-none font-extrabold text-black">C</span>}
            </span>
            <span className={cx('mt-0.5 line-clamp-2 max-w-full rounded px-0.5 text-center leading-[1.2] font-semibold break-words', w < 360 ? 'text-[10px]' : 'text-[11px]', on ? 'bg-fg text-bg' : 'bg-panel/85 text-fg')}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Badge({ team, player }: { team: Team; player: Player }) {
  return (
    <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-[10.5px] leading-none font-bold tabular-nums" style={{ background: team.color, color: team.ink }}>
      {player.number || initials(player.name)}
    </span>
  );
}

export function Lineup({ data, done }: { data: Data; done: boolean }) {
  const two = isObj(data.home) || isObj(data.away);
  const given = two ? [data.home, data.away] : [isObj(data.team) ? data.team : data];
  const teams = given.map((t, i) => ({ team: teamOf(t, i), i, there: isObj(t) })).filter((t) => t.there && (t.team.players.length || t.team.name));
  const sport = sportOf(str(data.sport), Math.max(0, ...teams.map((t) => t.team.players.length)));
  const [only, setOnly] = useState<string>('both');
  const shown = teams.length === 2 && only !== 'both' ? teams.filter((t) => String(t.i) === only) : teams;
  const spots = shown.map(({ team }) => placePlayers(sport, team.formation, team.players));
  const [ref, room] = useWidth<HTMLDivElement>();
  const [sel, setSel] = useState<string | null>(null);
  const side = room >= 600;
  const [aside, asideRoom] = useWidth<HTMLDivElement>();
  const width = Math.floor(Math.min(side ? 400 : 460, asideRoom || room || 320));
  const parts = sel?.split(':') ?? [];
  const team = teams.find((t) => String(t.i) === parts[0])?.team;
  const picked = team ? (parts[1] === 's' ? team.subs[Number(parts[2])] : team.players[Number(parts[1])]) : undefined;
  const nameOf = (t: Team, i: number) => t.name || (i ? tr('Away') : tr('Home'));
  const head = ({ team: t, i }: { team: Team; i: number }) => (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 py-1.5 text-[13.5px]">
      <span className="h-3 w-3 shrink-0 rounded-full border border-line" style={{ background: t.color }} />
      <span className="min-w-0 text-center font-semibold">{nameOf(t, i)}</span>
      {t.formation && <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{t.formation}</span>}
    </div>
  );
  const pick = (k: string) => setSel((s) => (s === k ? null : k));
  const benches = shown.filter((t) => t.team.subs.length || t.team.coach);

  const detail = picked && team && (
    <div className="mt-2 rounded-xl border border-line bg-bg-1 p-3" role="region" aria-label={picked.name}>
      <div className="flex items-start gap-2.5">
        {picked.image ? <Avatar name={picked.name} image={picked.image} className="h-11 w-11 text-[13px]" /> : <Badge team={team} player={picked} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[14px] font-semibold">{picked.name}</span>
            {picked.captain && <Chip tone="warn">{tr('Captain')}</Chip>}
            {parts[1] === 's' && <Chip>{tr('Substitute')}</Chip>}
          </div>
          <div className="text-[12px] text-fg-3">{[picked.number ? fill(tr('No. {0}'), picked.number) : '', picked.position, teams.length > 1 ? team.name : ''].filter(Boolean).join(' · ')}</div>
          {picked.note && <Md text={picked.note} className="mt-1.5 text-[13px] text-fg-2" />}
        </div>
        <Btn icon={<X size={14} />} title={tr('Close')} onClick={() => setSel(null)} />
      </div>
    </div>
  );

  return (
    <Card>
      <Head
        title={data.title}
        aside={
          teams.length === 2 ? (
            <Seg
              size="sm"
              value={only}
              onChange={(v) => (setOnly(v), setSel(null))}
              options={[{ value: 'both', label: tr('Both') }, ...teams.map((t) => ({ value: String(t.i), label: clipped(nameOf(t.team, t.i), 18) }))]}
              className="[&_button]:whitespace-normal"
            />
          ) : undefined
        }
      />
      <div ref={ref}>
        <div className={cx('flex gap-4', side ? 'items-start' : 'flex-col')}>
          <div ref={aside} className={cx('min-w-0', side ? 'basis-[400px]' : 'w-full')}>
            {shown.length === 2 ? head(shown[1]) : shown[0] && head(shown[0])}
            {room > 0 && shown.some((t) => t.team.players.length > 0) && <Pitch sport={sport} teams={shown} spots={spots} width={width} sel={sel} pick={pick} />}
            {shown.length === 2 && head(shown[0])}
          </div>
          {(benches.length > 0 || detail || str(data.note)) && (
            <div className={cx('min-w-0 space-y-3', side ? 'flex-1 basis-40 pt-8' : 'w-full')}>
              {detail}
              {benches.map(({ team: t, i }) => (
                <div key={i}>
                  {t.subs.length > 0 && (
                    <>
                      <h4 className="aui-h4 mb-1.5">{teams.length > 1 ? fill(tr('{0}: substitutes'), nameOf(t, i)) : tr('Substitutes')}</h4>
                      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                        {t.subs.map((p, k) => (
                          <li key={k} className="min-w-0 max-w-full">
                            <button type="button" aria-pressed={sel === `${i}:s:${k}`} onClick={() => pick(`${i}:s:${k}`)} className={cx('inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 text-left text-[12px] font-medium transition-colors', sel === `${i}:s:${k}` ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
                              <Badge team={t} player={p} />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {t.coach && (
                    <div className="mt-1.5 text-[12.5px]">
                      <span className="text-fg-3">{teams.length > 1 && !t.subs.length ? fill(tr('{0}: coach'), nameOf(t, i)) : tr('Coach')} </span>
                      <span className="font-medium">{t.coach}</span>
                    </div>
                  )}
                </div>
              ))}
              {str(data.note) && <Md text={data.note} className="text-[13px] text-fg-2" />}
              {done && !detail && <div className="text-[11.5px] text-fg-3">{tr('Tap a player for more.')}</div>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
