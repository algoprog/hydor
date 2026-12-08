// What Settings → Cloud and the start page show of cloud boxes: the providers (with their sizes and prices once a key is
// saved), the settings and the boxes, read again whenever the server says they changed.
import { useCallback, useEffect, useState } from 'react';
import type { BoxView, CloudProviderView, CloudSettings, CloudSize } from '@shared/cloud';
import { api } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';

export interface CloudView {
  settings: CloudSettings;
  providers: CloudProviderView[];
  boxes: BoxView[];
}

/** The provider and size picked under Runs on → In the cloud, with the price per hour it was shown at. */
export interface CloudPick {
  provider: CloudProviderView['id'];
  providerName: string;
  size: CloudSize;
}

export function useCloud(on = true): { v: CloudView | null; error: string; reload: () => void } {
  const [v, setV] = useState<CloudView | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    api<CloudView>('/api/cloud').then(
      (x) => (setV(x), setError('')),
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);
  useEffect(() => {
    if (on) reload();
  }, [on, reload]);
  useFeatureEvent('cloud', () => on && reload());
  return { v, error, reload };
}
