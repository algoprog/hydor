// The rules of a claims check that code keeps, whatever a model says: which results are copies, which sites are
// independent of each other, and the label of a claim, which is set here from quotes found in the evidence (quoteIn) and
// never taken from the model. Supported needs verified quotes "for" from at least two independent sites; Disputed needs a
// verified quote "against" from at least one site (and at least two usable results); everything else is Not enough evidence.
import { COPY_WORDS, SUPPORT_SITES, type ClaimEvidence, type ClaimLabel, type ClaimWhy } from '../../../shared/claims.ts';
import { siteOf } from '../product/match.ts';
import { quoteIn } from './passages.ts';

/** The words of a text as a comparison reads them: letters and digits, lower case, a script without spaces word by word. */
export function wordsOf(text: string): string[] {
  const s = String(text ?? '').normalize('NFC').toLowerCase();
  try {
    const seg = new Intl.Segmenter(undefined, { granularity: 'word' });
    const out: string[] = [];
    for (const w of seg.segment(s)) if (w.isWordLike) out.push(w.segment);
    return out;
  } catch {
    return s.match(/[\p{L}\p{N}]+/gu) ?? [];
  }
}

/** The runs of `n` words a text has, each as one string (a text of fewer words has none). */
function runs(words: string[], n: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(' '));
  return out;
}

/** Whether two texts share a run of at least `n` words. */
export function sharesRun(a: string, b: string, n = COPY_WORDS): boolean {
  const wa = wordsOf(a);
  const wb = wordsOf(b);
  if (wa.length < n || wb.length < n) return false;
  const have = runs(wa, n);
  for (let i = 0; i + n <= wb.length; i++) if (have.has(wb.slice(i, i + n).join(' '))) return true;
  return false;
}

/** The site a result is from, as a person knows it: "www.reuters.com" is reuters.com. */
export const siteName = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return url;
  }
};

/** Whether an address is on the page's own site (or a subdomain of it, or another host of the same registrable name). */
export const onSite = (url: string, site: string): boolean => !!site && siteOf(url) === siteOf(site);

/**
 * Which results are one source: two sites repeating a wire story share a run of words, and count as one. Each result's
 * group number is the lowest index of the results it is joined with, directly or through others.
 */
export function groupsOf(texts: string[], n = COPY_WORDS): number[] {
  const group = texts.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
  const sets = texts.map((t) => {
    const w = wordsOf(t);
    return w.length >= n ? runs(w, n) : new Set<string>();
  });
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) {
      if (!sets[i].size || !sets[j].size) continue;
      const [small, big] = sets[i].size <= sets[j].size ? [sets[i], sets[j]] : [sets[j], sets[i]];
      for (const r of small)
        if (big.has(r)) {
          group[find(j)] = find(i);
          break;
        }
    }
  return group.map((_, i) => find(i));
}

/** What a weighing says of one result, before it is checked. */
export interface Weighed {
  n: number;
  stance: 'for' | 'against' | 'unrelated';
  quote?: string;
}

/**
 * The evidence with each weighing checked against it: a stance of "for" or "against" counts only when its quote is found in
 * that result's own text (quoteIn); the quote kept is the result's words for it. A quote that is not there counts for nothing.
 */
export function verified(evidence: ClaimEvidence[], weighed: Weighed[]): { evidence: ClaimEvidence[]; quoteless: number } {
  let quoteless = 0;
  const out = evidence.map((e) => {
    const { stance: _s, quote: _q, ...bare } = e;
    const w = weighed.find((x) => x.n === e.n);
    if (!w || w.stance === 'unrelated') return bare;
    const found = w.quote ? quoteIn(e.text, w.quote) : null;
    if (!found) {
      quoteless++;
      return bare;
    }
    return { ...bare, stance: w.stance, quote: found.text };
  });
  return { evidence: out, quoteless };
}

/**
 * The label, from the evidence alone. `groups[i]` is the source evidence[i] belongs to (groupsOf): two results of one source,
 * or of one site, are one voice.
 */
export function labelOf(evidence: ClaimEvidence[], groups: number[]): { label: ClaimLabel; why: ClaimWhy } {
  const voices = (stance: 'for' | 'against') => {
    const seen = new Set<string>();
    const sites: string[] = [];
    evidence.forEach((e, i) => {
      if (e.stance !== stance || !e.quote) return;
      const site = `s:${siteOf(e.site)}`;
      const source = `g:${groups[i] ?? i}`;
      if (seen.has(site) || seen.has(source)) return;
      seen.add(site);
      seen.add(source);
      sites.push(e.site);
    });
    return sites;
  };
  const sources = new Set(evidence.map((e, i) => groups[i] ?? i)).size;
  const forSites = voices('for');
  const againstSites = voices('against');
  // Fewer than two usable results (other sites, not copies of each other) is never enough to say anything.
  if (evidence.length < 2 || sources < 2) return { label: 'unclear', why: { id: 'few-results', sites: [] } };
  if (againstSites.length) return { label: 'disputed', why: { id: forSites.length ? 'disputed-and-supported' : 'disputed', sites: againstSites } };
  if (forSites.length >= SUPPORT_SITES) return { label: 'supported', why: { id: 'supported', sites: forSites } };
  if (forSites.length === 1) return { label: 'unclear', why: { id: 'one-site', sites: forSites } };
  return { label: 'unclear', why: { id: 'no-quotes', sites: [] } };
}
