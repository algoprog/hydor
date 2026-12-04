// The one index of what runs inside your tabs' pages: site tweaks (from whatever makes them) and the search engines' layouts with your two
// lists. The desktop app answers its frames from it (desktop/tweaks.cjs); this builds it and tells the app when it changed.
//
// Anything that makes tweaks plugs in here with `registerTweakSource`: it returns the tweaks that are on, each already compiled and checked
// (shared/tweaks.ts says what a rule can be). Change this site… (sources 'words' and 'picker') does it with its table; clean search results
// does not need to: its layouts and lists are the index's `serp` part. Nothing here reads a page or calls a model.
import type { BrowsingPrefs } from '../../shared/browser.ts';
import type { SerpLayout, SerpMode } from '../../shared/serp.ts';
import { normalizeSite } from '../../shared/serp.ts';
import type { CompiledTweak } from '../../shared/tweaks.ts';
import type { ToDesktop } from '../desktop.ts';

/** What makes tweaks: returns the ones that are on. */
export type TweakSource = () => CompiledTweak[];

const sources = new Map<string, TweakSource>();

/** Adds (or replaces) what makes tweaks, under a name; the index asks it each time it is built. Returns a function that takes it away. */
export function registerTweakSource(name: string, source: TweakSource): () => void {
  sources.set(name, source);
  return () => void sources.delete(name);
}

/** The tweaks that are on, from every source. A source that throws is left out (the others still run). */
export function activeTweaks(): CompiledTweak[] {
  const out: CompiledTweak[] = [];
  const seen = new Set<string>();
  for (const [name, source] of sources) {
    try {
      for (const t of source()) {
        if (!t || typeof t.id !== 'string' || seen.has(t.id)) continue;
        seen.add(t.id);
        out.push(t);
      }
    } catch (e) {
      console.error(`[tweaks] ${name}:`, (e as Error).message);
    }
  }
  return out;
}

export type TweaksMessage = Extract<ToDesktop, { type: 'browser-tweaks' }>;

/** The index as the app takes it. */
export function buildIndex(o: { prefs: Pick<BrowsingPrefs, 'siteTweaks' | 'tweaksOffSites' | 'serp'>; layouts: SerpLayout[]; sites: Map<string, SerpMode>; tweaks?: CompiledTweak[] }): TweaksMessage {
  const never: string[] = [];
  const first: string[] = [];
  for (const [site, mode] of o.sites) (mode === 'never' ? never : first).push(site);
  return {
    type: 'browser-tweaks',
    on: o.prefs.siteTweaks,
    offSites: o.prefs.tweaksOffSites.map(normalizeSite).filter(Boolean),
    tweaks: o.tweaks ?? activeTweaks(),
    // Without a layout (none shipped, none fetched) there is nothing for a results page to be matched against.
    serp: o.layouts.length ? { layouts: o.layouts, never, first, hideAi: o.prefs.serp.hideAi, hideSponsored: o.prefs.serp.hideSponsored } : null,
  };
}
