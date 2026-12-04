// Script tests for the offer to make Hydor the default browser (shared/default-offer.ts): three different days of use within
// 30, not twice a day, three asks at most with three weeks between, never; what is kept in the browsing settings and the route
// that writes it; and that agents are refused it.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/default-offer-test.ts
//   DATA_DIR=/tmp/hydor-test-default-offer node dist/dev/default-offer-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { DEFAULT_OFFER, dayOf, keptDefaultOffer, noteNever, noteShown, noteUse, OFFER_PAUSE_DAYS, shouldOfferDefault, type DefaultOffer } from '../../shared/default-offer.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { browsingPrefs, browsingRoutes, setBrowsingPrefs } from './browsing.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};

const DAY = 86_400_000;
/** Local noon of a calendar day, so a day is the day whatever the time zone. */
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const offer = (o: Partial<DefaultOffer> = {}): { defaultOffer: DefaultOffer } => ({ defaultOffer: { ...DEFAULT_OFFER, ...o } });
/** The page used on each of these days (a day of December 2026), in turn. */
const used = (...days: number[]) => days.reduce((o, d) => noteUse(o, at(2026, 12, d)), DEFAULT_OFFER);

async function main() {
  await check('three different days of use make the first offer, and two do not', () => {
    assert.equal(shouldOfferDefault({ defaultOffer: used(1, 2) }, 'no', at(2026, 12, 2)), false);
    assert.equal(shouldOfferDefault({ defaultOffer: used(1, 2, 3) }, 'no', at(2026, 12, 3)), true);
    assert.equal(shouldOfferDefault({ defaultOffer: used() }, 'no', at(2026, 12, 3)), false);
  });

  await check('a day counts once however often the page opens', () => {
    let o = DEFAULT_OFFER;
    for (const h of [8, 9, 12, 18, 23]) o = noteUse(o, at(2026, 12, 1, h));
    assert.deepEqual(o.days, ['2026-12-01']);
    o = noteUse(noteUse(o, at(2026, 12, 2)), at(2026, 12, 2, 20));
    assert.equal(o.days.length, 2);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', at(2026, 12, 2, 21)), false, 'two days, six visits');
  });

  await check('only the last 30 days count: days a month old are forgotten', () => {
    // Used on 1, 2 and 3 November, then not again until 4 December: those days are more than 30 days old.
    const old = [1, 2, 3].reduce((o, d) => noteUse(o, at(2026, 11, d)), DEFAULT_OFFER);
    assert.equal(shouldOfferDefault({ defaultOffer: old }, 'no', at(2026, 11, 3)), true, 'then they counted');
    assert.equal(shouldOfferDefault({ defaultOffer: old }, 'no', at(2026, 12, 4)), false, 'a month later they do not');
    const now = noteUse(old, at(2026, 12, 4));
    assert.deepEqual(now.days, ['2026-12-04'], 'the old days are dropped when a new one is written');
    // 29 days apart is inside, 31 outside.
    const span = (gap: number) => shouldOfferDefault({ defaultOffer: { ...DEFAULT_OFFER, days: [dayOf(at(2026, 12, 4) - gap * DAY), dayOf(at(2026, 12, 4) - 1 * DAY), dayOf(at(2026, 12, 4))] } }, 'no', at(2026, 12, 4));
    assert.equal(span(29), true);
    assert.equal(span(31), false);
  });

  await check('the days kept never grow past the window', () => {
    let o = DEFAULT_OFFER;
    for (let i = 0; i < 100; i++) o = noteUse(o, at(2026, 6, 1) + i * DAY);
    assert.ok(o.days.length <= 31, `${o.days.length} days kept`);
  });

  await check('it is offered only while another browser is the default', () => {
    const o = used(1, 2, 3);
    const now = at(2026, 12, 3);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', now), true);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'yes', now), false);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'unknown', now), false, 'nothing to act on without an answer');
  });

  await check('showing the bar is an ask; the next waits three weeks; three asks in all', () => {
    const t0 = at(2026, 12, 3);
    let o = noteShown(used(1, 2, 3), t0);
    assert.equal(o.asks, 1);
    assert.equal(o.nextAt, t0 + OFFER_PAUSE_DAYS * DAY);
    const a1 = at(2026, 12, 4);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', a1), false, 'not the next day');
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', t0 + 20 * DAY), false, 'not after twenty days');
    // The days of use are still needed: the page is used again, as it would be.
    o = noteUse(o, t0 + 21 * DAY);
    o = noteUse(noteUse(o, t0 + 22 * DAY), t0 + 23 * DAY);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', t0 + 21 * DAY + 1000), true, 'three weeks later');
    o = noteShown(o, t0 + 21 * DAY + 1000);
    assert.equal(o.asks, 2);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', t0 + 30 * DAY), false);
    const t2 = t0 + 21 * DAY + 1000 + OFFER_PAUSE_DAYS * DAY;
    o = noteUse(noteUse(noteUse(o, t2 - 2 * DAY), t2 - DAY), t2);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', t2 + 1000), true, 'the third ask');
    o = noteShown(o, t2 + 1000);
    assert.equal(o.asks, 3);
    // No more, however long it is and however often the page is used.
    let later = o;
    for (let i = 0; i < 40; i++) later = noteUse(later, t2 + (50 + i) * DAY);
    assert.equal(shouldOfferDefault({ defaultOffer: later }, 'no', t2 + 100 * DAY), false, 'three asks at most');
    assert.equal(noteShown(o, t2 + 2000).asks, 3, 'the count stops at three');
  });

  await check('"Don\'t ask again" ends it for good', () => {
    const o = noteNever(used(1, 2, 3));
    assert.equal(o.never, true);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', at(2026, 12, 3)), false);
    assert.equal(shouldOfferDefault({ defaultOffer: o }, 'no', at(2027, 6, 3)), false);
    assert.equal(noteUse(o, at(2027, 1, 1)).never, true, 'a later day of use does not undo it');
  });

  await check('a stored record that is not one starts again, and a good one is kept as it is', () => {
    for (const v of [undefined, null, 5, 'x', [], { days: 'x', asks: 'many', nextAt: -1, never: 'yes' }]) assert.deepEqual(keptDefaultOffer(v), DEFAULT_OFFER, String(JSON.stringify(v)));
    const good = { days: ['2026-12-01', '2026-12-02'], asks: 2, nextAt: 12345, never: true };
    assert.deepEqual(keptDefaultOffer(good), good);
    assert.deepEqual(keptDefaultOffer({ days: ['2026-12-01', 'tomorrow', 7, '2026-12-01'], asks: 99 }).days, ['2026-12-01']);
    assert.equal(keptDefaultOffer({ asks: 99 }).asks, 3);
    assert.equal(keptDefaultOffer({ asks: 1.5 }).asks, 0);
  });

  await check('the settings hold the record; a change of other settings keeps it; a patch cannot write it', () => {
    fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
    const db = openDb(path.join(process.env.DATA_DIR!, 'prefs.db'));
    assert.deepEqual(browsingPrefs(db).defaultOffer, DEFAULT_OFFER);
    assert.throws(() => setBrowsingPrefs(db, { defaultOffer: { never: true } }), (e: unknown) => e instanceof HttpError && e.status === 400 && /default-offer/.test(e.message));
    assert.equal(browsingPrefs(db).defaultOffer.never, false);
  });

  await check('the route records a use, a showing and the last word, and refuses anything else; agents are refused it', async () => {
    fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
    const db = openDb(path.join(process.env.DATA_DIR!, 'route.db'));
    const app = Fastify();
    app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
    browsingRoutes({ app, db, sessions: { summary: () => null, list: () => ({ sessions: [], total: 0 }) }, scheduler: { list: () => [] }, models: null, broadcast: () => {}, toSubscribers: () => {}, publicBase: () => 'http://localhost' } as unknown as Deps);
    const post = async (action: unknown) => {
      const r = await app.inject({ method: 'POST', url: '/api/browser/browsing/default-offer', payload: { action } });
      return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : {} };
    };
    const a = await post('use');
    assert.equal(a.status, 200);
    assert.deepEqual(a.body.defaultOffer.days, [dayOf(Date.now())]);
    assert.deepEqual((await post('use')).body.defaultOffer.days, [dayOf(Date.now())], 'twice in a day is one day');
    const s = await post('shown');
    assert.equal(s.body.defaultOffer.asks, 1);
    assert.ok(s.body.defaultOffer.nextAt > Date.now() + 20 * DAY);
    assert.equal(browsingPrefs(db).defaultOffer.asks, 1, 'kept in the settings');
    // Another setting changes: the record stays.
    setBrowsingPrefs(db, { autoplay: true });
    assert.equal(browsingPrefs(db).defaultOffer.asks, 1);
    assert.equal(browsingPrefs(db).autoplay, true);
    assert.equal((await post('never')).body.defaultOffer.never, true);
    for (const bad of ['', 'ask', 7, null, undefined]) assert.equal((await post(bad)).status, 400, String(bad));
    assert.equal(ruleFor('POST', '/api/browser/browsing/default-offer').level, 'refuse', 'agents may not write the person\'s browsing');
    await app.close();
  });

  if (failed) {
    console.log(`\n${failed} failed`);
    process.exit(1);
  }
  console.log('\nall ok');
}
main();
