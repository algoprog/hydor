// Reading a form in a tab of your own browsing (docs/plans/browser-features/3-memory-forms.md): the page code
// (forms-page.ts) lists its controls, the rules (forms-kind.ts) say which questions are yours alone, and this makes the
// questions the column beside the page shows. Which forms are sign-in, search or checkout forms is told here too, and
// the address bar's chip's size rule.
import crypto from 'node:crypto';
import { LONG_BOX_WEIGHT, LONG_FORM_FIELDS, type FormQuestion, type FormRead } from '../../shared/page-forms.ts';
import { HttpError } from '../auth.ts';
import { folded, isLongBox, kindOf, neverOf, unsupportedOf } from './forms-kind.ts';
import { readScript, type RawControl, type RawForm, type RawRead } from './forms-page.ts';
import { PAY } from './outline.ts';

/** What reading, filling and marking a form need of a tab (server/browser/tab.ts Tab). */
export interface FormTab {
  targetId: string;
  url: string;
  closed?: boolean;
  navigating?: boolean;
  loadedAt: number;
  incognito?: boolean;
  evaluate<T>(expression: string): Promise<T>;
  /** In the page's own world (only to hold back submitting while fields are filled). */
  evaluateMain<T>(expression: string): Promise<T>;
  /** Types text where the focus is (CDP Input.insertText). */
  insertText(text: string): Promise<unknown>;
}

export type FormKindOfForm = 'signin' | 'search' | 'checkout' | 'other';

const SIGNIN = /log[\s_-]?in\b|sign[\s_-]?in\b|\banmelden\b|iniciar sesion|connexion|se connecter|iniciar sessao|συνδεση|ログイン|登录/;
const SEARCH_BUTTON = /^(search|find\b|go$|suchen|buscar|rechercher|pesquisar|αναζητηση|検索|搜索)/;
const CHECKOUT_WORDS = /check[\s_-]?out|payment/;
const CHECKOUT_BUTTON = /place (the |your )?order|pay now|complete (the |your )?(purchase|order)|zahlungspflichtig|finalizar (la )?compra|passer la commande|finalizar (o )?pedido|ολοκληρωση παραγγελιας|注文を確定|提交订单/;

/** What a form is for: a sign-in, a search or a checkout form gets no chip, and the first two are not part of a whole page's reading. */
export function formKind(form: RawForm | undefined, controls: RawControl[], path: string): FormKindOfForm {
  const buttons = (form?.buttons ?? []).map(folded);
  const names = folded(`${form?.action ?? ''} ${form?.names ?? ''}`);
  const passwords = controls.filter((c) => c.type === 'password');
  const isNew = passwords.some((c) => /new-password/.test(c.autocomplete)) || passwords.length > 1;
  if (passwords.length && !isNew && (passwords.some((c) => /current-password/.test(c.autocomplete)) || controls.length <= 4 || SIGNIN.test(names) || buttons.some((b) => SIGNIN.test(b)))) return 'signin';
  if (form && (form.role === 'search' || /\bsearch\b/.test(names) || buttons.some((b) => SEARCH_BUTTON.test(b)) || (controls.length <= 3 && controls.some((c) => c.type === 'search')))) return 'search';
  if (!form && controls.length === 1 && controls[0].type === 'search') return 'search';
  if (controls.some((c) => /(^|\s)cc-/.test(c.autocomplete) || neverOf(c) === 'payment') || CHECKOUT_WORDS.test(names) || CHECKOUT_WORDS.test(folded(path)) || buttons.some((b) => CHECKOUT_BUTTON.test(b) || (form && PAY.test(b) && /\bpay|order|purchase|buy\b/.test(b)))) return 'checkout';
  return 'other';
}

/** The controls of each form (the ones in none are together, as -1), with what each is for. */
export function formsOf(raw: RawRead): { form: number; kind: FormKindOfForm; controls: RawControl[] }[] {
  const by = new Map<number, RawControl[]>();
  for (const c of raw.controls) by.set(c.form, [...(by.get(c.form) ?? []), c]);
  return [...by].map(([form, controls]) => ({ form, controls, kind: formKind(raw.forms.find((f) => f.i === form), controls, raw.path) }));
}

/** The empty fields of a form as the chip counts them: a required long-answer box counts as three. */
export const emptyFields = (controls: RawControl[]): number => controls.reduce((n, c) => n + (c.filled || c.type === 'search' ? 0 : c.type === 'textarea' && c.required ? LONG_BOX_WEIGHT : 1), 0);

/** The chip's size rule: the empty fields of the page's longest form, when that is a long one; else 0. Never a sign-in, search or checkout form. */
export function longForm(raw: RawRead): number {
  const all = formsOf(raw);
  // A page that takes a payment is a checkout, whatever its other forms are.
  if (all.some((f) => f.kind === 'checkout')) return 0;
  const most = Math.max(0, ...all.filter((f) => f.kind === 'other').map((f) => emptyFields(f.controls)));
  return most >= LONG_FORM_FIELDS ? most : 0;
}

/** A control as a question. */
function question(c: RawControl): FormQuestion {
  const never = neverOf(c);
  const unsupported = unsupportedOf(c);
  const label = c.label.replace(/\s*(\*|\((required|optional)\))\s*$/i, '').trim();
  return {
    id: `q${c.i + 1}`,
    label: label || c.placeholder || c.name || '',
    ...(c.section && c.section !== c.label ? { section: c.section } : {}),
    kind: kindOf(c),
    ...(c.options.length ? { options: c.options } : {}),
    ...(c.required ? { required: true } : {}),
    ...(c.filled ? { filled: true } : {}),
    ...(isLongBox(c) ? { long: true } : {}),
    ...(never ? { never } : {}),
    ...(unsupported ? { unsupported } : {}),
  };
}

/** Which of the page's controls a reading takes: the form at the point, or the whole page without its sign-in and search forms. */
function chosen(raw: RawRead): RawControl[] {
  if (raw.target !== undefined) {
    const t = raw.target;
    if (!t) return [];
    return 'form' in t ? raw.controls.filter((c) => c.form === t.form) : raw.controls.filter((c) => t.controls.includes(c.i));
  }
  const skip = new Set(formsOf(raw).filter((f) => f.kind === 'signin' || f.kind === 'search').map((f) => f.form));
  return raw.controls.filter((c) => !skip.has(c.form) && c.type !== 'search');
}

/** A form as read, with what the fill needs besides the questions. */
export interface ReadForm {
  read: FormRead;
  /** The tab's page when it was read: a fill refuses another. */
  url: string;
  loadedAt: number;
  /** The name the page's elements are kept under (forms-page.ts). */
  token: string;
  /** What the page said of each question's field, by the question's id. */
  controls: Map<string, RawControl>;
}

/** Whether the tab still shows the page a form was read from. */
export const samePage = (tab: FormTab, f: Pick<ReadForm, 'url' | 'loadedAt'>): boolean => !tab.closed && !tab.navigating && tab.url.split('#')[0] === f.url.split('#')[0] && tab.loadedAt === f.loadedAt;

/** The host of an address without www., as the per-site switch keeps it. */
export function formHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const webPage = (url: string) => /^(https?|file):/i.test(url);

/** The page as the page code gives it; with a token its elements are kept for the fill. */
export async function readRaw(tab: FormTab, o: { point?: { x: number; y: number }; token?: string } = {}): Promise<RawRead> {
  return tab.evaluate<RawRead>(readScript(o));
}

/**
 * The form of a tab: the one at a point (CSS pixels of the viewport: the form around it, else the smallest box of at least
 * three fields), or every form of the page but its sign-in and search forms.
 */
export async function readForm(tab: FormTab, point?: { x: number; y: number }): Promise<ReadForm> {
  if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
  if (!webPage(tab.url)) throw new HttpError(409, 'This tab shows no web page with a form');
  const token = crypto.randomBytes(8).toString('hex');
  const url = tab.url;
  const loadedAt = tab.loadedAt;
  const raw = await readRaw(tab, { point, token });
  const controls = chosen(raw);
  if (!controls.length) throw new HttpError(404, point ? 'There is no form with fields to fill there' : 'There is no form with fields to fill on this page');
  return {
    url,
    loadedAt,
    token,
    controls: new Map(controls.map((c) => [`q${c.i + 1}`, c])),
    read: { id: crypto.randomBytes(8).toString('hex'), tab: tab.targetId, host: formHost(url), questions: controls.map(question), ...(raw.more ? { more: true } : {}) },
  };
}
