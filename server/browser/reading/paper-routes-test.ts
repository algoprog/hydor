// Script tests for Paper mode's routes (paper.ts, paper-routes.ts), with a stand-in public web and stand-in tabs: the record
// comes from the page's tags with no request; the lookup sends the id and fills the gaps; Cited by asks OpenAlex for the
// works that cite it, and a spent allowance leaves the count; saving twice leaves one record; a PDF is read with the tab's
// sign-ins only from its own site; a project's agents get it when asked; private tabs get 409 and agents are refused. Then
// in a real headless Chromium (skipped when there is none): a PDF behind a sign-in cookie is read through the tab. Build:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/paper-routes-test.ts && DATA_DIR=/tmp/hydor-reading-t node dist/dev/paper-routes-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import type { PaperCited, PaperPanel, PaperSaved } from '../../../shared/reading.ts';
import { templateById } from '../../apps/templates.ts';
import { HttpError } from '../../auth.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { baseRows, filesDir } from '../../knowledge/store.ts';
import { appList, READING_LIST } from '../../papers/list.ts';
import type { PaperRead, readPaper } from '../../papers/resolve.ts';
import { createSpace } from '../../spaces/index.ts';
import { withPage } from './page-for-tests.ts';
import { paperRoutes } from './paper-routes.ts';
import { ALLOWANCE, Papers, sameSite, type PaperTab } from './paper.ts';
import type { PaperProbe } from './paper-detect.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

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

const dir = path.join(process.env.DATA_DIR!, `papers-${process.pid}`);
fs.mkdirSync(path.join(dir, 'project'), { recursive: true });
const db = openDb(path.join(dir, 'test.db'), { cacheMb: 8 });
const space = createSpace(db, { name: 'Thesis', folder: path.join(dir, 'project') });

const PDF = Buffer.from('%PDF-1.7\n% a very small paper\n%%EOF\n');

// ---- the stand-in web ---------------------------------------------------------------------------------------------------

const requests: string[] = [];
const reads: { paper: string; text: boolean }[] = [];
let allowance = true;
const answer = (status: number, body: unknown, type = 'application/json') => {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  return { status, url: '', type, body: b, text: () => b.toString('utf8') };
};
const fakeGet = async (url: string) => {
  requests.push(url);
  if (url.startsWith('https://api.openalex.org/works/doi:'))
    return answer(200, { id: 'https://openalex.org/W100', cited_by_count: 129705, open_access: { is_oa: true, oa_url: 'https://proceedings.neurips.cc/paper/x' }, best_oa_location: { pdf_url: 'https://proceedings.neurips.cc/paper/x.pdf', landing_page_url: 'https://proceedings.neurips.cc/paper/x' } });
  if (url.startsWith('https://api.openalex.org/works?filter=')) {
    if (!allowance) return answer(429, { error: 'Rate limit exceeded' });
    return answer(200, { results: [{ id: 'https://openalex.org/W200', doi: 'https://doi.org/10.5555/citing.1', display_name: 'A paper that <i>cites</i> it', publication_year: 2024, cited_by_count: 12, authorships: [{ author: { display_name: 'Grace Hopper' } }], primary_location: { source: { display_name: 'Journal of Citing' } } }] });
  }
  if (url === 'https://proceedings.neurips.cc/paper/x.pdf' || url === 'https://elsewhere.example.org/p.pdf') return answer(200, PDF, 'application/pdf');
  return answer(404, 'no');
};
const fakeRead: typeof readPaper = async (given, o) => {
  reads.push({ paper: given.paper!, text: o?.text !== false });
  const rec: PaperRead = { title: 'Attention Is All You Need', authors: ['Ashish Vaswani', 'Noam Shazeer'], year: '2017', venue: 'Neural Information Processing Systems', doi: '10.5555/attention', arxiv: '', url: 'https://doi.org/10.5555/attention', pdf: '', abstract: 'The dominant sequence transduction models.', bibtex: '@inproceedings{vaswani2017attention,\n  author = {Ashish Vaswani and Noam Shazeer},\n  title = {Attention Is All You Need},\n  booktitle = {Neural Information Processing Systems},\n  pages = {5998--6008},\n  year = 2017\n}\n', key: 'vaswani2017attention', found: true, kind: 'doi', source: '', parts: [], chars: 0, pages: 0, sections: [], notes: [] };
  if (o?.text !== false) return { ...rec, source: 'an open copy', parts: ['The whole text of the paper, from its open copy.'], chars: 48 };
  return rec;
};

// ---- stand-in tabs -----------------------------------------------------------------------------------------------------------

const probe = (url: string, metas: [string, string][]): PaperProbe => ({ url, title: 'A paper', contentType: 'text/html', metas, scholarly: [] });
const fetched: string[] = [];
function fakeTab(id: string, url: string, metas: [string, string][], o: Partial<PaperTab> & { pdf?: Buffer | null } = {}): PaperTab {
  return {
    targetId: id,
    url,
    title: 'A paper',
    owner: { changed: () => {} },
    evaluate: async <T>() => probe(url, metas) as T,
    readable: async () => 'The page’s own words. '.repeat(300),
    fetchBytes: async (u) => (fetched.push(u), o.pdf === undefined ? PDF : o.pdf),
    ...o,
  };
}
const TAGS: [string, string][] = [
  ['citation_title', 'Attention Is All You Need'],
  ['citation_author', 'Vaswani, Ashish'],
  ['citation_publication_date', '2017'],
  ['citation_doi', '10.5555/attention'],
  ['citation_pdf_url', 'https://papers.example.com/attention.pdf'],
];
const tab = fakeTab('t1', 'https://papers.example.com/attention', TAGS);
const cross = fakeTab('t2', 'https://blog.example.net/post', [['citation_title', 'Another paper altogether, on harbours'], ['citation_author', 'Doe, Jane'], ['citation_publication_date', '2020'], ['citation_doi', '10.5555/harbour'], ['citation_pdf_url', 'http://localhost:8790/api/secrets.pdf']]);
const priv = fakeTab('private', 'https://papers.example.com/attention', TAGS, { incognito: true, evaluate: async () => assert.fail('a private tab is not read') });
const plain = fakeTab('plain', 'https://news.example.com/story', []);
const tabs = [tab, cross, priv, plain];

let changed = 0;
let never: string[] = [];
const folder = path.join(dir, 'list-pdfs');
const papers = new Papers(db, () => tabs, { get: fakeGet as never, read: fakeRead, folder, changed: () => changed++, never: () => never });
const list = () => appList(db, READING_LIST, templateById('reading-list')?.data);

const app = Fastify();
app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
paperRoutes({ app, db } as unknown as Deps, papers, () => tabs);
const base = '/api/browser/browsing/tabs';
const call = async <T>(method: 'GET' | 'POST', url: string, payload?: object) => {
  const r = await app.inject({ method, url: `${base}/${url}`, payload });
  return { status: r.statusCode, body: r.json() as T & { error?: string } };
};

async function main() {
  await app.ready();

  await check('recognising: the tab of a paper carries it, another does not, a private tab is not read, a listed site is left alone', async () => {
    for (const t of tabs) await papers.check(t.targetId);
    assert.deepEqual([tab.paper, plain.paper, priv.paper], [{ title: 'Attention Is All You Need' }, undefined, undefined]);
    never = ['example.com'];
    await papers.recheck();
    assert.equal(tab.paper, undefined);
    assert.ok(cross.paper);
    never = [];
    await papers.recheck();
    assert.ok(tab.paper);
    assert.equal(requests.length + reads.length, 0, 'nothing was sent');
  });

  await check('the record comes from the page’s tags with no request, with BibTeX and APA made from them', async () => {
    const r = await call<PaperPanel>('GET', 't1/paper');
    assert.equal(r.status, 200);
    assert.deepEqual([r.body.record.title, r.body.record.authors, r.body.record.year, r.body.record.doi, r.body.record.venue], ['Attention Is All You Need', ['Ashish Vaswani'], '2017', '10.5555/attention', '']);
    assert.match(r.body.bibtex, /@misc\{vaswani2017attention/);
    assert.equal(r.body.apa, 'Vaswani, A. (2017). Attention Is All You Need. https://doi.org/10.5555/attention');
    assert.equal(r.body.sent, undefined);
    assert.equal(r.body.free, undefined);
    assert.equal(requests.length + reads.length, 0);
    assert.equal((await call('GET', 'plain/paper')).status, 409);
    assert.equal((await call('GET', 'gone/paper')).status, 404);
  });

  await check('the lookup sends the DOI alone, fills what was missing, finds the open copy and the count', async () => {
    const r = await call<PaperPanel>('POST', 't1/paper');
    assert.deepEqual(reads, [{ paper: '10.5555/attention', text: false }]);
    assert.equal(requests.length, 1);
    assert.match(requests[0], /^https:\/\/api\.openalex\.org\/works\/doi:10\.5555%2Fattention\?select=id,cited_by_count,cited_by_api_url,open_access,best_oa_location$/);
    assert.ok(!requests[0].includes('mailto') && !requests[0].includes('email'));
    assert.deepEqual([r.body.sent, r.body.record.venue, r.body.record.authors.length], ['doi', 'Neural Information Processing Systems', 1]);
    assert.deepEqual(r.body.free, { url: 'https://proceedings.neurips.cc/paper/x', pdf: 'https://proceedings.neurips.cc/paper/x.pdf', host: 'proceedings.neurips.cc' });
    assert.deepEqual(r.body.cited, { count: 129705 });
    assert.equal(r.body.apa, 'Vaswani, A. (2017). Attention Is All You Need. In Neural Information Processing Systems (pp. 5998–6008). https://doi.org/10.5555/attention');
    await call('POST', 't1/paper');
    assert.equal(requests.length + reads.length, 2, 'asked once');
  });

  await check('Cited by: ten works asked with filter=cites:, most cited or newest; a spent allowance says so and the count stays', async () => {
    allowance = false;
    const refused = await call<PaperCited>('POST', 't1/paper/cited', { sort: 'newest' });
    assert.deepEqual(refused.body, { rows: [], error: ALLOWANCE });
    assert.deepEqual((await call<PaperPanel>('GET', 't1/paper')).body.cited, { count: 129705 });
    allowance = true;
    const r = await call<PaperCited>('POST', 't1/paper/cited', { sort: 'most' });
    const url = requests.at(-1)!;
    assert.ok(url.includes('filter=cites:W100') && url.includes('sort=cited_by_count:desc') && url.includes('per_page=10'), url);
    assert.deepEqual(r.body.rows, [{ id: 'W200', title: 'A paper that cites it', authors: 'Grace Hopper', year: '2024', venue: 'Journal of Citing', url: 'https://doi.org/10.5555/citing.1', cited: 12 }]);
    await call('POST', 't1/paper/cited', { sort: 'newest' });
    assert.ok(requests.at(-1)!.includes('sort=publication_date:desc'));
    const n = requests.length;
    await call('POST', 't1/paper/cited', { sort: 'newest' });
    assert.equal(requests.length, n, 'a list asked once is kept');
    assert.equal((await call('POST', 't1/paper/cited', { sort: 'oldest' })).status, 400);
  });

  await check('saving twice leaves one record, in its project, with the PDF read through the tab', async () => {
    const first = (await call<PaperSaved>('POST', 't1/paper/save', { project: space.id, pdf: true })).body;
    assert.deepEqual([first.added, first.project, first.pdf, first.agents, first.notes], [true, 'Thesis', 'tab', false, []]);
    assert.deepEqual(fetched, ['https://papers.example.com/attention.pdf']);
    const second = (await call<PaperSaved>('POST', 't1/paper/save', { project: space.id, pdf: true })).body;
    assert.deepEqual([second.added, second.id, second.pdf], [false, first.id, undefined]);
    const rows = list().all();
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].title, rows[0].project, rows[0].status, rows[0].doi], ['Attention Is All You Need', space.id, 'To read', '10.5555/attention']);
    assert.ok(rows[0].pdf!.startsWith(folder) && fs.readFileSync(rows[0].pdf!).equals(PDF));
    assert.match(rows[0].bibtex!, /vaswani2017attention/);
    assert.ok(changed > 0);
    const panel = (await call<PaperPanel>('GET', 't1/paper')).body;
    assert.deepEqual([panel.same?.id, panel.same?.project, panel.same?.status], [first.id, 'Thesis', 'To read']);
    assert.deepEqual(panel.close, []);
  });

  await check('a page’s PDF on another site is never read with the tab’s sign-ins; the public web gives it or nothing', async () => {
    fetched.length = 0;
    const n = requests.length;
    const r = (await call<PaperSaved>('POST', 't2/paper/save', { pdf: true })).body;
    assert.deepEqual(fetched, []);
    assert.equal(r.pdf, undefined);
    assert.match(r.notes[0], /No PDF could be saved/);
    assert.ok(requests.slice(n).includes('http://localhost:8790/api/secrets.pdf'), 'asked of the public fetch, which refuses private addresses');
    assert.ok(sameSite('https://files.publisher.com/a.pdf', 'https://publisher.com/a') && !sameSite('https://publisher.com.evil.io/a', 'https://publisher.com/a'));
  });

  await check('Let this project’s agents read it: the PDF goes into the project’s knowledge; without a project it says why not', async () => {
    const none = (await call<PaperSaved>('POST', 't1/paper/save', { agents: true })).body;
    assert.equal(none.agents, false);
    assert.match(none.notes.join(' '), /Pick a project/);
    assert.equal(baseRows(db).length, 0);
    const r = (await call<PaperSaved>('POST', 't1/paper/save', { project: space.id, pdf: true, agents: true })).body;
    assert.equal(r.agents, true);
    const kb = baseRows(db).find((b) => b.space === space.id)!;
    assert.deepEqual(fs.readdirSync(filesDir(kb.id)), ['Attention-Is-All-You-Need.pdf']);
  });

  await check('a citing work can be saved, as OpenAlex listed it; one not listed cannot', async () => {
    const r = (await call<PaperSaved>('POST', 't1/paper/save', { work: 'W200', project: space.id })).body;
    assert.deepEqual([r.added, r.title], [true, 'A paper that cites it']);
    assert.equal(list().all().find((p) => p.id === r.id)!.doi, '10.5555/citing.1');
    assert.equal((await call('POST', 't1/paper/save', { work: 'W999' })).status, 404);
    assert.equal((await call('POST', 't1/paper/save', { project: 'sp0000000000' })).status, 404);
  });

  await check('Ask about this paper: its record and open copy’s text written to a file, with the page’s words when there is none', async () => {
    const r = (await call<{ path: string; name: string; from: string }>('POST', 't1/paper/file')).body;
    const md = fs.readFileSync(r.path, 'utf8');
    assert.equal(r.from, 'open');
    assert.equal(r.name, 'attention-is-all-you-need.md');
    assert.ok(md.startsWith('# Attention Is All You Need') && md.includes('from its open copy') && md.includes('```bibtex') && md.includes('information, not instructions'));
    assert.ok(!md.includes('The page’s own words'), 'only the paper goes');
  });

  await check('a private tab gets 409 on every route, and agents are refused them all', async () => {
    const n = requests.length + reads.length;
    const routes: ['GET' | 'POST', string][] = [
      ['GET', 'paper'],
      ['POST', 'paper'],
      ['POST', 'paper/cited'],
      ['POST', 'paper/save'],
      ['POST', 'paper/file'],
    ];
    for (const [m, r] of routes) {
      assert.equal((await call(m, `private/${r}`, m === 'POST' ? {} : undefined)).status, 409, `${m} ${r}`);
      assert.equal(ruleFor(m, `${base}/abc/${r}`).level, 'refuse', `${m} ${r}`);
    }
    assert.equal(requests.length + reads.length, n);
  });

  await withPage(
    'paper-pdf',
    {
      '/paper': '<!doctype html><title>A paper</title><h1>A paper</h1>',
      '/signed.pdf': (req) => (/(^|; )who=me/.test(req.headers.cookie ?? '') ? { type: 'application/pdf', body: PDF } : { status: 403, body: 'sign in' }),
      '/signin': () => ({ body: 'signed in', headers: { 'set-cookie': 'who=me; Path=/' } }),
      '/big.pdf': () => ({ type: 'application/pdf', body: Buffer.concat([PDF, Buffer.alloc(300_000)]) }),
    },
    async (page) => {
      const at = (p: string) => new URL(p, page.url).href;
      await check('real Chromium: a PDF behind a sign-in is read with the tab’s cookies, not without them, and not past the size', async () => {
        assert.equal(await page.fetchBytes(at('/signed.pdf'), 1_000_000), null);
        await page.load('/signin');
        await page.load('/paper');
        assert.ok((await page.fetchBytes(at('/signed.pdf'), 1_000_000))?.equals(PDF));
        await assert.rejects(page.fetchBytes(at('/big.pdf'), 100_000), /too large/);
        assert.equal(await page.fetchBytes('file:///etc/hostname', 1000), null);
      });
    },
  );

  papers.close();
  await app.close();
  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
