// What the page's place shows for a tab that is asleep (Browser settings → Pages → Put unused tabs to sleep): its title and
// icon, and that it is waking up. Going to a sleeping tab wakes it (the server does that at once); a moment later its page is
// there. The tab's own page is a native view, so nothing is asked of the desktop app for a tab that has none.
import { Moon } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { Throbber } from '../../components/ui';
import { Favicon } from './TabStrip';
import { tabName } from './browsing';

export function SleepingPage({ tab }: { tab: BrowserTab }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-fg-3">
      <span className="relative flex">
        <Favicon tab={tab} size={28} />
        <Moon size={13} aria-hidden className="absolute -right-2 -bottom-1.5 rounded-full bg-bg-1 text-fg-2" />
      </span>
      <span translate="no" className="max-w-full truncate text-[13.5px] text-fg-2">
        {tabName(tab)}
      </span>
      <span className="flex items-center gap-1.5 text-[12.5px]" role="status">
        <Throbber size={12} />
        Waking up…
      </span>
    </div>
  );
}
