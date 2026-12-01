// A program's accounts from the stores (accounts.ts has what they are and how each is told).
import { useMemo } from 'react';
import type { AccountAgent } from '@shared/types';
import { useApp, useUsage } from '../../lib/store';
import { accountsOf, type Account } from './accounts';

/** The same as accountsOf, from the stores: none for a program with no accounts (null). */
export function useAccounts(agent: AccountAgent | null, o: { keepOwn?: boolean } = {}): Account[] {
  const own = useUsage((s) => (agent ? s[agent] : null));
  const usage = useUsage((s) => s.accounts);
  const added = useApp((s) => s.boot?.accounts);
  const keepOwn = !!o.keepOwn;
  return useMemo(() => (agent ? accountsOf(agent, own, added ?? [], usage, { keepOwn }) : []), [agent, own, added, usage, keepOwn]);
}
