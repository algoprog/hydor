// Fill this form from my documents (docs/plans/browser-features/3-memory-forms.md), on a tab of your own browsing:
//   POST /api/browser/browsing/forms/read   { tab, point? }        the form's questions, and what can be used
//   POST /api/browser/browsing/forms/plan   { tab, read?, sources, project?, quick?, replace? }
//                                                                  what would be sent, and to which model (nothing is)
//   POST /api/browser/browsing/forms/fill   { tab, planId, accept?, values? }
//                                                                  ask (once), check, and type into the page; or type
//                                                                  an Unverified answer you accept, or one you wrote
//   POST /api/browser/browsing/forms/show   { tab, read, q }       scroll the page to a question's field
//   GET  /api/browser/browsing/forms/state  ?tab&read              a mark pressed on the page; whether it changed
//   POST /api/browser/browsing/forms/done   { tab }                take the marks away
//   GET  /api/browser/browsing/forms/sites                         the sites without the chip
//   PUT  /api/browser/browsing/forms/sites  { host, on }           the chip on a site
//   DELETE /api/browser/browsing/forms/sites/:host                 forget a site's switch, as its data is deleted
// All are yours alone (agents are refused /api/browser/browsing/), and a private tab answers 409. Nothing is ever
// submitted: forms-fill.ts has no way to press a button.
import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import {
  DEFAULT_SOURCES,
  NEVER_WHY,
  SHORT_FORM,
  UNSUPPORTED_WHY,
  type FormAnswer,
  type FormPlan,
  type FormPoll,
  type FormQuestion,
  type FormRead,
  type FormResult,
  type FormSourcesHere,
  type FormSourcesPicked,
} from '../../shared/page-forms.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { automaticNow, customModel, helperJson, helperModelId, type HelperAsk } from '../helper.ts';
import { userProfile } from '../memory/profile.ts';
import { spaceViews } from '../spaces/index.ts';
import { documentBases, formPrompt, gather, type Asked, type Fact } from './forms-ask.ts';
import { fillFields, type FillItem } from './forms-fill.ts';
import { marksScript, type PageMark } from './forms-marks.ts';
import { FormOffers } from './forms-offer.ts';
import { formHost, readForm, samePage, type FormTab, type ReadForm } from './forms.ts';
import { answersForm, fitValue, verifyAnswers, type Value, type Verdict } from './forms-verify.ts';
import { noteCount, notePlaces } from './local-match.ts';
import { ownTabs, readingTab } from './reading/job.ts';
import { forgetSiteMemory, formsOff, setFormsHere } from './site-memory.ts';

/** The project whose documents were used last. */
const PROJECT_KEY = 'browser.forms.project';
const KEPT = 20;
const CHANGED = 'The page changed since the form was read: read it again';
const NOT_SAID = 'Your things do not say.';
const NOTHING_FITS = 'Nothing in your profile, notes or documents fits this.';
const LEFT = 'Left for an agent session, which is not here yet.';

interface Planned {
  plan: FormPlan;
  form: ReadForm;
  replace: boolean;
  facts: Fact[];
  /** The model's answers as judged, once asked. */
  verdicts?: Map<string, Verdict>;
  asking?: boolean;
  calls: number;
  answers: Map<string, FormAnswer>;
}

export interface FormsOptions {
  /** The model's reply to a question, parsed (the helper model by default). */
  ask?: (q: HelperAsk) => Promise<unknown>;
  /** The model's name and whether it runs on this computer, as the column says them. */
  model?: () => { name: string; local: boolean };
  /** How long after typing the fields are read back, in ms. */
  settle?: number;
}

/** Who the helper is now, as the line beside Fill says it. */
export function formModel(db: DB): { name: string; local: boolean } {
  const id = helperModelId(db);
  const chosen = id !== 'auto' ? customModel(id) : null;
  const auto = id === 'auto' ? automaticNow(db) : null;
  const m = chosen ?? (auto && 'model' in auto ? auto.model : null);
  if (m) return { name: m.label, local: !!m.local || m.provider === 'ollama' || m.provider === 'vllm' };
  return { name: auto && 'program' in auto && auto.program === 'codex' ? 'Codex' : 'Claude Haiku', local: false };
}

export class Forms {
  private reads = new Map<string, ReadForm>();
  private plans = new Map<string, Planned>();

  constructor(
    private db: DB,
    private o: FormsOptions = {},
  ) {}

  private keep<T>(map: Map<string, T>, id: string, v: T) {
    map.set(id, v);
    while (map.size > KEPT) map.delete(map.keys().next().value!);
  }

  /** What can be ticked as sources, and the projects with documents, the one used last first. */
  sources(): FormSourcesHere & { project: string } {
    const views = spaceViews(this.db)
      .map((s) => ({ id: s.id, name: s.name, docs: documentBases(this.db, s.id).length ? s.docs : 0, at: s.lastAt ?? s.createdAt }))
      .filter((s) => s.docs > 0)
      .sort((a, b) => b.at - a.at);
    const shared = this.sharedDocs();
    const projects = [...views.map(({ id, name, docs }) => ({ id, name, docs })), ...(shared ? [{ id: '', name: 'Shared documents', docs: shared }] : [])];
    const last = kvGet(this.db, PROJECT_KEY);
    if (last !== null) projects.sort((a, b) => Number(b.id === last) - Number(a.id === last));
    const project = projects[0]?.id ?? '';
    return { profile: !!userProfile(this.db)?.text.trim(), notes: noteCount(this.db, notePlaces(this.db, project || undefined)), projects, project };
  }

  private sharedDocs(): number {
    const bases = documentBases(this.db);
    if (!bases.length) return 0;
    return (this.db.prepare(`select count(*) as n from kb_docs where base in (${bases.map(() => '?').join(',')})`).get(...bases) as { n: number }).n;
  }

  async read(tab: FormTab, point?: { x: number; y: number }): Promise<{ read: FormRead; here: FormSourcesHere & { project: string } }> {
    const form = await readForm(tab, point);
    this.keep(this.reads, form.read.id, form);
    await this.unmark(tab);
    const chipOff = formsOff(this.db).includes(form.read.host);
    return { read: { ...form.read, ...(chipOff ? { chipOff } : {}) }, here: this.sources() };
  }

  private formOf(tab: FormTab, id: string): ReadForm {
    const form = this.reads.get(id);
    if (!form || form.read.tab !== tab.targetId) throw new HttpError(404, 'Read the form again');
    if (!samePage(tab, form)) throw new HttpError(409, CHANGED);
    return form;
  }

  /** What would be sent for a form with these sources, and to which model. Nothing is sent. */
  async plan(tab: FormTab, id: string, o: { sources: FormSourcesPicked; quick?: boolean; replace?: boolean }): Promise<FormPlan> {
    const form = this.formOf(tab, id);
    const asked: Asked[] = form.read.questions.filter((q) => !q.never && !q.unsupported && q.label && (!q.filled || o.replace)).map((q) => ({ q, c: form.controls.get(q.id)! }));
    const long = asked.length > SHORT_FORM || asked.some((a) => a.q.long);
    const quick = long && !!o.quick;
    const taken = long ? (quick ? asked.slice(0, SHORT_FORM) : []) : asked;
    if (o.sources.documents) kvSet(this.db, PROJECT_KEY, o.sources.project ?? '');
    const facts = taken.length ? await gather(this.db, taken, o.sources) : [];
    // The page may have moved on while the facts were looked for.
    this.formOf(tab, id);
    const count = (from: Fact['from']) => facts.filter((f) => f.from === from).length;
    const plan: FormPlan = {
      id: crypto.randomBytes(8).toString('hex'),
      read: id,
      long,
      quick,
      asked: taken.map((a) => a.q.id),
      left: long ? asked.slice(taken.length).map((a) => a.q.id) : [],
      facts: { profile: count('profile'), notes: count('note'), documents: count('document') },
      model: (this.o.model ?? (() => formModel(this.db)))(),
      goes: taken.length && facts.length ? formPrompt(taken, facts) : null,
    };
    this.keep(this.plans, plan.id, { plan, form, replace: !!o.replace, facts, calls: 0, answers: new Map() });
    return plan;
  }

  /** Why a question is not asked, as it shows before and after filling. */
  private standing(p: Planned, q: FormQuestion): FormAnswer {
    const needs = (why: string): FormAnswer => ({ q: q.id, state: 'needs', why });
    if (q.never) return needs(NEVER_WHY[q.never]);
    if (q.unsupported) return needs(UNSUPPORTED_WHY[q.unsupported]);
    if (q.filled && !p.replace) return { q: q.id, state: 'kept', why: 'It already holds something.' };
    if (!q.label) return needs('The page gives this field no name.');
    if (p.plan.left.includes(q.id) || (p.plan.long && !p.plan.quick)) return needs(LEFT);
    if (!p.plan.goes) return needs(NOTHING_FITS);
    return { q: q.id, state: 'waiting' };
  }

  private plannedOf(tab: FormTab, planId: string): Planned {
    const p = this.plans.get(planId);
    if (!p || p.form.read.tab !== tab.targetId) throw new HttpError(404, 'Read the form again');
    this.formOf(tab, p.plan.read);
    return p;
  }

  private asked(p: Planned): Asked[] {
    return p.plan.asked.map((id) => ({ q: p.form.read.questions.find((q) => q.id === id)!, c: p.form.controls.get(id)! }));
  }

  private item(p: Planned, q: FormQuestion, value: Value): FillItem {
    return { q: q.id, control: p.form.controls.get(q.id)!.i, kind: q.kind, options: q.options, value };
  }

  /** Types values into their fields and writes down what became of each. */
  private async type(tab: FormTab, p: Planned, list: { q: FormQuestion; value: Value; answer: Omit<FormAnswer, 'q' | 'state'> }[], replace: boolean) {
    const done = await fillFields(
      tab,
      p.form.token,
      list.map((x) => this.item(p, x.q, x.value)),
      { replace, settle: this.o.settle },
    );
    for (const x of list) {
      const r = done.get(x.q.id)!;
      const values = x.value.picks && x.q.kind === 'checkboxes' ? x.value.picks.map((i) => x.q.options![i]) : undefined;
      p.answers.set(x.q.id, { q: x.q.id, ...x.answer, value: x.value.text, ...(values ? { values } : {}), ...(r.ok ? { state: 'filled' } : { state: 'needs', why: r.why }) });
    }
  }

  /**
   * The first press asks the model once and types what passes the checks. A later one with `accept` types Unverified
   * answers you take as they are, and with `values` what you wrote in the column.
   */
  async fill(tab: FormTab, planId: string, o: { accept?: string[]; values?: Record<string, string | string[]> } = {}): Promise<FormResult> {
    const p = this.plannedOf(tab, planId);
    const question = (id: string) => {
      const q = p.form.read.questions.find((x) => x.id === id);
      if (!q) throw new HttpError(404, 'No such question on this form');
      if (q.never || q.unsupported) throw new HttpError(409, q.never ? NEVER_WHY[q.never] : UNSUPPORTED_WHY[q.unsupported!]);
      return q;
    };
    if (o.accept?.length || (o.values && Object.keys(o.values).length)) {
      const list: { q: FormQuestion; value: Value; answer: Omit<FormAnswer, 'q' | 'state'> }[] = [];
      for (const id of o.accept ?? []) {
        const q = question(id);
        const v = p.verdicts?.get(id);
        if (v?.state !== 'unverified') throw new HttpError(409, 'Only an Unverified answer is taken as it is');
        list.push({ q, value: v.value, answer: { mark: v.mark, source: v.source, why: v.why } });
      }
      for (const [id, raw] of Object.entries(o.values ?? {})) {
        const q = question(id);
        const fit = fitValue({ q, c: p.form.controls.get(id)! }, raw);
        if ('why' in fit) throw new HttpError(400, fit.why);
        list.push({ q, value: fit.value, answer: { mark: 'yours' } });
      }
      // What you ask for yourself replaces what the field holds.
      await this.type(tab, p, list, true);
    } else if (!p.verdicts) {
      if (p.plan.long && !p.plan.quick) throw new HttpError(409, 'This form is long: use the quick model on its first questions');
      if (p.asking) throw new HttpError(409, 'This form is being filled');
      p.asking = true;
      try {
        const asked = this.asked(p);
        if (p.plan.goes) {
          p.calls++;
          const ask = this.o.ask ?? ((q: HelperAsk) => helperJson<unknown>(this.db, q, 'answers to the form'));
          const reply = await ask({ ...p.plan.goes, maxTokens: 3000, timeoutMs: 90_000, task: 'filling a form' });
          if (!answersForm(reply, asked)) throw new HttpError(502, 'The helper model did not answer with answers to the form');
          p.verdicts = verifyAnswers(reply, asked, p.facts);
        } else p.verdicts = new Map();
        // The person may have moved on while the model answered.
        this.formOf(tab, p.plan.read);
        const ok: { q: FormQuestion; value: Value; answer: Omit<FormAnswer, 'q' | 'state'> }[] = [];
        for (const a of asked) {
          const v = p.verdicts.get(a.q.id);
          if (!v) continue;
          if (v.state === 'needs') p.answers.set(a.q.id, { q: a.q.id, state: 'needs', why: v.why });
          else if (v.state === 'unverified') p.answers.set(a.q.id, { q: a.q.id, state: 'unverified', value: v.value.text, mark: v.mark, source: v.source, why: v.why });
          else ok.push({ q: a.q, value: v.value, answer: { mark: v.mark, source: v.source } });
        }
        await this.type(tab, p, ok, p.replace);
      } finally {
        p.asking = false;
      }
    }
    await this.mark(tab, p);
    return this.result(p);
  }

  private result(p: Planned): FormResult {
    return { plan: p.plan.id, calls: p.calls, answers: p.form.read.questions.map((q) => p.answers.get(q.id) ?? this.standing(p, q)) };
  }

  private async mark(tab: FormTab, p: Planned) {
    const marks: PageMark[] = [];
    for (const a of this.result(p).answers) {
      if (a.state === 'waiting' || a.state === 'kept') continue;
      const q = p.form.read.questions.find((x) => x.id === a.q)!;
      const how = a.state === 'filled' ? (a.mark === 'drafted' ? 'Drafted from your things' : a.mark === 'yours' ? 'Your answer' : 'From your things') : a.state === 'unverified' ? 'Unverified' : 'Needs you';
      marks.push({ q: a.q, control: p.form.controls.get(a.q)!.i, state: a.state, ...(a.mark ? { mark: a.mark } : {}), title: `${how}: ${q.label}`.slice(0, 200) });
    }
    await tab.evaluate(marksScript({ op: 'show', token: p.form.token, marks })).catch(() => {});
  }

  /** Scrolls the page to a question's field and rings it for a moment. */
  async show(tab: FormTab, readId: string, q: string) {
    const form = this.formOf(tab, readId);
    const c = form.controls.get(q);
    if (!c) throw new HttpError(404, 'No such question on this form');
    await tab.evaluate(marksScript({ op: 'flash', token: form.token, i: c.i }));
  }

  async state(tab: FormTab, readId: string): Promise<FormPoll> {
    const form = this.reads.get(readId);
    if (!form || form.read.tab !== tab.targetId || !samePage(tab, form)) return { clicked: null, gone: true };
    return tab.evaluate<FormPoll>(marksScript({ op: 'poll', token: form.token })).catch(() => ({ clicked: null, gone: true }));
  }

  private unmark(tab: FormTab) {
    return tab.evaluate(marksScript({ op: 'remove' })).catch(() => {});
  }

  /** The column closed: the marks go, and what was read of the tab's forms is forgotten. */
  async done(tab: FormTab) {
    await this.unmark(tab);
    for (const [id, f] of this.reads) if (f.read.tab === tab.targetId) this.reads.delete(id);
    for (const [id, p] of this.plans) if (p.form.read.tab === tab.targetId) this.plans.delete(id);
  }
}

// ---- the routes -----------------------------------------------------------------------------------------------------

const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;
const Q = (req: FastifyRequest) => (req.query ?? {}) as Record<string, string | undefined>;
const str = (v: unknown, name: string): string => {
  if (typeof v !== 'string' || !v) throw new HttpError(400, `Send ${name}`);
  return v;
};

function pickedSources(v: unknown, project: unknown): FormSourcesPicked {
  if (v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v))) throw new HttpError(400, 'sources: { profile, notes, documents }');
  const s = (v ?? {}) as Record<string, unknown>;
  const on = (k: 'profile' | 'notes' | 'documents') => (typeof s[k] === 'boolean' ? (s[k] as boolean) : DEFAULT_SOURCES[k]);
  const from = project ?? s.project;
  if (from !== undefined && typeof from !== 'string') throw new HttpError(400, 'project: a project’s id');
  return { profile: on('profile'), notes: on('notes'), documents: on('documents'), ...(from ? { project: from } : {}) };
}

export function formRoutes(d: Pick<Deps, 'app' | 'db'>, forms: Forms, offers: FormOffers, tabs: () => readonly FormTab[] = ownTabs as unknown as () => FormTab[]) {
  const { app, db } = d;
  const tabOf = (id: unknown) => readingTab<FormTab>(str(id, 'tab'), tabs());
  const base = '/api/browser/browsing/forms';

  app.post(`${base}/read`, async (req) => {
    const tab = tabOf(B(req).tab);
    const point = B(req).point as { x?: unknown; y?: unknown } | undefined;
    if (point !== undefined && (typeof point !== 'object' || !Number.isFinite(point?.x) || !Number.isFinite(point?.y))) throw new HttpError(400, 'point: { x, y } in the page’s pixels');
    return forms.read(tab, point as { x: number; y: number } | undefined);
  });
  app.post(`${base}/plan`, async (req) => {
    const tab = tabOf(B(req).tab);
    const sources = pickedSources(B(req).sources, B(req).project);
    const read = B(req).read === undefined ? (await forms.read(tab)).read.id : str(B(req).read, 'read');
    return forms.plan(tab, read, { sources, quick: B(req).quick === true, replace: B(req).replace === true });
  });
  app.post(`${base}/fill`, async (req) => {
    const tab = tabOf(B(req).tab);
    const { accept, values } = B(req);
    if (accept !== undefined && (!Array.isArray(accept) || accept.length > 150 || accept.some((x) => typeof x !== 'string'))) throw new HttpError(400, 'accept: a list of question ids');
    const fine = (v: unknown) => (typeof v === 'string' && v.length <= 20_000) || (Array.isArray(v) && v.length <= 100 && v.every((x) => typeof x === 'string'));
    if (values !== undefined && (!values || typeof values !== 'object' || Array.isArray(values) || !Object.values(values).every(fine))) throw new HttpError(400, 'values: { question id: answer }');
    return forms.fill(tab, str(B(req).planId, 'planId'), { accept: accept as string[] | undefined, values: values as Record<string, string | string[]> | undefined });
  });
  app.post(`${base}/show`, async (req) => {
    await forms.show(tabOf(B(req).tab), str(B(req).read, 'read'), str(B(req).q, 'q'));
    return { ok: true };
  });
  app.get(`${base}/state`, async (req) => forms.state(tabOf(Q(req).tab), str(Q(req).read, 'read')));
  app.post(`${base}/done`, async (req) => {
    await forms.done(tabOf(B(req).tab));
    return { ok: true };
  });
  app.get(`${base}/sites`, async () => ({ off: formsOff(db) }));
  app.put(`${base}/sites`, async (req) => {
    // A private tab keeps nothing, so its site is not written down.
    if (B(req).tab !== undefined) tabOf(B(req).tab);
    const host = formHost(`https://${str(B(req).host, 'host').trim()}`);
    if (!host) throw new HttpError(400, 'host: a site, such as example.com');
    if (typeof B(req).on !== 'boolean') throw new HttpError(400, 'on: true or false');
    setFormsHere(db, host, B(req).on as boolean);
    await offers.recheck();
    return { off: formsOff(db) };
  });
  // A site's cookies and data were deleted: its switch goes with them.
  app.delete(`${base}/sites/:host`, async (req) => {
    const host = formHost(`https://${(req.params as { host: string }).host}`);
    if (!host) throw new HttpError(400, 'host: a site, such as example.com');
    forgetSiteMemory(db, host);
    await offers.recheck();
    return { off: formsOff(db) };
  });
}
