// The address bar's chips about the page in front (chips.ts says which two show): Simplify words and its level while it is
// on. Each opens a popover of its own, under the chip, or under the padlock when the chip is listed there instead.
import { createRef, useMemo, type ReactNode, type RefObject } from 'react';
import { create } from 'zustand';
import { ChevronRight, Feather } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { cx } from '../../components/ui';
import { arbitrate, type ChipRank } from './chips';
import { LEVEL_LABEL, SimplifyPopover } from './Simplify';

export type ChipId = 'simplify';

export interface Chip {
  id: ChipId;
  rank: ChipRank;
  icon: ReactNode;
  /** Its words (translated by the app as they are drawn). */
  label: ReactNode;
  /** Working: its icon pulses. */
  busy?: boolean;
  failed?: boolean;
}

/** Which chip's popover is open (the right-click menu's Simplify words opens one too). */
export const useChipUI = create<{ open: ChipId | null }>(() => ({ open: null }));
export const openChip = (id: ChipId | null) => useChipUI.setState({ open: id });

/** The chips the page in front offers, none for a private tab. */
export function pageChips(tab: BrowserTab | undefined): Chip[] {
  if (!tab || tab.private) return [];
  const out: Chip[] = [];
  const t = tab.translation;
  if (t?.kind === 'simplify')
    out.push({
      id: 'simplify',
      rank: 'mode',
      icon: <Feather size={12} />,
      label: (
        <span data-i18n="simplify">
          <span>Simplify words</span> · <span>{LEVEL_LABEL[t.level ?? 'plain']}</span>
        </span>
      ),
      busy: t.state === 'translating',
      failed: t.state === 'failed',
    });
  return out;
}

export function PageChips({ tab, lock, compact }: { tab: BrowserTab; lock: RefObject<HTMLButtonElement | null>; compact?: boolean }) {
  const open = useChipUI((s) => s.open);
  const { shown } = arbitrate(pageChips(tab));
  const refs = useMemo(() => ({ simplify: createRef<HTMLButtonElement>() }), []);
  const anchor = (id: ChipId): RefObject<HTMLElement | null> => (shown.some((c) => c.id === id) ? refs[id] : lock);
  const close = () => openChip(null);
  return (
    <>
      {shown.map((c) => (
        <button
          key={c.id}
          ref={refs[c.id]}
          type="button"
          aria-expanded={open === c.id}
          onClick={() => openChip(open === c.id ? null : c.id)}
          className={cx('mx-0.5 flex h-6 min-w-0 shrink items-center gap-1 rounded-full px-2 text-[11.5px] font-medium whitespace-nowrap', c.failed ? 'bg-bg-3 text-err' : 'bg-accent-soft text-accent hover:brightness-110')}
        >
          <span className={cx('flex shrink-0', c.busy && 'animate-pulse')}>{c.icon}</span>
          <span className={cx('min-w-0 truncate', compact && 'sr-only')}>{c.label}</span>
        </button>
      ))}
      {!tab.private && <SimplifyPopover anchor={anchor('simplify')} open={open === 'simplify'} onClose={close} tab={tab} />}
    </>
  );
}

/** The chips that found no room in the address bar, as rows of the padlock's popover. */
export function MoreChips({ tab, onPick }: { tab: BrowserTab; onPick: () => void }) {
  const { rest } = arbitrate(pageChips(tab));
  if (!rest.length) return null;
  return (
    <div className="space-y-1 border-t border-line pt-2.5">
      {rest.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => {
            onPick();
            openChip(c.id);
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left text-[13px] text-fg-2 hover:bg-bg-3"
        >
          <span className="flex w-[15px] shrink-0 justify-center text-fg-3">{c.icon}</span>
          <span className="min-w-0 flex-1 truncate">{c.label}</span>
          <ChevronRight size={14} className="shrink-0 text-fg-3" />
        </button>
      ))}
    </div>
  );
}
