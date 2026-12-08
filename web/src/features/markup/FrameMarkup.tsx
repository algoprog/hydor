// Mark up on a page the layer cannot read itself (a web app's pane, a dev server in Preview): the page is asked, through a transport,
// how big it is and what is at a point, and a picture of it is taken when Send is pressed. The page's helper may still be loading when
// Mark up is pressed (the pane is shown again with it), so the first question is asked a few times before it is given up.
import { useEffect, useMemo, useState } from 'react';
import { tr } from '../../i18n/runtime';
import { Throbber } from '../../components/ui';
import { toast } from '../../lib/store';
import type { MarkPart, MarkSource } from '@shared/markup';
import type { FrameView } from './frame';
import { MarkupLayer } from './MarkupLayer';
import type { MarkupSurface, MarkupTarget } from './surface';

/** How a page of this kind answers. */
export interface FrameTransport {
  /** How big the page is, where it is and how far down it is scrolled; null when it does not answer (yet). */
  view(): Promise<FrameView | null>;
  /** What is at a point of the page (its pixels), `level` parts wider than the one under it. */
  at(x: number, y: number, level: number): Promise<MarkPart | null>;
  /** A picture of the page as the view says (a PNG data URL), without the marks. */
  picture(v: FrameView): Promise<string>;
  /** The address and title the message gives. */
  address(v: FrameView): { url: string; title: string };
  /** Where picked parts come from in files, when the page is of an app being built. */
  sources?(parts: MarkPart[]): Promise<(MarkSource | null)[]>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FrameMarkup({ transport, targets, onClose, barHost }: { transport: FrameTransport; targets: MarkupTarget[]; onClose: () => void; barHost?: HTMLElement | null }) {
  const [view, setView] = useState<FrameView | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      for (let i = 0; i < 8 && alive; i++) {
        const v = await transport.view().catch(() => null);
        if (!alive) return;
        if (v) return setView(v);
        await sleep(450);
      }
      if (alive) {
        toast(tr('The page did not answer. Reload it, then try Mark up again.'));
        onClose();
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const surface = useMemo<MarkupSurface | null>(() => {
    if (!view) return null;
    return {
      size: { w: view.w, h: view.h },
      pick: (x, y, level) => transport.at(x, y, level),
      picture: async () => transport.picture((await transport.view()) ?? view),
      page: async () => {
        const v = (await transport.view()) ?? view;
        return { ...transport.address(v), scrollY: v.scrollY };
      },
      ...(transport.sources ? { sources: (parts: MarkPart[]) => transport.sources!(parts) } : {}),
    };
  }, [view, transport]);
  if (!surface)
    return (
      <div className="absolute inset-0 z-20 grid place-items-center bg-bg/50 text-fg-3">
        <Throbber size={22} />
      </div>
    );
  return <MarkupLayer surface={surface} targets={targets} onClose={onClose} barHost={barHost} />;
}
