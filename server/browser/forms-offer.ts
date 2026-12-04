// Whether a page of your own browsing has a long form, for the address bar's Fill this form chip: looked at a moment
// after it loads (and again, for a page that draws its form late), on this computer, with no model and nothing kept.
// Never in a private tab, and never on a sign-in, search or checkout form (forms.ts).
import type { TabForm } from '../../shared/page-forms.ts';
import type { DB } from '../db.ts';
import { formHost, longForm, readRaw, type FormTab } from './forms.ts';
import { formsOff } from './site-memory.ts';

export interface OfferTab extends Pick<FormTab, 'targetId' | 'url' | 'closed' | 'incognito' | 'loadedAt' | 'navigating' | 'evaluate'> {
  form: TabForm | undefined;
  owner: { changed(): void };
}

const pageKey = (url: string) => (/^(https?|file):/i.test(url) ? url.split('#')[0] : null);

export class FormOffers {
  private seenTabs = new Map<string, { page: string | null; loading: boolean; loadedAt?: number }>();
  private timers = new Map<string, ReturnType<typeof setTimeout>[]>();

  constructor(
    private db: DB,
    private tabs: () => readonly OfferTab[],
    private o: { at?: number[] } = {},
  ) {}

  /** The view of your browsing changed: a page that has just loaded (or moved without loading) is looked at. */
  seen(view: { open: boolean; tabs: { id: string; url: string; loading?: boolean; loadedAt?: number }[] }) {
    const live = new Set<string>();
    for (const t of view.open ? view.tabs : []) {
      live.add(t.id);
      const page = pageKey(t.url);
      const loading = t.loading === true;
      const prev = this.seenTabs.get(t.id);
      const fresh = !prev || prev.page !== page || (loading && !prev.loading) || (!loading && t.loadedAt !== prev.loadedAt);
      this.seenTabs.set(t.id, { page, loading, loadedAt: t.loadedAt });
      if (!fresh) continue;
      this.clear(t.id);
      const tab = this.tab(t.id);
      // The form offered was another page's.
      if (tab && prev && (prev.page !== page || loading)) this.mark(tab, undefined);
      if (page && !loading)
        this.timers.set(
          t.id,
          (this.o.at ?? [600, 3000, 8000]).map((ms) => {
            const timer = setTimeout(() => void this.check(t.id), ms);
            timer.unref?.();
            return timer;
          }),
        );
    }
    for (const id of [...this.seenTabs.keys()]) if (!live.has(id)) (this.clear(id), this.seenTabs.delete(id));
  }

  /** The list of sites without the chip changed: every page is looked at again. */
  async recheck() {
    for (const t of this.tabs()) await this.check(t.targetId);
  }

  close() {
    for (const id of [...this.timers.keys()]) this.clear(id);
  }

  private clear(id: string) {
    for (const t of this.timers.get(id) ?? []) clearTimeout(t);
    this.timers.delete(id);
  }

  private tab(id: string) {
    return this.tabs().find((t) => t.targetId === id && !t.closed);
  }

  private mark(tab: OfferTab, form: TabForm | undefined) {
    if (tab.form?.fields === form?.fields) return;
    tab.form = form;
    tab.owner.changed();
  }

  /** Looks at a tab's page: its tab carries `form` when it has a long one. */
  async check(id: string): Promise<void> {
    const tab = this.tab(id);
    if (!tab) return;
    const page = pageKey(tab.url);
    if (tab.incognito || !page || formsOff(this.db).includes(formHost(tab.url))) return this.mark(tab, undefined);
    if (tab.navigating) return;
    const fields = await readRaw(tab as unknown as FormTab).then(longForm, () => 0);
    if (tab.closed || pageKey(tab.url) !== page) return;
    this.mark(tab, fields ? { fields } : undefined);
  }
}
