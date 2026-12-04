// The bar above the page, one at a time. The Browser page asks things in a strip above the page (a site wants your camera,
// bring in your bookmarks, make Hydor your default browser, save this password). Each used to decide for itself, so two could
// show at once; now they wait their turn in one queue (BarQueue.tsx), and what is not shown waits, it is not dropped.
//
// How a bar joins the queue:
//   1. Its id goes into BarId and, at the place its turn comes, into BAR_ORDER (a site's question first: it blocks a page).
//   2. BrowserPage gives <BarQueue bars={[…]}> an entry { id, node }. `node` is the bar, or null while it has nothing to ask;
//      keep it non-null from when it wants to show until it is answered (hold it in the page's state, as the import offer does),
//      so a bar that was passed over comes back when the ones before it are done.
//   3. <BarQueue onShow> is told when a bar starts to show, as it is by the first bar of the order whose node is set: that is
//      the moment to record that the person was asked (an offer that counts its asks does it there, not when it decided).
//   4. `paused` hides all of them while something else has the person's attention: an agent's tab being watched, the welcome
//      tour. They come back after.
// The pure part is here so web/src/features/browser/bars-test.ts can check it; the component is BarQueue.tsx.

/** The bars, by what each asks (`recovery`: save a recovery key, once the vault's key went into the system's key store). */
export type BarId = 'permission' | 'password' | 'recovery' | 'default-browser' | 'import';

/** The order of turns: the first that wants to show shows. */
export const BAR_ORDER: readonly BarId[] = ['permission', 'password', 'recovery', 'default-browser', 'import'];

/** The bar that shows, from the ones that want to: the first in BAR_ORDER, and none while `paused`. */
export function pickBar(wanting: readonly BarId[], paused: boolean): BarId | null {
  if (paused) return null;
  return BAR_ORDER.find((id) => wanting.includes(id)) ?? null;
}
