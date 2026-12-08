// Mark up in a web app's pane (its Preview, on the app's page and beside a conversation): the app's own pages, shown in a frame, are given
// Hydor's helper while the pane is marked up (server/webapps/proxy.ts), which answers what is at a point, how big the page is and where it
// comes from; the picture is taken of the same page, at the same size and place, by the server, signed in as the person. Send goes to the
// session beside the pane, or starts one in the app's project; picked parts come with the app's file and line when its dev server's source
// maps say them.
import { useMemo, type RefObject } from 'react';
import type { WebApp } from '@shared/webapps';
import { enc, post } from '../../lib/api';
import { openSession } from '../../lib/nav';
import { useAskRun } from '../guide/ask';
import { useSpaces } from '../spaces/state';
import { askFrame, fromFrameOrigin, readFrameReply, type FrameView } from '../markup/frame';
import { FrameMarkup, type FrameTransport } from '../markup/FrameMarkup';
import { sendToSession, startWithMarkup, WORDS } from '../markup/send';
import { dataUrlOf, type MarkupTarget } from '../markup/surface';

/** The path of the app's page as its shot route takes it: the page's path and query, without the /w/<token> the path way puts in front. */
export function appPathOf(href: string, sandboxed: boolean): string {
  try {
    const u = new URL(href);
    const p = sandboxed ? u.pathname.replace(/^\/w\/[A-Za-z0-9_-]+(?=\/|$)/, '') || '/' : u.pathname;
    return (p.startsWith('/') ? p : `/${p}`) + u.search;
  } catch {
    return '/';
  }
}

export function AppMarkup({ app, frame, url, sandboxed, session, narrow, onClose }: { app: WebApp; frame: RefObject<HTMLIFrameElement | null>; url: string; sandboxed: boolean; session?: string; narrow: boolean; onClose: () => void }) {
  const run = useAskRun();
  const spaces = useSpaces();
  const transport = useMemo<FrameTransport>(() => {
    const to = sandboxed ? '*' : new URL(url).origin;
    const win = () => frame.current?.contentWindow ?? null;
    const ask = (op: 'view' | 'at', x = 0, y = 0, level = 0) =>
      askFrame(
        (id) => win()?.postMessage({ hydor: 'hydor-markup', id, op, x, y, level }, to),
        (e) => (e.source && e.source === win() && fromFrameOrigin(e.origin, url, sandboxed) ? readFrameReply(e.data, { hydor: 'hydor-markup-reply' }) : null),
      );
    return {
      view: async () => (await ask('view')).view,
      at: async (x, y, level) => (await ask('at', x, y, level)).part,
      picture: async (v: FrameView) => {
        const r = await fetch(`/api/webapps/${enc(app.id)}/shot`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ path: appPathOf(v.url, sandboxed), device: narrow || v.w <= 500 ? 'phone' : 'desktop', size: { width: v.w, height: v.h, scrollY: v.scrollY } }),
        });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'No picture of the page.');
        return dataUrlOf(r);
      },
      address: (v) => ({ url: appPathOf(v.url, sandboxed), title: `${app.name}${v.title ? ` · ${v.title}` : ''}` }),
      sources: async (parts) => (await post<{ sources: ({ file: string; line: number; col?: number } | null)[] }>(`/api/webapps/${enc(app.id)}/markup/source`, { parts: parts.map((p) => ({ frames: p.frames ?? [] })) })).sources,
    };
  }, [app.id, app.name, frame, url, sandboxed, narrow]);
  const targets = useMemo<MarkupTarget[]>(() => {
    const sp = app.project ? spaces?.find((s) => s.id === app.project) : undefined;
    const fresh: MarkupTarget = {
      id: 'new',
      label: session ? WORDS.fresh() : WORDS.ask(),
      send: async (m) => {
        const key = await startWithMarkup(run, m, { cwd: sp?.folder ?? app.folder, ...(sp ? { space: { id: sp.id, assistant: sp.assistant } } : {}) });
        openSession(key);
      },
    };
    return session ? [{ id: 'here', label: WORDS.here(), send: (m) => sendToSession(session, m) }, fresh] : [fresh];
  }, [app.project, app.folder, spaces, session, run]);
  return <FrameMarkup transport={transport} targets={targets} onClose={onClose} />;
}
