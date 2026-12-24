// The message Experiments sends a session when its runs ended, when one still running looks wrong or a run says something (shared/experiments.ts
// experimentNoticeOf), drawn as one quiet row in the conversation, as the goal loop's messages are. Its text is a click
// away: no bubble, nothing to edit.
import { FlaskConical } from 'lucide-react';
import { NoticeRow } from '../../components/NoticeRow';

/** The row's words, also for the message while it waits in the queue. */
export function ExperimentNoticeLabel({ wrong, says }: { wrong?: boolean; says?: boolean }) {
  return (
    <>
      <span className="font-medium text-fg">Experiments</span>
      {' · '}
      <span>{wrong ? 'A run needs a look' : says ? 'A run says' : 'Runs ended'}</span>
    </>
  );
}

export function ExperimentNotice({ ts, body, wrong, says }: { ts?: number; body: string; wrong?: boolean; says?: boolean }) {
  return <NoticeRow icon={FlaskConical} label={<ExperimentNoticeLabel wrong={wrong} says={says} />} from="Sent by Experiments" ts={ts} body={body} />;
}
