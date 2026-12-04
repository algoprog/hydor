// Paper mode's recognising: whether the page in front is a paper, read from the page alone (nothing leaves the computer).
// paperProbeScript() gathers the page's <meta> tags and its JSON-LD scholarly articles; detectPaper() reads them, Highwire
// Press's tags first (citation_*, as Google Scholar lists them), then bepress_citation_*, prism.* and Dublin Core, the DOI
// names Unpaywall's extension reads, a DOI or arXiv id in the address, and the addresses of arXiv, ACL Anthology,
// OpenReview, bioRxiv and medRxiv. A page is a paper on two signs or one strong one (a known host, or a DOI). The record is
// what the page says, nothing guessed: a field it does not give stays empty.
import { arxivIn, doiIn, type PaperRecord } from '../../papers/resolve.ts';

export interface PaperProbe {
  url: string;
  title: string;
  contentType: string;
  /** The <meta> tags: name (or property) in small letters, and content. */
  metas: [string, string][];
  /** JSON-LD objects whose type is a scholarly article. */
  scholarly: Record<string, unknown>[];
}

/** Reads the page's tags (run in the isolated world). */
export const paperProbeScript = (): string => `(() => {
  var metas = [];
  var list = document.getElementsByTagName('meta');
  for (var i = 0; i < list.length && metas.length < 600; i++) {
    var m = list[i], n = (m.getAttribute('name') || m.getAttribute('property') || '').trim().toLowerCase(), c = m.getAttribute('content');
    if (n && c && /^(citation_|bepress_citation_|prism\\.|dc\\.|dc:|dcterms\\.|doi$|rft_id$|publication_doi$)/.test(n)) metas.push([n, c.slice(0, 20000)]);
  }
  var scholarly = [];
  var scripts = document.querySelectorAll('script[type="application/ld+json"]');
  var walk = function (o, depth) {
    if (!o || typeof o !== 'object' || depth > 5 || scholarly.length >= 3) return;
    if (Array.isArray(o)) { for (var k = 0; k < o.length; k++) walk(o[k], depth + 1); return; }
    var t = [].concat(o['@type'] || []);
    if (t.indexOf('ScholarlyArticle') >= 0 || t.indexOf('MedicalScholarlyArticle') >= 0) { scholarly.push(o); return; }
    for (var key in o) if (key === '@graph' || key === 'mainEntity') walk(o[key], depth + 1);
  };
  for (var s = 0; s < scripts.length && s < 20; s++) {
    var text = scripts[s].textContent || '';
    if (text.length > 400000 || text.indexOf('ScholarlyArticle') < 0) continue;
    try { walk(JSON.parse(text), 0); } catch (e) {}
  }
  return { url: location.href, title: document.title || '', contentType: document.contentType || '', metas: metas, scholarly: JSON.parse(JSON.stringify(scholarly).slice(0, 100000) || '[]') };
})()`;

/** A paper recognised. */
export interface PaperFound {
  record: PaperRecord;
  /** The signs it was known by. */
  signs: ('tags' | 'pdf' | 'venue' | 'jsonld' | 'doi' | 'host')[];
}

const blank = (): PaperRecord => ({ title: '', authors: [], year: '', venue: '', doi: '', arxiv: '', url: '', pdf: '', abstract: '', bibtex: '', key: '' });

const clean = (s: unknown, max = 600) =>
  String(s ?? '')
    .replace(/<[^>]{0,200}>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** "Family, Given" as "Given Family". */
const person = (s: unknown) => {
  const t = clean(s, 200).replace(/[;,]+$/, '');
  const m = /^([^,]+),\s*(.+)$/.exec(t);
  // "Ada Lovelace, PhD" keeps its order: what follows the comma is no given name.
  if (m && !/^(jr\.?|sr\.?|ph\.?d\.?|md|m\.d\.|ii|iii|iv)$/i.test(m[2])) return `${m[2]} ${m[1]}`.trim();
  return t;
};

const yearIn = (s: unknown) => /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(s ?? ''))?.[1] ?? '';

const webUrl = (u: string, base: string) => {
  try {
    const x = new URL(u, base);
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch {
    return '';
  }
};

/** A page of a known home of papers, by its address: what the address alone says of the paper. */
export function knownAddress(url: string): Partial<PaperRecord> | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'arxiv.org' || host === 'export.arxiv.org') {
    const m = /^\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(v\d+)?(?:\.pdf)?\/?$/i.exec(u.pathname);
    return m ? { arxiv: m[1], venue: 'arXiv', url: `https://arxiv.org/abs/${m[1]}`, pdf: `https://arxiv.org/pdf/${m[1]}` } : null;
  }
  if (host === 'aclanthology.org') {
    const m = /^\/((?:\d{4}\.[a-z0-9-]+\.\d+)|(?:[A-Z]\d{2}-\d{4}))(?:\.pdf)?\/?$/.exec(u.pathname);
    return m ? { url: `https://aclanthology.org/${m[1]}/`, pdf: `https://aclanthology.org/${m[1]}.pdf` } : null;
  }
  if (host === 'openreview.net') {
    const id = /^\/(forum|pdf)$/.test(u.pathname) ? (u.searchParams.get('id') ?? '') : '';
    return /^[A-Za-z0-9_-]{6,}$/.test(id) ? { url: `https://openreview.net/forum?id=${id}`, pdf: `https://openreview.net/pdf?id=${id}` } : null;
  }
  if (host === 'biorxiv.org' || host === 'medrxiv.org') {
    const m = /^\/content\/(10\.1101\/[0-9.]+?)(v\d+)?(?:\.(?:full|abstract|short))?(?:\.pdf)?(?:\+html)?\/?$/.exec(u.pathname);
    return m
      ? { doi: m[1], venue: host === 'biorxiv.org' ? 'bioRxiv' : 'medRxiv', url: `https://www.${host}/content/${m[1]}${m[2] ?? ''}`, pdf: `https://www.${host}/content/${m[1]}${m[2] ?? ''}.full.pdf` }
      : null;
  }
  return null;
}

/** A DOI in an address's path (never in its query: a search for a DOI is not the paper). */
export function doiInAddress(url: string): string {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return '';
    const d = doiIn(decodeURIComponent(u.pathname));
    return d.replace(/\.pdf$/i, '').replace(/\/(?:meta|epdf|fulltext|references|figures)$/i, '').replace(/\/$/, '');
  } catch {
    return '';
  }
}

const DOI_TAGS = ['citation_doi', 'bepress_citation_doi', 'prism.doi', 'doi', 'publication_doi', 'dc.identifier.doi', 'dc.identifier', 'dc:identifier', 'rft_id'];

/** The record the page's own tags and address give, and whether it is a paper; null when it is not. */
export function detectPaper(probe: PaperProbe): PaperFound | null {
  const metas = new Map<string, string[]>();
  for (const [n, c] of probe.metas ?? []) {
    const list = metas.get(n) ?? [];
    list.push(c);
    metas.set(n, list);
  }
  const all = (...names: string[]) => names.flatMap((n) => metas.get(n) ?? []);
  const one = (...names: string[]) => clean(names.map((n) => metas.get(n)?.[0]).find((v) => v?.trim()) ?? '');
  const signs: PaperFound['signs'] = [];
  const known = knownAddress(probe.url);

  // A page's tags count only when they give a title, a first author and a year: by each family of tags, the surest first.
  const families: { title: string; authors: string[]; year: string; venue: string; pdf: string; abstract: string }[] = [
    {
      title: one('citation_title'),
      authors: all('citation_author').length ? all('citation_author') : all('citation_authors').flatMap((a) => a.split(';')),
      year: yearIn(one('citation_publication_date', 'citation_date', 'citation_cover_date', 'citation_online_date', 'citation_year')),
      venue: one('citation_journal_title', 'citation_conference_title', 'citation_dissertation_institution', 'citation_technical_report_institution'),
      pdf: one('citation_pdf_url'),
      abstract: clean(one('citation_abstract') || all('citation_abstract')[0], 6000),
    },
    {
      title: one('bepress_citation_title'),
      authors: all('bepress_citation_author'),
      year: yearIn(one('bepress_citation_date', 'bepress_citation_online_date')),
      venue: one('bepress_citation_journal_title', 'bepress_citation_conference'),
      pdf: one('bepress_citation_pdf_url'),
      abstract: '',
    },
    {
      title: one('prism.title', 'dc.title'),
      authors: all('dc.creator', 'dc:creator'),
      year: yearIn(one('prism.publicationdate', 'prism.coverdate', 'dc.date', 'dcterms.issued')),
      venue: one('prism.publicationname'),
      pdf: '',
      abstract: '',
    },
    {
      title: one('dc.title', 'dc:title'),
      authors: all('dc.creator', 'dc:creator'),
      year: yearIn(one('dc.date', 'dc.date.issued', 'dcterms.issued', 'dcterms.date', 'dc:date')),
      venue: '',
      pdf: '',
      abstract: '',
    },
  ];
  const tags = families.find((f) => f.title && f.authors.some((a) => a.trim()) && f.year);
  const record = blank();
  if (tags) {
    signs.push('tags');
    record.title = tags.title;
    record.authors = tags.authors.map(person).filter(Boolean).slice(0, 200);
    record.year = tags.year;
    record.venue = tags.venue;
    record.abstract = tags.abstract || clean(one('dc.description', 'dcterms.abstract'), 6000);
    const pdf = tags.pdf ? webUrl(tags.pdf, probe.url) : '';
    if (pdf) {
      record.pdf = pdf;
      signs.push('pdf');
    }
    if (tags.venue) signs.push('venue');
  }

  const ld = probe.scholarly?.[0];
  if (ld) {
    signs.push('jsonld');
    const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []);
    const name = (v: unknown) => (typeof v === 'string' ? v : clean((v as { name?: unknown } | null)?.name ?? ''));
    record.title ||= clean(ld.headline ?? ld.name);
    if (!record.authors.length) record.authors = list(ld.author).map((a) => person(name(a))).filter(Boolean).slice(0, 200);
    record.year ||= yearIn(ld.datePublished);
    record.venue ||= clean(name((ld.isPartOf as { isPartOf?: unknown } | undefined)?.isPartOf ?? ld.isPartOf));
    record.abstract ||= clean(ld.abstract ?? ld.description, 6000);
  }

  let doi = '';
  for (const v of all(...DOI_TAGS)) if ((doi = doiIn(v))) break;
  if (!doi) for (const x of ld ? [ld.identifier, ld.sameAs, ld.url].flat() : []) if ((doi = doiIn(typeof x === 'string' ? x : String((x as { value?: unknown } | null)?.value ?? '')))) break;
  doi ||= known?.doi || doiInAddress(probe.url);
  const arxiv = arxivIn(one('citation_arxiv_id')) || known?.arxiv || arxivIn(all(...DOI_TAGS).find((v) => /10\.48550\/arxiv/i.test(v)) ?? '');
  if (doi) signs.push('doi');
  if (known) signs.push('host');

  // Two signs, or one strong one.
  if (signs.length < 2 && !signs.includes('doi') && !signs.includes('host')) return null;

  record.doi = doi;
  record.arxiv = arxiv;
  // A PDF or a page of a known home with no tags of its own: its title is the tab's, when the tab has a real one.
  const tabTitle = clean(probe.title).replace(/^\[\d{4}\.\d{4,5}(v\d+)?\]\s*/, '').replace(/\s*[|–-]\s*(OpenReview|bioRxiv|medRxiv|ACL Anthology|arXiv(\.org)?)\s*$/i, '');
  record.title ||= /\.pdf$|^https?:/i.test(tabTitle) || tabTitle === arxiv ? '' : tabTitle;
  record.venue ||= known?.venue ?? (arxiv && !doi ? 'arXiv' : '');
  record.url = known?.url || (arxiv ? `https://arxiv.org/abs/${arxiv}` : doi ? `https://doi.org/${doi}` : webUrl(probe.url, probe.url));
  record.pdf ||= known?.pdf ?? (/pdf/i.test(probe.contentType) ? webUrl(probe.url, probe.url) : '');
  return { record, signs };
}
