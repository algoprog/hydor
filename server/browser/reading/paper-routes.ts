// Paper mode's routes, on a tab of your own browsing (paper.ts):
//   GET  /api/browser/browsing/tabs/:id/paper         the paper as the page's tags give it (nothing is sent)
//   POST /api/browser/browsing/tabs/:id/paper         look it up: fill the record, find an open copy and the citation count
//   POST /api/browser/browsing/tabs/:id/paper/cited   {sort}  ten works that cite it
//   POST /api/browser/browsing/tabs/:id/paper/save    {project, pdf, agents, work}  keep it in the Reading list
//   POST /api/browser/browsing/tabs/:id/paper/file    write it to a file, for a question about it
// All are the user's alone (agents are refused /api/browser/browsing/), and a private tab answers 409.
import type { FastifyRequest } from 'fastify';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import { ownTabs, readingTab } from './job.ts';
import type { PaperTab, Papers } from './paper.ts';

export function paperRoutes(d: Deps, papers: Papers, tabs: () => readonly PaperTab[] = ownTabs as () => PaperTab[]) {
  const { app } = d;
  const tabOf = (req: FastifyRequest) => readingTab<PaperTab>((req.params as { id: string }).id, tabs());
  const body = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;
  const path = '/api/browser/browsing/tabs/:id/paper';

  app.get(path, async (req) => papers.panel(tabOf(req)));
  app.post(path, async (req) => papers.lookup(tabOf(req)));
  app.post(`${path}/cited`, async (req) => {
    const tab = tabOf(req);
    const sort = body(req).sort ?? 'most';
    if (sort !== 'most' && sort !== 'newest') throw new HttpError(400, 'sort: most or newest');
    return papers.cited(tab, sort);
  });
  app.post(`${path}/save`, async (req) => {
    const tab = tabOf(req);
    const b = body(req);
    if (b.project !== undefined && b.project !== null && typeof b.project !== 'string') throw new HttpError(400, 'project: a project’s id');
    if (b.pdf !== undefined && b.pdf !== true && b.pdf !== false && b.pdf !== 'open') throw new HttpError(400, 'pdf: true, false or "open"');
    return papers.save(tab, { project: (b.project as string | null) || undefined, pdf: b.pdf as boolean | 'open' | undefined, agents: b.agents === true, work: typeof b.work === 'string' ? b.work : undefined });
  });
  app.post(`${path}/file`, async (req) => papers.file(tabOf(req)));
}
