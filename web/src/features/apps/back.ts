// The way back to the Apps page from an app's or a service's page: to the place it was opened from, with what was typed in
// the search box, as far down as it was. Both the page's arrow and the browser's Back come back this way.
import { go } from '../../lib/nav';

let left = { at: '/apps', y: 0 };
let returning = 0;
window.addEventListener('popstate', () => (returning = Date.now()));

/** The Apps page goes: the address it was at, and how far down. */
export const leaveApps = (at: string, y: number) => {
  left = { at, y };
};

export const backToApps = () => {
  returning = Date.now();
  go(left.at);
};

/** How far down to show the page at `at`, when this is a way back to it (0: from the top). */
export const wasAt = (at: string) => (left.at === at && Date.now() - returning < 1500 ? left.y : 0);
