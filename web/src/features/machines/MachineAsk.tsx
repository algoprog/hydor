// A machine this one reaches asks to open this one (its **Ask to open it**): the person answers here, in a prompt
// anywhere in the app, or later in Settings → Machines. The answers are the same in both places.
import { useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import type { MachineView } from '@shared/types';
import { del, put } from '../../lib/api';
import { tr } from '../../i18n/runtime';
import { ago } from '../../lib/format';
import { useMachines } from '../../lib/machines';
import { toastError } from '../../lib/store';
import { Button, Dialog } from '../../components/ui';

/** The machines waiting for an answer, newest ask first. */
export const asking = (list: MachineView[]) => list.filter((m) => m.via !== 'back' && m.asks).sort((a, b) => b.asks! - a.asks!);

/** What it means to say yes: the same words as the switch's own confirm in Settings → Machines. */
export const askConsent = (name: string) => tr(`Anyone signed in to ${name} can then use this machine as you can here: its sessions, files, terminals and projects. You can turn this off at any time.`);

/** Says yes (lets it open this machine) or Not now; the list is read again either way. Whether it went through. */
export async function answerAsk(m: MachineView, yes: boolean): Promise<boolean> {
  let ok = false;
  try {
    const r = yes ? await put<{ error?: string }>(`/api/machines/${m.id}/lend`, { on: true }) : await del<{ error?: string }>(`/api/machines/${m.id}/ask`);
    if (r?.error) toastError(new Error(r.error));
    else ok = true;
  } catch (e) {
    toastError(e);
  }
  await useMachines.getState().load().catch(() => {});
  return ok;
}

/** The two buttons of an ask. */
export function AskButtons({ busy, onAnswer }: { busy: boolean; onAnswer: (yes: boolean) => void }) {
  return (
    <>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAnswer(false)}>
        Not now
      </Button>
      <Button size="sm" variant="primary" disabled={busy} onClick={() => onAnswer(true)}>
        Let it open this machine
      </Button>
    </>
  );
}

const key = (m: MachineView) => `wa.ask-closed.${m.id}:${m.asks}`;

/** The prompt: the newest ask, unless this tab closed it. Closing only hides it here: the ask stays, and Settings shows it. */
export function MachineAsk() {
  const list = useMachines((s) => s.list);
  const [, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loc] = useLocation();
  const search = useSearch();
  // Settings → Machines shows the ask under its machine's row, with the same buttons: no prompt over it there.
  const onMachines = /(^|\/)settings$/.test(loc) && new URLSearchParams(search).get('s') === 'machines';
  const m = asking(list).find((x) => !sessionStorage.getItem(key(x)));
  if (!m || onMachines) return null;
  const hide = () => {
    sessionStorage.setItem(key(m), '1');
    bump((n) => n + 1);
  };
  const answer = async (yes: boolean) => {
    setBusy(true);
    await answerAsk(m, yes);
    setBusy(false);
  };
  return (
    <Dialog
      open
      onClose={hide}
      title={tr(`${m.name} asks to open this machine`)}
      width={460}
      footer={<AskButtons busy={busy} onAnswer={answer} />}
    >
      <div className="space-y-2.5 text-[13px] leading-relaxed text-fg-2">
        <p className="text-fg-3">{tr(`Asked ${ago(m.asks)}`)}</p>
        <p>{askConsent(m.name)}</p>
        <p className="text-fg-3">You can also answer later in Settings → Machines.</p>
      </div>
    </Dialog>
  );
}
