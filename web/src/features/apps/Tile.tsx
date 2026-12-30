// A card of the Apps page, the same for every kind of app: its icon, its name, what it is and how it stands in a line, what
// it does in two, and what a click does. The whole card opens it (an app's page, a service's page); Connect, Open and More
// are buttons of their own over it. ThingCards.tsx fills it in for each kind.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { cx, Popover } from '../../components/ui';

/** Cards side by side, as many as fit. */
export const GRID = 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,284px),1fr))]';
/** The person's own at the top: smaller, so more of them fit. */
export const SMALL_GRID = 'grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))]';
/** The same on a phone: icons with their names under them, as on its home screen. */
export const ICON_GRID = 'grid gap-x-1 gap-y-4 grid-cols-[repeat(auto-fill,minmax(76px,1fr))]';

/** How many of at least `min` px stand side by side in `width`: what a page shows of a long list is whole rows. */
export const fits = (width: number, min: number, gap: number) => Math.max(1, Math.floor((width + gap) / (min + gap)));

/** The width of what `ref` is on, as it changes. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A menu a keyboard user gets into at once, even with dozens of cards between its button and where it is drawn. */
export function LibraryMenu({ children, ...props }: ComponentProps<typeof Popover>) {
  const body = useRef<HTMLDivElement>(null);
  const { open, anchor } = props;
  useEffect(() => {
    const trigger = anchor.current;
    if (!open || !trigger?.matches(':focus-visible')) return;
    body.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => {
      if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
    };
  }, [open, anchor]);
  return <Popover {...props}><div ref={body}>{children}</div></Popover>;
}

export type Tone = 'warn' | 'err' | 'ok';
export const TONE: Record<Tone, string> = { warn: 'text-warn', err: 'text-err', ok: 'text-ok' };

interface TileProps {
  icon: ReactNode;
  name: string;
  /** The person's own words (a name, a description), never translated. */
  own?: boolean;
  /** What it is, in a word or two, and how it stands; nothing where every card is of one kind and there is nothing more to say. */
  what?: ReactNode;
  tone?: Tone;
  about?: string;
  /** At its end: a button of its own, or what the card's click does. */
  action?: ReactNode;
  menu?: ReactNode;
  first?: boolean;
  onOpen: () => void;
}

export function Tile({ icon, name, own, what, tone, about, action, menu, first, onOpen }: TileProps) {
  const nameId = useId();
  const moreId = useId();
  return (
    <article
      aria-labelledby={nameId}
      className={cx(
        'group/tile relative flex h-full min-w-0 flex-col gap-2.5 rounded-2xl border bg-panel p-3.5 transition-colors hover:border-line-2 hover:bg-bg-1',
        first ? 'border-accent/60 ring-1 ring-accent/30' : 'border-line',
      )}
    >
      <button type="button" aria-labelledby={nameId} aria-describedby={moreId} onClick={onOpen} className="absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline-2 focus-visible:outline-accent" />
      <div className="pointer-events-none relative flex min-w-0 items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <h3 id={nameId} translate={own ? 'no' : undefined} className="truncate text-[14.5px] leading-snug font-semibold tracking-tight">
            {name}
          </h3>
          {what && <p className={cx('flex min-w-0 items-center gap-1 truncate text-[12.5px] leading-snug', tone ? TONE[tone] : 'text-fg-3')}>{what}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <p id={moreId} translate={own ? 'no' : undefined} className={cx('pointer-events-none relative line-clamp-2 min-h-[2.9em] text-[13px] leading-[1.45] text-fg-2 wrap-anywhere', menu ? 'pr-6' : '')}>
        {about}
      </p>
      {menu && <div className="absolute right-1.5 bottom-1.5">{menu}</div>}
    </article>
  );
}

const PILL = 'inline-flex h-7.5 items-center justify-center gap-1 rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors';

/** What a click on the card does, said at its end: it is part of the card, not a button of its own. */
export function Does({ children }: { children: ReactNode }) {
  return <span aria-hidden className={cx(PILL, 'bg-bg-2 text-fg-2 group-hover/tile:bg-accent group-hover/tile:text-accent-fg')}>{children}</span>;
}

/** A button on a card, over the card's own click. */
export function Act({ children, tone, ...rest }: ComponentProps<'button'> & { tone?: 'warn' }) {
  return (
    <button type="button" {...rest} className={cx(PILL, 'press pointer-events-auto relative focus-visible:outline-2 focus-visible:outline-accent', tone ? 'bg-warn/15 text-warn hover:bg-warn/25' : 'bg-bg-2 text-fg-2 group-hover/tile:text-fg hover:bg-accent hover:text-accent-fg')}>
      {children}
    </button>
  );
}
