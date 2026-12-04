// A link the shopping check shows: the shop's own address with tracking removed. Tracking parameters (the list the
// highlights use) and affiliate and click identifiers go, and a redirect of a known affiliate network gives way to the
// address it carries. Nothing is ever added, and what is kept is kept byte for byte (never re-encoded or put in order).
import { TRACKING } from '../../../shared/highlights.ts';

/** Affiliate and click identifiers, beside the tracking parameters. */
const AFFILIATE =
  /^(tag|aff|aff[_-].*|affid|affiliate.*|affsource|afftrack|irclickid|irgwc|clickref|clickid|click_id|cjevent|cjdata|awc|awinaffid|awinmid|ranmid|raneaid|ransiteid|sscid|zanpid|tduid|admitad_uid|wgu|wgexpiry|vmcid|ascsubtag|linkcode|linkid|creativeasin|camp|creative|ref_|srsltid|gad_source|gad_campaignid|wickedid|li_fat_id|rdt_cid|sc_cid|sccid|epik|s_cid|s_kwcid|ef_id|pk_campaign|pk_kwd|pk_source|pk_medium|piwik_campaign|piwik_kwd|mtm_.*|matomo_.*|_branch_match_id|trk_contact|trk_msg|trk_module|trk_sid|ir_.*|irad.*|sharedid|publisherid|partner_?id|cm_mmc|cmpid|campaignid|adgroupid)$/i;

const tracking = (name: string) => TRACKING.test(name) || AFFILIATE.test(name);

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

/** A query or fragment without its tracking parameters, the rest as they were written. */
const withoutTracking = (query: string) =>
  query
    .split('&')
    .filter((part) => part !== '' && !tracking(decoded(part.split('=')[0])))
    .join('&');

/** Redirect hops of affiliate networks: the host, and where its address keeps the page it sends to. */
const HOPS: { host: RegExp; path?: RegExp; params: string[] }[] = [
  { host: /(^|\.)awin1\.com$/, params: ['ued', 'p'] },
  { host: /^go\.(skimresources|redirectingat)\.com$/, params: ['url'] },
  { host: /(^|\.)redirectingat\.com$/, params: ['url'] },
  { host: /^redirect\.viglink\.com$/, params: ['u'] },
  { host: /(^|\.)(anrdoezrs\.net|dpbolvw\.net|jdoqocy\.com|kqzyfj\.com|tkqlhce\.com)$/, params: ['url'] },
  { host: /(^|\.)(pxf\.io|sjv\.io|7eer\.net|evyy\.net|ojrq\.net)$/, params: ['u'] },
  { host: /^click\.linksynergy\.com$/, params: ['murl', 'RD_PARM1'] },
  { host: /(^|\.)shareasale\.com$/, params: ['urllink'] },
  { host: /^prf\.hn$/, params: [] },
  { host: /^clk\.tradedoubler\.com$/, params: ['url'] },
  { host: /^track\.webgains\.com$/, params: ['wgtarget'] },
  { host: /^ad\.admitad\.com$/, params: ['ulp'] },
  { host: /^(www\.)?google\.[a-z.]+$/, path: /^\/url$/, params: ['url', 'q'] },
];

const hopOf = (u: URL) => HOPS.find((h) => h.host.test(u.hostname) && (!h.path || h.path.test(u.pathname)));

/** The address a redirect of a known network carries, if it carries one. */
function carried(u: URL): string | null {
  const hop = hopOf(u);
  if (!hop) return null;
  for (const name of hop.params) {
    const v = u.searchParams.get(name);
    if (!v) continue;
    // ShareASale writes the address without its scheme.
    const full = /^https?:\/\//i.test(v) ? v : /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(v) ? `https://${v}` : null;
    if (full) return full;
  }
  // Partnerize: …/click/camref:x/destination:https%3A%2F%2Fshop…
  const d = /\/destination:(.+)$/i.exec(u.pathname)?.[1];
  if (d) {
    const v = decoded(d);
    if (/^https?:\/\//i.test(v)) return v;
  }
  return null;
}

const parse = (s: string): URL | null => {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
};

/** Whether an address is still a hop of an affiliate network (one that does not say where it goes). */
export function isAffiliateHop(address: string): boolean {
  const u = parse(address);
  return !!u && !!hopOf(u);
}

/** The address with affiliate redirects unwrapped and tracking removed; null for what is not a website's address. */
export function cleanUrl(address: string): string | null {
  let u = parse(address);
  if (!u) return null;
  let text = address.trim();
  for (let i = 0; i < 4; i++) {
    const inner = carried(u);
    const next = inner ? parse(inner) : null;
    if (!next) break;
    u = next;
    text = inner!;
  }
  // The text as it was written, so that nothing is re-encoded: only the parts that are tracking are cut out.
  const hash = text.indexOf('#');
  let fragment = hash < 0 ? '' : text.slice(hash + 1);
  let rest = hash < 0 ? text : text.slice(0, hash);
  const q = rest.indexOf('?');
  const query = q < 0 ? '' : withoutTracking(rest.slice(q + 1));
  rest = q < 0 ? rest : rest.slice(0, q);
  // A fragment that is only tracking parameters.
  if (fragment.includes('=') && !fragment.startsWith(':~:') && !withoutTracking(fragment)) fragment = '';
  // Amazon keeps where you came from in the path.
  if (/(^|\.)amazon\.[a-z.]{2,6}$/i.test(u.hostname)) rest = rest.replace(/\/ref=[^/]*$/i, '');
  return `${rest}${query ? `?${query}` : ''}${fragment ? `#${fragment}` : ''}`;
}
