// The pictures of a reply that made several, one after another: one card instead of a card for each. The newest shows
// large, with all of them small in a row under it; a tap on one, a swipe or the arrows change the large one, and Show
// all lays them out side by side. While the agent goes on making pictures the card stays the same size: the one
// being made waits at the end of the row, and takes the large place when it comes, unless you picked another.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ImageOff, Images, LayoutGrid, Sparkles } from 'lucide-react';
import type { ToolItem } from '@shared/types';
import { openLightbox } from '../../components/Lightbox';
import { cx, IconButton } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { basename } from '../../lib/format';
import { useSwipe } from '../../lib/swipe';
import { OpenRouterKeyCard } from '../connections/OpenRouterKeyCard';
import { download } from '../documents/FileCards';
import { FileMore } from '../files/SpaceMenu';
import { KeepButton, KeepIcon } from '../media/Keep';
import { Doing, doing, rawSrc, smallSrc, whyNone } from './making';
import { aspectOf, frameShape, promptOf, type ReplyPic } from './pictures';

const ARROW =
  'absolute top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/70 focus-visible:opacity-100 [@media(hover:hover)]:grid';

/** A picture scaled down; where the server has no small one, the picture itself. */
function Small({ path, w, onGone }: { path: string; w: number; onGone: () => void }) {
  const [whole, setWhole] = useState(false);
  return <img src={whole ? rawSrc(path) : smallSrc(path, w)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => (whole ? onGone() : setWhole(true))} className="h-full w-full object-cover" />;
}

/** What a picture was asked to show: two lines, all of it on a tap. A line's room is kept for a short one, so the card does not move under the finger from one picture to the next. */
function Prompt({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block min-h-[2.75em] w-full text-left text-[12.5px] leading-snug text-fg-2">
      <span className={cx(!open && 'line-clamp-2')} translate="no">
        {text}
      </span>
    </button>
  );
}

export function Gallery({ pics, making, failed, sessionKey }: { pics: ReplyPic[]; making: ToolItem[]; failed: ToolItem[]; sessionKey: string }) {
  // The one picked, by its path; none while the newest is what shows.
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [why, setWhy] = useState(false);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const lose = (path: string) => setGone((g) => new Set(g).add(path));
  const last = pics.length - 1;
  const found = picked ? pics.findIndex((p) => p.path === picked) : -1;
  const at = found >= 0 ? found : last;
  const pic = pics[at] as ReplyPic | undefined;
  const show = (i: number) => setPicked(i >= last ? null : (pics[i]?.path ?? null));
  const can = (d: 1 | -1) => at + d >= 0 && at + d <= last;
  const step = (d: 1 | -1) => can(d) && show(at + d);

  const large = useRef<HTMLDivElement>(null);
  const swipe = useSwipe(step, can, () => large.current);
  // The picked one stays in view in its row. Only the row moves (scrollIntoView would move the conversation too).
  const row = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  useEffect(() => {
    const el = row.current;
    const tile = el?.children[at] as HTMLElement | undefined;
    if (!el || !tile) return;
    el.scrollTo({ left: tile.offsetLeft - (el.clientWidth - tile.offsetWidth) / 2, behavior: placed.current ? 'smooth' : 'auto' });
    placed.current = true;
  }, [at, all, pics.length]);

  const shape = useMemo(() => frameShape(pics, making[0] && aspectOf(making[0])), [pics, making]);
  const open = (i: number) =>
    openLightbox(
      pics.map((p) => ({ src: rawSrc(p.path), name: basename(p.path) })),
      i,
      { sessionKey },
    );
  const missing = (
    <span className="flex h-full flex-col items-center justify-center gap-1.5 text-[12px] text-fg-3">
      <ImageOff size={18} />
      No longer there
    </span>
  );
  const waiting = (c: ToolItem, className: string) => (
    <span key={c.id} title={doing(c.tool.name)} className={cx('grid shrink-0 animate-pulse place-items-center rounded-lg border border-dashed border-line-2 bg-bg-2', className)}>
      <Sparkles size={15} className="spin-gentle text-accent" />
    </span>
  );

  return (
    <>
      {making.length > 0 && <OpenRouterKeyCard sessionKey={sessionKey} />}
      <section
        aria-label="Pictures"
        className="tl-item my-1.5 max-w-[40rem] rounded-xl border border-line bg-panel p-2"
        onKeyDown={(e) => {
          // Not the keys of a menu opened from it (Keep's), which is drawn elsewhere on the page.
          if (all || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !e.currentTarget.contains(e.target as Node)) return;
          e.preventDefault();
          step(e.key === 'ArrowLeft' ? -1 : 1);
        }}
      >
        <div className="flex min-h-8 items-center gap-2 px-1 pb-1.5">
          <Images size={14} className="shrink-0 text-fg-3" />
          <span className="shrink-0 text-[13px] font-medium text-fg-2">{pics.length > 0 ? tr(pics.length === 1 ? '1 picture' : `${pics.length} pictures`) : 'Pictures'}</span>
          <span className="min-w-0 flex-1 truncate text-[12px] text-busy tabular-nums">{pic && making.length > 0 && <Doing item={making[0]} />}</span>
          {pics.length > 2 && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll((a) => !a)}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-fg-2 transition-colors hover:bg-bg-2 hover:text-fg"
            >
              <LayoutGrid size={14} />
              {all ? 'Show fewer' : 'Show all'}
            </button>
          )}
        </div>

        {all && pic ? (
          // As many side by side as the conversation has room for, not the window (a panel may be open beside it).
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
            {pics.map((p, i) => (
              <div key={p.path} className="group relative overflow-hidden rounded-lg border border-line bg-bg-2" style={{ aspectRatio: shape }}>
                {gone.has(p.path) ? (
                  missing
                ) : (
                  <>
                    <button type="button" onClick={() => open(i)} title={p.prompt} aria-label={tr(`Show ${basename(p.path)} full size`)} className="block h-full w-full cursor-zoom-in">
                      <Small path={p.path} w={480} onGone={() => lose(p.path)} />
                    </button>
                    <span className="absolute top-1 right-1 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
                      <KeepIcon path={p.path} prompt={p.prompt} model={p.model} sessionKey={sessionKey} className="bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-white" />
                    </span>
                  </>
                )}
              </div>
            ))}
            {making.map((c) => (
              <span key={c.id} className="flex" style={{ aspectRatio: shape }}>
                {waiting(c, 'h-full w-full')}
              </span>
            ))}
          </div>
        ) : (
          <>
            <div className="group relative w-full touch-pan-y overflow-hidden rounded-lg bg-bg-2 select-none" style={{ aspectRatio: shape, maxHeight: '30rem' }} {...swipe}>
              <div ref={large} className="absolute inset-0">
                {!pic ? (
                  <div className="flex h-full animate-pulse flex-col items-center justify-center gap-2 bg-gradient-to-br from-bg-2 via-bg-3 to-bg-2 px-4 text-center text-[13px] text-fg-2">
                    <Sparkles size={20} className="spin-gentle text-accent" />
                    {making[0] && <Doing item={making[0]} />}
                  </div>
                ) : gone.has(pic.path) ? (
                  missing
                ) : (
                  <button type="button" onClick={() => open(at)} aria-label={tr(`Show ${basename(pic.path)} full size`)} className="block h-full w-full cursor-zoom-in">
                    {/* The small one, there already, under the large one until that has come: no empty frame between two pictures. */}
                    <img
                      key={pic.path}
                      src={rawSrc(pic.path)}
                      alt={pic.prompt ?? ''}
                      draggable={false}
                      onError={() => lose(pic.path)}
                      className="h-full w-full bg-contain bg-center bg-no-repeat object-contain"
                      style={{ backgroundImage: `url("${smallSrc(pic.path, 200)}")` }}
                      onLoad={(e) => (e.currentTarget.style.backgroundImage = '')}
                    />
                  </button>
                )}
              </div>
              {pics.length > 1 && (
                <>
                  <button type="button" aria-label="Previous" title="Previous" disabled={!can(-1)} onClick={() => step(-1)} className={cx(ARROW, 'left-2 disabled:invisible')}>
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" aria-label="Next" title="Next" disabled={!can(1)} onClick={() => step(1)} className={cx(ARROW, 'right-2 disabled:invisible')}>
                    <ChevronRight size={18} />
                  </button>
                  <span className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[11.5px] font-medium text-white tabular-nums">{`${at + 1} / ${pics.length}`}</span>
                </>
              )}
            </div>

            {pics.length + making.length > 1 && (
              <div ref={row} className="relative -mx-1 mt-1 flex gap-1.5 overflow-x-auto px-1 py-1 [@media(hover:none)]:[scrollbar-width:none]">
                {pics.map((p, i) => (
                  <button
                    key={p.path}
                    type="button"
                    onClick={() => show(i)}
                    aria-current={i === at}
                    aria-label={tr(`Picture ${i + 1} of ${pics.length}`)}
                    title={p.prompt ?? basename(p.path)}
                    className={cx('h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-bg-2 transition-opacity', i === at ? 'ring-2 ring-accent' : 'opacity-65 hover:opacity-100')}
                  >
                    {gone.has(p.path) ? <ImageOff size={15} className="m-auto text-fg-3" /> : <Small path={p.path} w={200} onGone={() => lose(p.path)} />}
                  </button>
                ))}
                {making.map((c) => waiting(c, 'h-12 w-16'))}
              </div>
            )}

            <div className="px-1 pt-1 pb-0.5">
              {pic ? <Prompt key={pic.path} text={pic.prompt ?? basename(pic.path)} /> : making[0] && <Prompt key={making[0].id} text={promptOf(making[0]) ?? ''} />}
              {pic && (
                <div className="mt-1 flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-fg-3" translate="no">
                    {pic.model}
                  </span>
                  {!gone.has(pic.path) && (
                    <>
                      <IconButton label="Download" size="sm" onClick={() => download(pic.path)}>
                        <Download size={15} />
                      </IconButton>
                      <FileMore key={`more:${pic.path}`} path={pic.path} small iconSize={15} />
                      <KeepButton key={`keep:${pic.path}`} path={pic.path} prompt={pic.prompt} model={pic.model} sessionKey={sessionKey} className="ml-1" />
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {failed.length > 0 && (
          <div className="px-1 pt-1 text-[12px] text-fg-3">
            <button type="button" aria-expanded={why} onClick={() => setWhy((w) => !w)} className="flex items-center gap-1.5 py-1 hover:text-fg-2">
              <ImageOff size={13} className="shrink-0" />
              {tr(failed.length === 1 ? '1 more was not made' : `${failed.length} more were not made`)}
              <ChevronRight size={13} className={cx('transition-transform', why && 'rotate-90')} />
            </button>
            {why && (
              <ul className="space-y-1 pb-1 pl-5">
                {failed.map((c) => (
                  <li key={c.id} className="line-clamp-4 leading-snug">
                    {whyNone(c)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </>
  );
}
