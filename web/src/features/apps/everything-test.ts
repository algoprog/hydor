// The Apps page's topics and its one search, over the ready-made apps and the catalog as they ship:
// OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/apps/everything-test.ts && node dist/dev/everything-test.js
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogApp, ConnectionCategory, SecretView } from '@shared/connections';
import { CONNECTION_CATEGORIES, namedInWords } from '@shared/connections';
import { TEMPLATES } from '../../../../server/apps/templates.ts';
import type { Gallery, ReadyApp } from './api';
import { everything, indexOf, nameOf, partOf, search } from './everything';
import { slips } from './find';
import { APP_WORDS } from './words';
import { inTopicOrder, placeOfApp, placeOfService, serviceOrder, TOPICS, topicOf, topicOfCategory } from './topics';

const dir = join(process.cwd(), 'catalog/connections');
const services = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as CatalogApp);
const ready = TEMPLATES.map((a) => ({ ...a, installed: true, agents: true })) as ReadyApp[];

// Every ready-made app and every service has one topic, and what a topic names is there.
const ids = new Set(ready.map((t) => t.id));
for (const t of ready.filter((x) => !x.block)) assert.ok(topicOf(placeOfApp(t) ?? ''), `${t.id} has no topic`);
for (const s of services) assert.ok(topicOf(placeOfService(s)), `${s.id} has no topic`);
for (const t of TOPICS) {
  for (const id of t.apps) assert.ok(ids.has(id), `${t.id} names an app that is not there: ${id}`);
  for (const id of [...(t.also ?? []), ...(t.first ?? [])]) assert.ok(services.some((s) => s.id === id), `${t.id} names a service that is not there: ${id}`);
  for (const id of t.first ?? []) assert.equal(placeOfService(services.find((s) => s.id === id)!), t.id, `${id} is first in ${t.id} but sits elsewhere`);
}
const apps = TOPICS.flatMap((t) => t.apps);
assert.equal(new Set(apps).size, apps.length, 'an app is in two topics');
const kinds = TOPICS.flatMap((t) => t.services);
assert.equal(new Set(kinds).size, kinds.length, 'a kind of service is in two topics');
for (const c of Object.keys(CONNECTION_CATEGORIES) as ConnectionCategory[]) if (c !== 'local') assert.ok(kinds.includes(c), `${c} is in no topic`);
for (const t of ready.filter((x) => !x.block)) assert.ok(APP_WORDS[t.id], `${t.id} has no other words to find it by`);
assert.deepEqual(Object.keys(APP_WORDS).filter((id) => !ids.has(id)), []);
// The categories the ready-made apps have lead old links to a topic; a person's own category keeps its name.
for (const t of ready.filter((x) => !x.block)) assert.ok(topicOfCategory(t.category ?? ''), `${t.category} leads nowhere`);
const { installed, agents, ...recipe } = ready[0];
assert.equal(placeOfApp({ ...recipe, category: 'Beekeeping' }), 'kind:Beekeeping');
assert.equal(placeOfApp({ ...recipe, category: 'Food' }), 'home');
assert.equal(placeOfApp({ ...recipe, category: undefined }), null);
assert.deepEqual(inTopicOrder([{ id: 'new-one' }, { id: 'weather-outlook' }, { id: 'trip-planner' }]).map((x) => x.id), ['trip-planner', 'weather-outlook', 'new-one']);
assert.deepEqual(serviceOrder(services.filter((s) => placeOfService(s) === 'mail')).slice(0, 3).map((s) => s.id), ['gmail', 'google-calendar', 'slack']);

const g = {
  apps: [{ ...recipe, id: 'app_1', name: 'Απόδειξη σε πίνακα', category: 'Beekeeping', description: 'Reads a receipt' }],
  templates: ready,
} as unknown as Gallery;
const key = { name: 'WEATHER_API_KEY', hint: '…f3a9', domains: ['api.weather.example'], note: 'Forecasts', createdAt: 0, updatedAt: 0 } as SecretView;
const greek: Record<string, string> = { 'Trip planner': 'Σχεδιαστής ταξιδιού', 'Mail, chat & calendar': 'Αλληλογραφία και ημερολόγιο', 'Search and read your email in Gmail, and write drafts.': 'Διαβάστε το ταχυδρομείο σας' };
const index = indexOf(everything(g, [], services, [], [key]), (s) => greek[s] ?? s);
const names = (q: string) => search(q, index).found.map(nameOf);
const first = (q: string, ...expected: string[]) => assert.ok(expected.includes(names(q)[0]), `${q}: ${names(q).slice(0, 4).join(', ')}`);

// What started this page: a service by its name.
assert.deepEqual(names('slack').slice(0, 2).sort(), ['Slack', 'Slack bot']);
assert.equal(search('slack', index).close, false);
first('github', 'GitHub');
first('git', 'Git', 'GitHub', 'GitLab');
first('mail', 'Gmail', 'Email');
first('calendar', 'Google Calendar');
first('jira', 'Atlassian: Jira and Confluence');
first('trip', 'Trip planner');
first('flights', 'Kiwi.com');
first('invoice', 'PayPal', 'Stripe');
first('weather', 'Weather outlook', 'WEATHER_API_KEY');
first('receipt', 'Απόδειξη σε πίνακα');
// In other words than their own.
first('movie', 'What to watch');
first('pdf', 'Document Q&A');
first('resume', 'Cover letter');
first('lease', 'Explain a contract');
first('football', 'Team tracker', 'Match preview');
// By topic, both kinds come: an agent app and services.
const travel = search('travel', index).found;
assert.ok(travel.some((t) => partOf(t) === 'agent') && travel.some((t) => partOf(t) === 'connected'));
// In the app's language, accents aside.
first('ταξιδιου', 'Trip planner');
first('αποδειξη', 'Απόδειξη σε πίνακα');
first('ταχυδρομειο', 'Gmail');
// A key by its name or its host.
assert.ok(names('weather api key').includes('WEATHER_API_KEY'));
assert.ok(names('api.weather.example').includes('WEATHER_API_KEY'));
// A slip still finds it, and says it is only close.
for (const [q, name] of [['slak', 'Slack'], ['githib', 'GitHub'], ['gogle calender', 'Google Calendar'], ['notoin', 'Notion'], ['trello planer', 'Trip planner']]) {
  const r = search(q, index);
  assert.ok(r.close, `${q} is not exact`);
  assert.ok(r.found.slice(0, 4).map(nameOf).includes(name), `${q}: ${r.found.slice(0, 4).map(nameOf).join(', ')}`);
}
// A sentence finds what it is about.
for (const [q, name] of [['help me plan a trip to rome next week', 'Trip planner'], ['what can I cook with eggs and rice', 'Cook with what you have'], ['read my notion pages and summarise them', 'Notion']]) {
  const r = search(q, index);
  assert.ok(r.found.slice(0, 5).map(nameOf).includes(name), `${q}: ${r.found.slice(0, 5).map(nameOf).join(', ')}`);
}
// Little words beside the one that says it ("my email", "connect slack") neither hide anything nor lead elsewhere.
for (const [q, name] of [['my email', 'Email'], ['connect slack', 'Slack'], ["what's on", 'What’s on'], ['what to watch', 'What to watch']]) {
  const r = search(q, index);
  assert.equal(r.close, false, `${q} is exact`);
  assert.equal(nameOf(r.found[0]), name);
}
assert.ok(names('my email').length > 3, 'as many as "email" finds');

// In every language of the app, as people there would type it: with words that change their endings, and in Chinese and
// Japanese without spaces between them.
const languages: Record<string, [query: string, first: string[], ...also: string[]][]> = {
  de: [['Rechnungen', ['stripe', 'paypal']], ['meine Mails lesen', ['email', 'gmail']], ['eine Reise planen', ['trip-planner']], ['slack verbinden', ['slack']], ['Rezept', ['fridge-recipes', 'meal-planner']]],
  es: [['facturas', ['stripe', 'paypal']], ['leer mi correo', ['email', 'gmail']], ['planear un viaje', ['trip-planner']], ['box', ['box']]],
  fr: [['factures', ['stripe', 'paypal']], ['lire mes e-mails', ['email', 'gmail']], ['organiser un voyage', ['trip-planner']], ['cadeau', ['gift-ideas']]],
  pt: [['faturas', ['stripe', 'paypal']], ['ler meus e-mails', ['email', 'gmail']], ['planejar uma viagem', ['trip-planner']], ['conectar slack', ['slack']]],
  el: [['τιμολόγιο', ['stripe', 'paypal']], ['να διαβάζει τα email μου', ['email', 'gmail']], ['οργάνωση ταξιδιού', ['trip-planner']], ['ξενοδοχείο', ['trip-planner', 'trivago'], 'trivago'], ['συνταγή', ['meal-planner', 'fridge-recipes'], 'fridge-recipes']],
  ja: [['請求書', ['stripe', 'paypal']], ['メールを読む', ['email', 'gmail']], ['旅行を計画したい', ['trip-planner']], ['slackに接続', ['slack']]],
  zh: [['电子邮件', ['email']], ['读邮件', ['email', 'gmail']], ['计划旅行', ['trip-planner']], ['看天气', ['weather-outlook']], ['连接slack', ['slack']]],
};
const thingId = (x: ReturnType<typeof search>['found'][number]) => (x.kind === 'app' ? x.app.id : x.kind === 'service' ? x.service.id : nameOf(x));
for (const [lang, cases] of Object.entries(languages)) {
  const dict = JSON.parse(readFileSync(join(process.cwd(), `web/src/i18n/${lang}.json`), 'utf8')) as Record<string, string>;
  const there = indexOf(everything({ ...g, apps: [] } as Gallery, [], services, [], []), (s) => dict[s] ?? s);
  for (const [q, first, ...also] of cases) {
    const ids = search(q, there).found.map(thingId);
    assert.ok(first.includes(ids[0]), `${lang}, ${q}: ${ids.slice(0, 5).join(', ')}`);
    for (const id of also) assert.ok(ids.includes(id), `${lang}, ${q} misses ${id}: ${ids.slice(0, 8).join(', ')}`);
  }
}
// A brand's name stays as it is in every language, one made of words is translated.
assert.deepEqual(['Box', 'Linear', 'Close', 'Email', 'Slack bot'].map((name) => namedInWords(services.find((s) => s.name === name)!)), [false, false, false, true, true]);
// Nothing like it: nothing, rather than everything.
assert.deepEqual(names('xyzzyq'), []);
assert.deepEqual(names('   '), []);
assert.deepEqual([slips('slak', 'slack', 1), slips('githib', 'github', 1), slips('calender', 'calendar', 2), slips('abc', 'xyz', 1), slips('notoin', 'notion', 1)], [1, 1, 1, 2, 1]);
console.log('Topics hold every app and service, and one search finds them all.');
