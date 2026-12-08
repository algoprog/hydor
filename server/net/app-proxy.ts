// The proxy for the app's own requests (model lists, OpenRouter, web search, reading pages…), from the proxy variables the
// server itself was started with: in ~/.config/hydor.env (read by the service and by the desktop app), or the shell it was
// started from. An account's or an endpoint's proxy (server/net/proxy.ts) is picked per request and takes precedence: those
// requests carry their own dispatcher. Node's global fetch is the undici that Node bundles, which reads its global
// dispatcher from a symbol; undici's setGlobalDispatcher (the npm package) sets that symbol, and the dispatcher below speaks
// to both. Requests to this computer (localhost, 127.0.0.1, ::1) never go through it. A socks:// proxy is left alone (undici
// does not speak it); the programs the app starts read the variables themselves.
import { Agent, Dispatcher, ProxyAgent, setGlobalDispatcher } from 'undici';
import { hasProxyVars, proxyFor, usableProxy, withLocalNoProxy } from './proxy.ts';

type Env = Record<string, string | undefined>;

/** Sends each request through the proxy the environment names for its address, or straight out. */
export class EnvProxyDispatcher extends Dispatcher {
  private readonly direct = new Agent();
  private readonly proxies = new Map<string, ProxyAgent>();
  private readonly env: Record<string, string | undefined>;

  constructor(env: Env) {
    super();
    // Local addresses always stay direct, whatever the user's no_proxy says.
    this.env = { ...env, ...withLocalNoProxy(env) };
  }

  /** The dispatcher a request to `origin` goes through. */
  private pick(origin: string | URL | undefined): Dispatcher {
    const raw = origin ? proxyFor(this.env, origin) : undefined;
    const proxy = raw ? usableProxy(raw) : null;
    if (!proxy) return this.direct;
    let a = this.proxies.get(proxy);
    if (!a) {
      a = new ProxyAgent({ uri: proxy });
      this.proxies.set(proxy, a);
    }
    return a;
  }

  dispatch(opts: Dispatcher.DispatchOptions, handler: Dispatcher.DispatchHandler): boolean {
    return this.pick(opts.origin).dispatch(opts, handler);
  }

  async close(): Promise<void> {
    await Promise.all([this.direct.close(), ...[...this.proxies.values()].map((p) => p.close())]);
  }

  destroy(...args: unknown[]): any {
    const err = args.find((a) => a instanceof Error) ?? null;
    const done = args.find((a) => typeof a === 'function') as (() => void) | undefined;
    const all = Promise.all([this.direct.destroy(err as Error | null), ...[...this.proxies.values()].map((p) => p.destroy(err as Error | null))]).then(() => undefined);
    if (!done) return all;
    all.then(done, done);
  }
}

/** Whether the environment names a proxy the app's requests can use (http:// or https://; socks:// is not). */
export function appProxyIn(env: Env): boolean {
  if (!hasProxyVars(env)) return false;
  // Any address a request could be sent to through a proxy that undici speaks.
  return ['http://example.invalid/', 'https://example.invalid/'].some((u) => {
    const p = proxyFor({ ...env, no_proxy: '', NO_PROXY: '' }, u);
    return !!p && !!usableProxy(p);
  });
}

/**
 * Makes the app's own requests go through the proxy the server's environment names, honouring no_proxy. Call it once at
 * start, before the first request. Returns whether one was installed.
 */
export function installAppProxy(env: Env = process.env): boolean {
  if (!appProxyIn(env)) return false;
  setGlobalDispatcher(new EnvProxyDispatcher(env));
  return true;
}

