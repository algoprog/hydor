// OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/session/outline-test.ts && node dist/dev/outline-test.js
import assert from 'node:assert/strict';
import type { TimelineItem } from '@shared/types';
import { joinedNews } from '@shared/children';
import { noteLike, noteTitle, partsOf, runsOf, type Run } from './outline';

// A note in a few words: what it says it does next, else its sentence that introduces the step.
const titles: [string, string][] = [
  ["I'll take the before pictures with the demo copy first.", 'Take the before pictures with the demo copy first'],
  ["The demo copy has no app runs, so I'll check what the app tools can render. `app_screen` may show an app's view with real run data:", 'Check what the app tools can render'],
  ["`app_screen` is for building an app's screens, not looking at them. Finding the API route that lists app runs, to get the data from your Game finder run:", 'Finding the API route that lists app runs'],
  ["`GET /api/apps` would return all 37 full recipes, too large to read here. To see which apps you've actually run, I'll count runs per app directly in the live database, read-only:", 'Count runs per app directly in the live database, read-only'],
  ['First, the shared instruction for model steps:', 'The shared instruction for model steps'],
  ["Now the video still in the media kit, so each game's card shows its trailer's first frame before it plays:", 'The video still in the media kit'],
  ["Two problems in `total()`: tax is added to each line before the discount, and every line is rounded on its own. I'll apply the discount first and round once, at the end.", 'Apply the discount first and round once, at the end'],
  ['Both checkout tests should pass now. Running the whole suite to make sure nothing else broke.', 'Running the whole suite to make sure nothing else broke'],
  ["I'll look for recent reviews of commuter e-bikes that climb well, then compare the best few.", 'Look for recent reviews of commuter e-bikes that climb well'],
  ['Here is a short list of places that fit:', 'Here is a short list of places that fit'],
  ['Let me look at the logs.', 'Look at the logs'],
  ["**Checking the build** The build failed on the server's types.", 'Checking the build'],
  ['OK, the tests pass.', 'The tests pass'],
  ['Nothing else uses it. Good.', 'Nothing else uses it'],
  ['Θα τρέξω πρώτα τα τεστ.', 'Θα τρέξω πρώτα τα τεστ'],
  ['先运行测试，看看哪里失败。然后修复。', '先运行测试，看看哪里失败'],
  ['', ''],
];
for (const [note, want] of titles) assert.equal(noteTitle(note), want, note);

// Short notes stay in the outline while the agent works; what reads as a reply does not.
assert.equal(noteLike('Now the video still in the media kit:'), true);
assert.equal(noteLike("I'll run the tests first."), true);
assert.equal(noteLike('Done.\n\nThe tests pass now.'), false);
assert.equal(noteLike('Here is what changed:\n- the total\n- the tests'), false);
assert.equal(noteLike('| a | b |\n|---|---|'), false);
assert.equal(noteLike('x'.repeat(400)), false);
assert.equal(noteLike('```ui recipe\n{}\n```'), false);
// A tag in code is words: the note stays one.
assert.equal(noteLike('Now stopping them through `/stop/<search_id>`:'), true);
assert.equal(noteLike('It renders <details> blocks.'), false);

// Parts: a note opens one; notes in a row are one; a thought goes with the note after it; steps before any note are a part.
let n = 0;
const note = (text: string): TimelineItem => ({ kind: 'assistant', id: `a${++n}`, seq: n, text });
const tool = (name = 'Bash'): TimelineItem => ({ kind: 'tool', id: `t${++n}`, seq: n, tool: { name, title: name, category: 'command', status: 'completed' } }) as unknown as TimelineItem;
const thought = (): TimelineItem => ({ kind: 'thinking', id: `h${++n}`, seq: n, text: 'hmm', durationMs: 5000 });
{
  const w = [tool(), tool(), note('one'), tool(), thought(), note('two'), note('two more'), tool(), tool(), thought()];
  const p = partsOf(w);
  assert.deepEqual(
    p.map((x) => [x.notes.map((y) => (y as { text: string }).text), x.items.map((y) => y.kind)]),
    [
      [[], ['tool', 'tool']],
      [['one'], ['tool']],
      [['two', 'two more'], ['thinking', 'tool', 'tool', 'thinking']],
    ],
  );
  // A part keeps its id as it grows: the thought before its note.
  assert.equal(p[2].id, w[4].id);
  assert.equal(p[0].id, w[0].id);
}
{
  // A thought at the very start, then a note: one part, the thought first.
  const w = [thought(), note('start'), tool()];
  const p = partsOf(w);
  assert.equal(p.length, 1);
  assert.equal(p[0].id, w[0].id);
  assert.deepEqual(
    p[0].items.map((y) => y.kind),
    ['thinking', 'tool'],
  );
}
assert.deepEqual(partsOf([]), []);

// Runs: what reads as a reply shows in its place, between the work before and after it; short notes stay in the work.
const shape = (rs: Run[]) => rs.map((r) => (r.kind === 'said' ? `said:${r.item.id}` : r.kind === 'reply' ? `reply:${r.item.id}` : `work:${r.items.map((i) => i.id).join(',')}`));
/** A subagent's news that joined the running turn. */
const news = (text: string): TimelineItem => ({ kind: 'user', id: `n${++n}`, seq: n, text, meta: 'queued' });
const back = (ended: 'replied' | 'stopped' | 'failed' = 'replied'): TimelineItem => ({ kind: 'system', id: `s${++n}`, seq: n, level: 'info', text: 'Subagent replied', subagent: { id: 'a1', title: 'Look it up', ended, text: 'Found it.' } });
{
  // Your question, its answer (a table), a step to record it, and a closing line after it (that is the reply, not here).
  const answer = note('Settled:\n\n| Model | Size |\n|---|---|\n| crawl | small |\n\nRecording it in the plan:');
  const w = [thought(), answer, tool()];
  const r = runsOf(w);
  assert.deepEqual(shape(r), [`work:${w[0].id}`, `said:${answer.id}`, `work:${w[2].id}`]);
  // A stretch is named by its first item, so it keeps its name as it grows.
  assert.equal(r[2].id, w[2].id);
}
{
  // Short notes between steps stay in the outline, as before.
  const w = [note('Let me check the logs.'), tool(), note('Found it. Fixing the parser:'), tool()];
  assert.deepEqual(shape(runsOf(w)), [`work:${w.map((i) => i.id).join(',')}`]);
}
{
  // A long report mid-turn, then more work, then another report: each in its place.
  const a = note('x'.repeat(400));
  const b = note('Done.\n\nThe tests pass now.');
  const w = [tool(), a, tool(), tool(), b, tool()];
  assert.deepEqual(shape(runsOf(w)), [`work:${w[0].id}`, `said:${a.id}`, `work:${w[2].id},${w[3].id}`, `said:${b.id}`, `work:${w[5].id}`]);
}
{
  // The answer first, before any step (a message you sent while the agent worked, answered before it went on).
  const a = note('Yes. The context filter is its own model:\n- one\n- two');
  const w = [a, tool()];
  assert.deepEqual(shape(runsOf(w)), [`said:${a.id}`, `work:${w[1].id}`]);
}
{
  // A subagent's reply in the middle of the work splits it, as a text does, and shows in its place.
  const r1 = back();
  const r2 = back('stopped');
  const w = [tool(), r1, tool(), thought(), r2];
  const r = runsOf(w);
  assert.deepEqual(shape(r), [`work:${w[0].id}`, `reply:${r1.id}`, `work:${w[2].id},${w[3].id}`, `reply:${r2.id}`]);
  assert.equal(r[1].kind === 'reply' && r[1].item.kind === 'system' && r[1].item.subagent.ended, 'replied');
  // A plain system notice (no subagent) stays among the work.
  const plain: TimelineItem = { kind: 'system', id: 'sys', seq: 99, level: 'info', text: 'Compacted' };
  const t1 = tool();
  assert.deepEqual(shape(runsOf([t1, plain])), [`work:${t1.id},${plain.id}`]);
}
{
  // A Hydor subagent's news that came in the middle of the turn (a queued user message) cuts the work in place, as a program's
  // own subagent's reply does, whether it holds one piece of news or several.
  const w = [tool(), news('[Reply from the Hydor subagent "Count" (claude:a1, Claude Code · haiku)]\n\n42 files.'), tool(), thought(), news(`[Reply from the Hydor subagent "One" (claude:b2, Claude Code · haiku)]\n\nA.\n\n[The Hydor subagent "Two" (claude:c3) on Quick fell short: too thin. It runs again on Best.]\nStarted Hydor subagent claude:d4: x`), tool()];
  const r = runsOf(w);
  assert.deepEqual(shape(r), [`work:${w[0].id}`, `reply:${w[1].id}`, `work:${w[2].id},${w[3].id}`, `reply:${w[4].id}`, `work:${w[5].id}`]);
  assert.equal(r[1].kind === 'reply' && r[1].item.kind, 'user');
  // Runs that did not change keep their objects when the work grows.
  const again = runsOf([...w, tool()]);
  assert.equal(again[1].kind === 'reply' && (again[1] as { item: unknown }).item, w[1]);
  // A message of the person's, or a subagent's news that is not part of a running turn (it is not queued), is no run of its own.
  const mine: TimelineItem = { kind: 'user', id: 'me', seq: 98, text: 'and then?', meta: 'queued' };
  const t2 = tool();
  assert.deepEqual(shape(runsOf([t2, mine])), [`work:${t2.id},${mine.id}`]);
  const opens: TimelineItem = { kind: 'user', id: 'op', seq: 97, text: '[Reply from the Hydor subagent "Count" (claude:a1, Claude Code · haiku)]\n\nx' };
  assert.equal(joinedNews(opens), false);
  assert.equal(joinedNews(w[1]), true);
  assert.equal(joinedNews(mine), false);
}
assert.deepEqual(runsOf([]), []);

console.log('outline: ok');
