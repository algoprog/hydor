// Makes server/study/fsrs-fixture.json: review sequences run through ts-fsrs 5.x itself, for study-test.ts to hold
// server/study/fsrs.ts to. ts-fsrs is not a dependency of the app: install it in a scratch folder and run this from there.
//   mkdir /tmp/hydor-quiz-fsrs-ref && cd /tmp/hydor-quiz-fsrs-ref && npm init -y && npm install ts-fsrs@5
//   node <repo>/scripts/study-fsrs/make-fixture.mjs <repo>/server/study/fsrs-fixture.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(`${process.cwd()}/`);
const { createEmptyCard, fsrs, State } = require('ts-fsrs');
const version = JSON.parse(fs.readFileSync(`${process.cwd()}/node_modules/ts-fsrs/package.json`, 'utf8')).version;

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
let seed = 20261204;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const T0 = Date.UTC(2026, 0, 5, 9, 30, 0);

/** How the next review is timed: from the card's due time, or as a gap after the last review. */
const WHEN = {
  due: (c) => c.due.getTime(),
  early: (c, at) => Math.max(at + 60_000, at + Math.floor((c.due.getTime() - at) * (0.3 + rand() * 0.5))),
  late: (c) => c.due.getTime() + Math.floor(rand() * 20 * DAY) + HOUR,
  same: (c, at) => at + Math.floor(1 + rand() * 40) * MIN,
  next: (c, at) => at + DAY + Math.floor(rand() * 5 * HOUR),
  wild: (c, at) => at + pick([MIN, 5 * MIN, HOUR, 3 * HOUR, 9 * HOUR, DAY, 2 * DAY, 11 * DAY, 90 * DAY, 400 * DAY]) + Math.floor(rand() * HOUR),
};

const plans = [];
const add = (name, grades, whens, start = T0) => plans.push({ name, grades, whens, start });
const rep = (x, n) => Array.from({ length: n }, () => x);
// New cards, on time.
for (const g of [1, 2, 3, 4]) add(`new ${g} then good on time`, [g, ...rep(3, 11)], rep('due', 12));
add('all easy on time', rep(4, 12), rep('due', 12));
add('all hard on time', rep(2, 12), rep('due', 12));
// Lapses.
add('good good good again good', [3, 3, 3, 3, 3, 1, 3, 3, 3, 3], rep('due', 10));
add('two lapses in a row', [3, 3, 3, 3, 1, 1, 3, 3, 3], rep('due', 9));
add('lapse after easy streak', [4, 4, 4, 4, 1, 3, 3, 3], rep('due', 8));
add('hard then again then easy', [3, 3, 2, 3, 1, 4, 4, 3], rep('due', 8));
// Early and late.
add('all early', [3, 3, 3, 3, 3, 3, 3, 3], ['due', ...rep('early', 7)]);
add('all late', [3, 3, 3, 3, 3, 3, 3, 3], ['due', ...rep('late', 7)]);
add('late then lapse', [3, 3, 3, 1, 3, 3], ['due', 'late', 'late', 'late', 'due', 'due']);
add('early hard and easy', [3, 3, 2, 4, 2, 4, 3], ['due', 'due', 'early', 'early', 'early', 'early', 'early']);
// Same day.
add('same day goods', [3, 3, 3, 3, 3, 3], ['due', 'same', 'same', 'same', 'same', 'same']);
add('same day mixed grades', [1, 2, 3, 4, 1, 2, 3, 4, 3, 3], ['due', 'same', 'same', 'same', 'same', 'same', 'same', 'same', 'same', 'same']);
add('same day after graduation', [3, 3, 3, 3, 1, 3, 2, 3, 4], ['due', 'due', 'due', 'due', 'same', 'same', 'same', 'same', 'same']);
add('learning steps ladder', [3, 3, 3, 3], rep('due', 4));
add('hard in learning forever', rep(2, 8), rep('due', 8));
add('again in learning forever', rep(1, 8), rep('due', 8));
add('next day after new', [3, 3, 3, 3, 3], ['due', 'next', 'next', 'next', 'next']);
// Across UTC midnight: the start is just before it.
add('over midnight', [3, 3, 2, 3, 4, 3], ['due', 'same', 'due', 'due', 'due', 'due'], Date.UTC(2026, 2, 8, 23, 50, 0));
add('over midnight next day', [3, 3, 3, 3, 1, 3], ['due', 'next', 'next', 'next', 'next', 'next'], Date.UTC(2026, 5, 30, 23, 59, 30));
// Random grades and gaps.
for (let i = 0; i < 8; i++) {
  const n = 8 + Math.floor(rand() * 10);
  const grades = Array.from({ length: n }, () => pick([1, 2, 3, 3, 3, 4]));
  const whens = Array.from({ length: n }, () => pick(['due', 'due', 'early', 'late', 'same', 'next', 'wild']));
  add(`random ${i + 1}`, grades, whens, T0 + Math.floor(rand() * 200) * DAY + Math.floor(rand() * DAY));
}

const f = fsrs({ request_retention: 0.9 });
const out = [];
for (const p of plans) {
  let card = createEmptyCard(new Date(p.start));
  let at = p.start;
  const steps = [];
  p.grades.forEach((grade, i) => {
    const when = i === 0 ? p.start : Math.max(at, WHEN[p.whens[i]](card, at));
    const r = f.next(card, new Date(when), grade);
    card = r.card;
    at = when;
    steps.push({
      at: when,
      grade,
      due: r.card.due.getTime(),
      state: r.card.state,
      stability: r.card.stability,
      difficulty: r.card.difficulty,
      elapsedDays: r.card.elapsed_days,
      scheduledDays: r.card.scheduled_days,
      reps: r.card.reps,
      lapses: r.card.lapses,
      learningSteps: r.card.learning_steps,
      lastReview: r.card.last_review.getTime(),
    });
  });
  out.push({ name: p.name, start: p.start, steps });
}
if (out.some((s) => s.steps.some((x) => !Number.isFinite(x.due)))) throw new Error('a due time is not a time');
const states = new Set(out.flatMap((s) => s.steps.map((x) => x.state)));
if (states.size !== 3) throw new Error(`the sequences reach states ${[...states]} only`);
fs.writeFileSync(process.argv[2], `${JSON.stringify({ made: `ts-fsrs ${version}, fsrs({ request_retention: 0.9 }), default parameters and steps`, State: { New: State.New, Learning: State.Learning, Review: State.Review, Relearning: State.Relearning }, sequences: out }, null, 1)}\n`);
console.log(`${out.length} sequences, ${out.reduce((n, s) => n + s.steps.length, 0)} reviews, ts-fsrs ${version}`);
