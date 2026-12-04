// Copy citation: a paper's BibTeX (its own entry when a source gave one) and its APA 7 reference, for a journal article, a
// preprint or a conference paper. Plain text: italics are left to where it is pasted.
import { bibText, cleanBibEntry, parseBibEntry, type BibEntry } from '../../../shared/latex-bib.ts';
import { bibOfRecord, type PaperRecord } from '../../papers/resolve.ts';

const entryOf = (r: PaperRecord): BibEntry | null => parseBibEntry(r.bibtex || (r.title ? bibOfRecord(r).bibtex : ''));

/** The paper's BibTeX: what a source gave (tidied), else one made from the record. */
export function bibtexOf(r: PaperRecord): string {
  const e = entryOf(r);
  return e ? bibText(cleanBibEntry(e)) : '';
}

/** "Ashish N. Vaswani" as "Vaswani, A. N."; a name of one word, or of an organisation, as it is. */
function apaName(full: string): string {
  const words = full.replace(/\s+/g, ' ').trim().split(' ');
  if (words.length < 2) return full.trim();
  if (/\b(consortium|collaboration|group|team|committee|organization|organisation|institute|university|society|network)\b/i.test(full)) return full.trim();
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(words[words.length - 1]) ? words.pop()! : '';
  // The family name, with the small words before it ("van der Berg", "de la Cruz").
  let at = words.length - 1;
  while (at > 1 && /^(van|von|der|den|de|del|della|di|da|dos|das|du|la|le|ter|ten|bin|al|el)$/.test(words[at - 1])) at--;
  const family = words.slice(at).join(' ');
  const initials = words
    .slice(0, at)
    .map((w) => w.split('-').map((p) => (/\p{L}/u.test(p) ? `${[...p.replace(/^[^\p{L}]+/u, '')][0].toUpperCase()}.` : '')).filter(Boolean).join('-'))
    .filter(Boolean)
    .join(' ');
  return [`${family}, ${initials}`, suffix].filter(Boolean).join(', ');
}

/** The authors as APA 7 lists them: all up to twenty; of more, the first nineteen, an ellipsis and the last. */
export function apaAuthors(names: string[]): string {
  const a = names.map(apaName).filter(Boolean);
  if (!a.length) return '';
  if (a.length === 1) return a[0];
  if (a.length > 20) return `${a.slice(0, 19).join(', ')}, . . . ${a[a.length - 1]}`;
  return `${a.slice(0, -1).join(', ')}, & ${a[a.length - 1]}`;
}

const stop = (s: string) => (!s || /[.?!]$/.test(s) ? s : `${s}.`);

/** The APA 7 reference. */
export function apaOf(r: PaperRecord): string {
  if (!r.title) return '';
  const e = entryOf(r);
  const field = (n: string) => (e?.fields.find(([k]) => k === n)?.[1] ?? '').replace(/\\([&%#_$])/g, '$1').replace(/[{}]/g, '').trim();
  const pages = field('pages').replace(/\s*-{1,3}\s*/g, '–');
  const volume = field('volume');
  const number = field('number') || field('issue');
  const authors = apaAuthors(r.authors);
  const year = `(${r.year || 'n.d.'}).`;
  const title = r.title.replace(/\s+/g, ' ').trim();
  const preprint = r.arxiv && (!r.venue || /^arxiv/i.test(r.venue));
  const server = /^(biorxiv|medrxiv|ssrn|chemrxiv|psyarxiv)$/i.test(r.venue) ? r.venue : preprint ? 'arXiv' : '';
  const link = r.doi ? `https://doi.org/${r.doi}` : preprint ? `https://doi.org/10.48550/arXiv.${r.arxiv}` : r.url;
  const conference = e?.type === 'inproceedings' || e?.type === 'conference';
  let where: string;
  let head = stop(title);
  if (server) {
    head = stop(preprint ? `${title} (arXiv:${r.arxiv})` : title);
    where = `${server}.`;
  } else if (conference) {
    const venue = r.venue || field('booktitle');
    const publisher = field('publisher');
    where = venue ? `In ${venue}${pages ? ` (pp. ${pages})` : ''}.${publisher ? ` ${stop(publisher)}` : ''}` : stop(publisher);
  } else {
    const venue = r.venue || field('journal');
    const issue = volume ? `${volume}${number ? `(${number})` : ''}` : '';
    where = venue ? stop([venue, issue, pages].filter(Boolean).join(', ')) : '';
  }
  // With no author, the title takes its place.
  const lead = authors ? [stop(authors), year, head] : [head, year];
  return [...lead, where, link].filter(Boolean).join(' ');
}
