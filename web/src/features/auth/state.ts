// Where this page stands with the app's password (GET /api/auth/state). The desktop app's own window never shows a
// sign-in: the app signs it in itself (desktop/main.cjs signIn) before it loads, and again here whenever the page finds
// itself signed out. The password is only for browsers: another computer, a phone.
import { api } from '../../lib/api';
import { machineId } from '../../lib/machine';
import { useApp } from '../../lib/store';

type State = { setup: boolean; authenticated: boolean; desktop?: boolean; app?: boolean };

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
    useApp.getState().set({ auth: s.authenticated ? 'ok' : !s.setup ? 'setup' : 'login', authInfo: { password: s.setup, desktop: !!s.desktop, app: !!s.app } });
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
  if (!signIn) return void useApp.getState().set({ auth: 'login' });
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
