// Cloud sandboxes in the pages: Settings → Cloud (providers' keys, idle time, the boxes). The start page's Runs on →
// In the cloud is in CloudStart.tsx, which the start page uses directly.
import { Cloud } from 'lucide-react';
import type { WebFeature } from '../registry';
import { CloudSettingsBody } from './CloudSettings';

export const cloudFeature: WebFeature = {
  id: 'cloud',
  settings: [{ id: 'cloud', label: 'Cloud', icon: Cloud, sub: 'Sessions on cloud boxes at Hetzner Cloud, Modal or E2B: your keys, sizes and prices, and the boxes running', Body: CloudSettingsBody, part: 'cloud' }],
};
