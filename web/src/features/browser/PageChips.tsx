// The address bar's chips about the page in front (chips.ts says which two show): Simpler words and its level while it is
// on, Passwords on a page with a sign-in or sign-up form (Passwords.tsx: the site's saved sign-ins to fill, or a strong
// password), "N hidden" on a search results page with results hidden (SearchResults.tsx), Paper on a page that is a paper,
// Fill this form on a page with a long form (Forms.tsx), the price of a product you have seen change, watch or found
// cheaper elsewhere (Prices.tsx), Add what Hydor knows on an AI chat site where it is on (AiSites.tsx), and You've seen this
// before when the page is close to something of yours (Seen.tsx; not while the address box has the keys). Simplify
// words, Passwords and the price open a popover of their own, under the chip, or under the padlock when the chip is listed
// there instead; Paper, Fill this form, Add what Hydor knows and You've seen this before open the column beside the page (right-click Paper: Never
// on this site); "N hidden" shows the hidden results, and hides them again. On a narrow bar the price is only listed
// under the padlock. A private tab has only "N hidden".
import { createRef, useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { create } from 'zustand';
import { ChevronRight, EyeOff, Feather, GraduationCap, KeyRound, TextCursorInput } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { cx, MenuItem, Popover } from '../../components/ui';
import { usePrefs } from './browsing';
import { GiveIcon, openGive, useAiSite } from './AiSites';
import { arbitrate, neverOn, type ChipRank } from './chips';
import { pressForms } from './Forms';
import { pressSeen, SeenIcon, SeenLabel } from './Seen';
import { neverPaperHere, paperHost, pressPaper } from './Paper';
import { KeyPopover, useKeyChip } from './Passwords';
import { productChip, ProductPopover, useProduct } from './Prices';
import { toggleSerpReveal, useSerpHidden } from './SearchResults';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { LEVEL_LABEL, SimplifyPopover } from './Simplify';

export type ChipId = 'simplify' | 'key' | 'serp' | 'paper' | 'form' | 'price' | 'give' | 'seen';

export interface Chip {
  id: ChipId;
  rank: ChipRank;
  icon: ReactNode;
  /** Its words (translated by the app as they are drawn). */
  label: ReactNode;
  /** Its icon is drawn only in the list under the padlock. */
  listIcon?: boolean;
  /** Its words in that list, where they differ. */
  listLabel?: ReactNode;
  /** What a narrow bar still shows of it beside its icon. */
  short?: ReactNode;
  /** A switch, and whether it is on (the others open something). */
  pressed?: boolean;
  /** What it is called, where its words alone don't say. */
  name?: string;
  /** Working: its icon pulses. */
  busy?: boolean;
  failed?: boolean;
  /** Its colours, where they aren't the accent's: grey, or green for good news. */
  tone?: 'plain' | 'good';
}

/** Which chip's popover is open (the right-click menu's Simpler words opens one too). */
export const useChipUI = create<{ open: ChipId | null }>(() => ({ open: null }));
export const openChip = (id: ChipId | null) => useChipUI.setState({ open: id });


/**
 * The chips the page in front offers; a private tab only what records nothing ("N hidden"). `key`: the page has a sign-in
 * to fill or a password to suggest (useKeyChip). `give`: it is an AI chat site with Add what Hydor knows on. `seen`: the page is
 * close to something of yours and the address box is not being typed in.
 */
export function pageChips(tab: BrowserTab | undefined, never: string[] = [], price: ReturnType<typeof productChip> = null, serp: ReturnType<typeof useSerpHidden> = null, key = false, give = false, seen = false): Chip[] {
  if (!tab) return [];
  const hidden: Chip[] = serp
    ? [{ id: 'serp', rank: 'page', icon: <EyeOff size={12} />, label: <span className="tnum">{serp.hidden.toLocaleString(LOCALE)} hidden</span>, listLabel: <span>{serp.action}</span>, short: serp.hidden.toLocaleString(LOCALE), name: serp.action, pressed: serp.revealed, tone: 'plain' }]
    : [];
  if (tab.private) return hidden;
  const out: Chip[] = [];
  const t = tab.translation;
  if (t?.kind === 'simplify')
    out.push({
      id: 'simplify',
      rank: 'mode',
      icon: <Feather size={12} />,
      label: (
        <span data-i18n="simplify">
          <span>Simpler words</span> · <span>{LEVEL_LABEL[t.level ?? 'plain']}</span>
        </span>
      ),
      busy: t.state === 'translating',
      failed: t.state === 'failed',
    });
  // A sign-in form first among the kinds of page: it is what the person is about to do there.
  if (key) out.push({ id: 'key', rank: 'page', icon: <KeyRound size={12} />, label: <span>Passwords</span>, name: 'Passwords for this site' });
  out.push(...hidden);
  if (tab.paper && !neverOn(paperHost(tab.url), never)) out.push({ id: 'paper', rank: 'page', icon: <GraduationCap size={12} />, label: <span data-i18n="paper">Paper</span> });
  if (tab.form) out.push({ id: 'form', rank: 'page', icon: <TextCursorInput size={12} />, label: <span data-i18n="forms">Fill this form</span> });
  if (price) out.push({ id: 'price', rank: 'page', icon: price.icon, listIcon: !price.inBar, label: price.label, name: 'Price', tone: price.drop ? 'good' : 'plain' });
  if (give) out.push({ id: 'give', rank: 'page', icon: <GiveIcon size={12} />, label: 'Add what Hydor knows', name: 'Add what Hydor knows' });
  // Last: it says only that the page was seen before, which a mode that is on and the kind of page come before.
  if (seen && tab.seen) out.push({ id: 'seen', rank: 'seen', icon: <SeenIcon size={12} />, label: <SeenLabel seen={tab.seen} />, short: String(tab.seen.count) });
  return out;
}

/** Which chips show and which are listed under the padlock, and what is known of the page's product. */
function usePageChips(tab: BrowserTab, compact?: boolean, editing?: boolean) {
  const never = usePrefs((s) => s.prefs?.paperNeverSites);
  const product = useProduct(tab);
  const key = useKeyChip(tab);
  const serp = useSerpHidden(tab);
  const ai = useAiSite(tab.url);
  const all = pageChips(tab, never ?? [], productChip(product.state), serp, !!key, !!ai?.give, !editing);
  // A narrow bar has no room for a price.
  const { shown, rest } = arbitrate(all.filter((c) => !(compact && c.id === 'price')));
  return { shown, rest: [...rest, ...all.filter((c) => compact && c.id === 'price')], product };
}

/** The chips that open the column beside the page, or change the page, rather than a popover. */
const OPENS_NONE: ChipId[] = ['paper', 'form', 'give', 'serp', 'seen'];

/** A chip pressed: Paper, Fill this form and Add what Hydor knows open the column beside the page, "N hidden" shows or hides the results, the others open their popover. */
function press(tab: BrowserTab, id: ChipId, open: boolean) {
  if (!OPENS_NONE.includes(id)) return openChip(open ? null : id);
  openChip(null);
  if (id === 'serp') toggleSerpReveal(tab.id);
  else if (id === 'form') pressForms(tab.id);
  else if (id === 'give') openGive(tab.id, true);
  else if (id === 'seen') pressSeen(tab.id);
  else pressPaper(tab);
}

export function PageChips({ tab, lock, compact, editing }: { tab: BrowserTab; lock: RefObject<HTMLButtonElement | null>; compact?: boolean; editing?: boolean }) {
  const open = useChipUI((s) => s.open);
  const { shown, product } = usePageChips(tab, compact, editing);
  const refs = useMemo(() => ({ simplify: createRef<HTMLButtonElement>(), key: createRef<HTMLButtonElement>(), serp: createRef<HTMLButtonElement>(), paper: createRef<HTMLButtonElement>(), form: createRef<HTMLButtonElement>(), price: createRef<HTMLButtonElement>(), give: createRef<HTMLButtonElement>(), seen: createRef<HTMLButtonElement>() }), []);
  // The price and Passwords popovers are about one page: they close when the tab or its address changes.
  useEffect(() => {
    const o = useChipUI.getState().open;
    if (o === 'price' || o === 'key') openChip(null);
  }, [tab.id, tab.url]);
  const anchor = (id: ChipId): RefObject<HTMLElement | null> => (shown.some((c) => c.id === id) ? refs[id] : lock);
  const close = () => openChip(null);
  // The Paper chip's right-click menu.
  const [menu, setMenu] = useState(false);
  return (
    <>
      {shown.map((c) => (
        <button
          key={c.id}
          ref={refs[c.id]}
          type="button"
          aria-expanded={OPENS_NONE.includes(c.id) ? undefined : open === c.id}
          aria-pressed={c.pressed}
          aria-label={c.name}
          title={c.id === 'paper' ? tab.paper?.title || undefined : c.id === 'serp' ? c.name : c.id === 'seen' ? tr('You’ve seen this before') : undefined}
          onClick={() => press(tab, c.id, open === c.id)}
          onContextMenu={
            c.id === 'paper'
              ? (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openChip(null);
                  setMenu(true);
                }
              : undefined
          }
          className={cx(
            'mx-0.5 flex h-6 min-w-0 shrink items-center gap-1 rounded-full px-2 text-[11.5px] font-medium whitespace-nowrap',
            c.failed ? 'bg-bg-3 text-err' : c.tone === 'good' ? 'bg-ok/15 text-ok' : c.tone === 'plain' ? 'tnum bg-bg-3 text-fg-2 hover:text-fg' : 'bg-accent-soft text-accent hover:brightness-110',
            (c.id === 'price' || c.id === 'seen') && 'max-w-[220px]',
            c.pressed && 'text-fg ring-1 ring-line-2 ring-inset',
          )}
        >
          {!c.listIcon && <span className={cx('flex shrink-0', c.busy && 'animate-pulse')}>{c.icon}</span>}
          {compact && c.short !== undefined && (
            <span aria-hidden translate="no" className="tnum">
              {c.short}
            </span>
          )}
          <span className={cx('min-w-0 truncate', compact && 'sr-only')}>{c.label}</span>
        </button>
      ))}
      {!tab.private && <SimplifyPopover anchor={anchor('simplify')} open={open === 'simplify'} onClose={close} tab={tab} />}
      <KeyPopover tab={tab} anchor={anchor('key')} open={open === 'key'} onClose={close} />
      {!tab.private && product.state?.chip && <ProductPopover anchor={anchor('price')} open={open === 'price'} onClose={close} p={product.state} forget={product.forget} target={tab.id} />}
      {!!tab.paper && (
        <Popover anchor={anchor('paper')} open={menu} onClose={() => setMenu(false)} align="end" width={240}>
          <div data-i18n="paper">
            <MenuItem icon={<EyeOff size={14} />} onClick={() => (setMenu(false), neverPaperHere(tab))}>
              Never on this site
            </MenuItem>
          </div>
        </Popover>
      )}
    </>
  );
}

/** The chips that found no room in the address bar, as rows of the padlock's popover. */
export function MoreChips({ tab, compact, onPick }: { tab: BrowserTab; compact?: boolean; onPick: () => void }) {
  const { rest } = usePageChips(tab, compact);
  if (!rest.length) return null;
  return (
    <div className="space-y-1 border-t border-line pt-2.5">
      {rest.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => {
            onPick();
            press(tab, c.id, false);
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left text-[13px] text-fg-2 hover:bg-bg-3"
        >
          <span className="flex w-[15px] shrink-0 justify-center text-fg-3">{c.icon}</span>
          <span className="min-w-0 flex-1 truncate">{c.listLabel ?? c.label}</span>
          {c.pressed === undefined && <ChevronRight size={14} className="shrink-0 text-fg-3" />}
        </button>
      ))}
    </div>
  );
}
