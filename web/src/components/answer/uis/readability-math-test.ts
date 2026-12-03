// Script test for the readability maths (readability-math.ts): the formulas against hand-worked values, syllables of
// common words, sentences and passive voice. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/readability-math-test.ts && node dist/dev/readability-math-test.js
import assert from 'node:assert/strict';
import { analyze, easeBand, fleschEase, fleschKincaid, gunningFog, looksEnglish, passiveRanges, smog, syllables } from './readability-math';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};
const near = (a: number | null, b: number, tol = 1e-6) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('the formulas, worked by hand', () => {
  // 100 words, 5 sentences, 140 syllables, 10 hard words
  near(fleschEase(100, 5, 140), 206.835 - 1.015 * 20 - 84.6 * 1.4);
  near(fleschEase(100, 5, 140), 68.095);
  near(fleschKincaid(100, 5, 140), 8.73);
  near(gunningFog(100, 5, 10), 12);
  near(smog(10, 30), 1.043 * Math.sqrt(10) + 3.1291);
  near(smog(10, 15), 1.043 * Math.sqrt(20) + 3.1291);
  assert.equal(fleschEase(0, 0, 0), null);
});

test('syllables of common words', () => {
  const words: Record<string, number> = {
    a: 1, the: 1, cat: 1, make: 1, makes: 1, jumped: 1, played: 1, wanted: 2, needed: 2, reading: 2, table: 2, simple: 2, people: 2, water: 2, happy: 2,
    sentence: 2, hospital: 3, banana: 3, beautiful: 3, important: 3, understand: 3, information: 4, readability: 5, university: 5, communication: 5,
    boxes: 2, places: 2, studies: 2, cities: 2, media: 3, period: 3, serious: 3, question: 2, nation: 2, vision: 2, official: 3, create: 2, created: 3,
    beyond: 2, player: 2, business: 2, every: 2, different: 3, computer: 3, quality: 3, queue: 1, through: 1, strength: 1, "don't": 1, "well-known": 2,
  };
  const wrong = Object.entries(words).filter(([w, n]) => syllables(w.replace('well-known', 'wellknown')) !== n).map(([w, n]) => `${w}: ${syllables(w)} not ${n}`);
  assert.deepEqual(wrong, []);
});

test('the cat sat on the mat: 116.1 and −1.45', () => {
  const a = analyze('The cat sat on the mat.');
  assert.equal(a.words, 6);
  assert.equal(a.sentences.length, 1);
  assert.equal(a.syllables, 6);
  near(a.flesch, 116.145);
  near(a.grade, 0.39 * 6 + 11.8 - 15.59);
  assert.equal(a.hard, 0);
});

test('sentences: abbreviations, initials, decimals, quotes, questions', () => {
  assert.equal(analyze('Mr. Smith went to Washington. He liked it!').sentences.length, 2);
  assert.equal(analyze('It costs 3.5 dollars. Is that fine? Yes.').sentences.length, 3);
  assert.equal(analyze('J. K. Rowling wrote it. See e.g. page 4 for more.').sentences.length, 2);
  assert.equal(analyze('He said “stop.” Then he left.').sentences.length, 2);
  assert.equal(analyze('Wait... what? Nothing happened.').sentences.length, 3);
  assert.equal(analyze('No end punctuation here').sentences.length, 1);
});

test('paragraphs, headings and list items are sentences of their own', () => {
  const a = analyze('# A title\n\nFirst paragraph here. It has two sentences.\n\nSecond paragraph.\n- one thing\n- another thing\n');
  assert.equal(a.sentences.length, 6);
  assert.equal(a.paragraphs.length, 3);
  assert.equal(a.paragraphs[1].sentences, 2);
});

test('offsets point at the words', () => {
  const t = 'Dogs bark. Birds sing loudly.';
  const a = analyze(t);
  for (const s of a.sentences) for (const w of s.words) assert.equal(t.slice(w.start, w.end), w.text);
  assert.equal(t.slice(a.sentences[1].start, a.sentences[1].end).trim(), 'Birds sing loudly.');
});

test('hard words: three syllables, not names, compounds or a suffix’s third', () => {
  const a = analyze('The government created a wonderful opportunity in Washington for well-known international organisations.');
  const hard = a.sentences[0].words.filter((w) => w.hard).map((w) => w.text);
  // government (3: gov-ern-ment), wonderful (3), opportunity (5), international (5), organisations (5);
  // created (3, but -ed makes the third), Washington (a name), well-known (a compound)
  assert.deepEqual(hard, ['government', 'wonderful', 'opportunity', 'international', 'organisations']);
});

test('long sentences are over 25 words', () => {
  const short = 'One two three four five six seven eight nine ten.';
  const long = Array.from({ length: 26 }, (_, i) => `word${i}`).join(' ') + '.';
  const a = analyze(`${short} ${long} ${short}`);
  assert.deepEqual(a.long, [1]);
});

test('passive voice: be, an adverb at most, a participle', () => {
  const find = (t: string) => {
    const ws = [...t.matchAll(/[A-Za-z']+/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length }));
    return passiveRanges(ws).map(([s, e]) => t.slice(s, e));
  };
  assert.deepEqual(find('The report was written by the team.'), ['was written']);
  assert.deepEqual(find('Mistakes were quickly corrected.'), ['were quickly corrected']);
  assert.deepEqual(find('The bug has been fixed and the files are deleted.'), ['been fixed', 'are deleted']);
  assert.deepEqual(find('She is tired and was excited.'), []);
  assert.deepEqual(find('The dog barked at the mailman.'), []);
  assert.deepEqual(find('It is what it is.'), []);
  assert.deepEqual(find('The decision was made.'), ['was made']);
});

test('a paragraph’s grade is its own', () => {
  const easy = 'The cat sat on the mat. The dog ran to the log.';
  const hard = 'Organisational transformation necessitates comprehensive institutional communication. Understanding interdisciplinary methodologies requires considerable intellectual dedication.';
  const a = analyze(`${easy}\n\n${hard}`);
  assert.equal(a.paragraphs.length, 2);
  assert.ok(a.paragraphs[0].grade! < 2);
  assert.ok(a.paragraphs[1].grade! > 15);
});

test('reading and speaking time from the word count', () => {
  const a = analyze(Array.from({ length: 238 }, () => 'word').join(' ') + '.');
  near(a.readMinutes, 1);
  near(a.speakMinutes, 238 / 150);
});

test('bands for the reading ease', () => {
  assert.equal(easeBand(95), 'very-easy');
  assert.equal(easeBand(65), 'plain');
  assert.equal(easeBand(35), 'difficult');
  assert.equal(easeBand(10), 'very-difficult');
  assert.equal(easeBand(null), null);
});

test('English or not', () => {
  assert.equal(looksEnglish('The cat sat on the mat and the dog was in the garden with the children.'), true);
  assert.equal(looksEnglish('Η γάτα κάθεται στο χαλί και ο σκύλος τρέχει στον κήπο με τα παιδιά.'), false);
  assert.equal(looksEnglish('El gato se sienta en la alfombra y el perro corre por el jardín con los niños.'), false);
  assert.equal(looksEnglish('Hi'), true);
});

test('an empty text is nothing, not an error', () => {
  const a = analyze('   \n\n');
  assert.equal(a.words, 0);
  assert.equal(a.flesch, null);
  assert.equal(a.sentences.length, 0);
});

console.log(`${passed}/${total} passed`);
