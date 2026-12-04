// A watch fired: one note to the phone (Web Push, encrypted for the device: the push service cannot read it), one
// notification from the system in the desktop app, and the open pages told, so that the Inbox and the Watches list
// show it. It is not sent to the pages as a session's notice is: those also go on to connected chat apps, and what
// you watch is your browsing.
import { shortTitle } from '../../../shared/notice.ts';
import type { Watch } from '../../../shared/watch.ts';
import type { NotifyEvent, ServerEvent } from '../../../shared/types.ts';
import type { DB } from '../../db.ts';
import { tellDesktop } from '../../desktop.ts';
import { appWords } from '../../language/index.ts';
import type { Push } from '../../push.ts';
import { hostOfWatch } from './store.ts';

/** Where a watch's note opens: the list, with its row marked. */
export const watchPath = (id: string) => `/browser?panel=watches&watch=${encodeURIComponent(id)}`;

export const watchName = (w: Pick<Watch, 'title' | 'url'>) => shortTitle(w.title || hostOfWatch(w.url) || w.url);

export interface TellEnv {
  db: DB;
  push?: Pick<Push, 'send'>;
  desktop?: typeof tellDesktop;
  broadcast(e: ServerEvent): void;
}

export async function tellFired(env: TellEnv, w: Watch, sentence: string): Promise<void> {
  const title = watchName(w);
  // The app's own sentences come in your language; the page's words in them stay as they are.
  const body = appWords(env.db)(sentence);
  const url = watchPath(w.id);
  const key = `watch:${w.id}`;
  const n: NotifyEvent = { key, kind: 'waiting', title, body, agent: 'claude', at: Date.now(), url, watch: true };
  env.broadcast({ t: 'feature', id: 'watch', data: { fired: n } });
  (env.desktop ?? tellDesktop)({ type: 'notice', n, title, body, path: url });
  await env.push?.send({ key, kind: 'waiting', title, body, url, api: '' });
}
