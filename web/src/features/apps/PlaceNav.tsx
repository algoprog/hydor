// The Apps page's places: a list in the column beside the page, or, where there is no room for one, a row of buttons over
// it. The five places first, then the topics, which hold agent apps and services alike.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, KeyRound, LayoutGrid, PlugZap, Shapes, Sparkles, UserRound, type LucideIcon } from 'lucide-react';
import { tr } from '../../i18n/runtime';
import { cx, MenuItem } from '../../components/ui';
import { ColumnScroll } from '../layout/ColumnScroll';
import { PlaceRow } from '../layout/PlaceRow';
import { kindIcon, topicIcon } from './kinds';
import { kindIn, labelOf, PLACE_LABEL, topicIn, type Place } from './places';
import { LibraryMenu } from './Tile';

export interface PlaceItem {
  place: Place;
  count: number;
}

const ICONS: Record<keyof typeof PLACE_LABEL, LucideIcon> = { all: LayoutGrid, yours: UserRound, agent: Sparkles, connected: PlugZap, keys: KeyRound };
const HINT: Partial<Record<Place, string>> = {
  agent: 'They do a job for you: answer a few questions, and an agent does the rest',
  connected: 'Your accounts at other services, for every agent to work with',
};
const iconOf = (p: Place): LucideIcon => {
  const topic = topicIn(p);
  const kind = kindIn(p);
  return topic ? topicIcon(topic.id) : kind !== null ? kindIcon(kind) : ICONS[p as keyof typeof PLACE_LABEL] ?? Shapes;
};

export function PlacesColumn({ place, main, topics, onPlace }: { place: Place | null; main: PlaceItem[]; topics: PlaceItem[]; onPlace: (p: Place) => void }) {
  const row = ({ place: p, count }: PlaceItem) => {
    const Icon = iconOf(p);
    return <PlaceRow key={p} active={place === p} icon={<Icon size={16} />} label={labelOf(p)} title={HINT[p]} literal={kindIn(p) !== null} count={count || undefined} onClick={() => onPlace(p)} />;
  };
  return (
    <nav aria-label="Places in Apps" className="flex min-h-0 flex-1 flex-col">
      <ColumnScroll data-nav-list className="space-y-4">
        <div className="space-y-0.5">{main.map(row)}</div>
        <section>
          <h2 data-nav-group className="mb-1 px-2.5">Topics</h2>
          <div className="space-y-0.5">{topics.map(row)}</div>
        </section>
      </ColumnScroll>
    </nav>
  );
}

const chip = (on: boolean) =>
  cx('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent', on ? 'border-fg bg-fg text-bg' : 'border-line bg-panel text-fg-2 hover:border-line-2 hover:text-fg');

/** The same places without a column: the five in a row that scrolls sideways, the topics in a menu before them. */
export function PlacesRow({ place, main, topics, onPlace }: { place: Place | null; main: PlaceItem[]; topics: PlaceItem[]; onPlace: (p: Place) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const inTopic = !!place && (!!topicIn(place) || kindIn(place) !== null);
  // The place that is open stays in sight.
  useEffect(() => {
    row.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [place]);
  return (
    <nav aria-label="Places in Apps" ref={row} className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-0.5 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
      {main.map(({ place: p }, i) => (
        <span key={p} className="contents">
          <button type="button" aria-current={place === p ? 'page' : undefined} onClick={() => onPlace(p)} className={chip(place === p)}>
            {p === 'all' ? 'All' : labelOf(p)}
          </button>
          {i === 0 && (
            <button ref={btn} type="button" aria-haspopup="dialog" aria-expanded={open} aria-current={inTopic ? 'page' : undefined} onClick={() => setOpen((o) => !o)} className={chip(inTopic)}>
              <span translate={place && kindIn(place) !== null ? 'no' : undefined}>{inTopic ? labelOf(place!) : 'Topics'}</span>
              <ChevronDown size={14} aria-hidden className="opacity-70" />
            </button>
          )}
        </span>
      ))}
      <LibraryMenu anchor={btn} open={open} onClose={() => setOpen(false)} width={270} title="Topics">
        {topics.map(({ place: p, count }) => {
          const Icon = iconOf(p);
          return (
            <MenuItem key={p} icon={<Icon size={15} />} hint={<span className="tnum">{count}</span>} checked={place === p} onClick={() => (setOpen(false), onPlace(p))}>
              <span translate="no">{kindIn(p) !== null ? labelOf(p) : tr(labelOf(p))}</span>
            </MenuItem>
          );
        })}
      </LibraryMenu>
    </nav>
  );
}
