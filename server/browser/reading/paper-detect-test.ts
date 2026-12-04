// Script tests for Paper mode's recognising (paper-detect.ts): saved pages as the big homes of papers write them (each read
// by the page script in a real headless Chromium, skipped when there is none, then judged with its real address), pages
// that only look like one, and the addresses that say it alone. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/paper-detect-test.ts && DATA_DIR=/tmp/hydor-reading-t node dist/dev/paper-detect-test.js
import assert from 'node:assert/strict';
import { withPage } from './page-for-tests.ts';
import { detectPaper, doiInAddress, knownAddress, paperProbeScript, type PaperProbe } from './paper-detect.ts';

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};

const meta = (pairs: [string, string][]) => pairs.map(([n, c]) => `<meta name="${n}" content="${c.replace(/"/g, '&quot;')}">`).join('\n');
const page = (title: string, head: string, body = '<h1>A page</h1>') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>\n${head}\n</head><body>${body}</body></html>`;
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

const PAGES = {
  '/nature': page(
    'Highly accurate protein structure prediction with AlphaFold | Nature',
    meta([
      ['citation_journal_title', 'Nature'],
      ['citation_title', 'Highly accurate protein structure prediction with AlphaFold'],
      ['citation_author', 'Jumper, John'],
      ['citation_author', 'Evans, Richard'],
      ['citation_author', 'Hassabis, Demis'],
      ['citation_publication_date', '2021/08'],
      ['citation_online_date', '2021/07/15'],
      ['citation_doi', '10.1038/s41586-021-03819-2'],
      ['citation_pdf_url', 'https://www.nature.com/articles/s41586-021-03819-2.pdf'],
      ['dc.identifier', 'doi:10.1038/s41586-021-03819-2'],
      ['dc.description', 'Proteins are essential to life.'],
    ]) + ld({ '@context': 'https://schema.org', mainEntity: { '@type': 'ScholarlyArticle', headline: 'Highly accurate protein structure prediction with AlphaFold', datePublished: '2021-07-15' } }),
  ),
  '/arxiv': page(
    '[1706.03762] Attention Is All You Need',
    meta([
      ['citation_title', 'Attention Is All You Need'],
      ['citation_author', 'Vaswani, Ashish'],
      ['citation_author', 'Shazeer, Noam'],
      ['citation_date', '2017/06/12'],
      ['citation_online_date', '2023/08/02'],
      ['citation_pdf_url', 'http://arxiv.org/pdf/1706.03762'],
      ['citation_arxiv_id', '1706.03762'],
      ['citation_abstract', 'The dominant sequence transduction models are based on complex networks.'],
    ]),
  ),
  '/acl': page(
    'BERT: Pre-training of Deep Bidirectional Transformers - ACL Anthology',
    meta([
      ['citation_title', 'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding'],
      ['citation_author', 'Devlin, Jacob'],
      ['citation_author', 'Chang, Ming-Wei'],
      ['citation_conference_title', 'Proceedings of NAACL-HLT 2019'],
      ['citation_publication_date', '2019/6'],
      ['citation_pdf_url', 'https://aclanthology.org/N19-1423.pdf'],
      ['citation_doi', '10.18653/v1/N19-1423'],
    ]),
  ),
  '/openreview': page(
    'An Image is Worth 16x16 Words | OpenReview',
    meta([
      ['citation_title', 'An Image is Worth 16x16 Words'],
      ['citation_author', 'Alexey Dosovitskiy'],
      ['citation_author', 'Lucas Beyer'],
      ['citation_online_date', '2021/01/12'],
      ['citation_conference_title', 'International Conference on Learning Representations'],
      ['citation_pdf_url', 'https://openreview.net/pdf?id=YicbFdNTTy'],
    ]),
  ),
  '/biorxiv': page(
    'A SARS-CoV-2 protein interaction map | bioRxiv',
    meta([
      ['DC.Title', 'A SARS-CoV-2 protein interaction map reveals targets'],
      ['DC.Contributor', 'x'],
      ['citation_title', 'A SARS-CoV-2 protein interaction map reveals targets'],
      ['citation_author', 'David E. Gordon'],
      ['citation_publication_date', '2020/01/01'],
      ['citation_doi', '10.1101/2020.03.22.002386'],
    ]),
  ),
  '/dublin': page(
    'Tides of the Aegean',
    meta([
      ['DC.title', 'Tides of the Aegean: a century of records'],
      ['DC.creator', 'Papadopoulou, Eleni'],
      ['DC.creator', 'Nikolaidis, Kostas'],
      ['DC.date', '2019-04-01'],
      ['DC.identifier', 'https://doi.org/10.5555/aegean.2019.44'],
      ['DC.description', 'A century of tide records.'],
    ]),
  ),
  '/blog': page(
    'My week by the sea',
    meta([
      ['DC.title', 'My week by the sea'],
      ['DC.creator', 'A. Blogger'],
      ['DC.date', '2024-05-02'],
    ]),
  ),
  '/news': page(
    'Harbour works to start | The Gazette',
    '<meta property="og:title" content="Harbour works to start"><meta property="og:type" content="article">' + meta([['author', 'Maria Keller'], ['date', '2025-01-01']]) + ld({ '@type': 'NewsArticle', headline: 'Harbour works to start', author: { name: 'Maria Keller' } }),
    '<article><h1>Harbour works to start</h1><p>The council voted on Tuesday. A study (doi:10.1000/xyz123) is quoted.</p></article>',
  ),
};

/** The real addresses of the saved pages. */
const AT: Record<keyof typeof PAGES, string> = {
  '/nature': 'https://www.nature.com/articles/s41586-021-03819-2',
  '/arxiv': 'https://arxiv.org/abs/1706.03762v7',
  '/acl': 'https://aclanthology.org/N19-1423/',
  '/openreview': 'https://openreview.net/forum?id=YicbFdNTTy',
  '/biorxiv': 'https://www.biorxiv.org/content/10.1101/2020.03.22.002386v3.full',
  '/dublin': 'https://repository.example.edu/handle/123/456',
  '/blog': 'https://blog.example.com/2024/05/my-week',
  '/news': 'https://gazette.example.com/harbour',
};

async function main() {
  await check('addresses: arXiv, ACL Anthology, OpenReview, bioRxiv and medRxiv are known by theirs alone', () => {
    assert.deepEqual(knownAddress('https://arxiv.org/pdf/2005.11401v4.pdf'), { arxiv: '2005.11401', venue: 'arXiv', url: 'https://arxiv.org/abs/2005.11401', pdf: 'https://arxiv.org/pdf/2005.11401' });
    assert.equal(knownAddress('https://arxiv.org/html/hep-th/9901001')?.arxiv, 'hep-th/9901001');
    assert.equal(knownAddress('https://aclanthology.org/2020.acl-main.703.pdf')?.pdf, 'https://aclanthology.org/2020.acl-main.703.pdf');
    assert.equal(knownAddress('https://openreview.net/pdf?id=YicbFdNTTy')?.url, 'https://openreview.net/forum?id=YicbFdNTTy');
    assert.equal(knownAddress('https://www.medrxiv.org/content/10.1101/2021.01.02.21249157v2.full.pdf')?.doi, '10.1101/2021.01.02.21249157');
    for (const url of ['https://arxiv.org/list/cs.IR/recent', 'https://arxiv.org/', 'https://aclanthology.org/venues/acl/', 'https://openreview.net/group?id=ICLR', 'https://www.biorxiv.org/search/tides', 'file:///home/x/arxiv.org/abs/1706.03762'])
      assert.equal(knownAddress(url), null, url);
  });

  await check('addresses: a DOI in the path counts, one in a search’s query does not', () => {
    assert.equal(doiInAddress('https://dl.acm.org/doi/10.1145/3397271.3401075'), '10.1145/3397271.3401075');
    assert.equal(doiInAddress('https://dl.acm.org/doi/pdf/10.1145/3397271.3401075'), '10.1145/3397271.3401075');
    assert.equal(doiInAddress('https://onlinelibrary.wiley.com/doi/10.1002/asi.24750/abstract'), '10.1002/asi.24750');
    assert.equal(doiInAddress('https://scholar.google.com/scholar?q=10.1145/3397271.3401075'), '');
    assert.equal(doiInAddress('https://example.com/prices/10.99/tickets'), '');
  });

  await check('a PDF whose address holds a DOI is a paper, by the address alone; a PDF without one is not', () => {
    const probe = (url: string): PaperProbe => ({ url, title: '', contentType: 'application/pdf', metas: [], scholarly: [] });
    const found = detectPaper(probe('https://link.springer.com/content/pdf/10.1007/s11263-015-0816-y.pdf'));
    assert.deepEqual([found?.record.doi, found?.record.pdf, found?.record.title], ['10.1007/s11263-015-0816-y', 'https://link.springer.com/content/pdf/10.1007/s11263-015-0816-y.pdf', '']);
    assert.equal(detectPaper(probe('https://example.com/menu.pdf')), null);
  });

  await withPage('paper-detect', PAGES, async (tab) => {
    const detect = async (path: keyof typeof PAGES) => {
      await tab.load(path);
      const probe = await tab.evaluate<PaperProbe>(paperProbeScript());
      return detectPaper({ ...probe, url: AT[path] });
    };

    await check('a Nature-style page with Highwire tags: the whole record, authors "Given Family"', async () => {
      const f = (await detect('/nature'))!;
      const r = f.record;
      assert.equal(r.title, 'Highly accurate protein structure prediction with AlphaFold');
      assert.deepEqual(r.authors, ['John Jumper', 'Richard Evans', 'Demis Hassabis']);
      assert.deepEqual([r.year, r.venue, r.doi, r.pdf, r.abstract], ['2021', 'Nature', '10.1038/s41586-021-03819-2', 'https://www.nature.com/articles/s41586-021-03819-2.pdf', 'Proteins are essential to life.']);
      assert.deepEqual(f.signs, ['tags', 'pdf', 'venue', 'jsonld', 'doi']);
    });

    await check('an arXiv abstract: its id, its year of first posting, its own address', async () => {
      const r = (await detect('/arxiv'))!.record;
      assert.deepEqual([r.title, r.arxiv, r.year, r.venue, r.url, r.doi], ['Attention Is All You Need', '1706.03762', '2017', 'arXiv', 'https://arxiv.org/abs/1706.03762', '']);
      assert.deepEqual(r.authors, ['Ashish Vaswani', 'Noam Shazeer']);
      assert.match(r.abstract, /sequence transduction/);
    });

    await check('an ACL Anthology page', async () => {
      const r = (await detect('/acl'))!.record;
      assert.deepEqual([r.year, r.venue, r.doi, r.pdf, r.url], ['2019', 'Proceedings of NAACL-HLT 2019', '10.18653/v1/N19-1423', 'https://aclanthology.org/N19-1423.pdf', 'https://aclanthology.org/N19-1423/']);
    });

    await check('an OpenReview forum', async () => {
      const r = (await detect('/openreview'))!.record;
      assert.deepEqual([r.title, r.year, r.url, r.pdf, r.doi], ['An Image is Worth 16x16 Words', '2021', 'https://openreview.net/forum?id=YicbFdNTTy', 'https://openreview.net/pdf?id=YicbFdNTTy', '']);
      assert.deepEqual(r.authors, ['Alexey Dosovitskiy', 'Lucas Beyer']);
    });

    await check('a bioRxiv page: its DOI, and the version’s full PDF', async () => {
      const r = (await detect('/biorxiv'))!.record;
      assert.deepEqual([r.doi, r.venue, r.year, r.pdf], ['10.1101/2020.03.22.002386', 'bioRxiv', '2020', 'https://www.biorxiv.org/content/10.1101/2020.03.22.002386v3.full.pdf']);
    });

    await check('a Dublin Core only page with a DOI', async () => {
      const r = (await detect('/dublin'))!.record;
      assert.deepEqual([r.title, r.year, r.doi, r.url], ['Tides of the Aegean: a century of records', '2019', '10.5555/aegean.2019.44', 'https://doi.org/10.5555/aegean.2019.44']);
      assert.deepEqual(r.authors, ['Eleni Papadopoulou', 'Kostas Nikolaidis']);
      assert.equal(r.venue, '', 'nothing is guessed');
    });

    await check('no chip: a blog with Dublin Core tags and nothing more, and an ordinary article that only quotes a DOI', async () => {
      assert.equal(await detect('/blog'), null);
      assert.equal(await detect('/news'), null);
    });
  });
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
