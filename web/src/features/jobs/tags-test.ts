// Script tests for how the Jobs page sorts by tags (tags.ts): a tag's colour, the filter (tag, untagged, words), the
// end of what is left, the tag menu and the days of what finished. Build
// and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/jobs/tags-test.ts && node dist/dev/tags-test.js
import assert from 'node:assert/strict';
import { BROAD_TAGS, type JobEntry, type JobsList } from '@shared/jobs';
import { byDay, filterList, filtering, firstTag, groupProjects, matches, NO_PROJECT, projectCounts, projectOf, startOfDay, tagChips, tagTone } from './tags';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = new Date(2026, 4, 14, 15, 0).getTime();
let n = 0;
const job = (more: Partial<JobEntry> = {}): JobEntry => ({ id: `job:j-${++n}`, kind: 'job', state: 'running', name: 'Build the index', ...more });
const queued = (more: Partial<JobEntry> = {}) => job({ state: 'queued', ...more });
const ended = (endedAt: number, more: Partial<JobEntry> = {}) => job({ state: 'done', endedAt, ...more });
const est = (left: number) => ({ endsAt: NOW + left, source: 'agent' as const, confidence: 'low' as const });
const list = (more: Partial<JobsList> = {}): JobsList => ({ running: [], queued: [], servers: [], ended: [], at: NOW, ...more });

// ---- colours
{
  assert.equal(tagTone('checkout'), tagTone('checkout'), 'the same each time');
  const broad = BROAD_TAGS.map((t) => tagTone(t.name));
  assert.equal(new Set(broad).size, BROAD_TAGS.length, 'every broad tag a colour of its own');
  assert.ok(!broad.includes('var(--viz-8)'), 'none red, as failures are');
  const tones = new Set(['checkout', 'search-index', 'thesis', 'word-suggest', 'intent-data', 'docs', 'ranker', 'demo', 'a', 'b'].map(tagTone));
  assert.ok(tones.size > 3, 'different names spread over the colours');
  for (const t of tones) assert.match(t, /^var\(--viz-[1-8]\)$/);
  assert.match(tagTone(''), /^var\(--viz-[1-8]\)$/);
}

// ---- the filter
{
  assert.equal(firstTag(job()), null);
  assert.equal(firstTag(job({ tags: [] })), null);
  assert.equal(firstTag(job({ tags: ['a', 'b'] })), 'a');
  assert.equal(matches(job(), { query: 'failed' }), false, 'an active job is not a failed result');
  assert.equal(matches(ended(NOW, { exitUnknown: true }), { query: 'done' }), false, 'unknown outcomes do not count as done');

  const j = job({ name: 'Download the Passages', command: 'python fetch.py --set msmarco', tags: ['search-index', 'data'], session: { key: 'k', title: 'Faster product search', project: { id: 'p', name: 'Shop website' } } });
  assert.ok(matches(j, {}));
  assert.ok(matches(j, { tag: 'search-index' }));
  assert.ok(!matches(j, { tag: 'data' }), 'filtered under its first tag only');
  assert.ok(!matches(j, { untagged: true }));
  assert.ok(matches(job(), { untagged: true }));
  assert.ok(!matches(job(), { tag: 'data' }));
  for (const q of ['passages', 'MSMARCO', 'product search', 'shop web', 'data', ' index ']) assert.ok(matches(j, { query: q }), q);
  assert.ok(matches(j, { query: 'ＰＡＳＳＡＧＥＳ SHOP' }), 'NFKC normalization and case folding');
  assert.ok(matches(j, { query: 'download shop msmarco' }), 'terms may match different fields');
  assert.ok(!matches(j, { query: 'download absent' }), 'all terms are required');
  assert.ok(matches(job({ id: 'job:2782748', kind: 'experiment', cwd: '/work/unity', progress: { at: NOW, text: 'attrs 10/20' } }), { query: 'unity attrs 2782748 experiment' }), 'searches cwd, progress, id, and kind');
  assert.ok(matches(job({ state: 'failed', exitCode: 2, reason: 'GPU memory exhausted' }), { query: 'failed gpu exit code 2' }), 'searches state words, reason, and exit code wording');
  assert.ok(matches(job({ state: 'done', exitUnknown: true, reason: 'Process disappeared' }), { query: 'ended process disappeared' }), 'unknown exit uses human end wording');
  assert.ok(matches(job({ state: 'cancelled' }), { query: 'cancelled' }), 'the raw state is also searchable when known');
  assert.ok(matches(queued({ queue: 'gpu', waitingFor: 'a free GPU' }), { query: 'gpu free waiting' }), 'searches queue and waiting words');
  assert.ok(matches(job({ kind: 'job', slurm: { host: 'cluster', id: '4815200', unreachable: 'ssh timed out' } }), { query: 'slurm cluster timed out' }), 'searches SLURM details');
  assert.ok(matches(job({ lastLine: 'Finished shard 9', reason: 'Stopped by user' }), { query: 'shard stopped' }), 'searches recent output and reason');
  assert.ok(!matches(j, { query: 'reranker' }));
  assert.ok(!matches(j, { tag: 'search-index', query: 'reranker' }), 'both must hold');
  assert.ok(matches(j, { query: '   ' }));
  assert.ok(!filtering({}));
  assert.ok(!filtering({ query: '  ' }));
  assert.ok(filtering({ untagged: true }) && filtering({ tag: 'a' }) && filtering({ query: 'a' }));
}

// ---- the list filtered, and the end of what is left
{
  const all = list({
    running: [job({ tags: ['a'], estimate: est(HOUR) }), job({ tags: ['b'] }), job({ tags: ['a'], kind: 'subagent' })],
    queued: [queued({ tags: ['a'], estimate: est(2 * HOUR) })],
    servers: [job({ tags: ['b'], kind: 'server' })],
    ended: [ended(NOW - MIN, { tags: ['a'] }), ended(NOW - MIN)],
    tags: [{ name: 'a', uses: 1, lastAt: NOW }],
  });
  const a = filterList(all, { tag: 'a' });
  assert.deepEqual([a.running.length, a.queued.length, a.servers.length, a.ended.length], [2, 1, 0, 1]);
  assert.equal(a.allDoneAt, NOW + 2 * HOUR, 'the subagent has no estimate and does not count');
  assert.equal(a.tags, all.tags);
  assert.equal(filterList(all, {}).allDoneAt, undefined, 'one running job has no estimate');
  assert.equal(filterList(all, { tag: 'b' }).allDoneAt, undefined);
  assert.equal(filterList(all, { tag: 'b' }).servers.length, 1);
  assert.equal(filterList(all, { untagged: true }).ended.length, 1);
  assert.equal(filterList(all, { untagged: true }).allDoneAt, undefined, 'nothing at work');
  assert.equal(filterList(list({ running: [job({ estimate: est(-MIN) }), job({ estimate: est(HOUR) })] }), {}).allDoneAt, undefined, 'one past its estimate');
  assert.equal(filterList(list({ running: [job({ kind: 'hydor-subagent' })] }), {}).allDoneAt, undefined, 'only subagents');
  // An older server's list has no servers.
  assert.deepEqual(filterList({ ...list(), servers: undefined as never }, {}).servers, []);
}

// ---- the chips
{
  const c = tagChips(
    list({
      running: [job({ tags: ['one'] }), job({ tags: ['two'] }), job({ tags: ['two', 'one'] }), job()],
      queued: [queued({ tags: ['one'] }), queued({ tags: ['one'] }), queued({ tags: ['beta'] }), queued({ tags: ['alpha'] })],
      servers: [job({ tags: ['server-only'], kind: 'server' })],
      ended: [ended(NOW - MIN, { tags: ['new'] }), ended(NOW - HOUR, { tags: ['old'] }), ended(NOW - 2 * HOUR, { tags: ['new'] }), ended(NOW - HOUR, { tags: ['two'] }), ended(NOW)],
    }),
  );
  assert.deepEqual(
    c.tags.map((t) => t.name),
    ['one', 'two', 'alpha', 'beta', 'new', 'old', 'server-only'],
    'most at work first (a tie by the newest end, then by name), then by the last end',
  );
  assert.deepEqual(c.tags[0], { name: 'one', atWork: 3, total: 3, lastAt: 0 });
  assert.deepEqual(c.tags[1], { name: 'two', atWork: 2, total: 3, lastAt: NOW - HOUR }, 'a second tag adds no chip of its own to its job');
  assert.deepEqual(c.tags[4], { name: 'new', atWork: 0, total: 2, lastAt: NOW - MIN });
  assert.deepEqual(c.untagged, { atWork: 1, total: 2 });
  assert.deepEqual(tagChips(list()), { tags: [], untagged: { atWork: 0, total: 0 } });
}

// ---- the days of what finished
{
  const at = (day: number, hour: number) => new Date(2026, 4, day, hour).getTime();
  const days = byDay([ended(at(14, 14)), ended(at(14, 0)), ended(at(13, 23)), ended(at(12, 9)), ended(at(12, 8))], NOW);
  assert.deepEqual(
    days.map((d) => [d.label, d.jobs.length, new Date(d.day).getDate()]),
    [
      ['today', 2, 14],
      ['yesterday', 1, 13],
      ['date', 2, 12],
    ],
  );
  assert.equal(days[0].day, startOfDay(NOW));
  assert.equal(new Date(days[0].day).getHours(), 0);
  // The night the clocks go forward (where they do): yesterday is still the day before.
  assert.equal(byDay([ended(new Date(2026, 2, 8, 12).getTime())], new Date(2026, 2, 9, 0, 30).getTime())[0].label, 'yesterday');
  // A clock a little behind the server's: an end just over midnight counts as today.
  assert.equal(byDay([ended(at(15, 0))], NOW)[0].label, 'today');
  assert.equal(byDay([job({ state: 'cancelled', queuedAt: at(13, 10) })], NOW)[0].label, 'yesterday', 'no end: when it was queued');
  assert.deepEqual(byDay([], NOW), []);
}

// ---- by project
{
  const shop = { id: 'sp1', name: 'Shop website' };
  const thesis = { id: 'sp2', name: 'Thesis' };
  const fromSession = job({ session: { key: 'claude:a', title: 'Faster product search', project: shop } });
  const fromFolder = job({ project: thesis });
  const own = job({ session: { key: 'claude:b', title: 'Outline', project: shop }, project: thesis });
  const none = job({ name: 'Loose job' });
  assert.deepEqual(projectOf(fromSession), shop, 'its session’s, when the server says none');
  assert.deepEqual(projectOf(own), thesis, 'the server’s first');
  assert.equal(projectOf(none), undefined);
  assert.ok(filtering({ projects: ['sp1'] }) && filtering({ projects: NO_PROJECT }));
  assert.ok(matches(fromSession, { projects: ['sp1'] }) && !matches(fromFolder, { projects: ['sp1'] }));
  assert.ok(matches(fromFolder, { projects: ['sp1', 'sp2'] }), 'a group takes its projects');
  assert.ok(matches(none, { projects: NO_PROJECT }) && !matches(fromSession, { projects: NO_PROJECT }));
  assert.ok(matches(fromFolder, { query: 'thesis' }), 'the words look in its project too');
  assert.ok(!matches(fromSession, { projects: ['sp1'], tag: 'x' }), 'with a tag as well');
  const l = list({ running: [fromSession, fromFolder], queued: [queued({ project: thesis, estimate: est(HOUR) })], servers: [job({ kind: 'server', project: shop })], ended: [ended(NOW - HOUR, { project: thesis }), ended(NOW - HOUR)] });
  const c = projectCounts(l);
  assert.deepEqual(c.projects, [
    { id: 'sp2', name: 'Thesis', atWork: 2, total: 3 },
    { id: 'sp1', name: 'Shop website', atWork: 1, total: 2 },
  ]);
  assert.deepEqual(c.none, { atWork: 0, total: 1 });
  const only = filterList(l, { projects: ['sp2'] });
  assert.deepEqual([only.running.length, only.queued.length, only.servers.length, only.ended.length], [1, 1, 0, 1]);

  const alpha = { id: 'alpha', name: 'Alpha' };
  const beta = { id: 'beta', name: 'Beta' };
  const alphaRun1 = job({ project: alpha });
  const alphaRun2 = job({ project: alpha });
  const betaQueued1 = queued({ session: { key: 'claude:c', title: 'Beta session', project: beta } });
  const betaQueued2 = queued({ project: beta });
  const betaServer = job({ kind: 'server', project: beta });
  const alphaOld = ended(NOW - 2 * HOUR, { project: alpha });
  const betaNew = ended(NOW - MIN, { project: beta });
  const alphaNew = ended(NOW, { project: alpha });
  const loose = job({ name: 'Unassigned' });
  const looseQueued = queued({ name: 'Loose queued' });
  const looseEnded = ended(NOW - MIN);
  const grouped = groupProjects(list({
    running: [alphaRun1, loose, alphaRun2],
    queued: [betaQueued1, looseQueued, betaQueued2],
    servers: [betaServer],
    ended: [alphaOld, betaNew, alphaNew, looseEnded],
  }));
  assert.deepEqual(grouped.map((g) => g.project?.id ?? null), ['alpha', 'beta', null], 'running count, then queues, then servers, then newest end; no project last');
  assert.deepEqual(grouped[0].running, [alphaRun1, alphaRun2]);
  assert.deepEqual(grouped[0].ended, [alphaOld, alphaNew], 'finished order is preserved');
  assert.deepEqual(grouped[1].queued, [betaQueued1, betaQueued2], 'session project fallback and queue order');
  assert.deepEqual(grouped[1].servers, [betaServer]);
  assert.deepEqual(grouped[2].running, [loose]);
  assert.deepEqual(grouped[2].queued, [looseQueued]);
  assert.deepEqual(grouped[2].ended, [looseEnded], 'unassigned jobs share one group');
  assert.deepEqual(groupProjects(list({ running: [loose], ended: [looseEnded] })).map((g) => g.project), [undefined]);
}

console.log('ok');
