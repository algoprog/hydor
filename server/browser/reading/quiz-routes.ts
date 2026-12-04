// Quiz me on this page, on a tab of your own browsing (quiz.ts):
//   POST   /api/browser/browsing/tabs/:id/quiz       {kinds?, count?}   start: cards and five questions from the page's article
//   GET    /api/browser/browsing/tabs/:id/quiz                          where it is, and what it made
//   DELETE /api/browser/browsing/tabs/:id/quiz                          stop it, and forget what it made
//   POST   /api/browser/browsing/tabs/:id/quiz/show  {id}               mark an item's passage in the page for a moment
// All are the user's alone (agents are refused /api/browser/browsing/), and a private tab answers 409.
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import type { QuizAsk } from '../../../shared/study.ts';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import { viewOf } from '../session.ts';
import { ownTabs, readingTab } from './job.ts';
import { quizCaps, type QuizTab, type Quizzes } from './quiz.ts';

export function quizRoutes(d: Deps, quizzes: Quizzes, tabs: () => readonly QuizTab[] = ownTabs as () => QuizTab[]) {
  const { app } = d;
  const tabOf = (req: FastifyRequest) => readingTab<QuizTab>((req.params as { id: string }).id, tabs());
  const path = '/api/browser/browsing/tabs/:id/quiz';

  app.post(path, async (req) => {
    const tab = tabOf(req);
    const b = (req.body ?? {}) as Record<string, unknown>;
    const ask: QuizAsk = { kinds: b.kinds as QuizAsk['kinds'], count: b.count as number | undefined };
    if (ask.kinds === undefined) delete ask.kinds;
    if (ask.count === undefined) delete ask.count;
    quizCaps(ask);
    // Refused at once when it cannot be done; the job goes on after the answer, its progress in the tab's view.
    quizzes.start(tab, ask).result.catch(() => {});
    return { view: viewOf(BROWSING_KEY), quiz: quizzes.state(tab) };
  });

  app.get(path, async (req) => quizzes.state(tabOf(req)));

  app.delete(path, async (req) => {
    await quizzes.stop(tabOf(req));
    return { view: viewOf(BROWSING_KEY) };
  });

  app.post(`${path}/show`, async (req) => {
    const tab = tabOf(req);
    const id = ((req.body ?? {}) as Record<string, unknown>).id;
    if (typeof id !== 'string' || !id) throw new HttpError(400, 'Send the id of the card or question');
    await quizzes.show(tab, id);
    return { shown: true };
  });
}
