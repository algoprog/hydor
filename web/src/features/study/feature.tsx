// Study (/study): the cards made from what you read and their review, loaded the first time it opens. It has no place in the
// rail: the Browser's column, the search box and the review reminder lead here (server/study/).
import { lazy, Suspense } from 'react';
import { STUDY_PATH } from '@shared/study';
import type { WebFeature } from '../registry';

const StudyPage = lazy(() => import('./StudyPage'));

function Page() {
  return (
    <Suspense fallback={null}>
      <StudyPage />
    </Suspense>
  );
}

export const studyFeature: WebFeature = {
  id: 'study',
  routes: [{ match: (p) => p === STUDY_PATH, Page }],
};
