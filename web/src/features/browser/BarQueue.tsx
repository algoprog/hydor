// The bar above the page, one at a time (bars.ts says how a bar joins), and the strip each one is drawn in.
import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../../components/ui';
import { pickBar, type BarId } from './bars';

export interface BarEntry {
  id: BarId;
  /** The bar, or null while it has nothing to ask. */
  node: ReactNode | null;
}

/** Shows the one bar whose turn it is; `onShow(id)` is called each time a bar starts to show (not when it only stays). */
export function BarQueue({ bars, paused, onShow }: { bars: BarEntry[]; paused: boolean; onShow?: (id: BarId) => void }) {
  const id = pickBar(
    bars.filter((b) => b.node).map((b) => b.id),
    paused,
  );
  const told = useRef(onShow);
  told.current = onShow;
  useEffect(() => {
    if (id) told.current?.(id);
  }, [id]);
  return <>{id ? bars.find((b) => b.id === id)?.node : null}</>;
}

/** The strip a bar is drawn in: its icon, one sentence, and its buttons at the end. */
export function BarRow({ icon, tone = 'plain', children, actions }: { icon: ReactNode; tone?: 'plain' | 'warn'; children: ReactNode; actions: ReactNode }) {
  return (
    <div role="region" aria-label="Question about this page" className={cx('flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2', tone === 'warn' ? 'bg-warn/8' : 'bg-bg-1')}>
      <span className="shrink-0 text-fg-2">{icon}</span>
      <div className="min-w-[min(100%,220px)] flex-1 text-[13.5px] leading-snug">{children}</div>
      <div className="ml-auto flex items-center gap-1.5">{actions}</div>
    </div>
  );
}
