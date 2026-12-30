// Signing in at a service from a page of the app (Connect, an MCP server's Sign in), and waiting for its outcome. On a
// computer the service opens in a small window; on a phone, or where windows are stopped, in this tab, which comes back
// (signInReturn.ts); from the desktop app in the person's own browser, where they are signed in already.
import { useEffect, useRef, useState } from 'react';
import { api, enc } from '../../lib/api';
import { inDesktopApp } from '../../lib/notify';
import { useIsMobile } from '../../components/ui';

/** Where a sign-in started in this tab goes on, after the browser comes back. */
export const FLOW_KEY = 'naget-connections-flow';
export const SIGN_IN_WINDOW = 'naget-sign-in';
const LOOK = 'popup,width=520,height=720';

/** What the server answers a sign-in that has to go on at the service: its address, and how to ask how it went. */
export interface SignInStart {
  url?: string;
  flow?: string;
}

/** Where the service opens: said before the button is pressed. */
export type SignInPlace = 'window' | 'tab' | 'browser';

export function useSignInWindow({ onDone, onFail }: { onDone: () => void | Promise<void>; onFail: (why: string) => void }) {
  const mobile = useIsMobile();
  const place: SignInPlace = inDesktopApp ? 'browser' : mobile ? 'tab' : 'window';
  const [waiting, setWaiting] = useState<{ flow: string; url: string } | null>(null);
  const popup = useRef<Window | null>(null);
  const ends = useRef({ onDone, onFail });
  ends.current = { onDone, onFail };

  // How it went, once the person is back from the service.
  const flow = waiting?.flow;
  useEffect(() => {
    if (!flow) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const r = await api<{ result: { ok: boolean; error?: string } | null }>(`/api/connections/flows/${enc(flow)}`).catch(() => null);
      if (stop) return;
      if (!r?.result) {
        timer = setTimeout(look, 1500);
        return;
      }
      setWaiting(null);
      popup.current?.close();
      popup.current = null;
      if (r.result.ok) await ends.current.onDone();
      else ends.current.onFail(r.result.error ?? 'Signing in did not finish');
    };
    timer = setTimeout(look, 1500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [flow]);

  /**
   * Asks the server for a sign-in and opens it. Call it from the click itself: a window opened then is not stopped as a
   * pop-up. `ask` is told whether the person signs in outside this browser. Its answer comes back, also when there was
   * nothing to sign in to.
   */
  const start = async <T extends SignInStart>(ask: (outside: boolean) => Promise<T>): Promise<T> => {
    const w = place === 'window' ? window.open('about:blank', SIGN_IN_WINDOW, LOOK) : null;
    try {
      const r = await ask(place === 'browser');
      if (!r.url || !r.flow) w?.close();
      else if (w) {
        popup.current = w;
        w.location.href = r.url;
        setWaiting({ flow: r.flow, url: r.url });
      } else if (place === 'browser') {
        window.open(r.url, '_blank');
        setWaiting({ flow: r.flow, url: r.url });
      } else {
        sessionStorage.setItem(FLOW_KEY, r.flow);
        location.href = r.url;
      }
      return r;
    } catch (e) {
      w?.close();
      throw e;
    }
  };

  /** The service's page again, for a window that was closed or lost. */
  const reopen = () => {
    if (!waiting) return;
    if (place === 'browser') window.open(waiting.url, '_blank');
    else popup.current = window.open(waiting.url, SIGN_IN_WINDOW, LOOK);
  };

  const cancel = () => {
    popup.current?.close();
    popup.current = null;
    setWaiting(null);
  };

  return { place, waiting: !!waiting, start, reopen, cancel };
}
