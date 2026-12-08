// Mark up: what the layer needs of the page it lies over. A page is one of three kinds (one of your own tabs in the desktop app's
// Browser page, a web app's pane, a dev server's page in Preview), and each tells in its own way what is at a point of it and what it
// looks like; the layer, the marks, the notes and Send are the same for all of them.
import type { MarkPart, MarkSource } from '@shared/markup';

export interface MarkupSurface {
  /** The size of the page's window in the pixels the marks are in (the layer shows it at its own size). */
  size: { w: number; h: number };
  /** A picture of the page to show under the marks (a page that cannot show through the layer, one of your own tabs in the desktop app); else the page shows. */
  backdrop?: string;
  /** What is at a point (the page's pixels), `level` parts wider than the one under it: null where there is nothing to pick. */
  pick(x: number, y: number, level: number): Promise<MarkPart | null>;
  /** A picture of the page as it is, as a PNG data URL, without the marks (taken when Send is pressed). */
  picture(): Promise<string>;
  /** Where the page is and how far down it is scrolled. */
  page(): Promise<{ url: string; title: string; scrollY?: number }>;
  /** Where picked parts come from in the app's own files (a web app being built, a dev server); the list is as long as the one given. */
  sources?(parts: MarkPart[]): Promise<(MarkSource | null)[]>;
}

/** What goes to the agent. */
export interface MarkupSend {
  /** The message. */
  text: string;
  /** The picture with the marks drawn on it: a PNG, base64. */
  png: string;
  fileName: string;
}

/** A place Send can go: the button's words, and what it does. */
export interface MarkupTarget {
  id: string;
  label: string;
  send(m: MarkupSend): Promise<void>;
}

/** A PNG data URL's bytes in base64. */
export const base64Of = (dataUrl: string) => dataUrl.replace(/^data:[^,]*,/, '');

/** A data URL of a fetched picture. */
export async function dataUrlOf(r: Response): Promise<string> {
  const blob = await r.blob();
  return new Promise((resolve, reject) => {
    const f = new FileReader();
    f.onload = () => resolve(String(f.result));
    f.onerror = () => reject(f.error ?? new Error('The picture could not be read.'));
    f.readAsDataURL(blob);
  });
}
