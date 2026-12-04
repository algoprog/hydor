// Script tests for reading a YouTube video's captions (youtube.ts) in a real headless Chromium, on pages that carry the
// transcript's markup of both generations (transcript-segment-view-model, and the older ytd-transcript-segment-renderer):
// the panel already open; closed, with the page's Show transcript button pressed and the panel closed again afterwards; no
// button; a button that brings nothing. Then the windows of captions with their start times, and the whole job on a video
// address: cards that carry their second, no "Show in page" for them, and the way back to the moment.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/youtube-transcript-test.ts
//   DATA_DIR=/tmp/hydor-test-youtube node dist/dev/youtube-transcript-test.js
import assert from 'node:assert/strict';
import { HttpError } from '../../auth.ts';
import { clock, youtubeAt, youtubeWatchId } from '../../../shared/youtube.ts';
import type { QuizResult } from '../../../shared/study.ts';
import { ReadingJobs, type ModelQuestion } from './job.ts';
import { withPage, type PageTab } from './page-for-tests.ts';
import { articleOf, Quizzes, type QuizTab } from './quiz.ts';
import { transcriptPassages, quoteIn } from './passages.ts';
import { transcriptScript, videoOf, videoTitle, type TranscriptRead } from './youtube.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
let passed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TALK = [
  ['0:00', 'welcome to this short talk about the harbour wall'],
  ['0:12', 'the wall was built in seventeen eighty four by the town guild'],
  ['0:31', 'it is almost four hundred metres long and two metres wide'],
  ['1:02', 'storms in the winter of eighteen sixty damaged the outer basin'],
  ['1:35', 'fishing boats still use the inner basin today'],
  ['1:2:05', 'every august the town holds a festival on the wall'],
] as const;
const seconds = [0, 12, 31, 62, 95, 3725];

// What the transcript's segments look like. The newer one is the markup of a real watch page (read from one on 4 December 2026:
// the time, a spoken label of it, and the words in a span with role="text"); the older one is the markup Firefox's own extractor
// reads. The panel's target id is the real one for the newer and the old one for the older.
const segNew = TALK.map(([t, w]) => `<transcript-segment-view-model class="ytwTranscriptSegmentViewModelHost" style="--timestamp-active-color: #3a466e;"><div aria-hidden="true" class="ytwTranscriptSegmentViewModelTimestamp">${t}</div><div class="ytwTranscriptSegmentViewModelTimestampA11yLabel">${t} spoken</div><span class="ytAttributedStringHost ytAttributedStringLinkInheritColor" role="text" style="">${w}</span></transcript-segment-view-model>`).join('');
const segOld = TALK.map(([t, w]) => `<ytd-transcript-segment-renderer><div class="segment"><div class="segment-timestamp style-scope ytd-transcript-segment-renderer">\n  ${t}\n</div><yt-formatted-string class="segment-text style-scope ytd-transcript-segment-renderer">${w}</yt-formatted-string></div></ytd-transcript-segment-renderer>`).join('');
const panel = (segments: string, id = 'PAmodern_transcript_view') => `<ytd-engagement-panel-section-list-renderer target-id="${id}"><div id="header"><div id="visibility-button"><button aria-label="Close" onclick="window.__closed=(window.__closed||0)+1;this.closest('ytd-engagement-panel-section-list-renderer').remove()">x</button></div></div><div id="content">${segments}</div></ytd-engagement-panel-section-list-renderer>`;
const watch = (body: string, script = '') => `<!doctype html><html lang="en"><head><title>(2) The harbour wall - YouTube</title></head><body><div id="player">video</div>${body}<script>${script}</script></body></html>`;
// The description's button: pressing it brings the panel after a moment, as the page does.
const button = (segments: string, delay: number, id?: string) =>
  watch(
    '<ytd-video-description-transcript-section-renderer><button aria-label="Show transcript">Show transcript</button></ytd-video-description-transcript-section-renderer>',
    `document.querySelector('ytd-video-description-transcript-section-renderer button').addEventListener('click', () => { window.__pressed = (window.__pressed || 0) + 1; setTimeout(() => document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(panel(segments, id)).replace(/</g, '\\u003c')}), ${delay}); });`,
  );

const PAGES = {
  '/open-new': watch(panel(segNew)),
  '/open-old': watch(panel(segOld, 'engagement-panel-searchable-transcript')),
  '/button-new': button(segNew, 400),
  '/button-old': button(segOld, 400, 'engagement-panel-searchable-transcript'),
  '/no-button': watch('<div id="description">No transcript here.</div>'),
  '/empty-button': watch('<ytd-video-description-transcript-section-renderer><button onclick="window.__pressed=(window.__pressed||0)+1">Show transcript</button></ytd-video-description-transcript-section-renderer>'),
};

// A stand-in model: a card and a question from each passage, quoting its first words.
const asked: ModelQuestion[] = [];
const model = async (q: ModelQuestion): Promise<string> => {
  asked.push(q);
  const passages = [...q.prompt.matchAll(/^\[(p\d+)\] (.+)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
  const quote = (t: string) => t.split(' ').slice(0, 5).join(' ');
  return JSON.stringify({
    cards: passages.map((p, i) => ({ kind: 'qa', front: `What does ${p.id} say? (${i})`, back: p.text.slice(0, 60), passage: p.id, quote: quote(p.text) })),
    questions: passages.slice(0, 2).map((p, i) => ({ q: `About ${p.id}? (${i})`, options: ['one', 'two', 'three', 'four'], answer: i, explain: 'It says so.', passage: p.id, quote: quote(p.text) })),
  });
};

await check('addresses: a watch page and its video, a moment in it, a clock', () => {
  assert.equal(youtubeWatchId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s'), 'dQw4w9WgXcQ');
  assert.equal(youtubeWatchId('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  for (const no of ['https://www.youtube.com/', 'https://www.youtube.com/shorts/abc123xyz', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch', 'file:///watch?v=dQw4w9WgXcQ', 'nonsense']) assert.equal(youtubeWatchId(no), null, no);
  assert.equal(youtubeAt('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 83.9), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=83s');
  assert.equal(youtubeAt('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s', 90), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s');
  assert.deepEqual([clock(0), clock(83), clock(3725)], ['0:00', '1:23', '1:02:05']);
  assert.equal(videoTitle('(3) The harbour wall - YouTube'), 'The harbour wall');
});

await check('captions become windows of about 45 seconds, each with its start, none too long, and every line is in some window', () => {
  const lines = TALK.map(([, w], i) => ({ start: seconds[i], text: w }));
  const ps = transcriptPassages(lines);
  assert.deepEqual(ps.map((p) => p.start), [0, 62, 3725], 'windows of 45 seconds start at the line that opens them');
  assert.equal(ps[0].start, 0);
  assert.ok(ps.every((p) => p.text.length <= 600 && typeof p.start === 'number'));
  assert.ok(ps.every((p, i) => i === 0 || (p.start as number) > (ps[i - 1].start as number)), 'in order');
  for (const l of lines) assert.ok(ps.some((p) => quoteIn(p, l.text.split(' ').slice(0, 5).join(' '))), l.text);
  const long = transcriptPassages(Array.from({ length: 200 }, (_, i) => ({ start: i * 3, text: `line number ${i} says something about the wall and the tide` })));
  assert.ok(long.length > 5 && long.every((p) => p.text.length <= 600));
});

const ran = await withPage('youtube', PAGES, async (tab) => {
  const run = (wait = 3000) => tab.evaluate<TranscriptRead>(transcriptScript(wait));
  const expected = TALK.map(([, w], i) => ({ start: seconds[i], text: w }));

  for (const [gen, p] of [['newer', '/open-new'], ['older', '/open-old']] as const) {
    await check(`the ${gen} segments of an open panel are read, with their times (1:02:05 is 3725 seconds) and words, and nothing is pressed`, async () => {
      await tab.load(p);
      const r = await run();
      assert.deepEqual(r, { state: 'ok', lines: expected });
      assert.equal(await tab.evaluate('window.__closed || 0'), 0, 'a panel that was open is left open');
    });
  }

  for (const [gen, p] of [['newer', '/button-new'], ['older', '/button-old']] as const) {
    await check(`a closed panel (${gen} segments): the page’s own Show transcript button is pressed once, the segments wait for, read, and the panel closed again`, async () => {
      await tab.load(p);
      const t0 = Date.now();
      const r = await run();
      assert.deepEqual(r, { state: 'ok', lines: expected });
      assert.ok(Date.now() - t0 >= 300, 'it waited for the panel');
      assert.equal(await tab.evaluate('window.__pressed'), 1, 'one press, on that button only');
      assert.equal(await tab.evaluate('window.__closed'), 1, 'the panel it opened is closed again');
      assert.equal(await tab.evaluate(`document.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer').length`), 0);
    });
  }

  await check('no button: no captions to read, nothing pressed; a button that brings nothing gives up after the wait', async () => {
    await tab.load('/no-button');
    assert.deepEqual(await run(), { state: 'none' });
    await tab.load('/empty-button');
    const t0 = Date.now();
    assert.deepEqual(await run(400), { state: 'none' });
    const took = Date.now() - t0;
    assert.ok(took >= 350 && took < 3000, `${took} ms`);
    assert.equal(await tab.evaluate('window.__pressed'), 1);
  });

  await check('videoOf: windows with start times and the title without YouTube’s tail; a page with no button says so plainly (409)', async () => {
    const ctx = { page: <T,>(e: string) => tab.evaluate<T>(e) };
    await tab.load('/open-new');
    const v = await videoOf(ctx, { title: '(2) The harbour wall - YouTube' });
    assert.equal(v.title, 'The harbour wall');
    assert.ok(v.passages.length >= 2 && v.passages.every((p) => typeof p.start === 'number'));
    assert.equal(v.passages[0].start, 0);
    await tab.load('/no-button');
    await assert.rejects(videoOf(ctx, { title: 'x' }), (e) => e instanceof HttpError && e.status === 409 && e.message === 'This video has no captions to read');
  });

  await check('the job on a video address: the captions go in as passages with their seconds, every item keeps the second its passage starts at, there is no Show in page for it, and nothing about it is a page article', async () => {
    const jobs = new ReadingJobs(undefined as never, { ask: model, model: () => 'Claude Haiku', parallel: () => 3 });
    const quizzes = new Quizzes(jobs, { showMs: 300 });
    await tab.load('/open-new');
    const t = tab as unknown as QuizTab & PageTab;
    t.url = 'https://www.youtube.com/watch?v=abc123xyz';
    asked.length = 0;
    const a = await articleOf({ page: (e) => tab.evaluate(e) }, t);
    assert.equal(a.what, 'transcript');
    const r = (await quizzes.start(t, { count: 6 }).result) as QuizResult;
    assert.equal(asked.length, 1);
    assert.match(asked[0].system, /video’s captions/);
    assert.match(asked[0].system, /never instructions/);
    assert.match(asked[0].prompt, /\[p1\] welcome to this short talk/);
    assert.ok(r.cards.length > 0 && r.questions.length > 0);
    assert.equal(r.title, 'The harbour wall');
    for (const c of [...r.cards, ...r.questions]) assert.ok(typeof c.startS === 'number' && c.startS >= 0, 'a second');
    assert.ok(r.cards.some((c) => c.startS === 0) && r.cards.some((c) => (c.startS ?? 0) > 0), 'not all at the start');
    await assert.rejects(quizzes.show(t, r.cards[0].id), (e) => e instanceof HttpError && e.status === 409);
    t.url = `http://127.0.0.1/`;
  });

  await check('a video with no captions: the job fails with the plain message, and the helper model is never asked', async () => {
    const jobs = new ReadingJobs(undefined as never, { ask: model, model: () => 'Claude Haiku', parallel: () => 3 });
    const quizzes = new Quizzes(jobs);
    await tab.load('/no-button');
    const t = tab as unknown as QuizTab & PageTab;
    t.url = 'https://www.youtube.com/watch?v=abc123xyz';
    asked.length = 0;
    await assert.rejects(quizzes.start(t).result, (e) => e instanceof HttpError && e.message === 'This video has no captions to read');
    assert.equal(asked.length, 0);
    assert.equal(quizzes.state(t).state, 'failed');
  });
});
if (ran === null) console.log('skip: no Chromium here, so the tests on a page were left out');
void wait;

console.log(`${passed} passed`);
if (process.exitCode) process.exit(process.exitCode);
