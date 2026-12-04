// Study: decks of cards made from what you read, reviewed on a schedule (FSRS, fsrs.ts) on the Study page, with one reminder a
// day when cards are due (remind.ts). The cards live in the app's database (store.ts), apart from memory, and agents are
// refused /api/study/ (server/guide/api.ts).
import type { Feature } from '../features/types.ts';
import { startReminders } from './remind.ts';
import { studyRoutes } from './routes.ts';
import { createStudyTables } from './store.ts';

let stopReminders: (() => void) | null = null;

export const study: Feature = {
  id: 'study',
  routes(d) {
    createStudyTables(d.db);
    studyRoutes(d);
  },
  start(d) {
    createStudyTables(d.db);
    stopReminders = startReminders(d.db, d.push);
  },
  stop() {
    stopReminders?.();
    stopReminders = null;
  },
};
