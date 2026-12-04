// The bar that offers to make Hydor the default browser (the second half of the Browser page's queue, bars.ts): shown once
// the page has been used on three different days (shared/default-offer.ts), with Make default, Not now and Don't ask again.
import { Globe } from 'lucide-react';
import { Button } from '../../components/ui';
import { BarRow } from './BarQueue';
import { makeDefaultBrowser, noteDefaultOffer, useDefaultBrowser } from './defaultBrowser';

export function DefaultBrowserBar({ onNo, onNever }: { onNo: () => void; onNever: () => void }) {
  const how = useDefaultBrowser((s) => s.now?.how);
  return (
    <BarRow
      icon={<Globe size={16} />}
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={onNever}>
            Don’t ask again
          </Button>
          <Button size="sm" variant="ghost" onClick={onNo}>
            Not now
          </Button>
          <Button size="sm" variant="primary" onClick={() => void makeDefaultBrowser()}>
            Make default
          </Button>
        </>
      }
    >
      <span>Make Hydor your default browser?</span>
      {/* What pressing does, where it is not all one press (Windows opens its own page; the bar goes once Hydor is the default). */}
      {how === 'settings' && <span className="mt-0.5 block text-[12.5px] text-fg-3">Windows asks you to choose Hydor in its own Settings.</span>}
    </BarRow>
  );
}

/** "Don't ask again": the last word, kept. */
export const neverAskDefault = () => void noteDefaultOffer('never');
