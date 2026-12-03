// The episode guide (media.tsx's `episodes`): a series' ratings as a heatmap of seasons by episodes, the best marked,
// season averages, each episode's date and synopsis on a tap, must-watch and skippable tags, watched ticks that are
// kept, and where to watch. The sums are in episodes-math.ts.
import { useState } from 'react';
import { Check, ChevronDown, Star, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtDate, fmtMinutes, fmtNum, isObj, LinkOut, Md, Meter, NameLink, num, Pic, Seg, str, textOf, useKept, usePicOk, WithPic, yes, type Data } from '../kit';
import { bestOf, heatAt, heatRange, mean, ratingScale, verdictOf, type Verdict } from './episodes-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Episode {
  key: string;
  n: string;
  title: string;
  date: string;
  rating: number | null;
  synopsis: string;
  tag: string;
  verdict: Verdict;
  minutes: unknown;
  url: string;
  image: string;
}
interface Season {
  label: string;
  short: string;
  note: string;
  episodes: Episode[];
}

function seasonsOf(data: Data): Season[] {
  const given = arr(data.seasons).filter(isObj);
  const raw = given.length ? given : arr(data.episodes).length ? [{ episodes: data.episodes }] : [];
  return raw.map((s, i) => {
    const id = str(s.season ?? s.number) || String(i + 1);
    const plain = /^\d+$/.test(id);
    return {
      label: str(s.title ?? s.name) || (plain ? fill(tr('Season {0}'), id) : id),
      short: plain ? fill(tr('S{0}'), id) : id,
      note: str(s.note),
      episodes: arr(s.episodes)
        .map((e) => (isObj(e) ? e : { title: str(e) }))
        .map((e, j) => {
          const n = str(e.episode ?? e.number ?? e.n) || String(j + 1);
          const tag = str(e.tag ?? (yes(e.must_watch) ? 'must-watch' : yes(e.skippable ?? e.filler) ? 'skippable' : ''));
          return { key: `${id}:${n}`, n, title: textOf(e, 'title', 'name'), date: str(e.date ?? e.aired ?? e.airdate ?? e.air_date), rating: num(e.rating ?? e.score), synopsis: str(e.synopsis ?? e.summary ?? e.description), tag, verdict: verdictOf(tag), minutes: e.minutes ?? e.runtime ?? e.length, url: str(e.url ?? e.link), image: str(e.image) };
        }),
    };
  });
}

const rate = (r: number | null) => (r === null ? '–' : fmtNum(r, { maximumFractionDigits: 1, minimumFractionDigits: r % 1 ? 1 : 0 }));
const oneDecimal = (r: number | null) => (r === null ? '–' : fmtNum(r, { maximumFractionDigits: 1, minimumFractionDigits: 1 }));

/** A rating's colour on the heatmap: from red through amber to green, softened into the card. */
function heat(t: number): string {
  const hue = t < 0.5 ? `color-mix(in oklab, var(--warn) ${Math.round(t * 200)}%, var(--err))` : `color-mix(in oklab, var(--ok) ${Math.round((t - 0.5) * 200)}%, var(--warn))`;
  return `color-mix(in oklab, ${hue} ${Math.round(44 + Math.abs(t - 0.5) * 28)}%, var(--panel))`;
}

const tagChip = (e: Episode) =>
  e.verdict === 'must' ? <Chip tone="accent">{tr('Must watch')}</Chip> : e.verdict === 'skip' ? <Chip tone="neutral">{tr('Skippable')}</Chip> : e.tag ? <Chip tone="info">{e.tag}</Chip> : null;

function Facts({ e, scale }: { e: Episode; scale: number }) {
  return (
    <>
      {e.image && <Pic src={e.image} alt={e.title} className="mb-2 aspect-video w-full max-w-72 rounded-lg" />}
      {e.synopsis && <Md text={e.synopsis} className="text-[13px] text-fg-2" />}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg-3">
        {e.date && <span>{fmtDate(e.date)}</span>}
        {num(e.minutes) !== null ? <span>{fmtMinutes(e.minutes)}</span> : str(e.minutes) && <span>{str(e.minutes)}</span>}
        {e.rating !== null && <span className="tabular-nums">{`${rate(e.rating)} / ${fmtNum(scale)}`}</span>}
        {e.url && (
          <LinkOut url={e.url} className="min-h-6 text-[12px]">
            {tr('Episode page')}
          </LinkOut>
        )}
      </div>
    </>
  );
}

export function Episodes({ data, done }: { data: Data; done: boolean }) {
  const seasons = seasonsOf(data);
  const all = seasons.flatMap((s) => s.episodes);
  const ratings = all.map((e) => e.rating);
  const scale = ratingScale(num(data.scale), ratings);
  const range = heatRange(ratings, scale);
  const best = new Set(done ? [...bestOf(ratings)].map((i) => all[i]) : []);
  const isBest = (e: Episode) => [...best].some((b) => b.key === e.key);
  const overall = mean(ratings);
  const [seen, setSeen] = useKept<Record<string, boolean>>('seen', {});
  const [tab, setTab] = useState(0);
  const [cell, setCell] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [only, setOnly] = useState<'all' | 'core'>('all');
  const season = seasons[Math.min(tab, seasons.length - 1)];
  const watched = all.filter((e) => seen[e.key]).length;
  const columns = Math.max(0, ...seasons.map((s) => s.episodes.length));
  const picked = all.find((e) => e.key === cell) ?? null;
  const posterOk = usePicOk(data.poster ?? data.image);
  const watch = arr(data.watch ?? data.where_to_watch ?? data.links)
    .filter(isObj)
    .map((w) => ({ name: textOf(w, 'name', 'label', 'title'), url: str(w.url ?? w.link) }))
    .filter((w) => w.name || w.url);
  const skippable = all.some((e) => e.verdict === 'skip');
  const shown = season ? season.episodes.filter((e) => only === 'all' || e.verdict !== 'skip') : [];
  const tick = (keys: string[], on: boolean) => done && setSeen((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, on])) }));
  const seasonSeen = !!season && season.episodes.length > 0 && season.episodes.every((e) => seen[e.key]);
  const kind = str(data.kind).toLowerCase();

  return (
    <Card>
      <div className="flex min-w-0 gap-3.5">
        <WithPic src={data.poster ?? data.image} className="w-16 shrink-0 @md:w-24">
          <Pic src={data.poster ?? data.image} alt={str(data.title)} className="aspect-[2/3] w-full rounded-lg" />
        </WithPic>
        <div className="min-w-0 flex-1">
          {str(data.title) && (
            <h3 className="aui-h3">
              <NameLink url={data.url}>{str(data.title)}</NameLink>
            </h3>
          )}
          {all.length > 0 && (
            <div className="mt-0.5 flex flex-wrap gap-x-2 text-[12.5px] text-fg-3">
              <span>{[seasons.length > 1 ? fill(tr('{0} seasons'), seasons.length) : '', all.length === 1 ? tr('1 episode') : fill(tr('{0} episodes'), all.length)].filter(Boolean).join(' · ')}</span>
              {overall !== null && <span className="font-medium text-fg-2 tabular-nums">{fill(tr('average {0}'), `${oneDecimal(overall)} / ${fmtNum(scale)}`)}</span>}
            </div>
          )}
          {str(data.about) && <Md text={data.about} className={cx('mt-1.5 text-[13px] text-fg-2', posterOk && 'hidden @md:block')} />}
          {watch.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-fg-3">{kind === 'podcast' ? tr('Listen on') : tr('Watch on')}</span>
              {watch.map((w, i) => (
                <LinkOut key={i} url={w.url} className="min-h-7 rounded-lg border border-line px-2.5 text-[12.5px] font-medium">
                  {w.name || undefined}
                </LinkOut>
              ))}
            </div>
          )}
        </div>
      </div>
      {str(data.about) && posterOk && <Md text={data.about} className="mt-2.5 text-[13px] text-fg-2 @md:hidden" />}

      {ratings.some((r) => r !== null) && (
        <div className="mt-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h4 className="aui-h4">{tr('Ratings')}</h4>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-fg-3">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                {oneDecimal(range[0])}
                <span className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${heat(0)}, ${heat(0.25)}, ${heat(0.5)}, ${heat(0.75)}, ${heat(1)})` }} />
                {oneDecimal(range[1])}
              </span>
              {best.size > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Star size={11} fill="currentColor" className="text-accent" />
                  {tr('Best')}
                </span>
              )}
            </div>
          </div>
          {/* Isolated, so the cells that stay in view never cover the page's own headers. */}
          <div className="isolate overflow-x-auto pb-1">
            <div className="w-max min-w-full">
              <div className="flex items-center gap-[3px] pb-1 text-[11px] text-fg-3 tabular-nums" aria-hidden>
                <span className="sticky left-0 z-10 w-[68px] shrink-0 bg-panel">{tr('Season · avg')}</span>
                {Array.from({ length: columns }, (_, i) => (
                  <span key={i} className="w-8 shrink-0 text-center">
                    {i + 1}
                  </span>
                ))}
              </div>
              {seasons.map((s, si) => (
                <div key={si} className="flex items-center gap-[3px] pb-[3px]">
                  <span className="sticky left-0 z-10 flex h-8 w-[68px] shrink-0 items-center justify-between gap-1 bg-panel pr-2 text-[12px]">
                    <span className="min-w-0 truncate font-medium text-fg-2">{s.short}</span>
                    <span className="font-semibold text-fg tabular-nums">{oneDecimal(mean(s.episodes.map((e) => e.rating)))}</span>
                  </span>
                  {s.episodes.map((e) => (
                    <button
                      key={e.key}
                      type="button"
                      onClick={() => setCell((c) => (c === e.key ? null : e.key))}
                      aria-pressed={cell === e.key}
                      aria-label={[`${s.label}, ${fill(tr('episode {0}'), e.n)}: ${e.title}`, e.rating !== null ? rate(e.rating) : '', isBest(e) ? tr('Best') : '', seen[e.key] ? tr('Watched') : ''].filter(Boolean).join(', ')}
                      title={e.title}
                      className={cx('relative h-8 w-8 shrink-0 rounded-md text-[11.5px] font-semibold text-fg tabular-nums', cell === e.key ? 'ring-2 ring-fg' : 'hover:ring-1 hover:ring-fg-3', e.rating === null && 'bg-bg-2 text-fg-3')}
                      style={e.rating !== null ? { background: heat(heatAt(e.rating, range)) } : undefined}
                    >
                      {rate(e.rating)}
                      {isBest(e) && <Star size={9} fill="currentColor" className="absolute -top-0.5 -right-0.5 text-accent" aria-hidden />}
                      {seen[e.key] && <span className="absolute inset-x-1.5 bottom-[3px] h-0.5 rounded-full bg-fg/70" aria-hidden />}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          {picked && (
            <div className="mt-2 rounded-xl border border-line bg-bg-1 p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">{`${seasons.find((s) => s.episodes.some((e) => e.key === picked.key))?.label} · ${fill(tr('episode {0}'), picked.n)}`}</div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[14.5px] font-semibold">{picked.title}</span>
                    {tagChip(picked)}
                    {isBest(picked) && <Chip tone="accent">★ {tr('Best')}</Chip>}
                  </div>
                </div>
                <Btn icon={<X size={14} />} title={tr('Close')} onClick={() => setCell(null)} />
              </div>
              <div className="mt-1">
                <Facts e={picked} scale={scale} />
              </div>
              {done && (
                <Btn className="mt-2" primary={!seen[picked.key]} icon={<Check size={14} />} onClick={() => tick([picked.key], !seen[picked.key])}>
                  {seen[picked.key] ? tr('Watched') : tr('Mark as watched')}
                </Btn>
              )}
            </div>
          )}
        </div>
      )}

      {season && (
        <div className="mt-4">
          {all.length > 1 && (
            <div className="mb-2.5 flex items-center gap-3">
              <Meter value={watched} max={all.length} tone="accent" thin className="min-w-0 flex-1" />
              <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{fill(tr('{0} of {1} watched'), watched, all.length)}</span>
            </div>
          )}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            {seasons.length > 1 ? <Seg size="sm" value={Math.min(tab, seasons.length - 1)} onChange={setTab} options={seasons.map((s, i) => ({ value: i, label: s.label }))} /> : <h4 className="aui-h4">{tr('Episodes')}</h4>}
            {skippable && (
              <Seg
                size="sm"
                value={only}
                onChange={setOnly}
                options={[
                  { value: 'all', label: tr('All') },
                  { value: 'core', label: tr('Without skippable') },
                ]}
              />
            )}
          </div>
          {season.note && <Md text={season.note} className="mb-2 text-[12.5px] text-fg-3" />}
          <ul className="m-0 list-none divide-y divide-line/70 rounded-xl border border-line p-0">
            {shown.map((e) => {
              const on = open === e.key;
              return (
                <li key={e.key} className="min-w-0 px-2.5 py-1.5">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={!!seen[e.key]}
                      aria-label={`${tr('Watched')}: ${e.title}`}
                      title={tr('Watched')}
                      disabled={!done}
                      onClick={() => tick([e.key], !seen[e.key])}
                      className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors', seen[e.key] ? 'border-accent bg-accent text-accent-fg' : 'border-line-2 text-transparent hover:text-fg-3')}
                    >
                      <Check size={14} strokeWidth={3} />
                    </button>
                    <button type="button" onClick={() => setOpen(on ? null : e.key)} aria-expanded={on} className="flex min-w-0 flex-1 items-start gap-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className={cx('block text-[13.5px] leading-snug font-medium', seen[e.key] ? 'text-fg-3' : 'text-fg')}>
                          <span className="mr-1.5 text-fg-3 tabular-nums">{e.n}.</span>
                          {e.title}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-fg-3">
                          {e.date && <span>{fmtDate(e.date)}</span>}
                          {tagChip(e)}
                        </span>
                      </span>
                      {e.rating !== null && (
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-fg tabular-nums" style={{ background: heat(heatAt(e.rating, range)) }}>
                          {isBest(e) && <Star size={10} fill="currentColor" className="text-accent" aria-label={tr('Best')} />}
                          {rate(e.rating)}
                        </span>
                      )}
                      <ChevronDown size={15} className={cx('mt-1 shrink-0 text-fg-3 transition-transform', on && 'rotate-180')} />
                    </button>
                  </div>
                  {on && (
                    <div className="mt-1.5 mb-1 pl-8.5">
                      <Facts e={e} scale={scale} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] text-fg-3">{str(data.source) && fill(tr('Ratings: {0}'), str(data.source))}</span>
            {done && season.episodes.length > 1 && (
              <Btn icon={<Check size={13} />} onClick={() => tick(season.episodes.map((e) => e.key), !seasonSeen)}>
                {seasonSeen ? tr('Clear the season’s ticks') : tr('Mark the season watched')}
              </Btn>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
