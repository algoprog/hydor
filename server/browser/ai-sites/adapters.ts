// The AI sites' adapters in use: the ones that ship with the app (catalog/ai-sites/) and newer copies fetched from the
// repository, checked against the same rules before they are used. Data only: selectors and patterns, never code. Nothing is
// asked for while every site's switches are off.
import fs from 'node:fs';
import path from 'node:path';
import { adapterProblems, AI_SITE_IDS, type AiAdapter } from '../../../shared/ai-sites.ts';
import { APP_ROOT } from '../../config.ts';

export const SHIPPED_DIR = path.join(APP_ROOT, 'catalog', 'ai-sites');
/** Where the repository's copy of an adapter is fetched from. */
export const ADAPTER_URL = (id: string) => `https://raw.githubusercontent.com/algoprog/hydor/main/catalog/ai-sites/${id}.json`;

const HOUR = 3_600_000;
export const EXPIRES = 4 * 24 * HOUR;
const MAX_BYTES = 100_000;

interface Meta {
  checkedAt: number;
  etag?: string;
}

/** The adapters that ship with the app. */
export function shippedAdapters(dir = SHIPPED_DIR): AiAdapter[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'schema.json');
  } catch {}
  const out: AiAdapter[] = [];
  for (const f of names.sort()) {
    try {
      const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as AiAdapter;
      const bad = adapterProblems(a);
      if (bad.length || path.basename(f, '.json') !== a.id) console.error(`[ai-sites] ${f}: ${bad.join('; ') || 'the file should be named after its id'}`);
      else out.push(a);
    } catch (e) {
      console.error(`[ai-sites] ${f}:`, (e as Error).message);
    }
  }
  const order = (a: AiAdapter) => {
    const i = (AI_SITE_IDS as readonly string[]).indexOf(a.id);
    return i < 0 ? 99 : i;
  };
  return out.sort((a, b) => order(a) - order(b));
}

/**
 * A fetched copy replaces the shipped one when its version is higher and it names no site the shipped one does not: a change
 * in the repository cannot point the reader at another site.
 */
export function usable(shipped: AiAdapter, fetched: unknown): fetched is AiAdapter {
  const f = fetched as AiAdapter;
  return !adapterProblems(f).length && f.id === shipped.id && f.version > shipped.version && f.hosts[0] === shipped.hosts[0] && f.hosts.every((h) => shipped.hosts.includes(h));
}

export class AiAdapters {
  private shipped: AiAdapter[];
  private fetched = new Map<string, AiAdapter>();
  private meta: Record<string, Meta> = {};
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private o: {
      /** Where fetched copies are kept (made when needed); without it nothing is fetched. */
      dir?: string;
      shippedDir?: string;
      fetch?: typeof fetch;
      now?: () => number;
      changed?: () => void;
    } = {},
  ) {
    this.shipped = shippedAdapters(o.shippedDir);
    if (!o.dir) return;
    try {
      this.meta = JSON.parse(fs.readFileSync(path.join(o.dir, 'meta.json'), 'utf8')) as Record<string, Meta>;
    } catch {}
    for (const s of this.shipped) {
      try {
        const f = JSON.parse(fs.readFileSync(path.join(o.dir, `${s.id}.json`), 'utf8')) as unknown;
        if (usable(s, f)) this.fetched.set(s.id, f);
      } catch {}
    }
  }

  list(): AiAdapter[] {
    return this.shipped.map((s) => this.fetched.get(s.id) ?? s);
  }

  get(id: string): AiAdapter | undefined {
    return this.list().find((a) => a.id === id);
  }

  /** Asks the repository for the adapters that are due. What is kept stays when a request fails. */
  async update({ force = false } = {}): Promise<string[]> {
    const dir = this.o.dir;
    if (!dir) return [];
    const now = () => (this.o.now ?? Date.now)();
    const newer: string[] = [];
    for (const s of this.shipped) {
      const had = this.meta[s.id];
      if (!force && had && now() < had.checkedAt + EXPIRES) continue;
      try {
        const res = await (this.o.fetch ?? fetch)(ADAPTER_URL(s.id), { headers: { accept: 'application/json', ...(had?.etag && this.fetched.has(s.id) ? { 'if-none-match': had.etag } : {}) }, signal: AbortSignal.timeout(30_000) });
        if (res.status === 304) {
          this.meta[s.id] = { ...(had as Meta), checkedAt: now() };
          continue;
        }
        if (!res.ok) throw new Error(`${res.status}`);
        const text = await res.text();
        if (text.length > MAX_BYTES) throw new Error('too large');
        const a = JSON.parse(text) as unknown;
        const bad = adapterProblems(a);
        if (bad.length) throw new Error(bad[0]);
        this.meta[s.id] = { checkedAt: now(), etag: res.headers.get('etag') ?? undefined };
        if (!usable(s, a)) continue;
        const was = this.get(s.id)!.version;
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${s.id}.json`), text);
        this.fetched.set(s.id, a);
        if (a.version !== was) newer.push(s.id);
      } catch (e) {
        console.error(`[ai-sites] an adapter could not be fetched (${s.id}):`, (e as Error).message);
        // The next look is in an hour, not in four days.
        this.meta[s.id] = { ...had, checkedAt: now() - EXPIRES + HOUR };
      }
    }
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(this.meta));
    } catch {}
    if (newer.length) this.o.changed?.();
    return newer;
  }

  /** Looks now, and again every hour (what is due is fetched). Called once a site has a switch on. */
  start() {
    if (this.timer || !this.o.dir) return;
    void this.update().catch(() => {});
    this.timer = setInterval(() => void this.update().catch(() => {}), HOUR);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
