// What each machine does for another about the skills, plugins and connections it keeps in step (shared/machine-items.ts): lists
// its own, gives one, takes one. Only machines ask for these (the access token of Settings → Machines); the person's own pages
// do not. Everything that comes in is checked as coming from outside (kinds' own takes, items/*.ts).
import { ITEM_KINDS, type ItemKind, type MachineItem } from '../../shared/machine-items.ts';
import { HttpError } from '../auth.ts';
import type { Feature } from '../features/types.ts';
import { oneAtATime, type ItemKindImpl, type ItemsCtx } from './common.ts';
import { connectionItems } from './connections.ts';
import { mcpItems } from './mcp.ts';
import { plugins } from './plugins.ts';
import { skills } from './skills.ts';

export const KINDS: Record<ItemKind, ItemKindImpl> = { skill: skills, plugin: plugins, connection: connectionItems, mcp: mcpItems };

/** The most a plugin travels as is a .zip of 40 MB, as base64, with a little around it. */
const BODY = 60 << 20;

const kindOf = (v: string): ItemKind => {
  if (!(ITEM_KINDS as string[]).includes(v)) throw new HttpError(404, `There is no kind of item named ${v.slice(0, 40)}`);
  return v as ItemKind;
};
const idOf = (v: string): string => {
  if (!v || v.length > 200 || v.includes('\0')) throw new HttpError(400, 'That is not the name of an item');
  return v;
};

/** Everything this machine has, and the kinds it could not read just now (so the other side does not take them for gone). */
export async function listItems(c: ItemsCtx): Promise<{ items: MachineItem[]; unread: ItemKind[] }> {
  const items: MachineItem[] = [];
  const unread: ItemKind[] = [];
  for (const k of ITEM_KINDS) {
    try {
      items.push(...(await KINDS[k].list(c)));
    } catch (e) {
      console.warn(`[items] could not list ${k}: ${(e as Error).message}`);
      unread.push(k);
    }
  }
  return { items, unread };
}

export const giveItem = (c: ItemsCtx, kind: ItemKind, id: string) => oneAtATime(`${kind}:${id}`, async () => ({ item: await KINDS[kind].give(c, id) }));

/** Takes an item, and says what it is now (its sig). */
export function takeItem(c: ItemsCtx, kind: ItemKind, id: string, item: unknown): Promise<{ ok: true; sig: string }> {
  return oneAtATime(`${kind}:${id}`, async () => {
    await KINDS[kind].take(c, id, item);
    const now = (await KINDS[kind].list(c)).find((x) => x.id === id);
    return { ok: true as const, sig: now?.sig ?? '' };
  });
}

export const itemsEndpoint: Feature = {
  id: 'items-endpoint',
  routes(d) {
    const c: ItemsCtx = { db: d.db, broadcast: (e) => d.broadcast(e) };
    const p = (req: { params: unknown }) => req.params as { kind: string; id: string };
    d.app.get('/api/items', async () => listItems(c));
    d.app.get('/api/items/:kind/:id', async (req) => (await giveItem(c, kindOf(p(req).kind), idOf(p(req).id))));
    d.app.put('/api/items/:kind/:id', { bodyLimit: BODY }, async (req) => {
      const b = req.body as { item?: unknown } | null;
      if (!b || typeof b !== 'object' || b.item === undefined) throw new HttpError(400, 'Send the item as { item }');
      return takeItem(c, kindOf(p(req).kind), idOf(p(req).id), b.item);
    });
  },
};
