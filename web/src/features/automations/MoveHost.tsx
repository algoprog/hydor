// Move to another machine for a schedule, opened from anywhere in the app (a task's menu in Settings, the Schedules list's
// menu). One dialog for the whole app (the shell holds it), loaded the first time it opens.
import { lazy, Suspense } from 'react';
import { create } from 'zustand';

const MoveDialog = lazy(() => import('./MoveDialog').then((m) => ({ default: m.MoveDialog })));

const useOpen = create<{ task: { id: string; name: string } | null }>(() => ({ task: null }));

/** Opens Move to another machine for a scheduled task. */
export const openMoveDialog = (t: { id: string; name: string }) => useOpen.setState({ task: t });

/** The dialog, wherever it was opened from. */
export function MoveDialogHost() {
  const t = useOpen((x) => x.task);
  if (!t) return null;
  return (
    <Suspense fallback={null}>
      <MoveDialog key={t.id} task={t} onClose={() => useOpen.setState({ task: null })} />
    </Suspense>
  );
}
