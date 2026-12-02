// Checks for what a Hydor subagent starts with (child.ts): the brief in parts, the package (the hard rules first and whole,
// the notes that bear on any part, what the lead was given that bears on the brief, no events, at most so many notes and
// characters), none when search by meaning cannot answer, and memory's spawn using it only for a subagent. Made-up
// embedder and scratch store. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/child-test.ts
//   DATA_DIR=/tmp/hydor-test-child node dist/dev/child-test.js
import assert from 'node:assert/strict';
import { kvSet } from '../db.ts';
import type { Deps, SpawnAdditions } from '../features/types.ts';
import { briefParts, childPackage, childTuning } from './child.ts';
import { backfill, setEmbedderForTests } from './embed.ts';
import { noteRef, recordGiven } from './given.ts';
import { memory as memoryFeature } from './index.ts';
import { memoryParts } from './inject.ts';
import { memoryTuning } from './search.ts';
import { fake, NOW, populate, scratch, useFakeEmbedder, useRealEmbedder, type Synthetic } from './synthetic.ts';
import { setTriggers } from './triggers.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const RETRY = 'Stripe webhooks retry for three days with growing gaps between attempts.';
const INVOICE = 'Invoices are numbered per year starting at 1001 and each has a PDF for the customer.';
const SHIPPING = 'Parcels leave the warehouse on Tuesdays and Fridays before noon.';

/** The synthetic store, a hard rule, a note the lead was given and a shipping note, its notes embedded. */
async function inStore<T>(fn: (s: Synthetic, ids: Record<string, number>) => Promise<T>): Promise<T> {
  useFakeEmbedder();
  const s = scratch();
  try {
    const ids = populate(s);
    ids.hard = s.add('Never push to main before the full tests have passed and the version is tagged.', { type: 'rule', basis: 'user' });
    setTriggers(s.db, ids.hard, [{ kind: 'cmd', pattern: 'git push', here: false }], { hard: true });
    ids.invoice = s.add(INVOICE);
    ids.shipping = s.add(SHIPPING);
    await backfill(s.db);
    return await fn(s, ids);
  } finally {
    s.close();
    useRealEmbedder();
  }
}

test('briefParts: paragraphs, else groups of sentences of about partChars; at most `parts`; none for nothing', () => {
  assert.deepEqual(briefParts(''), []);
  assert.deepEqual(briefParts('   \n  '), []);
  assert.deepEqual(briefParts('Fix the refund page so partial refunds work.\n\nThen update the invoice numbering to start the year at 1001.'), ['Fix the refund page so partial refunds work.', 'Then update the invoice numbering to start the year at 1001.']);
  // No paragraphs: sentences are grouped, none cut.
  const sentences = Array.from({ length: 24 }, (_, i) => `Sentence number ${i} says something about topic${i} and what to do.`);
  const parts = briefParts(sentences.join(' '));
  assert.ok(parts.length > 1 && parts.length <= childTuning.parts, `${parts.length} parts`);
  assert.ok(parts.every((p) => p.length < childTuning.partChars * 2 && /\.$/.test(p)), 'no sentence cut');
  assert.equal(parts.join(' ').split('Sentence').length - 1, Math.min(24, parts.join(' ').split('Sentence').length - 1));
  // A paragraph longer than paragraphChars is split into groups too.
  const long = briefParts(`${sentences.slice(0, 20).join(' ')}\n\nShort paragraph about the second thing.`);
  assert.ok(long.length >= 3 && long.every((p) => p.length <= childTuning.paragraphChars + childTuning.partChars));
  // Many paragraphs: the first `parts`.
  assert.equal(briefParts(Array.from({ length: 12 }, (_, i) => `Paragraph ${i} is about its own thing.`).join('\n\n')).length, childTuning.parts);
});

test('childPackage: the hard rules first and whole, what bears on any part of the brief, what the lead was given; no events, no profile', async () => {
  await inStore(async (s, ids) => {
    // The lead was given the invoice note (its own session); the brief's second paragraph is about it.
    recordGiven(s.db, 'claude:lead', [noteRef(ids.invoice)]);
    const brief = `${RETRY} Please fix the retries.\n\n${INVOICE} Please check the numbering.\n\nThe v2 payment release shipped last Tuesday after the migration finished.`;
    const pack = await childPackage(s.db, { cwd: s.repo, lead: 'claude:lead', brief, now: NOW });
    assert.ok(pack);
    assert.deepEqual(pack.hard, [ids.hard]);
    assert.equal(pack.found[0].entry.id, ids.hard, 'the hard rule first');
    assert.equal(pack.found[0].relevant, true);
    const got = pack.found.map((f) => f.entry.id);
    assert.ok(got.includes(ids.retry), 'bears on the first part');
    assert.ok(got.includes(ids.invoice), 'the lead was given it and the brief is about it');
    assert.ok(!got.includes(ids.event), 'what happened once is the lead’s business');
    assert.ok(!got.includes(ids.shipping), 'bears on nothing of the brief');
    assert.equal(new Set(got).size, got.length, 'each once');
    // Without the lead's key the invoice note still bears on the brief's part by search, so nothing is lost; the hard rule stays.
    const alone = await childPackage(s.db, { cwd: s.repo, brief, now: NOW });
    assert.equal(alone!.found[0].entry.id, ids.hard);
  });
});

test('childPackage: a note the lead was given that is alike a part (the start floor) comes even when it does not stand out', async () => {
  await inStore(async (s, ids) => {
    // The shipping note was given to the lead; a part that merely mentions its words has a cosine above the floor.
    recordGiven(s.db, 'claude:lead2', [noteRef(ids.shipping)]);
    const brief = `Check when parcels leave the warehouse: Tuesdays and Fridays before noon, as the shop page says.`;
    const withLead = await childPackage(s.db, { cwd: s.repo, lead: 'claude:lead2', brief, now: NOW });
    assert.ok(withLead!.found.some((f) => f.entry.id === ids.shipping));
    const bears = withLead!.found.find((f) => f.entry.id === ids.shipping)!;
    assert.ok(bears.meaning! >= memoryTuning.startFloor);
    // Not given to the lead and nothing to find it: a part of another subject leaves it out.
    const other = await childPackage(s.db, { cwd: s.repo, lead: 'claude:lead2', brief: 'Rewrite the footer of the catalogue pages in a smaller font.', now: NOW });
    assert.ok(!other!.found.some((f) => f.entry.id === ids.shipping));
  });
});

test('childPackage: null without search by meaning or without a brief', async () => {
  await inStore(async (s) => {
    assert.equal(await childPackage(s.db, { cwd: s.repo, brief: '', now: NOW }), null);
    // The made-up embedder answers whatever the setting says; without it, with search by meaning off, there is no vector.
    useRealEmbedder();
    kvSet(s.db, 'memory.meaning', '0');
    assert.equal(await childPackage(s.db, { cwd: s.repo, brief: `${RETRY} Please fix them.`, now: NOW }), null);
    kvSet(s.db, 'memory.meaning', '1');
  });
});

test('childPackage: the other parts’ vectors are waited for 3 seconds at most, then null (the start searches the whole brief)', async () => {
  await inStore(async (s) => {
    const brief = `${RETRY} Please fix the retries.\n\n${INVOICE} Please check the numbering.\n\n${SHIPPING} Please check the days.`;
    // The first part's vector comes at once; the others, behind a batch of notes being embedded, after five seconds.
    setEmbedderForTests(async (texts) => {
      if (!/Stripe webhooks retry/.test(texts[0])) await new Promise((r) => setTimeout(r, 5000));
      return texts.map(fake);
    });
    const t0 = Date.now();
    assert.equal(await childPackage(s.db, { cwd: s.repo, brief, now: NOW }), null);
    const took = Date.now() - t0;
    assert.ok(took >= childTuning.restMs - 50 && took < 4500, `${took} ms`);
    // Answered in time, it is a package as before.
    setEmbedderForTests(async (texts) => texts.map(fake));
    assert.ok(await childPackage(s.db, { cwd: s.repo, brief, now: NOW }));
  });
});

test('memoryParts with a package: at most `notes` notes and `chars` characters, the hard rule in full, none of the notes it was told to leave', async () => {
  await inStore(async (s, ids) => {
    const brief = [RETRY, INVOICE, SHIPPING, 'Refunds are issued from the admin page and take five working days to reach the customer.', 'Partial refunds are issued per line item, never for the whole order at once.', 'Releases go out from the main branch: run the full tests, tag the version and push the tag.', 'The checkout page probably caches the cart for ten minutes.'].join('\n\n');
    const pack = (await childPackage(s.db, { cwd: s.repo, brief: brief.split('\n\n').slice(0, 6).join('\n\n'), now: NOW }))!;
    assert.ok(pack.found.length > 4, `${pack.found.length} found`);
    const parts = await memoryParts(s.db, { cwd: s.repo, session: false, query: brief, now: NOW, package: { found: pack.found, notes: 3, chars: 900 } });
    assert.ok(parts.request.length <= 900 + 200, `${parts.request.length} characters`);
    assert.ok(parts.requestIds.length <= 3);
    assert.ok(parts.requestIds.includes(ids.hard) || parts.stableIds.includes(ids.hard), 'the hard rule is in the start');
    // What the child's instructions already hold is not given twice.
    const again = await memoryParts(s.db, { cwd: s.repo, session: false, query: brief, now: NOW, exclude: parts.requestIds, package: { found: pack.found, notes: 5, chars: childTuning.chars } });
    assert.ok(again.requestIds.every((id) => !parts.requestIds.includes(id)));
  });
});

test('memory’s spawn: a subagent (extra.parent) starts with the package, any other session by its whole request; off (as shipped) it is as before', async () => {
  await inStore(async (s, ids) => {
    const d = { db: s.db, broadcast() {}, sessions: { timeline: async () => ({ parser: { items: [] }, readMore: async () => {} }) } } as unknown as Deps;
    const brief = `${RETRY} Please fix the retries.\n\n${INVOICE} Please check the numbering.`;
    const start = async (key: string, extra: Record<string, unknown>) => {
      const r = (await memoryFeature.spawn!({ agent: 'claude', key, cwd: s.repo, runId: `r-${key}`, resume: false, extra, prompt: brief }, d)) as SpawnAdditions;
      return [...(r.instructions ?? []), ...(r.notes ?? [])].join('\n');
    };
    recordGiven(s.db, 'claude:lead3', [noteRef(ids.invoice)]);
    // The package is off as shipped (E6, dev set): this test turns it on.
    assert.equal(memoryTuning.childPackage, false, 'off as shipped');
    memoryTuning.childPackage = true;
    let child: string;
    try {
      child = await start('claude:child', { parent: 'claude:lead3' });
    } finally {
      memoryTuning.childPackage = false;
    }
    assert.match(child, /Stripe webhooks retry for three days/);
    assert.match(child, /Never push to main before the full tests/, 'the lead’s hard rule in full, though the brief does not mention it');
    // (The index in the instructions lists every note by its title; the notes that come with the message are the package.)
    assert.doesNotMatch(child.split('From memory (see')[1], /v2 payment release shipped/, 'no events');
    const plain = await start('claude:plain', {});
    assert.match(plain, /Stripe webhooks retry for three days|Invoices are numbered/);
    const off = await start('claude:off', { parent: 'claude:lead3' });
    const plain2 = await start('claude:plain2', {});
    // With the package off a subagent is a session like any other (what it is given is the same as one without a parent).
    assert.equal(off.replace(/claude:\w+/g, ''), plain2.replace(/claude:\w+/g, ''));
  });
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 7).join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
