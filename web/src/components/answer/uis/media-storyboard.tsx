// The storyboard (media.tsx's `storyboard`): a video's shots in order, in their beats, each a frame (its picture, or a
// sketch of its shot type), its length and place in the running time, what is seen, said and heard; the total against a
// target; a strip of frames or a list; and the shot list to copy. The sums are in storyboard-math.ts.
import { useState, type ReactNode } from 'react';
import { Mic, MessageCircle, Music, StickyNote, Type } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Card, Chip, Copy, fmtNum, Head, isObj, Md, obj, Pic, Seg, seriesColor, str, textOf, useKept, type Data } from '../kit';
import { againstTarget, clock, runningTimes, seconds, shotKind, type ShotKind, type Timed } from './storyboard-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Spoken {
  who: string;
  text: string;
}
interface Shot {
  kind: string;
  length: number | null;
  visual: string;
  voice: string;
  lines: Spoken[];
  sound: string;
  text: string;
  note: string;
  image: string;
}
interface Beat {
  title: string;
  note: string;
  shots: Shot[];
}

function shotOf(v: unknown): Shot | null {
  const o = isObj(v) ? v : typeof v === 'string' ? { visual: v } : null;
  if (!o) return null;
  const said = o.lines ?? o.dialogue ?? o.dialog;
  const lines = (Array.isArray(said) ? said : said ? [said] : [])
    .map((l) => (isObj(l) ? { who: str(l.who ?? l.speaker ?? l.name ?? l.character), text: textOf(l, 'text', 'line', 'says') } : { who: '', text: str(l) }))
    .filter((l) => l.text);
  const s: Shot = {
    kind: str(o.shot ?? o.type ?? o.shot_type ?? o.framing),
    length: seconds(o.duration ?? o.length ?? o.seconds),
    visual: str(o.visual ?? o.action ?? o.description ?? o.seen ?? o.scene),
    voice: str(o.voiceover ?? o.vo ?? o.voice_over ?? o.narration ?? o.voice),
    lines,
    sound: str(o.sound ?? o.audio ?? o.music ?? o.sfx),
    text: str(o.text ?? o.on_screen_text ?? o.onscreen ?? o.super ?? o.caption),
    note: str(o.note ?? o.direction ?? o.camera),
    image: str(o.image ?? o.frame ?? o.picture),
  };
  return s.kind || s.visual || s.voice || s.lines.length || s.text || s.image || s.length !== null ? s : null;
}

function beatsOf(data: Data): Beat[] {
  const shots = (v: unknown) => arr(v).map(shotOf).filter((s): s is Shot => !!s);
  const given = arr(data.sections ?? data.scenes ?? data.beats ?? data.acts)
    .filter(isObj)
    .map((b) => ({ title: textOf(b, 'title', 'name', 'label'), note: str(b.note ?? b.description), shots: shots(b.shots ?? b.frames) }));
  const loose = shots(data.shots ?? data.frames);
  return [...(loose.length ? [{ title: '', note: '', shots: loose }] : []), ...given].filter((b) => b.shots.length || b.title);
}

const RATIOS: Record<string, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '4:3': 4 / 3, '2.39:1': 2.39, '21:9': 21 / 9 };

/** A drawing that stands for a shot type, in a frame `w` by 90. */
function Sketch({ kind, ratio }: { kind: ShotKind; ratio: number }) {
  const w = Math.round(90 * ratio);
  const h = 90;
  const c = w / 2;
  const u = Math.min(w, h);
  const ink = 'var(--fg-3)';
  /** A head and shoulders, the head's centre at (x, y) with radius r. */
  const person = (x: number, y: number, r: number, key?: string, opacity = 0.55) => (
    <g key={key} fill={ink} opacity={opacity}>
      <circle cx={x} cy={y} r={r} />
      <path d={`M${x - r * 2} ${h + 2} v${-Math.max(0, h + 2 - y - r * 2.3)} q0 ${-r * 1.15} ${r * 2} ${-r * 1.15} q${r * 2} 0 ${r * 2} ${r * 1.15} v${Math.max(0, h + 2 - y - r * 2.3)} z`} />
    </g>
  );
  const standing = (x: number, top: number, tall: number) => (
    <g fill={ink} opacity={0.6}>
      <circle cx={x} cy={top + tall * 0.1} r={tall * 0.1} />
      <path d={`M${x - tall * 0.16} ${top + tall * 0.23}h${tall * 0.32}l${-tall * 0.04} ${tall * 0.37}h${-tall * 0.03}v${tall * 0.4}h${-tall * 0.08}v${-tall * 0.32}h${-tall * 0.02}v${tall * 0.32}h${-tall * 0.08}v${-tall * 0.4}h${-tall * 0.03}z`} />
    </g>
  );
  let art: ReactNode;
  if (kind === 'wide')
    art = (
      <>
        <path d={`M0 ${h * 0.64}L${w * 0.2} ${h * 0.4}L${w * 0.36} ${h * 0.58}L${w * 0.55} ${h * 0.34}L${w * 0.8} ${h * 0.64}z`} fill={ink} opacity={0.22} />
        <line x1={0} x2={w} y1={h * 0.64} y2={h * 0.64} stroke={ink} strokeWidth={1} opacity={0.6} />
        <circle cx={w * 0.83} cy={h * 0.22} r={u * 0.075} fill={ink} opacity={0.35} />
        {standing(w * 0.62, h * 0.52, h * 0.3)}
      </>
    );
  else if (kind === 'full') art = <>{standing(c, h * 0.1, h * 0.82)}<line x1={0} x2={w} y1={h * 0.92} y2={h * 0.92} stroke={ink} opacity={0.5} /></>;
  else if (kind === 'medium') art = person(c, h * 0.38, u * 0.16);
  else if (kind === 'close') art = person(c, h * 0.47, u * 0.32);
  else if (kind === 'extreme')
    art = (
      <g opacity={0.65}>
        {[-1, 1].map((d) => (
          <g key={d} transform={`translate(${c + d * w * 0.23} ${h / 2})`}>
            <path d={`M${-w * 0.17} 0Q0 ${-h * 0.24} ${w * 0.17} 0Q0 ${h * 0.24} ${-w * 0.17} 0z`} fill="none" stroke={ink} strokeWidth={2} />
            <circle r={Math.min(h * 0.11, w * 0.09)} fill={ink} />
          </g>
        ))}
      </g>
    );
  else if (kind === 'shoulder')
    art = (
      <>
        {person(w * 0.64, h * 0.42, u * 0.13, 'far', 0.4)}
        {person(w * 0.19, h * 0.52, u * 0.25, 'near', 0.75)}
      </>
    );
  else if (kind === 'two') art = [person(w * 0.3, h * 0.43, u * 0.13, 'a'), person(w * 0.7, h * 0.43, u * 0.13, 'b')];
  else if (kind === 'screen')
    art = (
      <>
        <rect x={w * 0.14} y={h * 0.14} width={w * 0.72} height={h * 0.72} rx={4} fill="none" stroke={ink} strokeWidth={1.2} opacity={0.7} />
        <line x1={w * 0.14} x2={w * 0.86} y1={h * 0.27} y2={h * 0.27} stroke={ink} opacity={0.7} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={w * 0.14 + 5 + i * 5} cy={h * 0.205} r={1.5} fill={ink} />
        ))}
        {[0.4, 0.51, 0.62].map((y, i) => (
          <rect key={y} x={w * 0.22} y={h * y} width={w * [0.46, 0.34, 0.4][i]} height={3.5} rx={1.7} fill={ink} opacity={0.35} />
        ))}
        <path d={`M${w * 0.63} ${h * 0.58}l0 16l4.2 -3.8l3 6.4l3.4 -1.6l-3 -6.2l5.8 -.4z`} fill="var(--fg-2)" />
      </>
    );
  else if (kind === 'insert')
    art = (
      <>
        <line x1={0} x2={w} y1={h * 0.76} y2={h * 0.76} stroke={ink} opacity={0.5} />
        <rect x={c - u * 0.16} y={h * 0.32} width={u * 0.32} height={h * 0.44} rx={u * 0.07} fill={ink} opacity={0.5} />
        <path d={`M${c - u * 0.28} ${h * 0.2}h${u * 0.1}M${c - u * 0.28} ${h * 0.2}v${u * 0.1}M${c + u * 0.28} ${h * 0.2}h${-u * 0.1}M${c + u * 0.28} ${h * 0.2}v${u * 0.1}`} stroke={ink} strokeWidth={1.4} fill="none" />
      </>
    );
  else if (kind === 'aerial')
    art = (
      <g stroke={ink} fill="none" opacity={0.55}>
        <path d={`M0 ${h * 0.62}C${w * 0.3} ${h * 0.5} ${w * 0.55} ${h * 0.8} ${w} ${h * 0.4}`} strokeWidth={6} opacity={0.5} />
        {[
          [0.12, 0.14, 0.17, 0.22],
          [0.37, 0.18, 0.14, 0.18],
          [0.66, 0.66, 0.2, 0.2],
          [0.2, 0.75, 0.12, 0.14],
        ].map(([x, y, a, b]) => (
          <rect key={x} x={w * x} y={h * y} width={w * a} height={h * b} rx={2} fill={ink} stroke="none" opacity={0.55} />
        ))}
        <circle cx={w * 0.75} cy={h * 0.24} r={u * 0.09} strokeDasharray="3 3" strokeWidth={1.2} />
      </g>
    );
  else if (kind === 'pov')
    art = (
      <>
        <path d={`M8 20V8h12M${w - 8} 20V8h-12M8 ${h - 20}V${h - 8}h12M${w - 8} ${h - 20}V${h - 8}h-12`} stroke={ink} strokeWidth={1.5} fill="none" opacity={0.8} />
        <path d={`M${w * 0.18} ${h}q${w * 0.04} ${-h * 0.34} ${w * 0.2} ${-h * 0.26}l${w * 0.02} ${h * 0.26}zM${w * 0.82} ${h}q${-w * 0.04} ${-h * 0.34} ${-w * 0.2} ${-h * 0.26}l${-w * 0.02} ${h * 0.26}z`} fill={ink} opacity={0.45} />
        <circle cx={c} cy={h * 0.42} r={3} fill="none" stroke={ink} />
      </>
    );
  else if (kind === 'title')
    art = (
      <g fill={ink}>
        <rect x={w * 0.2} y={h * 0.38} width={w * 0.6} height={h * 0.12} rx={3} opacity={0.65} />
        <rect x={w * 0.32} y={h * 0.57} width={w * 0.36} height={h * 0.07} rx={3} opacity={0.35} />
      </g>
    );
  else if (kind === 'animation')
    art = (
      <g fill={ink}>
        <circle cx={w * 0.28} cy={h * 0.45} r={u * 0.15} opacity={0.55} />
        <rect x={c - u * 0.12} y={h * 0.4} width={u * 0.24} height={u * 0.24} rx={3} opacity={0.35} />
        <path d={`M${w * 0.72} ${h * 0.28}l${u * 0.17} ${u * 0.3}h${-u * 0.34}z`} opacity={0.65} />
        <path d={`M${w * 0.2} ${h * 0.78}h${w * 0.6}`} stroke={ink} strokeDasharray="2 4" strokeLinecap="round" fill="none" />
      </g>
    );
  else
    art = (
      <g fill={ink} opacity={0.4}>
        <path d={`M${w * 0.2} ${h * 0.72}l${w * 0.2} ${-h * 0.3}l${w * 0.14} ${h * 0.18}l${w * 0.09} ${-h * 0.1}l${w * 0.17} ${h * 0.22}z`} />
        <circle cx={w * 0.66} cy={h * 0.32} r={u * 0.08} />
      </g>
    );
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      {art}
    </svg>
  );
}

function Frame({ shot, n, ratio, color, label = true }: { shot: Shot; n: number; ratio: number; color: string; label?: boolean }) {
  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-line bg-bg-2" style={{ aspectRatio: String(ratio) }}>
      <Sketch kind={shotKind(shot.kind)} ratio={ratio} />
      {shot.image && <Pic src={shot.image} alt={shot.visual || shot.kind} className="absolute inset-0 h-full w-full" />}
      <span className="pointer-events-none absolute top-1 left-1 grid h-5 min-w-5 place-items-center rounded-md bg-panel/90 px-1 text-[11px] font-bold text-fg tabular-nums" style={{ boxShadow: `inset 0 -2px 0 ${color}` }}>
        {n}
      </span>
      {label && shot.kind && <span className="pointer-events-none absolute right-1 bottom-1 left-1 mx-auto w-fit max-w-[calc(100%-8px)] rounded bg-panel/90 px-1.5 text-center text-[10.5px] leading-[1.5] font-medium text-fg-2">{shot.kind}</span>}
    </div>
  );
}

/** What is seen, said and heard in a shot. */
function Detail({ shot }: { shot: Shot }) {
  const row = (icon: ReactNode, label: string, body: ReactNode, className?: string) => (
    <div className={cx('flex items-start gap-1.5', className)}>
      <span className="mt-[3px] shrink-0 text-fg-3" role="img" aria-label={label} title={label}>
        {icon}
      </span>
      <div className="min-w-0">{body}</div>
    </div>
  );
  return (
    <div className="space-y-1 text-[12.5px] leading-snug">
      {shot.visual && <Md text={shot.visual} className="text-[13px] text-fg" />}
      {shot.voice && row(<Mic size={12} />, tr('Voice-over'), <span className="text-fg-2 italic">“{shot.voice}”</span>)}
      {shot.lines.map((l, i) => (
        <div key={i}>
          {row(
            <MessageCircle size={12} />,
            tr('Line'),
            <span className="text-fg-2">
              {l.who && <span className="font-semibold text-fg">{l.who}: </span>}“{l.text}”
            </span>,
          )}
        </div>
      ))}
      {shot.sound && row(<Music size={12} />, tr('Sound'), <span className="text-fg-3">{shot.sound}</span>)}
      {shot.text && row(<Type size={12} />, tr('On-screen text'), <span className="rounded bg-bg-2 px-1.5 font-medium text-fg [box-decoration-break:clone]">{shot.text}</span>)}
      {shot.note && row(<StickyNote size={12} />, tr('Note'), <Md text={shot.note} className="text-fg-3" />)}
    </div>
  );
}

const secs = (s: number) => fill(tr('{0} s'), fmtNum(s, { maximumFractionDigits: 1 }));
const span = (t: Timed) => (t.untimed ? clock(t.start) : `${clock(t.start)}–${clock(t.end)}`);

export function Storyboard({ data, done }: { data: Data; done: boolean }) {
  const beats = beatsOf(data);
  const all = beats.flatMap((b) => b.shots);
  const times = runningTimes(all.map((s) => s.length));
  const target = seconds(obj(data).target ?? data.target_length ?? data.length);
  const verdict = target && done ? againstTarget(times.total, target) : null;
  const ratio = RATIOS[str(data.aspect).trim()] ?? 16 / 9;
  const [ref, room] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useKept<'strip' | 'list' | null>('view', null);
  const view = picked ?? (room && room < 480 ? 'list' : 'strip');
  const [over, setOver] = useState<number | null>(null);
  // Each beat's first shot's place among them all.
  const first: number[] = [];
  beats.reduce((n, b) => (first.push(n), n + b.shots.length), 0);
  const beatSpan = (i: number) => {
    const part = times.shots.slice(first[i], first[i] + beats[i].shots.length);
    return part.length ? { start: part[0].start, end: part[part.length - 1].end } : null;
  };
  const named = beats.some((b) => b.title);
  const colorOf = (i: number) => seriesColor(i % 8);
  const scale = Math.max(times.total, target ?? 0);

  const list = () => {
    const out: string[] = [str(data.title), `${tr('Running time')} ${clock(times.total)}${target ? ` (${fill(tr('target {0}'), clock(target))})` : ''}`, ''];
    beats.forEach((b, bi) => {
      if (b.title) out.push(`## ${b.title}`);
      b.shots.forEach((s, i) => {
        const n = first[bi] + i;
        out.push(`${n + 1}. ${[span(times.shots[n]), s.kind, s.length !== null ? secs(s.length) : ''].filter(Boolean).join(' · ')}`);
        for (const [label, v] of [
          [tr('Seen'), s.visual],
          [tr('Voice-over'), s.voice],
          ...s.lines.map((l) => [l.who || tr('Line'), l.text]),
          [tr('Sound'), s.sound],
          [tr('On-screen text'), s.text],
          [tr('Note'), s.note],
        ])
          if (v) out.push(`   ${label}: ${v}`);
      });
      out.push('');
    });
    return out.join('\n').trim();
  };

  return (
    <Card>
      <Head
        title={data.title}
        sub={data.note}
        aside={
          all.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <Seg
                size="sm"
                value={view}
                onChange={setPicked}
                options={[
                  { value: 'strip', label: tr('Strip') },
                  { value: 'list', label: tr('List') },
                ]}
              />
              {done && <Copy text={list} label={tr('Copy the shot list')} />}
            </div>
          ) : undefined
        }
      />
      <div ref={ref}>
        {all.length > 0 && (
          <div className="mb-3.5">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-[22px] leading-none font-semibold tabular-nums">{clock(times.total)}</span>
              <span className="text-[12.5px] text-fg-3">
                {target ? fill(tr('of {0} aimed at'), clock(target)) : tr('running time')} · {all.length === 1 ? tr('1 shot') : fill(tr('{0} shots'), all.length)}
              </span>
              {verdict && <Chip tone={verdict.state === 'on' ? 'good' : verdict.state === 'over' ? 'warn' : 'info'}>{verdict.state === 'on' ? tr('On target') : verdict.state === 'over' ? fill(tr('{0} over'), secs(verdict.by)) : fill(tr('{0} under'), secs(verdict.by))}</Chip>}
              {done && times.untimed > 0 && <span className="text-[12px] text-warn">{times.untimed === 1 ? tr('1 shot has no length') : fill(tr('{0} shots have no length'), times.untimed)}</span>}
            </div>
            {scale > 0 && (
              <div className="relative mt-2">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-bg-2" role="img" aria-label={`${tr('Running time')} ${clock(times.total)}`}>
                  {beats.map((b, bi) =>
                    b.shots.map((s, i) => (
                      <span key={`${bi}.${i}`} className={cx('h-full border-r border-panel transition-opacity', over !== null && over !== first[bi] + i && 'opacity-45')} style={{ width: `${((s.length ?? 0) / scale) * 100}%`, background: colorOf(bi) }} />
                    )),
                  )}
                </div>
                {target !== null && target > 0 && times.total > target && <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-fg" style={{ left: `${(target / scale) * 100}%` }} aria-hidden />}
              </div>
            )}
            {named && (
              <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-fg-2">
                {beats.map((b, i) => {
                  const t = beatSpan(i);
                  return b.title ? (
                    <li key={i} className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(i) }} />
                      <span className="min-w-0">{b.title}</span>
                      {t && <span className="shrink-0 text-fg-3 tabular-nums">{secs(Math.round((t.end - t.start) * 10) / 10)}</span>}
                    </li>
                  ) : null;
                })}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-4">
          {beats.map((b, bi) => {
            const t = beatSpan(bi);
            return (
              <section key={bi} className="min-w-0">
                {b.title && (
                  <div className="mb-2 flex flex-wrap items-baseline gap-x-2.5">
                    <h4 className="m-0 flex min-w-0 items-center gap-2 text-[13.5px] font-semibold">
                      <span className="h-3.5 w-1 shrink-0 rounded-full" style={{ background: colorOf(bi) }} />
                      {b.title}
                    </h4>
                    {t && <span className="text-[12px] text-fg-3 tabular-nums">{`${clock(t.start)}–${clock(t.end)}`}</span>}
                  </div>
                )}
                {b.note && <Md text={b.note} className="mb-2 text-[12.5px] text-fg-3" />}
                {view === 'strip' ? (
                  <ol className="m-0 flex list-none gap-3 overflow-x-auto p-0 pb-2 [scroll-snap-type:x_proximity]">
                    {b.shots.map((s, i) => {
                      const n = first[bi] + i;
                      return (
                        <li key={i} className="shrink-0 [scroll-snap-align:start]" style={{ width: ratio < 0.9 ? 152 : ratio < 1.1 ? 180 : 224 }} onPointerEnter={() => setOver(n)} onPointerLeave={() => setOver(null)}>
                          <Frame shot={s} n={n + 1} ratio={ratio} color={colorOf(bi)} />
                          <div className="mt-1.5 mb-1 flex items-baseline justify-between gap-2 text-[11.5px] tabular-nums">
                            <span className="text-fg-3">{span(times.shots[n])}</span>
                            {s.length !== null && <span className="font-semibold text-fg">{secs(s.length)}</span>}
                          </div>
                          <Detail shot={s} />
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <ol className="m-0 list-none space-y-2 p-0">
                    {b.shots.map((s, i) => {
                      const n = first[bi] + i;
                      return (
                        <li key={i} className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-xl border border-line p-2.5 @lg:grid-cols-[168px_minmax(0,1fr)]">
                          <div className="@lg:row-span-2" style={ratio < 0.9 ? { maxWidth: 96 } : undefined}>
                            <Frame shot={s} n={n + 1} ratio={ratio} color={colorOf(bi)} label={false} />
                          </div>
                          <div className="min-w-0 self-center @lg:self-start">
                            <div className="text-[13px] font-semibold">{s.kind || fill(tr('Shot {0}'), n + 1)}</div>
                            <div className="flex flex-wrap gap-x-2 text-[12px] text-fg-3 tabular-nums">
                              <span>{span(times.shots[n])}</span>
                              {s.length !== null && <span className="font-medium text-fg-2">{secs(s.length)}</span>}
                            </div>
                          </div>
                          <div className="col-span-2 min-w-0 @lg:col-span-1 @lg:col-start-2">
                            <Detail shot={s} />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
