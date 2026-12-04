// Settings → Password: changing the app’s password, and signing out of this browser.
import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { post } from '../../lib/api';
import { toast, toastError, useApp } from '../../lib/store';
import { Button, Dialog, inputCls } from '../../components/ui';
import { Group, Row, Stack } from './kit';

/**
 * The password fields, in a dialog: the current one only when it is needed (in a browser), then the new one twice.
 * `first` is choosing a password where there is none yet. Closing it forgets what was typed.
 */
export function PasswordDialog({ open, onClose, first, needCurrent }: { open: boolean; onClose: () => void; first: boolean; needCurrent: boolean }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => {
    setCur('');
    setNext('');
    setAgain('');
    onClose();
  };
  const submit = async () => {
    if (next !== again) return toast('The new passwords differ', 'error');
    setBusy(true);
    try {
      await post('/api/auth/password', needCurrent ? { current: cur, next } : { next });
      const { authInfo, set } = useApp.getState();
      if (!needCurrent) set({ authInfo: { ...authInfo, password: true } });
      toast(first ? 'Password saved. Sign in with it in a browser or on your phone.' : needCurrent ? 'Password changed. Other browsers were signed out.' : 'Password changed. Every browser was signed out.', 'ok');
      close();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };
  const ready = !busy && (!needCurrent || !!cur) && next.length >= 10;
  return (
    <Dialog
      open={open}
      onClose={close}
      title={first ? 'Choose a password' : 'Change password'}
      width={420}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} onClick={submit}>
            {first ? 'Save password' : 'Change password'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void submit();
        }}
      >
        {needCurrent && (
          <input className={inputCls} type="password" placeholder="Current password" aria-label="Current password" autoComplete="current-password" autoFocus value={cur} onChange={(e) => setCur(e.target.value)} />
        )}
        <input className={inputCls} type="password" placeholder="New password" aria-label="New password" autoComplete="new-password" autoFocus={!needCurrent} value={next} onChange={(e) => setNext(e.target.value)} />
        <input className={inputCls} type="password" placeholder="Repeat new password" aria-label="Repeat new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        <p className="text-[12.5px] text-fg-3">At least 10 characters.</p>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

export function SecuritySettings() {
  const [changing, setChanging] = useState(false);
  const { password, desktop } = useApp((s) => s.authInfo);
  // In the desktop window there is no password to type: the app signs itself in, and the password is only for browsers.
  const first = desktop && !password;
  return (
    <Stack>
      <Group title="Password" hint={desktop ? 'Only for opening Hydor in a browser or on another device, such as your phone. This app never asks for it.' : undefined}>
        {first ? (
          <Row
            icon={<KeyRound size={16} />}
            label="Choose a password"
            hint="None yet, so Hydor opens only in this app"
            control={
              <Button size="sm" variant="secondary" onClick={() => setChanging(true)}>
                Choose…
              </Button>
            }
          />
        ) : (
          <Row
            icon={<KeyRound size={16} />}
            label="Change password"
            hint={desktop ? 'This app doesn’t need the current one. Changing it signs out every browser' : 'Changing it signs out every other browser'}
            control={
              <Button size="sm" variant="secondary" onClick={() => setChanging(true)}>
                Change…
              </Button>
            }
          />
        )}
      </Group>
      {!desktop && (
        <Group title="This browser">
          <Row
            icon={<LogOut size={16} />}
            label="Sign out of this browser"
            hint="You will need the password to come back"
            control={
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await post('/api/auth/logout').catch(() => {});
                  location.reload();
                }}
              >
                Sign out
              </Button>
            }
          />
        </Group>
      )}
      <PasswordDialog open={changing} onClose={() => setChanging(false)} first={first} needCurrent={!desktop} />
    </Stack>
  );
}
