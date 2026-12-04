// What a watch reads on a loaded page: the part its locator remembers, found again.
import type { WatchLocator } from '../../../shared/watch.ts';
import { elText, locate, readDoc } from './dom.ts';
import type { Reading } from './judge.ts';

/** The reading of a locator on a page's HTML; null when the part cannot be found. */
export function readWatched(html: string, locator: WatchLocator): Reading | null {
  const doc = readDoc(html);
  const found = locate(doc, locator);
  if (!found || !found.value.trim()) return null;
  const el = locator.kind === 'page' ? doc.root : found.el;
  const unstruck = el ? elText(el, true) : undefined;
  return { value: found.value, ...(unstruck && unstruck !== found.value ? { unstruck } : {}) };
}
