// Accounts that are signed out when the app needs them (Claude Code, Codex, Grok Build or Antigravity CLI, with nothing else able to do the
// work), and Claude sign-ins that end soon or have ended, needed or not. The server keeps the list (/api/accounts/sign-in) and tells every
// change on the event socket ({ t: 'signin' }).
import { create } from 'zustand';
import type { SignInNeed } from '@shared/types';
import { api } from '../../lib/api';
import { isAdminNow } from '../../lib/store';

export const useSignIn = create<{
  needs: SignInNeed[];
  load: () => Promise<void>;
  set: (needs: SignInNeed[]) => void;
  /** The needs a message box on screen is asking about (by needId, how many boxes): their cards stay away meanwhile. */
  asking: Record<string, number>;
  /** A message box starts asking about a need; the function it returns ends that. */
  ask: (id: string) => () => void;
}>((set) => ({
  needs: [],
  asking: {},
  ask: (id) => {
    const add = (by: number) => set((s) => ({ asking: { ...s.asking, [id]: Math.max(0, (s.asking[id] ?? 0) + by) } }));
    add(1);
    return () => add(-1);
  },
  load: async () => {
    if (!isAdminNow()) return;
    const r = await api<{ needs: SignInNeed[] }>('/api/accounts/sign-in');
    set({ needs: r.needs ?? [] });
  },
  set: (needs) => set({ needs: needs ?? [] }),
}));

/** The need's account in the server's routes: `?account=<id>`, none for the program's own sign-in. */
export const needQuery = (n: Pick<SignInNeed, 'account'>) => (n.account ? `?account=${encodeURIComponent(n.account)}` : '');

/** The same account, as the lists and routes tell it apart. */
export const needId = (n: Pick<SignInNeed, 'agent' | 'account'>) => `${n.agent}:${n.account ?? ''}`;

/** Why Claude signs people out, said wherever a sign-in ends or has ended. */
export const CLAUDE_ENDS = 'Claude ends each sign-in about four weeks after it was made, even one in daily use.';

/** A Claude sign-in that ends soon or has ended, with nothing waiting for it: a reminder (server/signin-ends.ts). */
export const isReminder = (n: SignInNeed): boolean => (!!n.endsAt || !!n.ended) && !n.background && !n.sessions.length;
