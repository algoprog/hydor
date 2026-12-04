// Simpler words and Explain hard words on a tab of your own browsing, and how they go with translation and reader view:
// a page is translated or simplified, not both; Simpler words follows into reader view (the article only) and goes back
// to the page only if it was asked for there; and the hard words are explained again over whatever words are read.
//   POST   /api/browser/browsing/tabs/:id/simplify  {level}   rewrite the page, or reader view's article, at a level
//   DELETE /api/browser/browsing/tabs/:id/simplify            show its own words again
//   POST   /api/browser/browsing/tabs/:id/terms               explain hard words (reader view)
//   DELETE /api/browser/browsing/tabs/:id/terms               stop explaining them
//   GET    /api/browser/browsing/tabs/:id/reading             what the page's right-click menu offers
// All are the user's alone (agents are refused /api/browser/browsing/), and a private tab answers 409.
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import { isSimplifyLevel, SIMPLIFY_LEVELS, type SimplifyLevel } from '../../../shared/reading.ts';
import { youtubeWatchId } from '../../../shared/youtube.ts';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import type { ReaderViews } from '../reader-view.ts';
import { viewOf } from '../session.ts';
import { siteOf, type LiveTab as TranslatedTab, type PageTranslations } from '../translate.ts';
import { ownTabs, readingTab } from './job.ts';
import type { HardWords, TermsTab } from './terms.ts';

/** What this needs of a tab (server/browser/tab.ts Tab). */
export type ReadingModeTab = TranslatedTab & TermsTab & Parameters<ReaderViews['show']>[0];

export class ReadingModes {
  constructor(
    private translations: PageTranslations,
    private readers: ReaderViews,
    readonly words: HardWords,
  ) {}

  /** Something changes the words of a tab: hard words are unmarked first, and explained again over the new ones. */
  async changingWords(tab: ReadingModeTab, change: () => Promise<void> | void): Promise<void> {
    const explain = !!tab.terms;
    if (explain) await this.words.pause(tab);
    await change();
    if (explain && tab.readerOn && tab.terms) this.explain(tab);
  }

  private explain(tab: ReadingModeTab) {
    // A failure is the tab's to tell (its reading job says why).
    this.words.on(tab).catch(() => {});
  }

  /** Rewrites the tab's page, or the article reader view shows, at a level. */
  async simplify(tab: ReadingModeTab, level: SimplifyLevel): Promise<void> {
    if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
    if (!siteOf(tab.url)) throw new HttpError(409, 'This tab shows no web page to rewrite');
    await this.changingWords(tab, async () => {
      const before = this.translations.simplifying(tab);
      if (tab.readerOn && tab.translation && !tab.translation.kind) {
        // Reader view holds the translated words: the page gets its own back, and the article is read again.
        await this.translations.stop(tab);
        await this.readers.show(tab, this.readers.look(tab));
      }
      void this.translations.simplify(tab, level, before?.from);
    });
  }

  /** Shows the tab's own words again (a translation is left as it is). */
  async original(tab: ReadingModeTab): Promise<void> {
    if (tab.translation?.kind !== 'simplify') return;
    await this.changingWords(tab, () => this.translations.stop(tab));
  }

  /** Reader view opens or closes on a tab (reader-view.ts changes it): Simpler words goes with it, where it was asked for. */
  readonly readerView = async (tab: ReadingModeTab, on: boolean, change: () => Promise<void>): Promise<void> => {
    const rewriting = this.translations.simplifying(tab);
    if (!on) {
      await this.words.off(tab);
      if (!rewriting) return change();
      await this.translations.stop(tab);
      await change();
      // Asked for in reader view, it was for the article alone: the page is not sent without being asked.
      if (rewriting.from === 'page') void this.translations.simplify(tab, rewriting.level, 'page');
      return;
    }
    if (!rewriting || tab.readerOn) return change();
    await this.translations.stop(tab);
    try {
      await change();
    } finally {
      void this.translations.simplify(tab, rewriting.level, rewriting.from);
    }
  };
}

export function readingRoutes(d: Deps, modes: ReadingModes, tabs: () => ReadingModeTab[] = () => ownTabs() as unknown as ReadingModeTab[]) {
  const { app } = d;
  const tabOf = (req: FastifyRequest) => readingTab((req.params as { id: string }).id, tabs());
  const view = () => ({ view: viewOf(BROWSING_KEY) });

  app.post('/api/browser/browsing/tabs/:id/simplify', async (req) => {
    const tab = tabOf(req);
    const level = ((req.body ?? {}) as Record<string, unknown>).level;
    if (!isSimplifyLevel(level)) throw new HttpError(400, `level should be one of: ${SIMPLIFY_LEVELS.join(', ')}`);
    await modes.simplify(tab, level);
    return view();
  });

  app.delete('/api/browser/browsing/tabs/:id/simplify', async (req) => {
    await modes.original(tabOf(req));
    return view();
  });

  app.post('/api/browser/browsing/tabs/:id/terms', async (req) => {
    const tab = tabOf(req);
    // Refused at once when it cannot be done; the marking goes on after the answer.
    modes.words.on(tab).catch(() => {});
    return view();
  });

  app.delete('/api/browser/browsing/tabs/:id/terms', async (req) => {
    await modes.words.off(tabOf(req));
    return view();
  });

  app.get('/api/browser/browsing/tabs/:id/reading', async (req): Promise<{ article: boolean; video: boolean; original: boolean }> => {
    const tab = tabOf(req);
    return { article: !!siteOf(tab.url) && !!(tab.readerable || tab.readerOn), video: youtubeWatchId(tab.url) !== null, original: !!tab.translation && tab.translation.state !== 'failed' };
  });
}
