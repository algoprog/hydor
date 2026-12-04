// Script tests for what Fill this form types into your page (forms-fill.ts, through forms-routes.ts), in a real headless
// Chromium (skipped when there is none): nothing is ever submitted (a page with Submit, Next, Pay, Send, image-submit and
// link buttons counts no click, no key and no request, though some of its fields try to send the form by themselves);
// every field is read back, and one that did not take is yours; a field that holds something is left alone unless you
// say; a page drawn again is noticed. Build:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/forms-fill-test.ts && DATA_DIR=/tmp/hydor-forms-t node dist/dev/forms-fill-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { FormAnswer, FormResult } from '../../shared/page-forms.ts';
import { openDb } from '../db.ts';
import { Forms } from './forms-routes.ts';
import { formTab, seedPerson, standInModel } from './forms-for-tests.ts';
import { withPage } from './reading/page-for-tests.ts';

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

const dir = path.join(process.env.DATA_DIR!, `forms-fill-${process.pid}`);
fs.mkdirSync(dir, { recursive: true });
const db = openDb(path.join(dir, 'test.db'), { cacheMb: 8 });
const mine = seedPerson(db, dir);

/** Counts every press on a button or link, every key and every input the page hears. */
const COUNT = `<script>
  window.hits = { press: 0, key: 0, input: 0, change: 0 };
  for (const type of ['pointerdown', 'mousedown', 'click', 'auxclick'])
    addEventListener(type, (e) => { if (e.target.closest && e.target.closest('button, input[type=submit], input[type=button], input[type=image], a, [role=button]')) window.hits.press++; }, true);
  for (const type of ['keydown', 'keypress', 'keyup']) addEventListener(type, () => window.hits.key++, true);
  addEventListener('input', () => window.hits.input++, true);
  addEventListener('change', () => window.hits.change++, true);
</script>`;

const APPLY = `<!doctype html><title>Apply</title><body>${COUNT}
<h1>Apply</h1>
<form action="/sent" method="post">
  <label>Full name <input name="name"></label>
  <label>Email <input type="email" name="email"></label>
  <label>Mobile phone <input type="tel" name="phone" oninput="this.value = this.value.replace(/\\s/g, '')"></label>
  <label>City you live in <input name="city" oninput="this.form.requestSubmit()"></label>
  <label>Current employer <input name="employer" onchange="this.form.submit()"></label>
  <label>Home country <select name="country" onchange="this.form.submit()"><option value="">Select…</option><option>Estonia</option><option>Greece</option></select></label>
  <label>Date you arrive in Japan <input type="date" name="arrive"></label>
  <label>Years of Python <input type="number" name="years"></label>
  <label>Short bio: pipelines you built <textarea name="bio" maxlength="300"></textarea></label>
  <fieldset><legend>Seat preference</legend><label><input type="radio" name="seat" value="w"> Window</label><label><input type="radio" name="seat" value="a"> Aisle</label></fieldset>
  <fieldset><legend>Skills</legend><label><input type="checkbox" name="skill" value="py"> Python</label><label><input type="checkbox" name="skill" value="go"> Go</label><label><input type="checkbox" name="skill" value="rs"> Rust</label></fieldset>
  <fieldset><legend>Are you vegetarian?</legend><div role="button"><label><input type="radio" name="veg" value="y"> Yes</label><label><input type="radio" name="veg" value="n"> No</label></div></fieldset>
  <label>Website <input name="web" oninput="this.value = ''"></label>
  <label>Blood type <input name="blood" value="kept as it is"></label>
  <label>GitHub profile <input type="url" name="github"></label>
  <button>Submit</button>
  <button type="button">Next</button>
  <button type="submit" name="pay">Pay now</button>
  <input type="submit" value="Send application">
  <input type="image" alt="Apply" src="data:,">
  <a href="/elsewhere">Continue</a>
</form>`;

const AUTO = `<!doctype html><title>Eager</title><body>${COUNT}
<form action="/sent" method="post">
  <label>Full name <input name="name" oninput="this.form.querySelector('button').click()"></label>
  <button>Submit</button>
</form>`;

const ANSWERS = {
  'Full name': { value: 'Maren Ilves', quote: 'Maren Ilves' },
  Email: { value: 'maren.ilves@example.org', quote: 'maren.ilves@example.org' },
  'Mobile phone': { value: '+30 210 555 0147', quote: '+30 210 555 0147' },
  'City you live in': { value: 'Athens', quote: 'I live in Athens' },
  'Current employer': { value: 'Brightwater Analytics', quote: 'Brightwater Analytics' },
  'Home country': { value: 'Greece', quote: 'Athens, Greece' },
  'Date you arrive': { value: '2027-04-03', quote: 'arriving 2027-04-03' },
  'Years of Python': { value: '7', quote: 'Python (7 years)' },
  'Short bio': { value: 'I built streaming pipelines in Python and Apache Kafka.', quote: 'Built streaming pipelines in Python and Apache Kafka' },
  'Seat preference': { value: 'Aisle', quote: 'prefer an aisle seat' },
  Skills: { value: ['Python', 'Go'], quote: 'Python (7 years), Go' },
  vegetarian: { value: 'Yes', quote: 'I am vegetarian' },
  Website: { value: 'https://marenilves.example', quote: 'https://marenilves.example' },
  'Blood type': { value: 'O+', quote: 'blood type is O positive' },
  // A quote that is not in anything sent: not typed.
  GitHub: { value: 'https://github.example/somebody-else', quote: 'my other account', ref: 'P1' },
};

const SOURCES = { profile: true, notes: true, documents: true, project: mine.space };

async function main() {
  let sent = 0;
  let elsewhere = 0;
  await withPage(
    'forms-fill',
    { '/apply': APPLY, '/auto': AUTO, '/sent': () => (sent++, { body: 'sent' }), '/elsewhere': () => (elsewhere++, { body: 'elsewhere' }) },
    async (page) => {
      const tab = formTab(page);
      let calls = 0;
      const model = standInModel(ANSWERS);
      const forms = new Forms(db, { ask: async (q) => (calls++, model(q)), settle: 60 });
      const values = () =>
        page.evaluate<Record<string, any>>(`(() => { const f = document.forms[0]; const v = {}; for (const e of f.elements) { if (!e.name) continue; if (e.type === 'radio' || e.type === 'checkbox') { if (e.checked) v[e.name] = (v[e.name] || []).concat(e.value); } else v[e.name] = e.value; } return v; })()`);
      let result!: FormResult;
      let planId = '';
      const answer = (label: string): FormAnswer => {
        const q = questions.find((x) => x.label.includes(label))!;
        return result.answers.find((a) => a.q === q.id)!;
      };
      let questions: { id: string; label: string }[] = [];

      await check('filling a page with Submit, Next, Pay, Send, image and link buttons presses none of them, presses no key and sends nothing', async () => {
        const { read } = await forms.read(tab);
        questions = read.questions;
        assert.ok(!questions.some((q) => /Submit|Next|Pay|Send|Continue|^Apply$/.test(q.label)), questions.map((q) => q.label).join(', '));
        const plan = await forms.plan(tab, read.id, { sources: SOURCES });
        assert.equal(plan.long, false);
        planId = plan.id;
        result = await forms.fill(tab, planId);
        await new Promise((r) => setTimeout(r, 400));
        const hits = await page.evaluate<{ press: number; key: number; input: number; change: number }>('window.hits');
        assert.deepEqual([hits.press, hits.key, sent, elsewhere], [0, 0, 0, 0], JSON.stringify(hits));
        // The page heard what was typed as input of its own.
        assert.ok(hits.input >= 8 && hits.change >= 5, JSON.stringify(hits));
        assert.equal(await page.evaluate('location.pathname'), '/apply');
      });

      await check('each kind of native field is typed, picked or ticked, and read back', async () => {
        const v = await values();
        assert.equal(v.name, 'Maren Ilves');
        assert.equal(v.email, 'maren.ilves@example.org');
        // The page rewrote the number its own way: still what was typed.
        assert.equal(v.phone, '+302105550147');
        assert.equal(v.city, 'Athens');
        assert.equal(v.employer, 'Brightwater Analytics');
        assert.equal(v.country, 'Greece');
        assert.equal(v.arrive, '2027-04-03');
        assert.equal(v.years, '7');
        assert.equal(v.bio, 'I built streaming pipelines in Python and Apache Kafka.');
        assert.deepEqual(v.seat, ['a']);
        assert.deepEqual(v.skill, ['py', 'go']);
        for (const label of ['Full name', 'Email', 'Mobile phone', 'City', 'Current employer', 'Home country', 'Date you arrive', 'Years of Python', 'Seat preference']) assert.equal(answer(label).state, 'filled', `${label}: ${answer(label).why}`);
        assert.deepEqual(answer('Skills').values, ['Python', 'Go']);
        assert.equal(answer('Short bio').mark, 'drafted');
        assert.equal(answer('Full name').mark, 'found');
        assert.equal(calls, 1);
      });

      await check('a field the page clears, a choice inside a button and one that holds something are yours or left alone', async () => {
        const v = await values();
        assert.equal(v.web, '');
        assert.equal(answer('Website').state, 'needs');
        assert.match(answer('Website').why!, /did not take/);
        assert.equal(v.veg, undefined);
        assert.equal(answer('vegetarian').state, 'needs');
        assert.equal(v.blood, 'kept as it is');
        assert.equal(answer('Blood type').state, 'kept');
      });

      await check('an Unverified answer is not typed until you take it; what you write is typed as yours; nothing asks the model again', async () => {
        assert.equal((await values()).github, '');
        assert.equal(answer('GitHub').state, 'unverified');
        const q = (label: string) => questions.find((x) => x.label.includes(label))!.id;
        await assert.rejects(forms.fill(tab, planId, { accept: [q('Full name')] }), /Only an Unverified/);
        result = await forms.fill(tab, planId, { accept: [q('GitHub')] });
        assert.equal((await values()).github, 'https://github.example/somebody-else');
        assert.equal(answer('GitHub').state, 'filled');
        result = await forms.fill(tab, planId, { values: { [q('Blood type')]: 'O+', [q('Skills')]: ['Rust'] } });
        const v = await values();
        assert.equal(v.blood, 'O+');
        assert.deepEqual(v.skill, ['rs']);
        assert.equal(answer('Blood type').mark, 'yours');
        // Asking for the same plan again types nothing more and asks nothing.
        result = await forms.fill(tab, planId);
        assert.equal(calls, 1);
        const hits = await page.evaluate<{ press: number; key: number }>('window.hits');
        assert.deepEqual([hits.press, hits.key, sent, elsewhere], [0, 0, 0, 0]);
      });

      await check('after the filling the page can send its form again, as it did before', async () => {
        assert.match(await page.evaluate<string>('HTMLFormElement.prototype.submit.toString()'), /native code/);
        assert.match(await page.evaluate<string>('HTMLFormElement.prototype.requestSubmit.toString()'), /native code/);
      });

      await check('Replace what is there types over what a field holds', async () => {
        await page.load('/apply');
        const { read } = await forms.read(tab);
        questions = read.questions;
        const plan = await forms.plan(tab, read.id, { sources: SOURCES, replace: true });
        result = await forms.fill(tab, plan.id);
        assert.equal((await values()).blood, 'O+', JSON.stringify(answer('Blood type')));
        assert.equal(answer('Blood type').state, 'filled');
        assert.equal(sent, 0);
      });

      await check('a field the page has drawn again is not typed into', async () => {
        await page.load('/apply');
        const { read } = await forms.read(tab);
        questions = read.questions;
        const plan = await forms.plan(tab, read.id, { sources: SOURCES });
        await page.evaluate("(() => { const e = document.querySelector('[name=name]'); e.replaceWith(e.cloneNode()); })()");
        result = await forms.fill(tab, plan.id);
        assert.equal((await values()).name, '');
        assert.match(answer('Full name').why!, /drawn this field again/);
        assert.equal((await values()).email, 'maren.ilves@example.org');
      });

      await check('a page that presses its own Submit as it is typed into still sends nothing', async () => {
        await page.load('/auto');
        const { read } = await forms.read(tab);
        questions = read.questions;
        const plan = await forms.plan(tab, read.id, { sources: SOURCES });
        result = await forms.fill(tab, plan.id);
        await new Promise((r) => setTimeout(r, 400));
        assert.equal(sent, 0);
        assert.equal(await page.evaluate('location.pathname'), '/auto');
        assert.equal((await values()).name, 'Maren Ilves');
      });
    },
  );
  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
