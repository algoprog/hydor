// Check this page's claims on a tab of your own browsing, and what the column beside the page shows of it:
//   GET    /api/browser/browsing/tabs/:id/claims            the check of the page as it stands (running, or kept), and what a press sends where
//   POST   /api/browser/browsing/tabs/:id/claims  {again?}  checks the article's claims (a kept check for the same words is shown again, free)
//   POST   /api/browser/browsing/tabs/:id/claims/coverage   looks for the same story on other sites
//   POST   /api/browser/browsing/tabs/:id/claims/show {claim} scrolls the page (or reader view) to a claim's underline
//   DELETE /api/browser/browsing/tabs/:id/claims            stops a check and takes the underlines away
// All are the user's alone (agents are refused /api/browser/browsing/), and a private tab answers 409.
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import type { ClaimsAnswer } from '../../../shared/claims.ts';
import { highlightKey } from '../../../shared/highlights.ts';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import { scrollScript } from '../highlights-page.ts';
import { viewOf } from '../session.ts';
import type { ClaimChecks, ClaimsEnv, ClaimsTab } from './claims.ts';
import { startCoverage } from './coverage.ts';
import { ownTabs, readingTab, type ReadingJobs } from './job.ts';

export function claimsRoutes(d: Deps, checks: ClaimChecks, jobs: ReadingJobs, env: ClaimsEnv, tabs: () => ClaimsTab[] = () => ownTabs() as unknown as ClaimsTab[]) {
  const { app } = d;
  const tabOf = (req: FastifyRequest) => {
    const tab = readingTab((req.params as { id: string }).id, tabs());
    if (!/^https?:\/\//i.test(tab.url)) throw new HttpError(409, 'Only a web page can be checked');
    return tab;
  };
  const siteOfTab = (tab: ClaimsTab) => {
    try {
      return new URL(tab.url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  };
  const answer = (tab: ClaimsTab): ClaimsAnswer => ({ check: checks.get(tab.url), sends: checks.sends(siteOfTab(tab)) });

  app.get('/api/browser/browsing/tabs/:id/claims', async (req) => answer(tabOf(req)));

  app.post('/api/browser/browsing/tabs/:id/claims', async (req) => {
    const tab = tabOf(req);
    await checks.start(tab, ((req.body ?? {}) as Record<string, unknown>).again === true);
    return answer(tab);
  });

  app.post('/api/browser/browsing/tabs/:id/claims/coverage', async (req) => {
    const tab = tabOf(req);
    const page = highlightKey(tab.url);
    const check = page ? checks.live(page) : undefined;
    if (!check || check.running) throw new HttpError(409, 'Check the claims first: the same story is looked for with what the check read');
    if (check.coverage?.state !== 'working') startCoverage(checks, jobs, env, tab, check);
    return answer(tab);
  });

  app.post('/api/browser/browsing/tabs/:id/claims/show', async (req) => {
    const tab = tabOf(req);
    const id = ((req.body ?? {}) as Record<string, unknown>).claim;
    const claim = typeof id === 'string' ? checks.get(tab.url)?.claims.find((c) => c.id === id) : undefined;
    if (!claim) throw new HttpError(404, 'No such claim on this page');
    // Where it is underlined (the page, or reader view's article), found by its id.
    const found = await tab.evaluate<boolean>(scrollScript(claim.id)).catch(() => false);
    return { found: found !== false };
  });

  app.delete('/api/browser/browsing/tabs/:id/claims', async (req) => {
    await checks.clear(tabOf(req));
    return { view: viewOf(BROWSING_KEY) };
  });
}
