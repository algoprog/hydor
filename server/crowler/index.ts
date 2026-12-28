// Search with Crowler. Crowler is an app that searches what is on this computer, with a model of its own, and any app here may
// use it. While it runs, Hydor lets it do two things (unless Settings → Memory → Search with Crowler is off):
// - its model makes the vectors of search by meaning, everywhere in Hydor: Hydor's own is then not started, nor
//   downloaded. They are a set of their own (memory/two-sets.ts) on the scale of Hydor's (space.ts). First every text gets
//   one beside those in use, and then the sets change places; on a computer where Hydor's own model was never set up,
//   Crowler's is in use at once.
// - it says in which order settings, the guide, sessions, apps, pages and the rest of the search box's lists fit what
//   someone types (things.ts), and what of the guide and the settings answers an agent's question.
// It is looked for every few seconds, so all follows when it is started, closed, or has another model. Closed, Hydor
// searches by itself again, as it does on a computer without Crowler. No text leaves this computer: Hydor asks Crowler for
// that when it connects (link.ts), and has nothing of it while the person has Crowler use a model on a server.
import type { CrowlerState } from '../../shared/memory.ts';
import { embedRecords, embedSoon } from '../apps/data.ts';
import { fillBrowserVectors } from '../browser/meaning.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import { fillFind, onList, searchWith } from '../find/index.ts';
import { fillPassages, fillSoon } from '../knowledge/indexer.ts';
import { borrow, expectLender, fillNotes, kick, lent, meaningOn, ownModelHere, warmMeaning, type Kind, type Lender } from '../memory/embed.ts';
import { fillTranscripts } from '../memory/transcripts.ts';
import { bringIn, OWN_MODEL } from '../memory/two-sets.ts';
import { DIM } from '../memory/vectors.ts';
import { Link } from './link.ts';
import { SAMPLES } from './samples.ts';
import { fit, setOf, turned, WAY, type Fit } from './space.ts';
import { crowlerOn, fromCrowl, goes, whenTurned } from './state.ts';
import { Things } from './things.ts';

/** What Crowler says of itself, and of what it has of Hydor's. */
interface Status {
  meaning: 'ready' | 'soon' | 'off';
  /** Passages whose meaning is still to be learned. */
  learning: number;
  /** Whose vectors it makes, and whether the texts stay on this computer for it. */
  vectors: { model: string; local: boolean } | null;
}

/** How often it is looked for, and while something is under way. */
const LOOK_MS = 15_000;
const SOON_MS = 3000;
/** Looks in vain until Hydor searches by itself again: about a minute, as Crowler may only be starting anew… */
const AWAY = 4;
/** …a few seconds, once somebody searches… */
const AWAY_ASKED = 2;
/** …or a quarter of an hour, where that means setting up the model here first (500 MB). */
const AWAY_SETUP = 60;
/** So many looks Hydor waits for the model Crowler is fetching, before it sets up its own. */
const COMING = 80;
/** What could not be done is tried again after this long. */
const REST_MS = 60_000;

/** In the database: the set in use when it is Crowler's, whether it is still being brought in, and how that model's vectors are turned. */
const SET = 'crowler.set';
const MOVING = 'crowler.moving';
const FIT = 'crowler.fit';

function keptFit(db: DB, name: string): Fit | null {
  try {
    const f = JSON.parse(kvGet(db, FIT) ?? '') as { name: string; own: string; fit: Fit };
    return f.name === name && f.own === OWN_MODEL ? f.fit : null;
  } catch {
    return null;
  }
}

export class Guest {
  private link: Link;
  private things: Things;
  private lender: Lender | null = null;
  /** Crowler answers, and its model can be asked. */
  private here = false;
  private missed = 0;
  /** Somebody searched since it went away. */
  private asked = false;
  private waited = 0;
  /** With this one's set every text had a vector; and the one they are being made with. */
  private full: Lender | null = null;
  private filling: Lender | null = null;
  private restUntil = 0;
  /** The set of a model that cannot be put on Hydor's scale. */
  private unfit = '';
  /** The database says that sets were changing places when the app ended. */
  private unfinished = false;
  private timer: NodeJS.Timeout | undefined;
  private at = 0;
  private looking = false;
  private again = false;
  private ended = false;

  constructor(private d: Pick<Deps, 'db' | 'sessions' | 'scheduler' | 'broadcast'>) {
    this.things = new Things(d, (this.link = new Link(d.db, () => this.things.lost())));
  }

  start() {
    const { db } = this.d;
    fromCrowl(db);
    // As it was when the app ended: Crowler's vectors are the ones in place, and are of use once it answers.
    const name = kvGet(db, SET);
    const f = name ? keptFit(db, name) : null;
    if (name && f) borrow(db, (this.lender = this.lend(name, f)));
    this.unfinished = !!name && !f ? true : kvGet(db, MOVING) === '1';
    onList((kind) => {
      this.things.changed(kind);
      if (this.here) this.soon(SOON_MS);
    });
    whenTurned(() => {
      this.link.out = false;
      this.soon(0);
    });
    this.soon(0);
  }

  stop() {
    this.ended = true;
    clearTimeout(this.timer);
    onList(null);
    whenTurned(null);
    searchWith(null);
  }

  /** Looks in this while, or before that when it would anyway. */
  soon(ms: number) {
    if (this.ended) return;
    if (this.looking) {
      if (ms < SOON_MS) this.again = true;
      return;
    }
    const at = Date.now() + ms;
    if (this.timer && this.at <= at) return;
    clearTimeout(this.timer);
    this.at = at;
    this.timer = setTimeout(() => void this.run(), ms);
    this.timer.unref?.();
  }

  private async run() {
    this.timer = undefined;
    this.looking = true;
    this.again = false;
    let next = LOOK_MS;
    try {
      next = await this.look();
    } catch (e) {
      if (this.d.db.open) console.warn(`[crowler] ${(e as Error).message}`);
    }
    this.looking = false;
    this.soon(this.again ? 0 : next);
  }

  /** Looks how things are and does what follows from it; returns when to look again. */
  async look(): Promise<number> {
    const { db } = this.d;
    if (this.unfinished) {
      this.unfinished = false;
      await this.use(this.lender);
    }
    if (!crowlerOn(db) || !meaningOn(db)) {
      this.letGo();
      await this.ownAgain();
      await this.link.leave();
      return this.say('off');
    }
    const s = await this.link.ask<Status>('GET', '/v1/status');
    const can = s?.meaning === 'ready' && s.vectors ? s.vectors.model : null;
    this.waited = s?.meaning === 'soon' ? this.waited + 1 : 0;
    expectLender(this.waited > 0 && this.waited <= COMING);
    if (!can) {
      this.here = false;
      searchWith(null);
      // It is there and says no: nothing to wait for.
      const no = this.link.out || (s && s.meaning !== 'soon');
      if (++this.missed >= (!ownModelHere() ? AWAY_SETUP : no ? 1 : this.asked ? AWAY_ASKED : AWAY)) {
        await this.ownAgain();
        if (this.asked) warmMeaning(db);
        this.asked = false;
      }
      this.say(this.link.out ? 'shut-out' : !s ? 'away' : s.meaning === 'soon' ? 'getting-ready' : s.vectors?.local === false ? 'elsewhere' : 'unfit');
      return this.asked ? SOON_MS : LOOK_MS;
    }
    this.missed = 0;
    this.asked = false;
    const lender = await this.lenderOf(can);
    if (!lender) {
      searchWith(null);
      if (this.unfit) await this.ownAgain();
      return this.say(this.unfit ? 'unfit' : 'getting-ready');
    }
    // Back again: what came while it was away may lack a vector.
    if (!this.here) this.full = null;
    this.here = true;
    if (lent() !== lender && (this.full === lender || !ownModelHere())) await this.use(lender);
    if (this.full !== lender) this.fill(lender);
    if ((await this.things.handOver()) && !this.things.learned) this.things.learned = (await this.link.ask<Status>('GET', '/v1/status'))?.learning === 0;
    searchWith(this.things.learned ? this.things.find : null);
    const busy = this.filling === lender || !this.things.learned;
    this.say(lent() === lender && this.things.learned ? 'in-use' : 'getting-ready');
    return busy ? SOON_MS : LOOK_MS;
  }

  /** Keeps how it goes for Settings, and tells the pages when that is new. */
  private say(status: CrowlerState['status']) {
    if (goes(status)) this.d.broadcast({ t: 'feature', id: 'memory', data: { changed: true } });
    return LOOK_MS;
  }

  private letGo() {
    this.here = false;
    this.lender = this.full = null;
    this.missed = this.waited = 0;
    this.asked = false;
    expectLender(false);
    searchWith(null);
  }

  // ---- whose vectors ------------------------------------------------------------------------------------------------

  private lend(name: string, f: Fit): Lender {
    const model = name.slice(0, name.lastIndexOf('/'));
    const lender: Lender = {
      set: setOf(name, f),
      ready: () => this.here && this.lender === lender,
      wake: () => (this.here ? void this.link.ask('POST', '/v1/wake', {}) : this.search()),
      make: async (texts, kind, ms) => {
        const made = await this.vectors(model, texts, kind, ms);
        if (!made && kind === 'query') this.search();
        return made?.map((v) => turned(v, kind, f)) ?? null;
      },
    };
    return lender;
  }

  /** Somebody searches, and Crowler is away: the model here should not keep them waiting for long. */
  private search() {
    if (this.here || !ownModelHere()) return;
    this.asked = true;
    this.soon(SOON_MS);
  }

  /** Crowler's model as a lender; null when it cannot be asked now, or is one Hydor cannot work with (`unfit`). */
  private async lenderOf(model: string): Promise<Lender | null> {
    const { db } = this.d;
    const name = `${model}/${WAY}`;
    if (this.lender?.set.name === name) return this.lender;
    if (this.unfit === name) return null;
    this.unfit = '';
    let f = keptFit(db, name);
    if (!f) {
      const q = await this.vectors(model, SAMPLES.map((s) => s[0]), 'query', REST_MS);
      const t = q && (await this.vectors(model, SAMPLES.map((s) => s[1]), 'document', REST_MS));
      if (!t) return null;
      f = fit(q, t);
      if (!f) {
        this.unfit = name;
        return null;
      }
    }
    // The vectors of the model before cannot be asked for any more: Hydor's own take their place while the new ones are made.
    if (ownModelHere()) await this.ownAgain();
    kvSet(db, FIT, JSON.stringify({ name, own: OWN_MODEL, fit: f }));
    return (this.lender = this.lend(name, f));
  }

  /** What the model says of some texts; null when it cannot now. A text it cannot read gets a vector that is like nothing. */
  private async vectors(model: string, texts: string[], kind: Kind, ms: number): Promise<Float32Array[] | null> {
    const ask = async (input: string[]) => {
      const r = await this.link.answer('POST', '/v1/embeddings', { input, input_type: kind, encoding_format: 'base64' }, ms);
      // No answer at all: it was closed, or is busy starting. The next look tells.
      if (!r && this.here) {
        this.here = false;
        this.soon(1000);
      }
      if (r?.status === 400) return 'unread' as const;
      const b = r?.ok ? (r.body as { model: string; data: { embedding: string }[] }) : null;
      // Another model by now: its vectors are of another set.
      if (b?.model !== model || b.data.length !== input.length) return null;
      return b.data.map((x) => new Float32Array(Uint8Array.from(Buffer.from(x.embedding, 'base64')).buffer));
    };
    const all = await ask(texts);
    if (all !== 'unread') return all;
    const each: (Float32Array | null)[] = [];
    for (const t of texts) {
      const one = await ask([t]);
      if (!one) return null;
      each.push(one === 'unread' ? null : one[0]);
    }
    // Not one of them: it may be no fault of theirs.
    if (!each.some(Boolean) && !Array.isArray(await ask([SAMPLES[0][1]]))) return null;
    return each.map((v) => v ?? new Float32Array(DIM));
  }

  /** The vectors of this one's set come into use, or Hydor's own (null). */
  private async use(next: Lender | null) {
    const { db } = this.d;
    const name = next?.set.name;
    kvSet(db, SET, name ?? '');
    kvSet(db, MOVING, '1');
    await bringIn(db, name ?? OWN_MODEL);
    if (!db.open) return;
    kvSet(db, MOVING, '');
    borrow(db, next);
    // What came meanwhile has none of this set yet.
    void kick(db).catch((e) => console.warn(`[memory] search by meaning: ${(e as Error).message}`));
    fillSoon(db);
    embedSoon(db);
  }

  private async ownAgain() {
    if (lent()) await this.use(null);
  }

  /** Makes this one's vectors of all there is, beside those in use when these are not they; what cannot be now is tried again later. */
  private fill(to: Lender) {
    if (this.filling === to || Date.now() < this.restUntil) return;
    this.filling = to;
    void this.fillAll(to)
      .catch((e) => {
        if (this.d.db.open) console.warn(`[crowler] vectors: ${(e as Error).message}`);
        return false;
      })
      .then((all) => {
        if (all) this.full = to;
        else this.restUntil = Date.now() + REST_MS;
        if (this.filling === to) this.filling = null;
        this.soon(0);
      });
  }

  private async fillAll(to: Lender): Promise<boolean> {
    const { db } = this.d;
    const parts = [() => fillFind(this.d, to), () => fillNotes(db, to), () => fillTranscripts(db, { to }), () => fillBrowserVectors(db, { to }), () => embedRecords(db, to), () => fillPassages(db, to)];
    for (const part of parts)
      for (let n: number; (n = await part()) !== 0; ) {
        if (n < 0 || this.ended || this.lender !== to || !db.open) return false;
        await new Promise((r) => setImmediate(r));
      }
    return this.lender === to;
  }
}

let guest: Guest | null = null;

export const crowler: Feature = {
  id: 'crowler',
  event(e) {
    // Search by meaning may have been turned on or off.
    if (e.t === 'feature' && e.id === 'memory') guest?.soon(300);
  },
  start(d) {
    guest = new Guest(d);
    guest.start();
  },
  stop() {
    guest?.stop();
  },
};
