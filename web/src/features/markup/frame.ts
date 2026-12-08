// Mark up, on a page that is in a frame (a web app's pane, a dev server in Preview): the page's helper answers what is at a point and how big
// the page is, by postMessage. A reply counts only when it comes from the frame's own window with the origin of the frame's address (the
// caller checks the window), and what it says is cleaned before it is used.
import { cleanPart, type MarkPart } from '@shared/markup';

export interface FrameView {
  w: number;
  h: number;
  scrollY: number;
  url: string;
  title: string;
}

export interface FrameReply {
  id: string;
  part: MarkPart | null;
  view: FrameView | null;
  error?: string;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Whether a message's origin is the frame's: its address's, or none ("null") for a frame on the path way, sandboxed with an origin of no one. */
export function fromFrameOrigin(origin: string, frameUrl: string, sandboxed = false): boolean {
  if (!frameUrl) return false;
  if (sandboxed) return origin === 'null';
  try {
    const own = new URL(frameUrl).origin;
    return own !== 'null' && origin === own;
  } catch {
    return false;
  }
}

/** What the helper's reply says, cleaned; null when the message is not a reply of the kind asked (`hydor` names the web apps' helper's, `type` Preview's). */
export function readFrameReply(data: unknown, kind: { hydor?: string; type?: string }): FrameReply | null {
  const m = data as Record<string, unknown> | null;
  if (!m || typeof m !== 'object') return null;
  if (kind.hydor ? m.hydor !== kind.hydor : m.type !== kind.type) return null;
  const id = typeof m.id === 'string' ? m.id.slice(0, 40) : '';
  if (!id) return null;
  const v = m.view as Record<string, unknown> | undefined;
  const view: FrameView | null = v && typeof v === 'object' ? { w: Math.round(num(v.w)), h: Math.round(num(v.h)), scrollY: Math.max(0, Math.round(num(v.scrollY))), url: typeof v.url === 'string' ? v.url.slice(0, 2000) : '', title: typeof v.title === 'string' ? v.title.slice(0, 160) : '' } : null;
  return { id, part: m.part ? cleanPart(m.part) : null, view: view && view.w > 0 && view.h > 0 ? view : null, ...(typeof m.error === 'string' ? { error: m.error.slice(0, 200) } : {}) };
}

let n = 0;
/**
 * Asks the frame's helper something and waits for its reply (`ms`), listening on this window for a message that `accept` takes
 * (from the frame's window and origin) and that answers this ask. `send` posts the request, given its id.
 */
export function askFrame(send: (id: string) => void, accept: (e: MessageEvent) => FrameReply | null, ms = 3000): Promise<FrameReply> {
  const id = 'mk' + Date.now().toString(36) + (n++).toString(36);
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => {
      clearTimeout(timer);
      window.removeEventListener('message', on);
      fn();
    };
    const on = (e: MessageEvent) => {
      const r = accept(e);
      if (r && r.id === id) done(() => resolve(r));
    };
    const timer = setTimeout(() => done(() => reject(new Error('The page did not answer.'))), ms);
    window.addEventListener('message', on);
    try {
      send(id);
    } catch (e) {
      done(() => reject(e));
    }
  });
}
