// What the app puts in the environment of the programs agents run, for the Jobs section: where the `job` command reaches
// it and with which bearer, and the marks by which work left running on its own is found again (detached.ts).
import { JOBS_ENV } from '../../shared/jobs.ts';
import type { SessionExtra } from '../../shared/features.ts';
import { config } from '../config.ts';
import { jobsToken } from './auth.ts';

/** The marks: the session, and the run of its agent. A run of Experiments has HYDOR_RUN, and Experiments follows it. */
export const MARKS = { session: 'HYDOR_SESSION', run: 'HYDOR_SESSION_RUN', experiment: 'HYDOR_RUN' } as const;

/** The marks of one run of a session's agent; a new Codex thread has no key yet when it starts. */
export const marksEnv = (key: string | undefined, runId: string): Record<string, string> => ({ ...(key ? { [MARKS.session]: key } : {}), [MARKS.run]: runId });

/**
 * The `job` command's address and bearer for one run; none for a public app's run, which takes input from anyone, nor
 * for a browser-only session, which has no shell.
 */
export function jobsCommandEnv(runId: string, extra: SessionExtra | undefined): Record<string, string> | undefined {
  const x = extra as { app?: { public?: boolean }; browserOnly?: boolean } | undefined;
  if (x?.app?.public || x?.browserOnly) return undefined;
  return { [JOBS_ENV.url]: `http://127.0.0.1:${config.port}/agent/jobs`, [JOBS_ENV.token]: jobsToken(runId) };
}
