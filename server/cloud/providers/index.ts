// The providers a person can start a cloud box with, and what the keys card asks for each. With HYDOR_CLOUD_FAKE set (the
// screenshots' demo, never the live app) a stand-in provider comes first, whose boxes are real Hydor servers from this
// checkout's build on this computer.
import type { CardItem } from '../../../shared/keys.ts';
import type { CloudProviderId } from '../../../shared/cloud.ts';
import type { CloudProvider } from '../types.ts';
import { E2B_KEY, E2BProvider } from './e2b.ts';
import { FAKE_KEY, FakeProvider } from './fake.ts';
import { HETZNER_KEY, HetznerProvider } from './hetzner.ts';
import { MODAL_ID, MODAL_SECRET, ModalProvider } from './modal.ts';

export function realProviders(): CloudProvider[] {
  const list: CloudProvider[] = [new HetznerProvider(), new ModalProvider(), new E2BProvider()];
  const fake = process.env.HYDOR_CLOUD_FAKE;
  if (fake) list.unshift(new FakeProvider({ local: fake === 'local', keyless: true, createMs: 1500, readyMs: 2500 }));
  return list;
}

const secret = (key: string, label: string) => ({ key, label, secret: true, type: 'password' as const });

/** What the keys card asks for a provider: saved in the vault for Hydor's server alone (no sites, no commands), so no agent can use it. */
export function keyItems(id: CloudProviderId): CardItem[] {
  switch (id) {
    case 'hetzner':
      return [
        {
          id: HETZNER_KEY,
          title: 'Hetzner Cloud API token',
          from: 'Hetzner',
          why: 'Hydor makes a server in your Hetzner Cloud project for each session you start there, and removes it when the session is done.',
          how: ['Open the Hetzner Cloud Console and pick (or make) a project.', 'Go to Security → API tokens → Generate API token.', 'Give it Read & Write permission, then copy the token.'],
          url: 'https://console.hetzner.cloud/',
          hint: 'A string of 64 letters and digits.',
          fields: [secret(HETZNER_KEY, 'API token')],
          domains: [],
        },
      ];
    case 'modal':
      return [
        {
          id: 'MODAL_TOKEN',
          title: 'Modal token',
          from: 'Modal',
          why: 'Hydor starts a Modal sandbox for each session you start there, and stops it when the session is done.',
          how: ['Open Modal’s settings, then API Tokens.', 'Press New Token and copy its id (ak-…) and its secret (as-…).'],
          url: 'https://modal.com/settings/tokens',
          hint: 'The id starts with ak- and the secret with as-.',
          fields: [secret(MODAL_ID, 'Token id'), secret(MODAL_SECRET, 'Token secret')],
          domains: [],
        },
      ];
    case 'e2b':
      return [
        {
          id: E2B_KEY,
          title: 'E2B API key',
          from: 'E2B',
          why: 'Hydor starts an E2B sandbox for each session you start there, and stops it when the session is done.',
          how: ['Open the E2B dashboard, then Keys.', 'Make a key and copy it.'],
          url: 'https://e2b.dev/dashboard?tab=keys',
          hint: 'It starts with e2b_.',
          fields: [secret(E2B_KEY, 'API key')],
          domains: [],
        },
      ];
    default:
      return [{ id: FAKE_KEY, title: 'Test cloud key', why: 'The stand-in provider of the tests.', fields: [secret(FAKE_KEY, 'Key')], domains: [] }];
  }
}
