// Hydor as the computer's default browser, for the page (desktop app, this computer): what the system says, and Make default.
// The desktop side is desktop/links.cjs (main.cjs answers the two calls of preload.cjs `defaultBrowser`); the offer's rule is
// shared/default-offer.ts and its bar DefaultBrowserBar.tsx; Settings → Browser has a row for it too.
import { useEffect } from 'react';
import { create } from 'zustand';
import { machineId } from '../../lib/machine';
import { post } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import type { DefaultOffer } from '@shared/default-offer';

/** What the system says: yes (Hydor is the default), no (another browser is), or unknown (it cannot be asked, as on a Linux without xdg-settings). */
export interface DefaultBrowserNow {
  state: 'yes' | 'no' | 'unknown';
  /** Whether Make default can do anything on this computer. */
  can: boolean;
  /** What Make default does: 'dialog' (a Mac asks you), 'settings' (Windows opens its Default apps page: nothing can choose for you), 'now'. */
  how: 'dialog' | 'settings' | 'now';
}
export interface MakeResult {
  ok: boolean;
  how: DefaultBrowserNow['how'];
  state: DefaultBrowserNow['state'];
  error?: string;
}
interface Bridge {
  state(): Promise<DefaultBrowserNow | null>;
  make(): Promise<MakeResult | null>;
}

const bridge = (): Bridge | undefined => (window as unknown as { hydorDesktop?: { defaultBrowser?: Bridge } }).hydorDesktop?.defaultBrowser;

/** Whether this page can ask: the desktop app, on this computer's own pages. */
export const defaultBrowserHere = (): boolean => !!bridge() && !machineId;

export const useDefaultBrowser = create<{ now: DefaultBrowserNow | null }>(() => ({ now: null }));

/** Asks the system, and keeps the answer. */
export async function loadDefaultBrowser(): Promise<DefaultBrowserNow | null> {
  if (!defaultBrowserHere()) return null;
  try {
    const now = await bridge()!.state();
    if (now) useDefaultBrowser.setState({ now });
    return now;
  } catch {
    return null;
  }
}

/**
 * Make default: the system asks (a Mac), or its page opens (Windows), or it is done (Linux); the answer is read again when the
 * window comes back in front. Says what happened in a line.
 */
export async function makeDefaultBrowser(): Promise<MakeResult | null> {
  try {
    const r = await bridge()?.make();
    if (!r) return null;
    useDefaultBrowser.setState((s) => ({ now: { state: r.state, can: s.now?.can ?? true, how: r.how } }));
    if (r.error) toast(r.error, 'error');
    else if (r.state === 'yes') toast('Hydor is your default browser');
    else if (r.how === 'settings') toast('Windows’ Default apps page is open: choose Hydor there');
    return r;
  } catch (e) {
    toastError(e);
    return null;
  }
}

/** Reads the answer now, and again each time the window comes back in front (after the system's dialog or settings). */
export function useDefaultBrowserState(): DefaultBrowserNow | null {
  const now = useDefaultBrowser((s) => s.now);
  useEffect(() => {
    if (!defaultBrowserHere()) return;
    void loadDefaultBrowser();
    const again = () => void loadDefaultBrowser();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, []);
  return now;
}

/** The offer's record changes (shared/default-offer.ts): a day of use, the bar showing, the last word. */
export async function noteDefaultOffer(action: 'use' | 'shown' | 'never'): Promise<DefaultOffer | null> {
  try {
    return (await post<{ defaultOffer: DefaultOffer }>('/api/browser/browsing/default-offer', { action })).defaultOffer;
  } catch {
    return null;
  }
}
