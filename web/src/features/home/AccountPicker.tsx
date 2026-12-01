// Which account a session runs as, when its program has more than one (Settings → Accounts): all of them equal. On the
// start page there is also Automatic (`automatic`): whichever has the most usage left. In a session the account is moved.
import { useRef, useState } from 'react';
import { Settings2, UserRound } from 'lucide-react';
import { go } from '../../lib/nav';
import { MenuItem, MenuSep, OptionRow, Popover, SettingChip } from '../../components/ui';
import { accountHint, type Account } from '../accounts/accounts';

/** `value` is the account's id, or '' for Automatic (only with `automatic`). */
export function AccountPicker({ accounts, value, automatic, onChange }: { accounts: Account[]; value: string; automatic?: boolean; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const current = accounts.find((a) => a.id === value);
  const shown = current?.name ?? (automatic ? 'Automatic' : accounts[0]?.name);
  const pick = (id: string) => (onChange(id), setOpen(false));
  return (
    <>
      <SettingChip ref={ref} label="Account" icon={<UserRound size={14} />} value={shown} translate={current || !automatic ? 'no' : undefined} title="The account this session runs as" open={open} onClick={() => setOpen((o) => !o)} />
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={260} title="Account">
        {automatic && (
          <>
            <OptionRow label="Automatic" hint="Whichever has the most usage left" selected={!current} onClick={() => pick('')} />
            <MenuSep />
          </>
        )}
        {accounts.map((a) => (
          <OptionRow key={a.id} label={<span translate="no">{a.name}</span>} hint={accountHint(a)} selected={a.id === value} disabled={!!a.u?.signedOut} onClick={() => pick(a.id)} />
        ))}
        <MenuSep />
        <MenuItem icon={<Settings2 size={14} />} onClick={() => (setOpen(false), go('/settings?s=accounts'))}>Manage accounts</MenuItem>
      </Popover>
    </>
  );
}
