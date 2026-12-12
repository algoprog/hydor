// Which period the numbers of "How it's helping" are of (Today, 7 days, 30 days, 12 months, all time): this browser's own
// choice, kept in its storage so it is there the next time; no storage, and it lasts until the page closes.
import { useSyncExternalStore } from 'react';
import { isUsagePeriod, type UsagePeriod } from '@shared/suggest';

const KEY = 'wa.suggest.period';

function saved(): UsagePeriod {
  try {
    const v = localStorage.getItem(KEY);
    if (isUsagePeriod(v)) return v;
  } catch {
    /* no storage */
  }
  return 'today';
}

let current = saved();
const listeners = new Set<() => void>();

export function chooseUsagePeriod(p: UsagePeriod) {
  current = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* as above */
  }
  listeners.forEach((l) => l());
}

export const useUsagePeriod = (): UsagePeriod =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => current,
  );
