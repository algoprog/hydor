// Script tests for You have these (paper-match.ts) and the citation formats (paper-cite.ts): a paper matches itself, a
// close one comes above the floor and an unrelated one does not. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/paper-match-test.ts && node dist/dev/paper-match-test.js
import assert from 'node:assert/strict';
import type { Paper } from '../../papers/bib.ts';
import type { PaperList, PaperRow } from '../../papers/list.ts';
import type { PaperRecord } from '../../papers/resolve.ts';
import { apaAuthors, apaOf, bibtexOf } from './paper-cite.ts';
import { closeness, FLOOR, MOST, paperMatches } from './paper-match.ts';

let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

const rows = (...papers: Partial<Paper>[]): PaperList => {
  const all = papers.map((p, i) => ({ id: `r${i}`, createdAt: i, updatedAt: i, ...p }) as PaperRow);
  return { app: 'tpl:reading-list', all: () => all, add: () => assert.fail('matching writes nothing'), update: () => assert.fail('matching writes nothing') };
};

const DPR = 'Dense Passage Retrieval for Open-Domain Question Answering';

test('a paper matches itself: by DOI, by arXiv id, or by its title and year', () => {
  const list = rows({ title: 'Dense passage retrieval for open-domain question answering', year: 2020 }, { title: 'Another name entirely', doi: '10.18653/v1/2020.emnlp-main.550' }, { title: 'A third', arxiv: '2004.04906' });
  assert.equal(paperMatches(list, { title: DPR, year: 2020 }).same?.id, 'r0');
  assert.equal(paperMatches(list, { title: 'The same by its DOI', doi: '10.18653/V1/2020.EMNLP-MAIN.550' }).same?.id, 'r1');
  assert.equal(paperMatches(list, { title: 'The same by its id', arxiv: '2004.04906v3' }).same?.id, 'r2');
  assert.deepEqual(paperMatches(list, { title: DPR, year: 2020 }).close.map((r) => r.id), [], 'the same one is not listed as close');
  assert.equal(closeness(DPR, DPR), 1);
});

test('a close one comes above the floor and an unrelated one does not', () => {
  const list = rows(
    { title: 'Sparse and Dense Retrieval for Open-Domain Question Answering Compared' },
    { title: 'Passage Re-ranking with BERT' },
    { title: 'The tides of the northern Aegean over a century' },
    { title: 'A survey of deep learning methods and models' },
    { title: 'Relevance-guided supervision for passage retrieval in question answering' },
  );
  const close = paperMatches(list, { title: DPR }).close;
  assert.deepEqual(close.map((r) => r.id), ['r0', 'r4']);
  assert.ok(close.every((r) => r.score >= FLOOR));
  assert.ok(closeness(DPR, 'The tides of the northern Aegean over a century') === 0);
  assert.ok(closeness(DPR, 'A survey of deep learning methods and models') < FLOOR);
});

test('common words alone make nothing close; at most five, the closest first', () => {
  assert.ok(closeness('Deep learning models for large systems', 'A new approach using neural network models for large tasks') < FLOOR);
  const list = rows(...Array.from({ length: 9 }, (_, i) => ({ title: `Passage retrieval for question answering, part ${'x'.repeat(i + 2)}` })), { title: 'Dense passage retrieval for question answering in open domains' });
  const close = paperMatches(list, { title: DPR }).close;
  assert.equal(close.length, MOST);
  assert.equal(close[0].id, 'r9');
});

const record = (r: Partial<PaperRecord>): PaperRecord => ({ title: '', authors: [], year: '', venue: '', doi: '', arxiv: '', url: '', pdf: '', abstract: '', bibtex: '', key: '', ...r });

test('APA 7: a journal article, a preprint and a conference paper', () => {
  assert.equal(
    apaOf(record({ title: 'Highly accurate protein structure prediction with AlphaFold', authors: ['John Jumper', 'Richard Evans', 'Demis Hassabis'], year: '2021', venue: 'Nature', doi: '10.1038/s41586-021-03819-2', bibtex: '@article{jumper2021, title={Highly accurate protein structure prediction with AlphaFold}, journal={Nature}, volume={596}, number={7873}, pages={583--589}, year={2021}}' })),
    'Jumper, J., Evans, R., & Hassabis, D. (2021). Highly accurate protein structure prediction with AlphaFold. Nature, 596(7873), 583–589. https://doi.org/10.1038/s41586-021-03819-2',
  );
  assert.equal(apaOf(record({ title: 'Attention is all you need', authors: ['Ashish Vaswani'], year: '2017', venue: 'arXiv', arxiv: '1706.03762' })), 'Vaswani, A. (2017). Attention is all you need (arXiv:1706.03762). arXiv. https://doi.org/10.48550/arXiv.1706.03762');
  assert.equal(
    apaOf(record({ title: 'What is a tide?', authors: ['Jean-Pierre van der Berg', 'OpenAI Research Team'], year: '2024', venue: 'Proceedings of the Annual Meeting on Tides', url: 'https://example.org/p' })),
    'van der Berg, J.-P., & OpenAI Research Team. (2024). What is a tide? In Proceedings of the Annual Meeting on Tides. https://example.org/p',
  );
  const many = Array.from({ length: 25 }, (_, i) => `Ann Author${i}`);
  assert.ok(apaAuthors(many).endsWith('Author18, A., . . . Author24, A.'));
  assert.equal(apaOf(record({})), '');
});

test('BibTeX: a source’s own entry kept, else one made from the record', () => {
  assert.match(bibtexOf(record({ title: 'On Tides', authors: ['Ada Lovelace'], year: '1843' })), /^@misc\{lovelace1843tides,/);
  assert.match(bibtexOf(record({ title: 'On Tides', bibtex: '@article{own2020, title={On Tides}, journal={J}, year={2020}}' })), /^@article\{own2020,/);
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed}/${tests.length} passed`);
