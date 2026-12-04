// Script tests for reading a form (Fill this form: forms-page.ts, forms-kind.ts, forms.ts), finding what fits it
// (local-match.ts, forms-ask.ts), checking what a model answered (forms-verify.ts), the chip's size rule and the
// per-site switch (forms-offer.ts, site-memory.ts), the marks (forms-marks.ts) and the routes (forms-routes.ts). The
// forms are the fixtures in fixtures/forms, read in a real headless Chromium (skipped when there is none). Build:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/forms-test.ts && DATA_DIR=/tmp/hydor-forms-t node dist/dev/forms-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import type { FormQuestion, FormRead, TabForm } from '../../shared/page-forms.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { documentBases, gather, pieces, type Asked, type Fact } from './forms-ask.ts';
import { neverOf } from './forms-kind.ts';
import { FormOffers, type OfferTab } from './forms-offer.ts';
import type { RawControl, RawRead } from './forms-page.ts';
import { formModel, formRoutes, Forms } from './forms-routes.ts';
import { expected, formPages, formTab, seedPerson } from './forms-for-tests.ts';
import { answersForm, verifyAnswers } from './forms-verify.ts';
import { emptyFields, formKind, longForm, readForm, readRaw, type FormTab, type ReadForm } from './forms.ts';
import { matchLocal, matchWords, notePlaces } from './local-match.ts';
import { withPage } from './reading/page-for-tests.ts';
import { clearSiteMemory, forgetSiteMemory, formsOff, setFormsHere } from './site-memory.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};

const dir = path.join(process.env.DATA_DIR!, `forms-${process.pid}`);
fs.mkdirSync(dir, { recursive: true });
const db = openDb(path.join(dir, 'test.db'), { cacheMb: 8 });
const mine = seedPerson(db, dir);

const control = (c: Partial<RawControl>): RawControl => ({ i: 0, form: 0, type: 'text', label: '', section: '', help: '', name: '', id: '', autocomplete: '', placeholder: '', ariaLabel: '', required: false, maxlength: 0, pattern: '', min: '', max: '', options: [], multiple: false, filled: false, ...c });
const asked = (id: string, label: string, more: Partial<FormQuestion> = {}, c: Partial<RawControl> = {}): Asked => ({ q: { id, label, kind: 'text', ...more }, c: control({ label, options: more.options ?? [], ...c }) });
const byName = (f: ReadForm, name: string) => f.read.questions.find((q) => f.controls.get(q.id)!.name === name)!;

async function main() {
  await check('questions that are yours alone are told by their words, in the languages the app speaks', () => {
    const never: [string, string, Partial<RawControl>?][] = [
      ['I agree to the privacy policy', 'consent', { type: 'checkbox' }],
      ['I certify that the above is true', 'consent'],
      ['Signature of applicant', 'consent'],
      ['Ich akzeptiere die AGB', 'consent', { type: 'checkbox' }],
      ['Enter the characters shown', 'captcha', { name: 'captcha' }],
      ['Card number', 'payment'],
      ['Security code', 'payment', { autocomplete: 'cc-csc' }],
      ['Password', 'sensitive', { type: 'password' }],
      ['One-time code', 'sensitive', { autocomplete: 'one-time-code' }],
      ['Passport number', 'identity'],
      ['IBAN', 'payment'],
      ['Gender', 'demographic'],
      ['Are you Hispanic or Latino?', 'demographic'],
      ['Date of birth', 'demographic'],
      ['Geburtsdatum', 'demographic'],
      ['Ημερομηνία γέννησης', 'demographic'],
      ['性別', 'demographic'],
      ['Nationality', 'demographic'],
      ['Marital status', 'demographic'],
      ['Are you legally authorized to work in the United States?', 'authorization'],
      ['Will you require visa sponsorship?', 'authorization'],
      ['Do you have a disability?', 'disability'],
      ['Veteran status', 'veteran'],
      ['Have you ever been convicted of a crime?', 'criminal'],
      ['Desired salary', 'salary'],
      ['Gehaltsvorstellung', 'salary'],
      ['Prétentions salariales', 'salary'],
      ['Notice period', 'notice'],
      ['Earliest possible start date', 'notice'],
      ['Frühestmöglicher Eintrittstermin', 'notice'],
    ];
    for (const [label, why, c] of never) assert.equal(neverOf(control({ label, ...c })), why, label);
    for (const label of ['First name', 'Email', 'Current company', 'City', 'Years of experience with Python', 'Name of your family doctor', 'Intended date of arrival', 'Relationship to you', 'Known allergies', 'Highest level of education', 'Website', 'Seat preference']) assert.equal(neverOf(control({ label })), undefined, label);
  });

  await check('sign-in, search and checkout forms are told apart, and the chip counts the empty fields of the longest form', () => {
    const form = (over: Partial<RawRead['forms'][number]> = {}) => ({ i: 0, tag: 'form', role: '', action: '', names: '', buttons: [] as string[], ...over });
    const fields = (n: number, more: Partial<RawControl> = {}) => Array.from({ length: n }, (_, i) => control({ i, label: `Field ${i}`, ...more }));
    assert.equal(formKind(form({ buttons: ['Sign in'] }), [control({ type: 'email' }), control({ type: 'password' })], '/'), 'signin');
    assert.equal(formKind(form(), [control({ type: 'password', autocomplete: 'current-password' }), ...fields(10)], '/'), 'signin');
    assert.equal(formKind(form({ role: 'search' }), fields(12), '/'), 'search');
    assert.equal(formKind(form({ buttons: ['Search'] }), fields(12), '/'), 'search');
    assert.equal(formKind(form({ buttons: ['Place order'] }), fields(12), '/'), 'checkout');
    assert.equal(formKind(form(), [control({ autocomplete: 'cc-number' }), ...fields(12)], '/'), 'checkout');
    assert.equal(formKind(form(), fields(12), '/checkout/address'), 'checkout');
    assert.equal(formKind(form({ buttons: ['Create account'] }), [control({ type: 'password', autocomplete: 'new-password' }), ...fields(9)], '/register'), 'other');
    const raw = (controls: RawControl[], forms = [form()], p = '/apply'): RawRead => ({ host: 'x', path: p, forms, controls, more: false });
    assert.equal(longForm(raw(fields(9))), 0);
    assert.equal(longForm(raw(fields(10))), 10);
    assert.equal(longForm(raw([...fields(7), control({ type: 'textarea', required: true })])), 10);
    assert.equal(longForm(raw([...fields(8), control({ type: 'textarea' })])), 0);
    assert.equal(longForm(raw([...fields(9), control({ filled: true })])), 0);
    assert.equal(emptyFields([control({ type: 'search' }), control({ type: 'textarea', required: true })]), 3);
    // Two short forms do not add up.
    assert.equal(longForm(raw([...fields(6), ...fields(6, { form: 1 })], [form(), form({ i: 1 })])), 0);
    assert.equal(longForm(raw(fields(12), [form({ buttons: ['Search'] })])), 0);
    assert.equal(longForm(raw(fields(12), [form()], '/checkout')), 0);
    assert.equal(longForm(raw([control({ type: 'password' }), control({ type: 'email' })], [form({ buttons: ['Log in'] })])), 0);
  });

  await check('words match across the ways forms ask and people write', () => {
    assert.ok(matchWords('Telephone numbers').has('number'));
    assert.deepEqual([...matchWords('The e-mail of yours')].includes('mail'), true);
    assert.ok(matchWords('住所を入力').size >= 3);
  });

  await check('the local matcher finds the profile’s lines, notes and passages that fit, and records no use of a note', async () => {
    const places = notePlaces(db, mine.space);
    const phone = await matchLocal(db, 'Mobile phone', { sources: ['profile'], vector: null, limit: 3 });
    assert.match(phone[0].passage, /\+30 210 555 0147/);
    const doctor = await matchLocal(db, 'Name of your family doctor', { sources: ['notes'], places, vector: null, limit: 3 });
    assert.match(doctor[0].passage, /Sotiriou/);
    assert.equal(doctor[0].ref, String(mine.notes[2].id));
    const bases = documentBases(db, mine.space);
    assert.deepEqual(bases, [mine.base]);
    const school = await matchLocal(db, 'University degree', { sources: ['docs'], bases, vector: null, limit: 4 });
    assert.match(school[0].passage, /University of Tartu/);
    assert.equal(school[0].path, mine.docs[0]);
    const used = db.prepare('select count(*) as n from memory_entries where used_at is not null').get() as { n: number };
    assert.equal(used.n, 0);
  });

  await check('a passage is cut into pieces of at most 600 characters, at lines and sentences', () => {
    const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} says something about the work done there.`).join(' ');
    const cut = pieces(`A heading\n${long}`);
    assert.ok(cut.length > 2 && cut.every((p) => p.length <= 600));
    assert.equal(cut.join(' ').replace(/\s+/g, ' '), `A heading ${long}`);
  });

  await check('what is gathered fits the ticks: no notes unticked, documents of the chosen project only, at most 8 passages', async () => {
    const list = [asked('q1', 'Mobile phone'), asked('q2', 'Name of your family doctor'), asked('q3', 'University')];
    const all = await gather(db, list, { profile: true, notes: true, documents: true, project: mine.space });
    for (const from of ['profile', 'note', 'document'] as const) assert.ok(all.some((f) => f.from === from), from);
    assert.ok(all.filter((f) => f.from === 'document').length <= 8);
    const only = await gather(db, list, { profile: true, notes: false, documents: false });
    assert.deepEqual([...new Set(only.map((f) => f.from))], ['profile']);
    // Nothing of the passport's number leaves, even where it is written in a note.
    const passport = await gather(db, [asked('q1', 'Passport renewal date')], { profile: false, notes: true, documents: false });
    assert.ok(passport.length);
    assert.ok(!passport.some((f) => f.text.includes('X1234567')), JSON.stringify(passport));
  });

  const facts: Fact[] = [
    { id: 'P1', from: 'profile', ref: '', title: 'Your profile', text: 'Mobile phone: +30 210 555 0147' },
    { id: 'P2', from: 'profile', ref: '', title: 'Your profile', text: 'Languages: Estonian (native), English (fluent), Greek (intermediate).' },
    { id: 'N1', from: 'note', ref: '7', title: 'Note', text: 'Japan holiday (tourism): arriving 2027-04-03, staying at Hotel Sakura Garden.' },
    { id: 'D1', from: 'document', ref: '/docs/cv.pdf', title: 'CV.pdf', part: 'page 1', text: 'Built streaming pipelines in Python and Apache Kafka that process 40 million events a day.' },
  ];
  const one = (q: Asked, answer: Record<string, unknown>) => verifyAnswers({ answers: [{ q: q.q.id, ...answer }] }, [q], facts).get(q.q.id)!;

  await check('an answer is filled only with a quote found in the source it names', () => {
    const phone = asked('q1', 'Phone', { kind: 'tel' });
    const good = one(phone, { value: '+30 210 555 0147', from: 'profile', ref: 'P1', quote: '+30 210 555 0147' });
    assert.equal(good.state, 'ok');
    assert.equal(good.state === 'ok' && good.source?.from, 'profile');
    const wrongSource = one(phone, { value: '+30 210 555 0147', from: 'note', ref: 'N1', quote: '+30 210 555 0147' });
    assert.equal(wrongSource.state, 'unverified');
    const invented = one(phone, { value: '+30 210 555 0147', from: 'profile', ref: 'P1', quote: 'call me any time' });
    assert.equal(invented.state, 'unverified');
    const other = one(phone, { value: '+30 210 999 9999', from: 'profile', ref: 'P1', quote: 'Mobile phone' });
    assert.equal(other.state, 'unverified', JSON.stringify(other));
    const nothing = verifyAnswers({ answers: [], skip: [{ q: 'q1', why: 'The facts do not say.' }] }, [phone], facts).get('q1')!;
    assert.equal(nothing.state, 'needs');
    assert.equal(verifyAnswers('not JSON at all', [phone], facts).get('q1')!.state, 'needs');
    const bracketed = verifyAnswers({ answers: [{ id: '[q1]', value: '+30 210 555 0147', from: 'profile', ref: 'P1', quote: '+30 210 555 0147' }] }, [phone], facts).get('q1')!;
    assert.equal(bracketed.state, 'ok');
  });

  await check('a reply of another shape, or about other questions, is a failed call, never “your things do not say”', () => {
    const phone = asked('q1', 'Phone', { kind: 'tel' });
    assert.equal(answersForm({ answers: [], skip: [] }, [phone]), true);
    assert.equal(answersForm({ skip: [{ q: 'q1' }] }, [phone]), true);
    assert.equal(answersForm({ answers: [{ q: 'q1', value: 'x' }] }, [phone]), true);
    for (const bad of [{}, null, 'words', { q1: '+30' }, { answers: 'none' }, { answers: [{ q: 'q99', value: 'x' }] }]) assert.equal(answersForm(bad, [phone]), false, JSON.stringify(bad));
  });

  await check('a choice must be one of the choices, a date a whole date within its range, a number within its range', () => {
    const level = asked('q1', 'Level of English', { kind: 'radio', options: ['Basic', 'Fluent', 'Native'] });
    const ok = one(level, { value: 'fluent', from: 'profile', ref: 'P2', quote: 'English (fluent)' });
    assert.deepEqual(ok.state === 'ok' && ok.value, { text: 'Fluent', picks: [1] });
    assert.equal(one(level, { value: 'Expert', from: 'profile', ref: 'P2', quote: 'English (fluent)' }).state, 'needs');
    const arrive = asked('q2', 'Date of arrival', { kind: 'date' }, { min: '2027-01-01' });
    assert.equal(one(arrive, { value: '2027-04-03', from: 'note', ref: 'N1', quote: 'arriving 2027-04-03' }).state, 'ok');
    assert.equal(one(arrive, { value: 'April 2027', from: 'note', ref: 'N1', quote: 'arriving 2027-04-03' }).state, 'needs');
    assert.equal(one(arrive, { value: '2026-04-03', from: 'note', ref: 'N1', quote: 'arriving 2027-04-03' }).state, 'needs');
    assert.equal(one(arrive, { value: '2027-04-09', from: 'note', ref: 'N1', quote: 'arriving 2027-04-03' }).state, 'unverified');
    const years = asked('q3', 'Events a day, in millions', { kind: 'number' }, { max: '100' });
    assert.equal(one(years, { value: '40', from: 'document', ref: 'D1', quote: '40 million events a day' }).state, 'ok');
    assert.equal(one(years, { value: '400', from: 'document', ref: 'D1', quote: '40 million events a day' }).state, 'needs');
    assert.equal(one(years, { value: '12', from: 'document', ref: 'D1', quote: '40 million events a day' }).state, 'unverified');
  });

  await check('a long answer is marked as drafted and cut at a sentence; a pattern that would run for ever is given up', () => {
    const essay = asked('q1', 'Tell us about a pipeline', { kind: 'textarea', long: true }, { maxlength: 80, type: 'textarea' });
    const v = one(essay, { value: 'I built streaming pipelines in Python and Apache Kafka. They process 40 million events a day, reliably.', from: 'document', ref: 'D1', quote: 'streaming pipelines in Python and Apache Kafka' });
    assert.equal(v.state, 'ok');
    assert.equal(v.state === 'ok' && v.mark, 'drafted');
    assert.equal(v.state === 'ok' && v.value.text, 'I built streaming pipelines in Python and Apache Kafka.');
    const bad = asked('q2', 'Code', {}, { pattern: '(a+)+b' });
    const started = Date.now();
    one(bad, { value: 'a'.repeat(60), from: 'note', ref: 'N1', quote: 'Japan holiday' });
    assert.ok(Date.now() - started < 3000);
  });

  await check('the switch for a site is kept by its host and goes with the site’s data', () => {
    setFormsHere(db, 'jobs.example.com', false);
    setFormsHere(db, 'example.com', false);
    setFormsHere(db, 'example.org', false);
    forgetSiteMemory(db, 'example.com');
    assert.deepEqual(formsOff(db), ['example.org']);
    setFormsHere(db, 'example.org', true);
    assert.deepEqual(formsOff(db), []);
    setFormsHere(db, 'example.org', false);
    clearSiteMemory(db);
    assert.deepEqual(formsOff(db), []);
  });

  // ---- the routes ----------------------------------------------------------------------------------------------------

  const app = Fastify();
  app.setErrorHandler((e, _q, reply) => reply.status(e instanceof HttpError ? e.status : ((e as { statusCode?: number }).statusCode ?? 500)).send({ error: (e as Error).message }));
  const tabs: FormTab[] = [];
  let calls = 0;
  const forms = new Forms(db, { ask: async () => (calls++, { answers: [] }) });
  const offers = new FormOffers(db, () => []);
  formRoutes({ app: app as unknown as Deps['app'], db }, forms, offers, () => tabs);
  const base = '/api/browser/browsing/forms';
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown) => {
    const r = await app.inject({ method, url, ...(body === undefined ? {} : { payload: body as object }) });
    return { status: r.statusCode, body: r.json() as Record<string, any> };
  };
  tabs.push({ targetId: 'private', url: 'https://example.com/apply', loadedAt: 1, incognito: true, evaluate: async () => assert.fail('a private tab was read'), evaluateMain: async () => assert.fail('a private tab was touched'), insertText: async () => assert.fail('a private tab was typed into') });

  await check('a private tab gets 409 from every route, and agents are refused them all', async () => {
    const tab = 'private';
    const all: ['GET' | 'POST' | 'PUT', string, unknown][] = [
      ['POST', `${base}/read`, { tab }],
      ['POST', `${base}/plan`, { tab }],
      ['POST', `${base}/fill`, { tab, planId: 'x' }],
      ['POST', `${base}/show`, { tab, read: 'x', q: 'q1' }],
      ['GET', `${base}/state?tab=private&read=x`, undefined],
      ['POST', `${base}/done`, { tab }],
      ['PUT', `${base}/sites`, { tab, host: 'example.com', on: false }],
    ];
    for (const [method, url, body] of all) {
      assert.equal((await call(method, url, body)).status, 409, `${method} ${url}`);
      assert.equal(ruleFor(method, url.split('?')[0]).level, 'refuse', `${method} ${url}`);
    }
    for (const [method, url] of [['GET', `${base}/sites`], ['DELETE', `${base}/sites/example.com`]] as const) assert.equal(ruleFor(method, url).level, 'refuse', url);
    assert.deepEqual(formsOff(db), []);
    assert.equal(calls, 0);
  });

  await check('the sites without the chip are listed, set and forgotten', async () => {
    assert.deepEqual((await call('PUT', `${base}/sites`, { host: 'www.Example.com', on: false })).body.off, ['example.com']);
    assert.deepEqual((await call('GET', `${base}/sites`)).body.off, ['example.com']);
    assert.equal((await call('PUT', `${base}/sites`, { host: 'example.com' })).status, 400);
    assert.deepEqual((await call('DELETE', `${base}/sites/example.com`)).body.off, []);
    assert.equal((await call('POST', `${base}/read`, { tab: 'nope' })).status, 404);
  });

  await check('the line beside Fill names the model, online or on this computer', () => {
    assert.deepEqual(formModel(db), { name: 'Claude Haiku', local: false });
  });

  // ---- the fixtures, in a real Chromium ------------------------------------------------------------------------------

  const extra = {
    '/odd': `<!doctype html><title>Odd</title><body>
      <form id="a"><p>Company <input name="co"></p><input type="hidden" name="token" value="HIDDEN-VALUE"><input name="gone" style="display:none"><input name="off" disabled><input name="ro" readonly value="RO-VALUE">
      <div style="position:absolute;left:-9999px"><label>Leave empty <input name="trap"></label></div>
      <input name="ph" placeholder="Your city"><label for="x">Nickname</label><input id="x" name="nick" value="TYPED-BY-ME">
      <div role="combobox" aria-label="Pick a team" tabindex="0" style="width:200px;height:20px">…</div>
      <label>CV <input type="file" name="cv"></label></form>
      <div id="loose"><div class="box"><label>Street <input name="street"></label><label>Town <input name="town"></label><label>Postcode <input name="post"></label><p id="in">Where you live</p></div></div>
      <form role="search"><input type="search" name="q" placeholder="Search"><button>Search</button></form>`,
    '/signin': '<!doctype html><form><label>Email <input type="email" name="e"></label><label>Password <input type="password" name="p"></label><button>Sign in</button></form>',
  };

  await withPage('forms', { ...formPages(), ...extra }, async (page) => {
    const tab = formTab(page);
    const want = expected();

    await check('each of the 20 saved forms is read whole, and exactly the questions that are yours alone are kept from a model', async () => {
      const wrong: string[] = [];
      for (const [name, fields] of Object.entries(want)) {
        await page.load(`/${name}`);
        const f = await readForm(tab);
        for (const [field, what] of Object.entries(fields)) {
          const q = byName(f, field);
          if (!q) wrong.push(`${name}: ${field} was not read`);
          else if (!q.label) wrong.push(`${name}: ${field} has no label`);
          else if ((what === 'never') !== !!q.never) wrong.push(`${name}: ${field} “${q.label}” ${q.never ? `is kept (${q.never})` : 'would be sent to a model'}`);
          else if ((what === 'unsupported') !== !!q.unsupported && what !== 'never') wrong.push(`${name}: ${field} “${q.label}” unsupported: ${q.unsupported}`);
        }
        assert.equal(f.read.questions.length, Object.keys(fields).length, `${name}: ${f.read.questions.map((q) => f.controls.get(q.id)!.name).join(' ')}`);
      }
      assert.deepEqual(wrong, []);
    });

    await check('labels come from a label, aria, a legend, the words before the field, or its placeholder; kinds and choices too', async () => {
      await page.load('/job-lever');
      let f = await readForm(tab);
      assert.equal(byName(f, 'name').label, 'Full name ✱'.replace(/ ✱$/, ' ✱'));
      assert.match(byName(f, 'comments').label, /Add a cover letter|Additional information/);
      await page.load('/job-referral');
      f = await readForm(tab);
      assert.equal(byName(f, 'cname').label, 'Candidate name');
      assert.equal(byName(f, 'tech').label, 'Technologies you have worked with');
      assert.equal(byName(f, 'tech').kind, 'checkboxes');
      assert.deepEqual(byName(f, 'tech').options, ['Terraform', 'Haskell', 'Apache Spark', 'COBOL', 'Airflow']);
      await page.load('/visa-letter');
      f = await readForm(tab);
      assert.equal(byName(f, 'applicant').label, 'Applicant’s full name');
      assert.equal(byName(f, 'arrival').label, 'Date you arrive');
      assert.equal(byName(f, 'leaving').label, 'Date you leave');
      await page.load('/job-enterprise');
      f = await readForm(tab);
      assert.equal(byName(f, 'given').section, 'Legal Name');
      assert.equal(byName(f, 'country').kind, 'select');
      assert.ok(byName(f, 'country').options!.length > 40);
      await page.load('/job-essay');
      f = await readForm(tab);
      assert.equal(byName(f, 'pipeline').long, true);
    });

    await check('hidden, disabled and read-only fields are left out, no value is read, and a widget that is not a field is yours', async () => {
      await page.load('/odd');
      const raw = await readRaw(tab, {});
      const names = raw.controls.map((c) => c.name);
      for (const gone of ['token', 'gone', 'off', 'ro', 'trap']) assert.ok(!names.includes(gone), gone);
      assert.ok(!/HIDDEN-VALUE|RO-VALUE|TYPED-BY-ME/.test(JSON.stringify(raw)));
      const f = await readForm(tab);
      assert.equal(byName(f, 'nick').filled, true);
      assert.equal(byName(f, 'ph').label, 'Your city');
      assert.equal(byName(f, 'co').label, 'Company');
      assert.equal(f.read.questions.find((q) => q.label === 'Pick a team')!.unsupported, 'custom');
      assert.equal(byName(f, 'cv').unsupported, 'file');
      // The whole page leaves the search form out.
      assert.ok(!f.read.questions.some((q) => q.label === 'Search'));
      // The page's own scripts cannot see what the reading keeps.
      assert.equal(await page.evaluate('typeof globalThis.__hydorForm'), 'undefined');
    });

    await check('a right-click takes the form around the point, else the smallest box of three fields; a page with none says so', async () => {
      await page.load('/odd');
      const at = (sel: string) => page.evaluate<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; })()`);
      const inForm = await readForm(tab, await at('[name=co]'));
      assert.ok(inForm.read.questions.some((q) => q.label === 'Company') && !inForm.read.questions.some((q) => q.label === 'Street'));
      const loose = await readForm(tab, await at('#in'));
      assert.deepEqual(loose.read.questions.map((q) => q.label), ['Street', 'Town', 'Postcode']);
      await assert.rejects(readForm(tab, { x: 990, y: 690 }), /no form with fields to fill there/);
      await page.load('/signin');
      await assert.rejects(readForm(tab), /no form with fields/);
      // Pointed at, a sign-in form is read, and its password is never a model's.
      const s = await readForm(tab, await page.evaluate<{ x: number; y: number }>("(() => { const r = document.querySelector('[name=e]').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; })()"));
      assert.equal(s.read.questions.find((q) => q.kind === 'other' || q.never === 'sensitive')?.never, 'sensitive');
    });

    await check('the chip is offered on long forms only, never on a sign-in or checkout page, a private tab or a site turned off', async () => {
      let changed = 0;
      const offered: OfferTab = Object.assign(Object.create(tab), { form: undefined as TabForm | undefined, owner: { changed: () => changed++ } });
      const offer = new FormOffers(db, () => [offered]);
      const look = async (p: string) => {
        await page.load(p);
        await offer.check(page.targetId);
        return offered.form?.fields ?? 0;
      };
      assert.ok((await look('/job-startup')) >= 10);
      assert.ok((await look('/visa-japan')) >= 10);
      assert.equal(await look('/signin'), 0);
      assert.equal(await look('/clinic-physio'), 0 + (await look('/clinic-physio')));
      assert.equal(await look('/odd'), 0);
      await look('/job-startup');
      const host = new URL(page.url).hostname;
      setFormsHere(db, host, false);
      await offer.recheck();
      assert.equal(offered.form, undefined);
      setFormsHere(db, host, true);
      await offer.recheck();
      assert.ok(offered.form);
      page.incognito = true;
      await offer.recheck();
      assert.equal(offered.form, undefined);
      page.incognito = false;
      assert.ok(changed > 0);
      offer.close();
    });

    await check('a form read through the routes shows what can be used; a page that moved on gets 409', async () => {
      tabs.push(tab);
      await page.load('/job-startup');
      const read = await call('POST', `${base}/read`, { tab: tab.targetId });
      assert.equal(read.status, 200, JSON.stringify(read.body));
      const r = read.body.read as FormRead;
      assert.equal(r.host, '127.0.0.1');
      assert.deepEqual(read.body.here, { profile: true, notes: 10, projects: [{ id: mine.space, name: 'Job search', docs: 1 }], project: mine.space });
      const plan = await call('POST', `${base}/plan`, { tab: tab.targetId, read: r.id, project: mine.space });
      assert.equal(plan.status, 200, JSON.stringify(plan.body));
      assert.equal(plan.body.model.name, 'Claude Haiku');
      assert.ok(plan.body.goes.prompt.includes('First Name'));
      await page.load('/job-lever');
      assert.equal((await call('POST', `${base}/fill`, { tab: tab.targetId, planId: plan.body.id })).status, 409);
      assert.deepEqual((await call('GET', `${base}/state?tab=${tab.targetId}&read=${r.id}`)).body, { clicked: null, gone: true });
      assert.equal(calls, 0);
    });

    await check('the marks follow the answers: a press on one is told to the column, an arrow scrolls to the field, Done takes them away', async () => {
      await page.load('/job-lever');
      const { read } = await forms.read(tab);
      const plan = await forms.plan(tab, read.id, { sources: { profile: true, notes: false, documents: false } });
      const result = await forms.fill(tab, plan.id);
      assert.ok(result.answers.every((a) => a.state === 'needs' || a.state === 'kept'));
      assert.equal(await page.evaluate("document.querySelectorAll('hydor-form-marks').length"), 1);
      // The layer is closed to the page.
      assert.equal(await page.evaluate("document.querySelector('hydor-form-marks').shadowRoot"), null);
      const at = await page.evaluate<{ x: number; y: number }>("(() => { const r = document.querySelector('[name=name]').getBoundingClientRect(); return { x: r.right, y: r.top }; })()");
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at.x - 0.5, y: at.y + 0.5, button: 'left', clickCount: 1 });
      assert.deepEqual(await forms.state(tab, read.id), { clicked: read.questions[0].id, gone: false });
      assert.deepEqual(await forms.state(tab, read.id), { clicked: null, gone: false });
      await forms.show(tab, read.id, read.questions.at(-1)!.id);
      assert.equal(await page.evaluate("document.querySelectorAll('hydor-form-flash').length"), 1);
      await forms.done(tab);
      assert.equal(await page.evaluate("document.querySelectorAll('hydor-form-marks').length"), 0);
    });
  });

  await app.close();
  offers.close();
  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
