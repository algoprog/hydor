// Where this page stands with the app's password (GET /api/auth/state). The desktop app's own window never shows a
// sign-in: the app signs it in itself (desktop/main.cjs signIn) before it loads, and again here whenever the page finds
// itself signed out. The password is only for browsers: another computer, a phone.
import { api } from '../../lib/api';
import { machineId } from '../../lib/machine';
import { useApp } from '../../lib/store';
import type { AuthStateUser } from '@shared/users';

type State = { setup: boolean; authenticated: boolean; desktop?: boolean; app?: boolean; multiUser?: boolean; user?: AuthStateUser | null };

/** The desktop app's way to sign its window in again: on this computer's own pages (another machine's pages have none). */
function bridge(): (() => Promise<boolean>) | undefined {
  if (machineId) return undefined;
  return (window as unknown as { hydorDesktop?: { signIn?: () => Promise<boolean> } }).hydorDesktop?.signIn;
}

/** Asks the server; a desktop window it finds signed out has the app sign it in (once) before the page decides what to show. */
export async function loadAuth(): Promise<void> {
  try {
    let s = await api<State>('/api/auth/state');
    const signIn = bridge();
    if (!s.authenticated && signIn && (await signIn().catch(() => false))) s = await api<State>('/api/auth/state');
    useApp.getState().set({ auth: s.authenticated ? 'ok' : !s.setup ? 'setup' : 'login', authInfo: { password: s.setup, desktop: !!s.desktop, app: !!s.app, multiUser: !!s.multiUser, user: s.user ?? null } });
  } catch {
    useApp.getState().set({ auth: 'login' });
  }
}

/** When the page last started afresh after the app signed it in again (at most every half minute, so it never loops). */
const RELOADED = 'wa.signin.reloaded';
let recovering = false;

/** A call came back "Sign in required": the desktop app signs its window in again and the page starts afresh; elsewhere the sign-in shows. */
export function signedOut() {
  const signIn = bridge();
  if (!signIn) {
    const { authInfo, set } = useApp.getState();
    return void set({ auth: 'login', authInfo: { ...authInfo, user: null } });
  }
  if (recovering) return;
  recovering = true;
  void signIn()
    .catch(() => false)
    .then((ok) => {
      if (ok && Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) > 30_000) {
        sessionStorage.setItem(RELOADED, String(Date.now()));
        location.reload();
        return;
      }
      recovering = false;
      void loadAuth();
    });
}
