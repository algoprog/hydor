// What there is to find in Hydor, handed to Crowler, which says in which order it fits what someone types (index.ts). Each
// list of the search box (find/sources.ts) is a collection of its own there, with the short texts the box goes by: Crowler
// finds the right thing best by those too (against titles and whole texts apart, measured: scripts/memory-embeddings). The
// guide's part for agents, the API, is one more, each section whole. Only what changed is handed over. Notes, messages and
// documents are not: Hydor searches those itself, with vectors of Crowler's; nor is what a confidential session is called.
import { AGENT_TOPICS, plainText } from '../../shared/guide.ts';
import { confidentialKey } from '../confidential/index.ts';
import { API_LIST, hashOf, listNow, type D } from '../find/index.ts';
import { KINDS, type Kind } from '../find/sources.ts';
import { guideTopics } from '../guide/content.ts';
import type { Link } from './link.ts';

/** An item as Crowler takes it: its version is the hash of what is searched. */
interface Thing {
  id: string;
  title?: string;
  text: string;
  place?: string;
  kind?: 'document';
  version: string;
}

const LISTS = [...KINDS, API_LIST];
/** How many items go at once. */
const AT_ONCE = 300;

export class Things {
  /** What Crowler has of each list: every id with its version. A list that is not here was not compared since the start. */
  private there = new Map<string, Map<string, string>>();
  private stale = new Set(LISTS);
  private times = 0;
  /** Crowler knows by meaning what was handed over: it can be asked. */
  learned = false;

  constructor(
    private d: D,
    private link: Link,
  ) {}

  /** Crowler has nothing of Hydor's (any more). */
  lost() {
    this.times++;
    this.there.clear();
    this.learned = false;
    for (const l of LISTS) this.stale.add(l);
  }

  /** A list is another now. */
  changed(list: string) {
    this.stale.add(list);
  }

  /** Hands over what is new and takes back what is gone; false when Crowler did not take it all: it is tried again. */
  async handOver(): Promise<boolean> {
    for (const list of [...this.stale]) {
      this.stale.delete(list);
      if (await this.one(list)) continue;
      this.stale.add(list);
      return false;
    }
    return true;
  }

  private async one(list: string): Promise<boolean> {
    const times = this.times;
    const put = async (b: { items?: Thing[]; same?: string[]; gone?: string[]; done: 'whole' | 'part' }) => !!(await this.link.ask('POST', `/v1/ingest/${list}`, b, 60_000)) && times === this.times;
    const now = new Map(this.of(list).map((t) => [t.id, t]));
    const ids = [...now.keys()];
    const known = this.there.get(list);
    const has = known ?? (await this.link.ask<Record<string, string>>('POST', '/v1/known', { source: list, ids }).then((r) => r && new Map(Object.entries(r))));
    if (!has) return false;
    const fresh = [...now.values()].filter((t) => has.get(t.id) !== t.version);
    for (let i = 0; i < fresh.length; i += AT_ONCE) if (!(await put({ items: fresh.slice(i, i + AT_ONCE), done: 'part' }))) return false;
    // Compared for the first time since the start: it may have more than it was asked about, and all that is not named goes.
    const gone = [...has.keys()].filter((id) => !now.has(id));
    if (!known ? !(await put({ same: ids, done: 'whole' })) : gone.length && !(await put({ gone, done: 'part' }))) return false;
    this.there.set(list, new Map(ids.map((id) => [id, now.get(id)!.version])));
    return true;
  }

  private of(list: string): Thing[] {
    if (list === API_LIST)
      return guideTopics()
        .filter((t) => AGENT_TOPICS.includes(t.id))
        .flatMap((t) =>
          t.sections.map((s): Thing => {
            const text = plainText(s.text);
            return { id: `guide:${t.id}#${s.id}`, title: s.title, text, place: t.title, kind: 'document', version: hashOf(`${s.title}\n${text}`) };
          }),
        );
    const has = this.there.get(list);
    // A session is confidential from its start or never.
    const secret = (id: string) => list === 'sessions' && !has?.has(id) && confidentialKey(this.d.db, id.slice(2));
    return listNow(this.d, list as Kind)
      .filter((it) => it.text && !secret(it.id))
      .map((it): Thing => ({ id: it.id, text: it.text, ...(list === 'guide' ? { kind: 'document' } : {}), version: it.hash }));
  }

  /** The ids of what fits, best first; null when Crowler cannot say now. */
  find = async (query: string, lists: string[], o: { limit?: number; typing?: boolean } = {}): Promise<string[] | null> => {
    if (!this.learned || lists.some((l) => !this.there.has(l))) return null;
    const ask = { text: query, as_is: true, typing: !!o.typing, limit: o.limit ?? 40, filter: { sources: lists } };
    const r = await this.link.ask<{ results: { item: { ext: string } }[] }>('POST', '/v1/search', ask, o.typing ? 700 : 5000);
    return r && r.results.map((x) => x.item.ext);
  };
}
