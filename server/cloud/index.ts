// Cloud sandboxes (Runs on → In the cloud): the routes the start page and Settings → Cloud use, the watcher that removes
// idle boxes, the clean-up at the app's start, and the boxes' hours in the budgets. The work itself is in boxes.ts; each
// provider is an adapter in providers/.
import fs from 'node:fs';
import type { CloudProviderId, CloudStartBody } from '../../shared/cloud.ts';
import type { NotifyEvent } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { addSpendSource } from '../budget/period.ts';
import { standing } from '../budget/limits.ts';
import { config } from '../config.ts';
import { createCard } from '../connections/cards.ts';
import { deleteSecret, secretView } from '../connections/vault.ts';
import type { Deps, Feature } from '../features/types.ts';
import { machineId } from '../machines.ts';
import { CloudBoxes, type BoxMachines } from './boxes.ts';
import { keyItems, realProviders } from './providers/index.ts';
import type { CloudProvider } from './types.ts';

let machines: BoxMachines | null = null;
/** The machine link, set once the server has made it (server/index.ts). */
export function useCloudMachines(m: BoxMachines) {
  machines = m;
}

let boxes: CloudBoxes | null = null;
/** The boxes, once the feature has started (null before, and in a server without machines). */
export const cloudBoxes = () => boxes;

/** Made for a server: tests give their own providers and machines. */
export function makeBoxes(d: Pick<Deps, 'db' | 'broadcast' | 'sessions' | 'models'>, o: { machines: BoxMachines; providers?: CloudProvider[]; dataDir?: string; now?: () => number; budgetHeld?: () => string | null }): CloudBoxes {
  let emitting = false;
  return new CloudBoxes({
    db: d.db,
    machines: o.machines,
    providers: o.providers ?? realProviders(),
    owner: () => machineId(d.db),
    emit: () => {
      // Many changes at once reach the pages as one.
      if (emitting) return;
      emitting = true;
      setTimeout(() => {
        emitting = false;
        d.broadcast({ t: 'feature', id: 'cloud', data: { changed: true } });
      }, 150).unref?.();
    },
    budgetHeld: o.budgetHeld,
    openRouterKey: () => d.models.openRouterKey?.(),
    told: (v, words) =>
      d.sessions.emit('notify', { key: `cloud:${v.id}`, kind: v.end === 'failed' ? 'failed' : 'done', title: v.end === 'failed' ? 'A cloud box did not start' : 'Cloud box removed', body: words, agent: 'claude', at: Date.now(), url: '/settings?s=cloud', ownWords: true } satisfies NotifyEvent),
    dataDir: o.dataDir ?? config.dataDir,
    ...(o.now ? { now: o.now } : {}),
  });
}

/** A budget that stops or asks before more is spent, in words (none: spending may go on). */
function budgetHeld(d: Deps): string | null {
  for (const p of ['daily', 'monthly'] as const) {
    try {
      const s = standing(d, p);
      if (s.reached && (s.mode === 'stopped' || s.mode === 'asking')) return `The ${p === 'daily' ? 'daily' : 'monthly'} budget is used up: raise it (Settings → Budgets) before starting a box.`;
    } catch {}
  }
  return null;
}

const need = () => {
  if (!boxes) throw new HttpError(503, 'Cloud boxes are not ready yet');
  return boxes;
};
const providerOf = (id: unknown): CloudProviderId => {
  const b = need();
  if (!b.provider(id as CloudProviderId)) throw new HttpError(404, 'No such provider');
  return id as CloudProviderId;
};

export const cloud: Feature = {
  id: 'cloud',

  routes(d) {
    const { app } = d;
    // Everything Settings → Cloud and the start page show: the providers (with their sizes and prices once a key is there), the settings and the boxes.
    app.get('/api/cloud', async () => {
      const b = need();
      return { settings: b.settings(), providers: await b.providerViews(), boxes: b.views() };
    });
    app.put('/api/cloud/settings', async (req) => ({ settings: need().setSettings(req.body) }));
    // The keys card for a provider: saved in the vault for Hydor's server alone (no sites, no commands: no agent can use it).
    app.post('/api/cloud/providers/:id/keys', async (req) => {
      const id = providerOf((req.params as { id: string }).id);
      const p = need().provider(id)!;
      const replace = !!(req.body as { replace?: unknown } | null)?.replace;
      const items = keyItems(id).map((i) => (replace ? { ...i, replace: true } : i));
      const card = createCard(d.db, { key: `cloud:${id}`, name: `CLOUD_${id.toUpperCase()}`, title: `${p.name} key`, items, scope: { byName: true }, there: replace ? [] : items.map((i) => i.id) });
      return { card };
    });
    // Forgets a provider's key: refused while one of its boxes runs, since removing that box needs it.
    app.delete('/api/cloud/providers/:id/keys', async (req) => {
      const id = providerOf((req.params as { id: string }).id);
      const b = need();
      if (b.records().some((r) => r.provider === id && ['starting', 'ready', 'bringing', 'removing'].includes(r.state))) throw new HttpError(409, 'A box of this provider is still running: remove it first, so its key can remove it');
      for (const name of b.provider(id)!.keyNames) if (secretView(d.db, name)) deleteSecret(d.db, name);
      return { ok: true };
    });
    // Sizes and prices read again from the provider.
    app.get('/api/cloud/providers/:id/sizes', async (req) => {
      const b = need();
      const p = b.provider(providerOf((req.params as { id: string }).id))!;
      return b.sizesOf(p, true);
    });
    app.post('/api/cloud/quote', async (req) => ({ quote: await need().quote((req.body ?? {}) as Record<string, unknown>) }));
    app.get('/api/cloud/boxes', async () => ({ boxes: need().views() }));
    app.post('/api/cloud/boxes', async (req) => ({ box: await need().start(req.body as CloudStartBody) }));
    app.get('/api/cloud/boxes/:id', async (req) => {
      const r = need().get((req.params as { id: string }).id);
      if (!r) throw new HttpError(404, 'No such box');
      return { box: need().view(r) };
    });
    app.post('/api/cloud/boxes/:id/back', async (req) => ({ box: await need().bringBackNow((req.params as { id: string }).id) }));
    app.delete('/api/cloud/boxes/:id', async (req) => {
      const discard = ['1', 'true'].includes(String((req.query as { discard?: string } | undefined)?.discard ?? ''));
      return { box: await need().removeAsked((req.params as { id: string }).id, { discard }) };
    });
    // The patch a box's changes came back as (a folder that was not a git repository).
    app.get('/api/cloud/boxes/:id/patch', async (req, reply) => {
      const b = need();
      const id = (req.params as { id: string }).id;
      if (!b.get(id)) throw new HttpError(404, 'No such box');
      const f = b.patchFile(id);
      if (!fs.existsSync(f)) throw new HttpError(404, 'This box brought back no patch');
      reply.header('content-type', 'text/x-diff; charset=utf-8').header('content-disposition', `attachment; filename="hydor-cloud-${id}.patch"`);
      return fs.readFileSync(f, 'utf8');
    });
  },

  start(d) {
    if (!machines) return;
    boxes = makeBoxes(d, { machines, budgetHeld: () => budgetHeld(d) });
    const b = boxes;
    addSpendSource('cloud', (start) => b.spentSince(start));
    // Boxes left over from before (a restart while one was starting, one this Hydor no longer knows) go now.
    setTimeout(() => void b.reconcile().catch((e) => console.warn(`[cloud] ${(e as Error).message}`)), 5_000).unref();
    b.startWatching();
  },

  stop() {
    boxes?.stopWatching();
  },
};
