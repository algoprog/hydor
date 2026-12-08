// Proxies for the requests the app makes itself, for an account or an endpoint. The agent programs read the usual
// variables (http_proxy, https_proxy, all_proxy, no_proxy) from the environment they are started with, so an account's
// environment variables (server/accounts.ts) reach them as they are. Node's own fetch does not read them, so a request
// the app makes on an account's behalf goes through the proxy those variables name, picked here as curl and the programs
// pick it. undici (the library under fetch) speaks to http:// and https:// proxies; a socks:// one is left to the programs.
import { ProxyAgent, fetch as undiciFetch, type Dispatcher } from 'undici';

type Env = Record<string, string | undefined>;

const first = (env: Env, ...names: string[]): string | undefined => {
  for (const n of names) {
    const v = env[n]?.trim();
    if (v) return v;
  }
  return undefined;
};

/** The proxy variables that make an environment use one. */
export const PROXY_VARS = ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY'];

/** Whether an environment names a proxy at all. */
export const hasProxyVars = (env: Env): boolean => PROXY_VARS.some((n) => !!env[n]?.trim());

/** Hosts that never go through a proxy: the app's own tools and every program on this computer. */
export const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

/**
 * `no_proxy` and `NO_PROXY` with this computer's addresses in them, what the user wrote first and none twice. Both names are
 * set, as programs read one or the other.
 */
export function withLocalNoProxy(env: Env): Record<string, string> {
  const given = [env.no_proxy, env.NO_PROXY]
    .flatMap((v) => (v ?? '').split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  const all: string[] = [];
  const seen = new Set<string>();
  for (const h of [...given, ...LOCAL_HOSTS]) {
    const k = h.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      all.push(h);
    }
  }
  const v = all.join(',');
  return { no_proxy: v, NO_PROXY: v };
}

/** Whether `no_proxy` (a list of hosts, domain suffixes, host:port, or *) excludes a URL. */
export function bypassed(url: URL, noProxy: string | undefined): boolean {
  const list = (noProxy ?? '')
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const port = url.port || (url.protocol === 'https:' ? '443' : url.protocol === 'http:' ? '80' : '');
  for (const entry of list) {
    if (entry === '*') return true;
    // host:port, or [v6]:port
    let h = entry;
    let p = '';
    const m = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(entry);
    if (m) {
      h = m[1];
      p = m[2];
    }
    h = h.replace(/^\[|\]$/g, '');
    if (p && p !== port) continue;
    // example.com, .example.com and *.example.com each cover the host and its subdomains.
    const bare = h.replace(/^\*?\./, '');
    if (bare && (host === bare || host.endsWith(`.${bare}`))) return true;
  }
  return false;
}

/** The proxy an environment names for a URL, as written (a socks one too), or undefined: none, or the URL is excluded. */
export function proxyFor(env: Env, target: string | URL): string | undefined {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return undefined;
  }
  if (bypassed(url, first(env, 'no_proxy', 'NO_PROXY'))) return undefined;
  if (url.protocol === 'https:') return first(env, 'https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY', 'http_proxy', 'HTTP_PROXY');
  if (url.protocol === 'http:') return first(env, 'http_proxy', 'HTTP_PROXY', 'all_proxy', 'ALL_PROXY');
  return undefined;
}

/** A proxy address as undici takes it: http:// or https://, with a missing scheme read as http:// (as curl does). Null for socks or nonsense. */
export function usableProxy(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`;
  try {
    const u = new URL(withScheme);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A proxy address with no password, for a note or a log. */
export function redactProxy(raw: string): string {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`);
    if (u.password) u.password = '***';
    return u.toString().replace(/\/$/, '');
  } catch {
    return '(proxy)';
  }
}

const agents = new Map<string, ProxyAgent>();

/** One ProxyAgent per proxy address, kept for the next request (undici reads a user and password in the address itself). */
function agentFor(proxy: string): ProxyAgent {
  let a = agents.get(proxy);
  if (!a) {
    a = new ProxyAgent({ uri: proxy });
    agents.set(proxy, a);
  }
  return a;
}

/**
 * The dispatcher (undici's own) for a request to `target` made with an environment's proxy variables: a ProxyAgent, or null
 * when no proxy applies, or the one named is a socks:// one (the programs take those, the app's own requests do not).
 */
export function proxyAgent(env: Env, target: string | URL): ProxyAgent | null {
  const p = proxyFor(env, target);
  const usable = p ? usableProxy(p) : null;
  return usable ? agentFor(usable) : null;
}

/** The dispatcher for a request through one proxy address (an endpoint's), or null for none or one that is not http(s). */
export function dispatcherFor(proxy: string | undefined | null): ProxyAgent | null {
  const usable = proxy ? usableProxy(proxy) : null;
  return usable ? agentFor(usable) : null;
}

/** Whether an address is one an endpoint's proxy may be: http:// or https://, with a host. */
export const validProxyUrl = (raw: string): boolean => {
  try {
    const u = new URL(raw.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
  } catch {
    return false;
  }
};

type FetchInit = RequestInit & { dispatcher?: Dispatcher };

/**
 * `fetch` through a dispatcher when there is one (undici's fetch with its own ProxyAgent: the global fetch is another copy of
 * undici and does not take one), else the global fetch, unchanged.
 */
export function fetchVia(dispatcher: Dispatcher | null, url: string | URL, init: RequestInit = {}): Promise<Response> {
  if (!dispatcher) return fetch(url, init);
  return undiciFetch(url as string, { ...(init as object), dispatcher } as never) as unknown as Promise<Response>;
}

/** `fetch` for a request made on an account's behalf: through the proxy its environment names for that URL, if any. */
export function fetchForAccount(env: Env | undefined, url: string | URL, init: RequestInit = {}): Promise<Response> {
  return fetchVia(env ? proxyAgent(env, url) : null, url, init);
}

export type { FetchInit };
