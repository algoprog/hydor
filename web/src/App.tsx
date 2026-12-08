import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Router } from 'wouter';
import { compareVersions } from '@shared/releases';
import type { AppTheme } from '@shared/themes';
import { api, onUnauthorized } from './lib/api';
import { endBoot } from './lib/boot';
import { machineBase, machineId } from './lib/machine';
import { currentLang } from './i18n';
import { useMachines } from './lib/machines';
import { isAdminNow, newerBuild, useApp, useSessions, useUI, useUsage, type Bootstrap } from './lib/store';
import { applyTheme, setCustomThemes, useThemes } from './lib/theme';
import { handleNotify, initNotifications } from './lib/notify';
import { listenForLinks } from './features/browser/links';
import { startDeviceReports } from './lib/device';
import { startQuickShortcut } from './features/quick/bridge';
import { isQuickPage } from './features/quick/logic';
import { startPresence } from './lib/presence';
import { useSignIn } from './features/accounts/signin';
import { live, ownLive } from './lib/ws';
import { MachineDown } from './features/machines/MachineSwitcher';
import { MachineOld, openedAnyway } from './features/machines/MachineOld';
import { CrashGuard } from './components/CrashGuard';
import { Throbber } from './components/ui';
import { Toasts } from './components/Toasts';
import { UpdateScreen } from './components/UpdateScreen';
import { Login, Setup } from './features/auth/AuthScreens';
import { loadAuth, signedOut } from './features/auth/state';

// The app itself is a file of its own, asked for the moment the page loads, beside the question of who is signed in:
// a signed-in page has it as soon as before, and the sign-in screens no longer wait for all of the app to arrive.
// The desktop app's quick window (/quick) shows a small page of its own instead of the app, and none of the app's live parts.
const quick = isQuickPage();
const shell = quick ? null : import('./features/layout/Shell');
const Shell = lazy(() => (shell ?? import('./features/layout/Shell')).then((m) => ({ default: m.Shell })));
const QuickPage = lazy(() => import('./features/quick/QuickPage').then((m) => ({ default: m.QuickPage })));

/** The logo shown while the page loads goes once the app has drawn (until then it stays: nothing shows in between). */
function Arrived({ children }: { children: ReactNode }) {
  useLayoutEffect(endBoot, []);
  return children;
}

export function App() {
  const auth = useApp((s) => s.auth);
  const theme = useUI((s) => s.theme);
  const darkTheme = useUI((s) => s.darkTheme);
  const lightTheme = useUI((s) => s.lightTheme);
  const custom = useThemes((s) => s.custom);
  // Another machine's page whose machine does not answer.
  const [down, setDown] = useState<string | null>(null);
  // Another machine's pages run in this app's version: they wait (the logo stays) until that machine's version and this
  // app's are known, and an older machine is offered an update first (MachineOld), unless opened anyway.
  const boot = useApp((s) => s.boot);
  const self = useMachines((s) => s.self);
  const [ownKnown, setOwnKnown] = useState(!machineId);
  const [anyway, setAnyway] = useState(false);
  const holding = !!machineId && (!boot || !ownKnown);
  const older = !!machineId && !!boot?.version && !!self?.version && compareVersions(boot.version, self.version) < 0 && !anyway && !openedAnyway(boot.version);

  useEffect(() => {
    applyTheme();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [theme, darkTheme, lightTheme, custom]);

  // The logo shown while the page loads stays until it is known what to show: a sign-in, or the app (once it has drawn: Arrived).
  useLayoutEffect(() => {
    if (auth === 'setup' || auth === 'login' || (auth === 'ok' && down)) endBoot();
  }, [auth, down]);

  // Signed in or not (in the desktop app's window, signed in by the app itself: features/auth/state.ts).
  useEffect(() => {
    void loadAuth();
    return onUnauthorized(() => {
      live.stop();
      ownLive?.stop();
      signedOut();
    });
  }, []);

  useEffect(() => {
    if (auth !== 'ok') return;
    // The browser's time zone, so agents and schedules speak in local time.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // (Non-admin accounts are refused these routes and the machines', sign-ins' and the owner's other settings: they never ask.)
    const admin = isAdminNow();
    if (tz && admin) api('/api/me/timezone', { method: 'PUT', body: { tz } }).catch(() => {});
    // The language the pages are in, so agents reply in it.
    if (admin) api('/api/me/language', { method: 'PUT', body: { lang: currentLang() } }).catch(() => {});
    api<Bootstrap>('/api/bootstrap')
      .then((b) => {
        useApp.getState().set({ boot: b, indexing: b.indexing });
        if (!machineId) setCustomThemes(b.themes ?? []);
        if (!useUI.getState().explorerRoot) useUI.getState().set({ explorerRoot: b.defaultCwd });
      })
      .catch((e) => {
        if (!machineId) return;
        // Its socket would only keep failing too.
        live.stop();
        setDown((e as Error).message);
      });
    // The quick window needs only what the start page does: the programs, the agents, the folders.
    if (quick) return;
    useMachines
      .getState()
      .load()
      .catch(() => {})
      .finally(() => setOwnKnown(true));
    // On another machine's pages the themes are this server's, and so is the socket that brings every machine's notices.
    let offOwn = () => {};
    if (ownLive) {
      api<{ themes: AppTheme[] }>('/api/themes')
        .then((r) => setCustomThemes(r.themes))
        .catch(() => {});
      offOwn = ownLive.on((e) => {
        if (e.t === 'notify') handleNotify(e.n, true);
        // This page is this server's: an update of it is told here (that machine's socket names that machine's build).
        else if (e.t === 'hello' && e.build) newerBuild(e.build);
        else if (e.t === 'machines') useMachines.getState().load().catch(() => {});
        else if (e.t === 'themes') window.dispatchEvent(new CustomEvent('wa:themes', { detail: e.themes }));
      });
      ownLive.start();
    }
    useSessions.getState().load().catch(() => {});
    useUsage.getState().refresh().catch(() => {});
    if (admin) useSignIn.getState().load().catch(() => {});
    const off = live.onStatus((up) => {
      useApp.getState().set({ connected: up });
      if (up) {
        useSessions.getState().load().catch(() => {});
        if (admin) useSignIn.getState().load().catch(() => {});
      }
    });
    live.start();
    initNotifications();
    // Links from other apps, once Hydor is the default browser: new tabs of the Browser page (desktop app).
    listenForLinks();
    // The settings this browser keeps, for agents to read (lib/device.ts).
    startDeviceReports();
    // The desktop app's Quick ask shortcut, kept for this device (features/quick/bridge.ts).
    startQuickShortcut();
    // Your visits, for the start page's "While you were away".
    const offPresence = startPresence();
    const t = setInterval(() => useUsage.getState().refresh().catch(() => {}), 5 * 60_000);
    return () => {
      off();
      offOwn();
      offPresence();
      clearInterval(t);
    };
  }, [auth]);

  if (auth === 'unknown') {
    return (
      <div className="flex h-full items-center justify-center text-fg-3">
        <Throbber size={34} />
      </div>
    );
  }
  return (
    <>
      {auth === 'setup' ? (
        <Setup />
      ) : auth === 'login' ? (
        <Login />
      ) : down ? (
        <MachineDown error={down} />
      ) : holding ? null : older ? (
        <MachineOld version={boot!.version} own={self!.version} onOpen={() => setAnyway(true)} />
      ) : (
        <Router base={machineBase}>
          <CrashGuard>
            <Suspense fallback={null}>
              <Arrived>
                {quick ? <QuickPage /> : <Shell />}
              </Arrived>
            </Suspense>
          </CrashGuard>
        </Router>
      )}
      <Toasts shell={auth === 'ok' && !down && !holding && !older} />
      {auth === 'ok' && !quick && <UpdateScreen />}
    </>
  );
}
