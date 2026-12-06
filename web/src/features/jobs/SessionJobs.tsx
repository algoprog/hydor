// A session's jobs in its work tray (features/session/WorkTray): what it started with the `job` command, SLURM jobs it
// submitted and runs of Experiments, which wait or run beside its background tasks and count in its "N in background"
// (SessionSummary.jobs). Its tasks and subagents are the tray's own rows, so only these are read here
// (GET /api/jobs?ended=0&session=<key>): while it has any, at each change the server tells, and every five seconds.
import { useEffect, useMemo, useState } from 'react';
import type { JobEntry, JobsList } from '@shared/jobs';
import { api, enc } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { useJobActions } from './actions';
import { JobRow } from './JobRow';
import { useJobs, useNow } from './store';
import { waitsFor } from './words';

/** Its jobs and runs: not its tasks or subagents (the tray lists those), nor servers (they do not keep it working). */
const own = (e: JobEntry) => e.id.startsWith('job:') || e.id.startsWith('run:');

function useSessionJobs(key: string, on: boolean): [JobsList | null, () => void] {
  const [list, setList] = useState<JobsList | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!on) {
      setList(null);
      return;
    }
    let live = true;
    const read = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await api<JobsList>(`/api/jobs?ended=0&session=${enc(key)}`);
        if (!live) return;
        setList({ ...l, running: l.running.filter(own), queued: l.queued.filter(own), servers: [] });
        if (l.at) useJobs.setState({ skew: l.at - Date.now() });
      } catch {}
    };
    void read();
    const timer = window.setInterval(read, 5000);
    document.addEventListener('visibilitychange', read);
    const off = onFeatureEvent('jobs', () => void read());
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
      off();
    };
  }, [key, on, asked]);
  return [list, () => setAsked((n) => n + 1)];
}

/** How many of a session's jobs run and wait, and their rows (with the panels they open), for its work tray. */
export function useSessionJobRows(key: string, on: boolean) {
  const [list, again] = useSessionJobs(key, on);
  const now = useNow();
  const { actions, byId, thenOf, overlays } = useJobActions(list, now, { reload: again });
  const rows = useMemo(() => (list ? [...list.running, ...list.queued] : []), [list]);
  const running = list?.running.length ?? 0;
  const queued = list?.queued.length ?? 0;
  const node = rows.map((job) => (
    <JobRow key={job.id} job={job} now={now} waits={job.state === 'queued' ? waitsFor(job, byId) : []} then={thenOf(job)} marked={false} sessionShown projectShown actions={actions} />
  ));
  return { running, queued, rows: node, overlays };
}
