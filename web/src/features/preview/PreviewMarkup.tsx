// Mark up in Preview, on a dev server's page: shown in a frame (its helper, put in by the preview server, answers what is at a point) or
// streamed from the app's own browser on this computer (the server reads the page there). The picture is of the same page at the same size
// and place; picked parts come with the file and line they are made in when the dev server's source maps say so. Send starts a session
// in the dev server's folder.
import { useMemo, type RefObject } from 'react';
import type { MarkPart, MarkSource } from '@shared/markup';
import { cleanPart } from '@shared/markup';
import { post } from '../../lib/api';
import { openSession } from '../../lib/nav';
import { useAskRun } from '../guide/ask';
import { askFrame, fromFrameOrigin, readFrameReply, type FrameView } from '../markup/frame';
import { FrameMarkup, type FrameTransport } from '../markup/FrameMarkup';
import { startWithMarkup, WORDS } from '../markup/send';
import { dataUrlOf, type MarkupTarget } from '../markup/surface';

const pathOf = (href: string) => {
  try {
    const u = new URL(href);
    return u.pathname + u.search;
  } catch {
    return '/';
  }
};

const shotQuery = (port: number, v: FrameView, device: string) => `port=${port}&path=${encodeURIComponent(pathOf(v.url))}&device=${device}&w=${v.w}&h=${v.h}&sy=${v.scrollY}`;

const sourcesOf = (port: number) => async (parts: MarkPart[]): Promise<(MarkSource | null)[]> => (await post<{ sources: (MarkSource | null)[] }>('/api/preview/markup/source', { port, parts: parts.map((p) => ({ frames: p.frames ?? [] })) })).sources;

/** `frame`: the page is in a frame (with its address, `origin` the preview's); else it is the streamed one. */
export function PreviewMarkup({ port, cwd, device, frame, origin, barHost, onClose }: { port: number; cwd?: string; device: string; frame?: RefObject<HTMLIFrameElement | null>; origin?: string | null; barHost: HTMLElement | null; onClose: () => void }) {
  const run = useAskRun();
  const transport = useMemo<FrameTransport>(() => {
    const base = { sources: sourcesOf(port), address: (v: FrameView) => ({ url: `http://localhost:${port}${pathOf(v.url)}`, title: v.title }) };
    if (frame && origin) {
      const to = new URL(origin).origin;
      const win = () => frame.current?.contentWindow ?? null;
      const ask = (op: 'view' | 'at', x = 0, y = 0, level = 0) =>
        askFrame(
          (id) => win()?.postMessage({ type: 'naget-markup', id, op, x, y, level }, to),
          (e) => (e.source && e.source === win() && fromFrameOrigin(e.origin, origin) ? readFrameReply(e.data, { type: 'naget-markup-reply' }) : null),
        );
      return {
        ...base,
        view: async () => (await ask('view')).view,
        at: async (x, y, level) => (await ask('at', x, y, level)).part,
        picture: async (v) => {
          const r = await fetch(`/api/preview/shot?${shotQuery(port, v, device)}`, { credentials: 'same-origin' });
          if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'No picture of the page.');
          return dataUrlOf(r);
        },
      };
    }
    // Streamed: the server reads the page in the app's own browser here, and the picture is the one that browser shows now.
    const read = (b: Record<string, unknown>) => post<{ part: unknown; view: unknown }>('/api/preview/markup/pick', { port, ...b });
    return {
      ...base,
      view: async () => readFrameReply({ type: 'naget-markup-reply', id: 'x', view: (await read({})).view }, { type: 'naget-markup-reply' })?.view ?? null,
      at: async (x, y, level) => cleanPart((await read({ x, y, level })).part),
      picture: async (v) => {
        const r = await fetch(`/api/preview/shot?${shotQuery(port, v, device)}&live=1`, { credentials: 'same-origin' });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'No picture of the page.');
        return dataUrlOf(r);
      },
    };
  }, [port, device, frame, origin]);
  const targets = useMemo<MarkupTarget[]>(
    () => [
      {
        id: 'new',
        label: WORDS.ask(),
        send: async (m) => {
          const key = await startWithMarkup(run, m, cwd ? { cwd } : {});
          openSession(key);
        },
      },
    ],
    [run, cwd],
  );
  return <FrameMarkup transport={transport} targets={targets} onClose={onClose} barHost={barHost} />;
}
