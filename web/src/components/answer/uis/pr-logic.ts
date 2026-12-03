// What the pull-requests UI (code-pull-requests.tsx) works out itself: a request's status from what is known of it, its
// checks, its size, its age, and a verdict (ready to merge, needs work, blocked, waiting) with the reasons. No React
// here, so it is tested as it is (pr-logic-test.ts).

export type Status = 'draft' | 'open' | 'approved' | 'changes' | 'merged' | 'closed';
export type Verdict = 'ready' | 'waiting' | 'needs-work' | 'blocked' | 'done';
export type CheckState = 'passed' | 'failed' | 'running' | 'skipped';
export type ReviewState = 'approved' | 'changes' | 'commented' | 'pending';

/** A check's state from the words CI systems use ("success", "failure", "in_progress", "queued"…); null for none. */
export function checkStateOf(v: unknown): CheckState | null {
  const s = String(v ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return null;
  if (/^(pass|passed|success|successful|ok|green|completed|succeeded)$/.test(s)) return 'passed';
  if (/^(fail|failed|failure|error|errored|red|timed_out|cancelled|canceled|action_required)$/.test(s)) return 'failed';
  if (/^(run|running|pending|queued|in_progress|waiting|started|expected)$/.test(s)) return 'running';
  if (/^(skip|skipped|neutral|stale|ignored)$/.test(s)) return 'skipped';
  return null;
}

/** A review's state from GitHub's and GitLab's words. */
export function reviewStateOf(v: unknown): ReviewState {
  const s = String(v ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if (/^(approved|approve|accepted|lgtm|ok)$/.test(s)) return 'approved';
  if (/^(changes_requested|request_changes|changes|rejected|requested_changes|needs_work)$/.test(s)) return 'changes';
  if (/^(commented|comment|reviewed)$/.test(s)) return 'commented';
  return 'pending';
}

export interface CheckCounts {
  passed: number;
  failed: number;
  running: number;
  skipped: number;
  /** What the checks add up to: failed if any failed, running if any is, passed if the rest passed, none without checks. */
  overall: 'failed' | 'running' | 'passed' | 'none';
}

export function countChecks(states: (CheckState | null)[]): CheckCounts {
  const c = { passed: 0, failed: 0, running: 0, skipped: 0 };
  for (const s of states) if (s) c[s]++;
  const overall = c.failed ? 'failed' : c.running ? 'running' : c.passed ? 'passed' : 'none';
  return { ...c, overall };
}

/** The status as agents write it: "open", "Draft", "merged", "approved", "changes requested", "closed". */
export function statusOf(v: unknown): Status | null {
  const s = String(v ?? '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  if (/^draft/.test(s)) return 'draft';
  if (/^merged/.test(s)) return 'merged';
  if (/^(closed|declined|abandoned|rejected)/.test(s)) return 'closed';
  if (/^(approved|accepted)/.test(s)) return 'approved';
  if (/changes|needs work|rework/.test(s)) return 'changes';
  if (/^(open|opened|review|in review|ready|awaiting|active)/.test(s)) return 'open';
  return null;
}

export interface PrIn {
  /** What was written, or null. */
  status: Status | null;
  draft: boolean;
  checks: CheckCounts;
  reviews: ReviewState[];
  /** Approvals wanted before it can merge (1 unless the data says). */
  required: number;
  conflicts: boolean;
  blockedBy: string;
  labels: string[];
}

/** Its status worked out from the reviews when it is open: changes requested win over approvals; enough approvals is approved. */
export function statusFrom(p: PrIn): Status {
  if (p.status === 'merged' || p.status === 'closed') return p.status;
  if (p.draft || p.status === 'draft') return 'draft';
  const approvals = p.reviews.filter((r) => r === 'approved').length;
  if (p.reviews.includes('changes')) return 'changes';
  if (approvals >= Math.max(1, p.required) || (p.status === 'approved' && approvals === 0)) return 'approved';
  return p.status === 'changes' ? 'changes' : 'open';
}

export interface Judgement {
  verdict: Verdict;
  /** Plain reasons: what holds it back, or why it can go. */
  reasons: { key: ReasonKey; n?: number }[];
}

export type ReasonKey = 'merged' | 'closed' | 'draft' | 'blocked' | 'conflicts' | 'checks-failed' | 'checks-running' | 'changes' | 'no-review' | 'more-approvals' | 'ready' | 'blocked-label';

const HOLD = /(^|[\s:/-])(blocked|do not merge|dnm|hold|on hold|wip|needs? (decision|design|product))($|[\s:/-])/i;

/**
 * The verdict. Done once merged or closed. Blocked by something outside the request (a flag, a "do not merge" label, a
 * request it waits for). Needs work when its author has something to fix: changes requested, a check failed, a conflict.
 * Waiting when nothing is wrong but it is not yet ready: a draft, checks still running, no review or too few approvals.
 * Ready to merge otherwise.
 */
export function judge(p: PrIn): Judgement {
  const status = statusFrom(p);
  if (status === 'merged' || status === 'closed') return { verdict: 'done', reasons: [{ key: status }] };
  const reasons: Judgement['reasons'] = [];
  const hold = p.blockedBy || p.labels.some((l) => HOLD.test(l));
  if (hold) reasons.push({ key: p.blockedBy ? 'blocked' : 'blocked-label' });
  const work: Judgement['reasons'] = [];
  if (p.conflicts) work.push({ key: 'conflicts' });
  if (p.checks.failed) work.push({ key: 'checks-failed', n: p.checks.failed });
  if (p.reviews.includes('changes')) work.push({ key: 'changes' });
  const wait: Judgement['reasons'] = [];
  const approvals = p.reviews.filter((r) => r === 'approved').length;
  if (status === 'draft') wait.push({ key: 'draft' });
  if (p.checks.running && !p.checks.failed) wait.push({ key: 'checks-running', n: p.checks.running });
  if (!p.reviews.length && status !== 'approved') wait.push({ key: 'no-review' });
  else if (approvals < Math.max(1, p.required) && !p.reviews.includes('changes') && status !== 'approved') wait.push({ key: 'more-approvals', n: Math.max(1, p.required) - approvals });
  if (hold) return { verdict: 'blocked', reasons: [...reasons, ...work] };
  if (work.length) return { verdict: 'needs-work', reasons: work };
  if (wait.length) return { verdict: 'waiting', reasons: wait };
  return { verdict: 'ready', reasons: [{ key: 'ready' }] };
}

/** The order to read them in: what can merge first, then what waits, what needs work, what is blocked, what is over. */
export const VERDICT_ORDER: Verdict[] = ['ready', 'waiting', 'needs-work', 'blocked', 'done'];

export type SizeName = 'XS' | 'S' | 'M' | 'L' | 'XL';

/** A size name by lines changed: under 10 is XS, 50 S, 250 M, 1,000 L, more XL. */
export function sizeName(changed: number): SizeName {
  return changed < 10 ? 'XS' : changed < 50 ? 'S' : changed < 250 ? 'M' : changed < 1000 ? 'L' : 'XL';
}

/** How wide a size bar is, 0 to 1, on a logarithmic scale against the largest (a 4,000-line change is not 40 times a 100-line one). */
export function barWidth(changed: number, max: number): number {
  if (!(changed > 0) || !(max > 0)) return 0;
  return Math.max(0.06, Math.min(1, Math.log10(changed + 1) / Math.log10(max + 1)));
}

/** Whole days between two instants (a request opened today is 0). */
export function ageDays(createdMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000));
}

/** The age in a few characters: today, 3d, 2w, 5mo, 2y. */
export function ageShort(days: number): { n: number; unit: 'd' | 'w' | 'mo' | 'y' } {
  if (days < 14) return { n: days, unit: 'd' };
  if (days < 60) return { n: Math.floor(days / 7), unit: 'w' };
  if (days < 730) return { n: Math.floor(days / 30.4), unit: 'mo' };
  return { n: Math.floor(days / 365.25), unit: 'y' };
}
