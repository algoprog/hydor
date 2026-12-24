// What shows while a picture tool works, and when it made nothing: shared by one picture's card (GeneratedImages.tsx)
// and the gallery of a reply's pictures (Gallery.tsx).
import { useEffect, useState } from 'react';
import { ImageOff, KeyRound } from 'lucide-react';
import type { ToolItem } from '@shared/types';
import { duration } from '../../lib/format';
import { mu } from '../../lib/machine';
import { go } from '../../lib/nav';
import { Button } from '../../components/ui';

export const rawSrc = (path: string) => mu(`/api/fs/raw?path=${encodeURIComponent(path)}`);
/** The picture scaled down to `w` pixels, for the small ones: a reply may have twenty of several megabytes each. */
export const smallSrc = (path: string, w: number) => mu(`/api/fs/thumb?path=${encodeURIComponent(path)}&w=${w}`);

/** What a picture tool at work says, by the tool (its name as the agent's program gives it ends with it). */
export function doing(tool: string): string {
  if (/make_plot$/.test(tool)) return 'Drawing the plot';
  if (/make_svg$/.test(tool)) return 'Making a drawing';
  if (/remove_background$/.test(tool)) return 'Taking the background out';
  if (/erase_from_image$/.test(tool)) return 'Erasing';
  if (/upscale_image$/.test(tool)) return 'Making it larger';
  if (/edit_image$/.test(tool)) return 'Editing the picture';
  if (/find_photos$/.test(tool)) return 'Finding free photos';
  return 'Making an image';
}

/** "Making an image · 12 s", the time going up each second; "Waiting" while the step before it runs. */
export function Doing({ item }: { item: ToolItem }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const since = item.tool.startedAt ?? item.ts;
  return (
    <span>
      {doing(item.tool.name)}
      {item.tool.queued ? (
        <>
          {' · '}
          <span title="Waiting for the step before it to finish">Waiting</span>
        </>
      ) : since ? (
        ` · ${duration(Date.now() - since)}`
      ) : (
        '…'
      )}
    </span>
  );
}

/** Why a call made no picture, in its own words. */
export const whyNone = (item: ToolItem) => (item.tool.output || item.tool.error || 'No image was made.').trim();

/** A call that made nothing: without an OpenRouter key, the way to Settings; else what it answered. */
export function NoPicture({ item }: { item: ToolItem }) {
  const text = whyNone(item);
  const noKey = /no OpenRouter key/i.test(text);
  return (
    <div className="tl-item my-1.5 flex max-w-[34rem] items-start gap-3 rounded-xl border border-line bg-panel px-3 py-2.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-bg-2 text-fg-3">{noKey ? <KeyRound size={16} /> : <ImageOff size={16} />}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-fg">{noKey ? 'Images need an OpenRouter key' : 'No image this time'}</div>
        <p className="mt-0.5 line-clamp-4 text-[12.5px] leading-snug text-fg-3">{noKey ? 'Image models are reached through OpenRouter. Add your key in Settings → Models, then ask again.' : text}</p>
        {noKey && (
          <Button size="sm" variant="secondary" className="mt-2" icon={<KeyRound size={13} />} onClick={() => go('/settings?s=models')}>
            Add an OpenRouter key
          </Button>
        )}
      </div>
    </div>
  );
}
