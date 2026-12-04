// Script tests for sleeping tabs without a browser: the rule that says which tabs may sleep (one case for each reason a tab must
// stay awake), the clock's pass (the time, the page's own say, how many at once, a failure that leaves the others), the settings,
// and the saved tab list that keeps titles and icons (and reads the old list).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/sleep-test.ts
//   DATA_DIR=/tmp/hydor-test-sleep node dist/dev/sleep-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../db.ts';
import { browsingPrefs, savableTabs, savedTabs, setBrowsingPrefs } from './browsing.ts';
import { inSites, SLEEP_PER_PASS, sleepPass, sleepRefusal, SOUND_QUIET_MS, type SleepCandidate, type SleepFacts, type SleepTab } from './sleep.ts';
import { Tab } from './tab.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const MIN = 60_000;
const NOW = 10_000_000_000;
const RULES = { afterMs: 30 * MIN, never: [] as string[] };
const tab = (o: Partial<SleepTab> = {}): SleepTab => ({ url: 'https://news.example/a', asleep: false, closed: false, incognito: false, active: false, agent: false, navigating: false, downloading: 0, ...o });
const facts = (o: Partial<SleepFacts> = {}): SleepFacts => ({ targetId: 't', shownAt: NOW - 45 * MIN, audibleAgo: null, capturing: false, loading: false, fullscreen: false, devtools: false, call: false, notifications: false, ...o });

// ---- the rule ------------------------------------------------------------------------------------------------

test('a tab unseen for longer than the time may sleep', () => {
  assert.equal(sleepRefusal(tab(), facts(), NOW, RULES), null);
});

test('the time counts from the last time a view of the tab was in the window', () => {
  assert.match(sleepRefusal(tab(), facts({ shownAt: NOW - 29 * MIN }), NOW, RULES)!, /in front lately/);
  assert.equal(sleepRefusal(tab(), facts({ shownAt: NOW - 31 * MIN }), NOW, RULES), null);
  // Shown in split view: the desktop app says "now" for both of its tabs.
  assert.match(sleepRefusal(tab(), facts({ shownAt: NOW }), NOW, RULES)!, /in front lately/);
  assert.equal(sleepRefusal(tab(), facts({ shownAt: NOW - 5 * 60 * MIN }), NOW, { ...RULES, afterMs: 4 * 60 * MIN }), null);
});

test('never: the tab in front, a private tab, one an agent works in, one asleep or closed, and anything but a web page', () => {
  assert.match(sleepRefusal(tab({ active: true }), facts(), NOW, RULES)!, /in front/);
  assert.match(sleepRefusal(tab({ incognito: true }), facts(), NOW, RULES)!, /private/);
  assert.match(sleepRefusal(tab({ agent: true }), facts(), NOW, RULES)!, /agent/);
  assert.match(sleepRefusal(tab({ asleep: true }), facts(), NOW, RULES)!, /asleep already/);
  assert.match(sleepRefusal(tab({ closed: true }), facts(), NOW, RULES)!, /closed/);
  for (const url of ['file:///a.pdf', 'chrome-error://chromewebdata/', 'chrome-extension://abc/page.html', 'about:blank', 'view-source:https://a.com/']) assert.match(sleepRefusal(tab({ url }), facts(), NOW, RULES)!, /not a web page/, url);
});

test('never: sound now or in the last 5 minutes (it may after that), a call, a capture, full screen, developer tools, notifications', () => {
  assert.match(sleepRefusal(tab(), facts({ audibleAgo: 0 }), NOW, RULES)!, /sound/);
  assert.match(sleepRefusal(tab(), facts({ audibleAgo: SOUND_QUIET_MS - 1 }), NOW, RULES)!, /sound/);
  assert.equal(sleepRefusal(tab(), facts({ audibleAgo: SOUND_QUIET_MS }), NOW, RULES), null);
  assert.match(sleepRefusal(tab(), facts({ call: true }), NOW, RULES)!, /call/);
  assert.match(sleepRefusal(tab(), facts({ capturing: true }), NOW, RULES)!, /captured/);
  assert.match(sleepRefusal(tab(), facts({ fullscreen: true }), NOW, RULES)!, /full screen/);
  assert.match(sleepRefusal(tab(), facts({ devtools: true }), NOW, RULES)!, /developer tools/);
  assert.match(sleepRefusal(tab(), facts({ notifications: true }), NOW, RULES)!, /notifications/);
});

test('never: a page still loading, a download in flight', () => {
  assert.match(sleepRefusal(tab(), facts({ loading: true }), NOW, RULES)!, /loading/);
  assert.match(sleepRefusal(tab({ navigating: true }), facts(), NOW, RULES)!, /loading/);
  assert.match(sleepRefusal(tab({ downloading: 1 }), facts(), NOW, RULES)!, /downloading/);
});

test('the never list: the site and its subdomains, not another that ends the same', () => {
  const rules = { ...RULES, never: ['mail.example', 'chat.test'] };
  assert.match(sleepRefusal(tab({ url: 'https://mail.example/inbox' }), facts(), NOW, rules)!, /never put to sleep/);
  assert.match(sleepRefusal(tab({ url: 'https://www.mail.example/inbox' }), facts(), NOW, rules)!, /never put to sleep/);
  assert.match(sleepRefusal(tab({ url: 'https://a.chat.test/x' }), facts(), NOW, rules)!, /never put to sleep/);
  assert.equal(sleepRefusal(tab({ url: 'https://notmail.example/' }), facts(), NOW, rules), null);
  assert.equal(inSites('chat.test', ['chat.test']), true);
});

// ---- the clock's pass ----------------------------------------------------------------------------------------

const cand = (id: string, o: Partial<SleepCandidate> & { blocked?: string } = {}) => {
  const slept: string[] = [];
  const c: SleepCandidate = { ...tab(), id, blocker: async () => o.blocked ?? null, sleep: async () => void slept.push(id), ...o };
  return { c, slept };
};

test('the pass puts to sleep the tabs the rule allows, in order, and asks the page of those only', async () => {
  const asked: string[] = [];
  const a = cand('a', { blocker: async () => (asked.push('a'), null) });
  const front = cand('front', { active: true, blocker: async () => (asked.push('front'), null) });
  const recent = cand('recent', { blocker: async () => (asked.push('recent'), null) });
  const fs_ = [facts({ targetId: 'a' }), facts({ targetId: 'front' }), facts({ targetId: 'recent', shownAt: NOW - MIN })];
  const out = await sleepPass([a.c, front.c, recent.c], fs_, NOW, RULES);
  assert.deepEqual(out, ['a']);
  assert.deepEqual(asked, ['a'], 'the page of a tab the rule refuses is not asked');
  assert.deepEqual(a.slept, ['a']);
  assert.deepEqual([front.slept, recent.slept], [[], []]);
});

test('a page with something typed and not sent, a question open or a beforeunload listener does not sleep, and is not retried in the pass', async () => {
  const typed = cand('typed', { blocked: 'Something was typed in it that has not been sent' });
  const plain = cand('plain');
  const out = await sleepPass([typed.c, plain.c], [facts({ targetId: 'typed' }), facts({ targetId: 'plain' })], NOW, RULES);
  assert.deepEqual(out, ['plain']);
  assert.deepEqual(typed.slept, []);
});

test('a tab the desktop app did not report (gone, private, an agent’s) is left alone', async () => {
  const x = cand('x');
  assert.deepEqual(await sleepPass([x.c], [], NOW, RULES), []);
  assert.deepEqual(x.slept, []);
});

test('a failing sleep is logged and the others still sleep; at most four go in a pass', async () => {
  const log: unknown[][] = [];
  const bad = cand('bad', { sleep: async () => { throw new Error('The tab is in front'); } });
  const many = Array.from({ length: 7 }, (_, i) => cand(`m${i}`));
  const out = await sleepPass([bad.c, ...many.map((m) => m.c)], [facts({ targetId: 'bad' }), ...many.map((_, i) => facts({ targetId: `m${i}` }))], NOW, RULES, (...a) => log.push(a));
  assert.equal(out.length, SLEEP_PER_PASS);
  assert.deepEqual(out, ['m0', 'm1', 'm2', 'm3']);
  assert.equal(log.length, 1);
  assert.match(String(log[0][0]), /in front/);
});

test('a 20-tab test: 5 unseen tabs go to sleep, the 15 others (seen, playing, typed in, private, agent, loading) stay', async () => {
  const mk = (i: number, f: Partial<SleepFacts> = {}, t: Partial<SleepTab> = {}, blocked?: string) => ({ ...cand(`p${i}`, { ...t, blocked }), f: facts({ targetId: `p${i}`, ...f }) });
  const list = [
    ...Array.from({ length: 5 }, (_, i) => mk(i)), // unseen
    ...Array.from({ length: 4 }, (_, i) => mk(5 + i, { shownAt: NOW - 5 * MIN })), // seen lately
    mk(9, { audibleAgo: 0 }),
    mk(10, { loading: true }),
    mk(11, {}, { downloading: 1 }),
    mk(12, {}, { incognito: true }),
    mk(13, {}, { agent: true }),
    mk(14, {}, { active: true }),
    mk(15, {}, {}, 'Something was typed in it that has not been sent'),
    mk(16, { call: true }),
    mk(17, { notifications: true }),
    mk(18, {}, { url: 'file:///x.html' }),
    mk(19, {}, { asleep: true }),
  ];
  const slept: string[] = [];
  let at = 0;
  // Passes of the clock until nothing more goes (at most four go in each).
  for (let pass = 0; pass < 4; pass++) {
    const out = await sleepPass(
      list.filter((x) => !x.c.asleep).map((x) => ({ ...x.c, sleep: async () => { x.c.asleep = true; x.slept.push(x.c.id); } })),
      list.map((x) => x.f),
      NOW,
      RULES,
    );
    slept.push(...out);
    at++;
    if (!out.length) break;
  }
  assert.deepEqual(slept.sort(), ['p0', 'p1', 'p2', 'p3', 'p4']);
  assert.ok(at >= 2);
});

// ---- the tab ---------------------------------------------------------------------------------------------------

const fakeSession = () => {
  const dropped: string[] = [];
  const cdp = { dropSession: (s: string) => dropped.push(s) } as never;
  return { s: { cdp, id: 'S1', send: async () => ({}), on: () => () => {} } as never, dropped };
};

test('a tab that falls asleep keeps its id, address, title and icon, is not closed, and lets go of its page', () => {
  const { s, dropped } = fakeSession();
  let changed = 0;
  const owner = { newId: () => 1, forget: () => {}, changed: () => changed++, dialog: () => {}, opening: () => 0 };
  const t = new Tab(owner, 'T1', s, 'ua');
  t.url = 'https://a.com/';
  t.title = 'A';
  t.favicon = 'https://a.com/i.ico';
  t.navigating = true;
  t.canGoBack = true;
  t.fallAsleep();
  assert.deepEqual([t.asleep, t.closed, t.targetId, t.liveId, t.url, t.title, t.favicon, t.navigating, t.canGoBack], [true, false, 'T1', 'T1', 'https://a.com/', 'A', 'https://a.com/i.ico', false, false]);
  assert.ok(dropped.includes('S1'));
  assert.ok(changed > 0);
  assert.ok(t.sleepAt > 0);
});

test('a tab that wakes in a new target keeps its id for the app and takes the new one for the browser', async () => {
  const { s } = fakeSession();
  const owner = { newId: () => 1, forget: () => {}, changed: () => {}, dialog: () => {}, opening: () => 0 };
  const t = new Tab(owner, 'T1', s, 'ua');
  t.fallAsleep();
  const sent: string[] = [];
  const fresh = { cdp: { dropSession: () => {} }, id: 'S2', send: async (m: string) => (sent.push(m), m === 'Runtime.evaluate' ? { result: { value: 'complete' } } : {}), on: () => () => {} } as never;
  await t.wake(fresh, 'T2', { w: 1000, h: 700 }, true);
  assert.deepEqual([t.asleep, t.targetId, t.liveId], [false, 'T1', 'T2']);
  assert.ok(sent.includes('Page.enable'));
  assert.ok(t.loadedAt > 0, 'a page that had finished loading by then is loaded');
});

test('the page itself says no: a question open, a beforeunload listener, text typed and not sent, a page that cannot be asked', async () => {
  const owner = { newId: () => 1, forget: () => {}, changed: () => {}, dialog: () => {}, opening: () => 0 };
  const mk = (o: { listeners?: string[]; typed?: boolean; fail?: boolean }) =>
    new Tab(owner, 'T', { cdp: { dropSession: () => {} }, id: 'S', on: () => () => {}, send: async (m: string, p: { expression?: string }) => {
      if (o.fail) throw new Error('gone');
      if (m === 'Runtime.evaluate' && p.expression === 'window') return { result: { objectId: 'w' } };
      if (m === 'DOMDebugger.getEventListeners') return { listeners: (o.listeners ?? []).map((type) => ({ type })) };
      if (m === 'Runtime.evaluate') return { result: { value: !!o.typed } };
      return {};
    } } as never, 'ua');
  assert.equal(await mk({}).sleepBlocker(), null);
  assert.equal(await mk({ listeners: ['click', 'scroll'] }).sleepBlocker(), null, 'other listeners do not matter');
  assert.match((await mk({ listeners: ['click', 'beforeunload'] }).sleepBlocker())!, /asks before it closes/);
  assert.match((await mk({ typed: true }).sleepBlocker())!, /typed/);
  assert.match((await mk({ fail: true }).sleepBlocker())!, /could not be checked/);
  const q = mk({});
  q.dialog = { type: 'confirm', message: 'Leave?', url: 'https://a.com/' };
  assert.match((await q.sleepBlocker())!, /question/);
  // An upload on its way keeps its page; one begun long ago that never ended does not.
  const u = mk({});
  const sending = (u as unknown as { sending: Map<string, number> }).sending;
  sending.set('r1', Date.now());
  assert.match((await u.sleepBlocker())!, /sending/);
  sending.set('r1', Date.now() - 11 * 60_000);
  assert.equal(await u.sleepBlocker(), null);
});

// ---- the settings and the saved list -------------------------------------------------------------------------

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-sleep-'));
const db = openDb(path.join(dir, 'db.sqlite'));

test('the settings: off at first, 30 minutes, none never; the time is one of four; sites are cleaned', () => {
  const p = browsingPrefs(db);
  assert.deepEqual([p.sleepTabs, p.sleepAfter, p.sleepNever], [false, 30, []]);
  const q = setBrowsingPrefs(db, { sleepTabs: true, sleepAfter: 120, sleepNever: ['https://www.Mail.example/inbox', 'chat.test'] });
  assert.deepEqual([q.sleepTabs, q.sleepAfter, q.sleepNever], [true, 120, ['mail.example', 'chat.test']]);
  assert.throws(() => setBrowsingPrefs(db, { sleepAfter: 45 }), /minutes/);
  assert.throws(() => setBrowsingPrefs(db, { sleepTabs: 'yes' }), /true or false/);
  assert.equal(browsingPrefs(db).sleepAfter, 120, 'a refused change keeps nothing');
});

test('the saved tabs keep the title and the icon of normal tabs; the old list (addresses only) is still read; private tabs are never kept', () => {
  const t = (url: string, o: Record<string, unknown> = {}) => ({ url, active: false, ...o });
  const kept = savableTabs([t('https://a.com/', { title: '  The   A  page ', favicon: 'https://a.com/i.png' }), t('https://secret.example/', { private: true, title: 'secret', favicon: 'x' }), t('https://b.com/'), t('https://c.com/', { active: true, title: 'C' })]);
  assert.deepEqual(kept.tabs, ['https://a.com/', 'https://b.com/', 'https://c.com/']);
  assert.deepEqual(kept.info, [{ title: 'The A page', icon: 'https://a.com/i.png' }, null, { title: 'C' }]);
  assert.ok(!JSON.stringify(kept).includes('secret'));
  const back = savedTabs(JSON.stringify(kept));
  assert.deepEqual(back.tabs, kept.tabs);
  assert.deepEqual(back.info, [{ title: 'The A page', icon: 'https://a.com/i.png' }, {}, { title: 'C' }]);
  // A tab dropped on reading (an address that is not restorable) takes its title with it.
  const odd = savedTabs('{"tabs":["https://a.com/","javascript:x","https://b.com/"],"active":0,"info":[{"title":"A"},{"title":"X"},{"title":"B","icon":"https://b.com/i.ico"}]}');
  assert.deepEqual(odd.tabs, ['https://a.com/', 'https://b.com/']);
  assert.deepEqual(odd.info, [{ title: 'A' }, { title: 'B', icon: 'https://b.com/i.ico' }]);
  // The old format: addresses only.
  assert.deepEqual(savedTabs('{"tabs":["https://a.com/","https://b.com/"],"active":1}'), { tabs: ['https://a.com/', 'https://b.com/'], active: 1 });
  assert.equal(savableTabs([t('https://a.com/')]).info, undefined, 'no titles: the list is what it was');
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
  }
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
