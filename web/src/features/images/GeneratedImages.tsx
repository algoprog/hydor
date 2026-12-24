// Images an agent made (generate_image), with its reply: while the model works a placeholder of the
// shape asked for; then the pictures, a tap away from full size (the lightbox), download, and keeping them.
// Several calls of one reply show together as one gallery (Gallery.tsx). Without an OpenRouter key, or with
// the tool turned off, a way to Settings.
import { useMemo, useState } from 'react';
import { Download, FolderOpen, ImageOff, Sparkles } from 'lucide-react';
import type { ToolItem } from '@shared/types';
import { openLightbox } from '../../components/Lightbox';
import { basename } from '../../lib/format';
import { showInFiles } from '../../lib/nav';
import { cx, IconButton } from '../../components/ui';
import { download } from '../documents/FileCards';
import { FileMore } from '../files/SpaceMenu';
import { KeepButton, KeepIcon } from '../media/Keep';
import { OpenRouterKeyCard } from '../connections/OpenRouterKeyCard';
import type { ToolView } from '../registry';
import { Gallery } from './Gallery';
import { Doing, NoPicture, rawSrc } from './making';
import { aspectOf, isMaking, modelOf, picsOf, promptOf, replyPictures } from './pictures';

const ratio = (aspect?: string) => {
  const m = /^(\d+):(\d+)$/.exec(aspect ?? '');
  return m ? `${m[1]} / ${m[2]}` : '1 / 1';
};

function Working({ item }: { item: ToolItem }) {
  const prompt = promptOf(item);
  return (
    <div className="tl-item my-1.5 max-w-[26rem]">
      <div className="relative flex w-full max-w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-bg-2" style={{ aspectRatio: ratio(aspectOf(item)), maxHeight: 360 }}>
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-bg-2 via-bg-3 to-bg-2" />
        <div className="relative flex flex-col items-center gap-2 px-4 text-center text-[13px] text-fg-2">
          <Sparkles size={20} className="spin-gentle text-accent" />
          <Doing item={item} />
        </div>
      </div>
      {prompt && <p className="mt-1.5 line-clamp-2 px-0.5 text-[12.5px] text-fg-3">{prompt}</p>}
    </div>
  );
}

/** A reply's pictures: one call's as they are, several calls' together in one gallery. `more`: the reply's later calls (`many` in feature.tsx). */
export function GeneratedImages({ item, sessionKey, more }: { item: ToolItem; sessionKey: string; more?: ToolItem[] }) {
  const calls = useMemo(() => [item, ...(more ?? [])], [item, more]);
  const { pics, making, failed } = useMemo(() => replyPictures(calls), [calls]);
  if (calls.length === 1) return <OneCall item={item} sessionKey={sessionKey} />;
  // Nothing came of any: why, once, not a card for each try.
  if (!pics.length && !making.length) return <NoPicture item={failed[failed.length - 1]} />;
  if (!pics.length && making.length === 1) return <OneCall item={making[0]} sessionKey={sessionKey} />;
  return <Gallery pics={pics} making={making} failed={failed} sessionKey={sessionKey} />;
}

function OneCall({ item, sessionKey }: { item: ToolItem; sessionKey: string }) {
  const t = item.tool;
  const prompt = promptOf(item);
  const pics = picsOf(t.output);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  // While it runs it may be waiting for an OpenRouter key: the card to give one (or skip) shows above it.
  if (isMaking(item))
    return (
      <>
        <OpenRouterKeyCard sessionKey={sessionKey} />
        <Working item={item} />
      </>
    );
  if (!pics.length) return <NoPicture item={item} />;
  const srcs = pics.map((p) => ({ src: rawSrc(p.path), name: basename(p.path) }));
  const model = modelOf(t.output);
  return (
    <figure className="tl-item my-1.5">
      <div className={cx('grid gap-2', pics.length > 1 ? 'max-w-[40rem] grid-cols-2' : 'max-w-[30rem]')}>
        {pics.map((p, i) => (
          <div key={p.path} className="group relative overflow-hidden rounded-xl border border-line bg-bg-2" style={p.w && p.h ? { aspectRatio: `${p.w} / ${p.h}` } : undefined}>
            {broken.has(p.path) ? (
              <div className="flex aspect-square flex-col items-center justify-center gap-1.5 text-[12px] text-fg-3">
                <ImageOff size={18} />
                No longer there
              </div>
            ) : (
              <button type="button" onClick={() => openLightbox(srcs, i, { sessionKey })} className="block h-full w-full cursor-zoom-in" aria-label={`Show ${basename(p.path)} full size`}>
                <img src={srcs[i].src} alt={prompt ?? ''} loading="lazy" onError={() => setBroken((b) => new Set(b).add(p.path))} className="h-full w-full object-cover" />
              </button>
            )}
            {!broken.has(p.path) && (
              <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <IconButton label="Show in the files" size="sm" onClick={() => showInFiles(p.path)} className="bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-white">
                  <FolderOpen size={14} />
                </IconButton>
                <IconButton label="Download" size="sm" onClick={() => download(p.path)} className="bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-white">
                  <Download size={14} />
                </IconButton>
                {pics.length > 1 && <KeepIcon path={p.path} prompt={prompt} model={model} sessionKey={sessionKey} className="bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-white" />}
                <FileMore path={p.path} inFiles={false} small iconSize={14} className="bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-white" />
              </div>
            )}
          </div>
        ))}
      </div>
      <figcaption className="mt-1.5 flex max-w-[40rem] items-start gap-3 px-0.5 text-[12.5px] leading-snug text-fg-3">
        <span className="min-w-0 flex-1">
          {prompt && (
            <span className="line-clamp-2" translate="no">
              {prompt}
            </span>
          )}
          {model && (
            <span className="text-[11.5px] text-fg-3/80" translate="no">
              {model}
            </span>
          )}
        </span>
        {pics.length === 1 && !broken.has(pics[0].path) && <KeepButton path={pics[0].path} prompt={prompt} model={model} sessionKey={sessionKey} className="shrink-0" />}
      </figcaption>
    </figure>
  );
}

/** How the picture tools show in the conversation: all of a reply's together, whichever tool made each. */
export const PICTURES: ToolView = { place: 'answer', many: 'pictures', Row: GeneratedImages };
