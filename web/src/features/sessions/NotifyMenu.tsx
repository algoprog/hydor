// Notifications for a session or a project: All, Only when it needs me (approvals, questions, failures) and None, each
// for an hour, until tomorrow morning or until changed. The rows of a menu: the level first, then for how long.
import { useState } from 'react';
import { Bell, BellMinus, BellOff, Clock, Infinity as Forever, Sunrise } from 'lucide-react';
import type { SessionSummary } from '@shared/types';
import { notifyUntil, type NotifyFor, type NotifyLevel, type NotifySetting, type NotifyState } from '@shared/notify-level';
import type { SpaceView } from '@shared/spaces';
import { activeSetting } from '@shared/notify-level';
import { put, enc } from '../../lib/api';
import { whenLabel } from '../../lib/flags';
import { toast, toastError, useSessions } from '../../lib/store';
import { loadSpaces, useSpacesStore } from '../spaces/state';
import { tr } from '../../i18n/runtime';
import { MenuBack, MenuItem, MenuLabel } from '../../components/ui';

const LEVELS: { level: NotifyLevel; label: string; hint: string; icon: typeof Bell }[] = [
  { level: 'all', label: 'All', hint: 'Every notification', icon: Bell },
  { level: 'needs', label: 'Only when it needs me', hint: 'Approvals, questions, failures', icon: BellMinus },
  { level: 'none', label: 'None', hint: 'Still in the Inbox', icon: BellOff },
];

/** What a level is called, in a sentence. */
export const levelName = (level: NotifyLevel) => (level === 'needs' ? tr('Only when it needs me') : level === 'none' ? tr('None') : tr('All'));

/** "until 9:00 AM" / "until changed", for a state or a setting of a muted level. */
export function untilText(until: number | undefined): string {
  return until ? tr(`until ${whenLabel(until)}`) : tr('until changed');
}

/** The rows: pick a level (All at once; the others ask for how long next). `now`: what it is on now, for the tick. */
export function NotifyItems({ now, onPick, heading = true, onBack }: { now: NotifyState | NotifySetting | undefined; onPick: (c: NotifySetting) => void; heading?: boolean; onBack?: () => void }) {
  const [level, setLevel] = useState<'needs' | 'none' | null>(null);
  const cur: NotifyLevel = now?.level ?? 'all';
  if (level) {
    const at = new Date();
    const ends: { how: NotifyFor; label: string; icon: typeof Clock; when?: number }[] = [
      { how: 'hour', label: 'For an hour', icon: Clock, when: notifyUntil('hour', at) },
      { how: 'tomorrow', label: 'Until tomorrow', icon: Sunrise, when: notifyUntil('tomorrow', at) },
      { how: 'changed', label: 'Until I change it', icon: Forever },
    ];
    return (
      <>
        <MenuBack onClick={() => setLevel(null)}>{levelName(level)}</MenuBack>
        {ends.map((e) => (
          <MenuItem key={e.how} icon={<e.icon size={15} />} hint={e.when ? whenLabel(e.when) : undefined} onClick={() => onPick({ level, ...(e.when ? { until: e.when } : {}) })}>
            {e.label}
          </MenuItem>
        ))}
      </>
    );
  }
  return (
    <>
      {onBack ? <MenuBack onClick={onBack}>Notifications</MenuBack> : heading && <MenuLabel>Notifications</MenuLabel>}
      {LEVELS.map((l) => (
        <MenuItem key={l.level} icon={<l.icon size={15} />} checked={cur === l.level} wrap hint={cur === l.level && now && cur !== 'all' ? untilText(now.until) : undefined} onClick={() => (l.level === 'all' ? onPick({ level: 'all' }) : setLevel(l.level))}>
          <span className="block">{l.label}</span>
          <span className="block text-[11.5px] text-fg-3">{l.hint}</span>
        </MenuItem>
      ))}
    </>
  );
}

/** What a toast says after a change. */
function said(c: NotifySetting, name: string): string {
  if (c.level === 'all') return tr(`Notifications are back on · ${name}`);
  return tr(`Notifications: ${levelName(c.level)} ${untilText(c.until)} · ${name}`);
}

/** Sets a session's notifications (the server keeps it and sends the session again). */
export async function setSessionNotify(s: SessionSummary, c: NotifySetting) {
  try {
    const r = await put<{ notify: NotifyState | null }>(`/api/sessions/${enc(s.key)}/notify`, c);
    const cur = useSessions.getState().byKey[s.key];
    if (cur) useSessions.getState().upsert([{ ...cur, notify: r.notify ?? undefined }]);
    toast(said(c, s.title), 'info');
  } catch (e) {
    toastError(e);
  }
}

/** Sets a project's notifications (every session in it follows, unless it has its own). */
export async function setProjectNotify(space: Pick<SpaceView, 'id' | 'name'>, c: NotifySetting): Promise<boolean> {
  try {
    await put(`/api/projects/${enc(space.id)}/notify`, c);
    useSpacesStore.setState((st) => ({ list: st.list?.map((x) => (x.id === space.id ? { ...x, notify: c.level === 'all' ? undefined : c } : x)) ?? st.list }));
    loadSpaces();
    toast(said(c, space.name), 'info');
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** A project's notifications as they stand now (an ended choice counts as none). */
export const projectNotify = (space: Pick<SpaceView, 'notify'> | undefined): NotifySetting | undefined => {
  const a = activeSetting(space?.notify, Date.now());
  return a && a.level !== 'all' ? a : undefined;
};
