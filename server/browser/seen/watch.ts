// You've seen this before, on a tab of your own browsing: a page that has stayed in front and loaded for ten seconds, and may be
// read (rememberable.ts: not a private tab, a site that is not switched off or never remembered, no password or card field in
// view), is looked at once: its title, description and the start of its article are made into one vector by the embedding
// model on this computer, and matched against your notes, documents, wiki and highlights (match.ts). If something stands out
// (decide.ts) the tab carries `seen`, and the address bar shows the chip. No model is called, no network is touched; a page is
// looked at once, and not while words are being typed in it. The model not at hand in time: no chip, and no second try for that page.
import type { SeenLevel, SeenMatch, SeenResult, TabSeen } from '../../../shared/seen.ts';
import type { DB } from '../../db.ts';
import { requestVector } from '../../memory/embed.ts';
import { rememberableSeen } from '../rememberable.ts';
import { hostOf } from '../reads/never.ts';
import { seenMatches, viewOf } from './match.ts';
import { isHomePage, isResultsPage, pageText, probeScript, type Probe, type SeenPageTab } from './page.ts';
import { record } from './store.ts';
import { seenPrefs } from './switch.ts';

export interface WatchTab extends SeenPageTab {
  targetId: string;
  url: string;
  title: string;
  closed?: boolean;
  navigating?: boolean;
  incognito: boolean;
  loadedAt: number;
  seen: TabSeen | undefined;
  owner: { changed(): void };
}

export interface WatchOptions {
  /** How long a page stays in front before it is looked at (10 s). */
  delayMs?: number;
  /** The least time between two lookups in any tab (5 s). */
  gapMs?: number;
  /** How long a page waits to be looked at again when words are being typed in it (3 s). */
  typingMs?: number;
  /** How long the model may take to give the page's vector (800 ms). */
  vectorMs?: number;
  /** The page's vector (the embedding model on this computer by default). */
  vector?: (db: DB, text: string, waitMs: number) => Promise<Float32Array | null>;
  now?: () => number;
}

interface TabState {
  page: string | null;
  loading: boolean;
  loadedAt?: number;
  active: boolean;
  timer?: ReturnType<typeof setTimeout>;
  /** The page was looked at (or was refused): not again. */
  done?: string;
  /** What the chip counted, for the column, and whether it was opened or marked since. */
  result?: { page: string; matches: SeenMatch[]; site: string; acted: boolean };
  retries: number;
}

const pageKey = (url: string) => (/^https?:/i.test(url) ? url.split('#')[0] : null);

export class SeenWatch {
  private states = new Map<string, TabState>();
  private lastAt = 0;
  private busy = false;

  constructor(
    private db: DB,
    private tabs: () => readonly WatchTab[],
    private o: WatchOptions = {},
  ) {}

  private now() {
    return (this.o.now ?? Date.now)();
  }

  /** The view of your browsing changed: the page in front starts its ten seconds, a page that went loses its chip. */
  seen(view: { open: boolean; tabs: { id: string; url: string; active?: boolean; loading?: boolean; loadedAt?: number; private?: boolean }[] }) {
    const live = new Set<string>();
    for (const t of view.open ? view.tabs : []) {
      live.add(t.id);
      const page = pageKey(t.url);
      const loading = t.loading === true;
      const st = this.states.get(t.id) ?? { page: null, loading: false, active: false, retries: 0 };
      this.states.set(t.id, st);
      const moved = st.page !== page || (loading && !st.loading) || (!loading && t.loadedAt !== st.loadedAt && st.loadedAt !== undefined);
      if (moved) this.leave(t.id, st);
      st.page = page;
      st.loading = loading;
      st.loadedAt = t.loadedAt;
      st.active = t.active === true;
      if (st.timer && (!st.active || loading || moved)) this.disarm(st);
      if (page && st.active && !loading && !t.private && st.done !== page && !st.timer) this.arm(t.id, st);
    }
    for (const id of [...this.states.keys()])
      if (!live.has(id)) {
        const st = this.states.get(id)!;
        this.leave(id, st);
        this.disarm(st);
        this.states.delete(id);
      }
  }

  /** A setting or a site's switch changed: what was matched is looked at again, or taken away. */
  recheck() {
    for (const t of this.tabs()) {
      const st = this.states.get(t.targetId);
      if (!st) continue;
      if (!this.allowed(t)) {
        this.leave(t.targetId, st);
        st.done = undefined;
        this.setSeen(t, undefined);
      } else if (!t.seen && st.active && st.page && st.done === st.page) st.done = undefined;
      if (st.active && st.page && !st.timer && st.done !== st.page && !st.loading) this.arm(t.targetId, st);
    }
  }

  close() {
    for (const st of this.states.values()) this.disarm(st);
  }

  /** What the chip counted for a tab's page now, for the column; null when the tab shows no chip. */
  resultFor(id: string): SeenResult | null {
    const st = this.states.get(id);
    const tab = this.tab(id);
    if (!st?.result || !tab || st.result.page !== pageKey(tab.url) || !tab.seen) return null;
    return { matches: st.result.matches, site: st.result.site };
  }

  /** The chip was opened (a match opened) or marked Not useful: it is not "ignored" when it goes. */
  acted(id: string) {
    const st = this.states.get(id);
    if (st?.result) st.result.acted = true;
  }

  /** A match was marked Not useful: the chip is looked at again with what is left. */
  async refresh(id: string): Promise<void> {
    const tab = this.tab(id);
    const st = this.states.get(id);
    if (!tab || !st) return;
    st.done = undefined;
    await this.look(tab, st, { fresh: true });
  }

  // ---- timing ------------------------------------------------------------------------------------------------------

  private arm(id: string, st: TabState, ms = this.o.delayMs ?? 10_000) {
    this.disarm(st);
    st.timer = setTimeout(() => {
      st.timer = undefined;
      void this.fire(id);
    }, ms);
    st.timer.unref?.();
  }

  private disarm(st: TabState) {
    if (st.timer) clearTimeout(st.timer);
    st.timer = undefined;
  }

  private tab(id: string) {
    return this.tabs().find((t) => t.targetId === id && !t.closed);
  }

  private allowed(tab: WatchTab) {
    return seenPrefs(this.db).on && rememberableSeen(this.db, tab).ok;
  }

  /** The tab leaves the page: a chip it showed is gone, counted as ignored when nothing was done with it. */
  private leave(id: string, st: TabState) {
    if (st.result && !st.result.acted) record(this.db, this.sourceOf(id, st), 'ignored', this.now());
    st.result = undefined;
    st.done = undefined;
    st.retries = 0;
    const tab = this.tab(id);
    if (tab?.seen) this.setSeen(tab, undefined);
  }

  private shownSource = new Map<string, TabSeen['source']>();
  private sourceOf(id: string, st: TabState) {
    return this.shownSource.get(id) ?? (st.result?.matches[0]?.source ?? 'notes');
  }

  private setSeen(tab: WatchTab, v: TabSeen | undefined) {
    if (JSON.stringify(tab.seen) === JSON.stringify(v)) return;
    tab.seen = v;
    tab.owner.changed();
  }

  // ---- the look ----------------------------------------------------------------------------------------------------

  private async fire(id: string) {
    const st = this.states.get(id);
    const tab = this.tab(id);
    if (!st || !tab || !st.active || st.loading || st.done === st.page) return;
    // One at a time, and not within the gap of the last: the page waits a moment.
    const wait = (this.o.gapMs ?? 5000) - (this.now() - this.lastAt);
    if (this.busy || wait > 0) return this.arm(id, st, Math.max(1000, wait));
    await this.look(tab, st, {});
  }

  private async look(tab: WatchTab, st: TabState, o: { fresh?: boolean }): Promise<void> {
    const page = pageKey(tab.url);
    if (!page || tab.navigating || !this.allowed(tab)) return;
    if (isResultsPage(tab.url) || isHomePage(tab.url)) return void (st.done = page);
    this.busy = true;
    try {
      const probe = await tab.evaluate<Probe>(probeScript()).catch(() => null);
      if (!probe || tab.closed || pageKey(tab.url) !== page) return;
      // Words are being typed: the page is looked at a little later (three times at most).
      if (probe.typing && !o.fresh) {
        if (st.retries++ < 3) this.arm(tab.targetId, st, this.o.typingMs ?? 3000);
        return;
      }
      st.done = page;
      if (probe.linky || probe.chars < 200) return;
      if (!rememberableSeen(this.db, tab, { sensitive: probe.sensitive }).ok) return;
      const text = await pageText(tab, probe, tab.title);
      if (tab.closed || pageKey(tab.url) !== page || !text.trim()) return;
      const vector = await (this.o.vector ?? requestVector)(this.db, text, this.o.vectorMs ?? 800);
      // The model is not at hand in time: no chip, and no second try for this page.
      if (!vector || tab.closed || pageKey(tab.url) !== page) return;
      this.lastAt = this.now();
      const site = hostOf(tab.url);
      const found = await seenMatches(this.db, { text, vector, url: tab.url, site, level: seenPrefs(this.db).level });
      if (tab.closed || pageKey(tab.url) !== page) return;
      if (found.chip) {
        const first = !st.result;
        st.result = { page, matches: found.shown.map(viewOf), site, acted: false };
        this.shownSource.set(tab.targetId, found.chip.source);
        this.setSeen(tab, found.chip);
        if (first) record(this.db, found.chip.source, 'shown', this.now());
      } else {
        st.result = undefined;
        this.setSeen(tab, undefined);
      }
    } catch (e) {
      console.warn(`[browser] you've seen this before: ${(e as Error).message}`);
    } finally {
      this.busy = false;
    }
  }

  /** The column asked: the page is looked at now, whatever the timing (still never a private tab, a switched-off site or a page with a password). */
  async matchNow(id: string): Promise<SeenResult | null> {
    const tab = this.tab(id);
    const st = this.states.get(id);
    if (!tab || !st) return null;
    const had = this.resultFor(id);
    if (had) return had;
    st.done = undefined;
    await this.look(tab, st, { fresh: true });
    return this.resultFor(id);
  }
}

export type { SeenLevel };
