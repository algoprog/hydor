// The sites whose pages are never remembered: the list that ships with the app (catalog/never-remember.json: mail, banking,
// health, tax, other people's chat apps, password managers, account pages), the sites the person added in Browser settings,
// and by rule local and intranet addresses and the AI chat sites (those are kept apart, as AI chats). A site on the list is
// remembered only when the person turns its own switch on (site-memory.ts), which Browser settings shows.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { shippedAdapters } from '../ai-sites/adapters.ts';
import { APP_ROOT } from '../../config.ts';
import { privateIp } from '../../web/fetch.ts';

export const NEVER_FILE = path.join(APP_ROOT, 'catalog', 'never-remember.json');

export interface NeverGroup {
  id: string;
  name: string;
  hosts: string[];
  paths?: { host: string; path: string }[];
}
export interface NeverList {
  version: number;
  groups: NeverGroup[];
}

/** Why a page is never remembered: one of the list's groups, or by rule. */
export type NeverWhy = string;

let shipped: NeverList | undefined;
/** The list that ships with the app (read once). */
export function shippedNever(file = NEVER_FILE): NeverList {
  if (file !== NEVER_FILE) return load(file);
  return (shipped ??= load(file));
}

function load(file: string): NeverList {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8')) as NeverList;
    if (v && Array.isArray(v.groups)) return { version: Number(v.version) || 1, groups: v.groups.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.hosts)) };
  } catch (e) {
    console.error(`[reads] the never list could not be read: ${(e as Error).message}`);
  }
  return { version: 0, groups: [] };
}

let aiHosts: string[] | undefined;
const aiSiteHosts = () => (aiHosts ??= shippedAdapters().flatMap((a) => a.hosts));

/** The host of an address in lower case without www. (empty for an address that has none). */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '').replace(/^\[|\]$/g, '');
  } catch {
    return '';
  }
}

const under = (host: string, h: string) => host === h || host.endsWith(`.${h}`);

/** A host the machine or a network owns: localhost, a lone word, a private address, `.local`, `.internal`, `.lan`. */
export function localHost(host: string): boolean {
  if (!host) return true;
  if (net.isIP(host)) return privateIp(host);
  return host === 'localhost' || !host.includes('.') || /\.(localhost|local|internal|lan|home|corp|intranet|home\.arpa)$/.test(host);
}

/**
 * Whether the address is never remembered, and why: the group of the shipped list, `local`, `ai`, or `person` (a site they
 * added). Null when it is not on any list. `added` are the person's own sites (hosts).
 */
export function neverWhy(url: string, added: string[] = [], list: NeverList = shippedNever()): NeverWhy | null {
  const host = hostOf(url);
  if (!host || localHost(host)) return 'local';
  if (aiSiteHosts().some((h) => under(host, h))) return 'ai';
  if (added.some((h) => under(host, h.toLowerCase().replace(/^www\./, '')))) return 'person';
  let pathname: string | null = null;
  for (const g of list.groups) {
    if (g.hosts.some((h) => under(host, h))) return g.id;
    for (const p of g.paths ?? []) {
      if (!under(host, p.host)) continue;
      pathname ??= (() => {
        try {
          return new URL(url).pathname;
        } catch {
          return '';
        }
      })();
      try {
        if (new RegExp(p.path, 'i').test(pathname)) return g.id;
      } catch {}
    }
  }
  return null;
}
