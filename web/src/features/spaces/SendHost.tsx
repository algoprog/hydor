// Send to another machine, opened from anywhere in the app (a project's menu, its page). One dialog for the whole app
// (the shell holds it), loaded the first time it opens; it stays open as long as the person leaves it.
import { lazy, Suspense } from 'react';
import { create } from 'zustand';
import type { Space } from '@shared/spaces';
import type { SendHow } from '@shared/transfer';

const SendDialog = lazy(() => import('./SendDialog').then((m) => ({ default: m.SendDialog })));

type Source = Pick<Space, 'id' | 'name' | 'sync' | 'syncPeers'>;
const useOpen = create<{ space: Source | null; how: SendHow }>(() => ({ space: null, how: 'copy' }));

/** Opens Send to another machine for a project. */
export const openSendDialog = (s: Source, how: SendHow = 'copy') => useOpen.setState({ space: s, how });

/** The dialog, wherever it was opened from. */
export function SendDialogHost() {
  const s = useOpen((x) => x.space);
  const how = useOpen((x) => x.how);
  if (!s) return null;
  return (
    <Suspense fallback={null}>
      <SendDialog key={`${s.id}:${how}`} space={s} initialHow={how} onClose={() => useOpen.setState({ space: null })} />
    </Suspense>
  );
}
