// What a person does to connect a service, as numbered steps: the catalog's own where a service wants an app or a key
// made there first (auth.setup), and plain ones made from its entry for every other service that takes a key. The
// Connect dialog, the service's page and `hydor connect` all show these.
import type { CatalogApp, CatalogField, SetupStep } from './connections.ts';

/** What a step asks for, as the dialog shows it. */
export interface StepInput {
  /** clientId, clientSecret, key, or a field's name. */
  name: string;
  label: string;
  secret: boolean;
  optional?: boolean;
  placeholder?: string;
  help?: string;
  field?: CatalogField;
}

export interface ConnectStep {
  do: string;
  text?: string;
  open?: { label: string; url: string };
  /** The address to give the service, to copy. */
  copy?: string;
  inputs: StepInput[];
}

/** Where the service sends the person back to after signing in: this app's own address, as the service takes it. */
export function callbackAddress(app: Pick<CatalogApp, 'auth'>, origin: string): string {
  let base = origin.replace(/\/+$/, '');
  if (app.auth.type === 'oauth' && app.auth.loopback === 'localhost') base = base.replace(/^http:\/\/(127\.0\.0\.1|\[::1\])(?=:|$)/, 'http://localhost');
  return `${base}/connections/callback`;
}

const onThisComputer = (address: string) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname);
  } catch {
    return false;
  }
};

/** Whether services are likely to refuse `callback`: Hydor open at a plain http address of another machine (they want https, or this computer). */
export const callbackRefused = (callback: string) => callback.startsWith('http:') && !onThisComputer(callback);

function fillIn(v: unknown, callback: string, scopes: string[]): unknown {
  if (typeof v === 'string') return v === '{{scopes}}' ? scopes : v.replaceAll('{{callback}}', callback).replaceAll('{{scopes}}', scopes.join(' '));
  if (Array.isArray(v)) return v.map((x) => fillIn(x, callback, scopes));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillIn(x, callback, scopes)]));
  return v;
}

/** A step's page, its form filled in. */
export function stepUrl(open: NonNullable<SetupStep['open']>, callback: string, scopes: string[]): string {
  if (!open.params) return open.url;
  const u = new URL(open.url);
  for (const [k, raw] of Object.entries(open.params)) {
    const v = fillIn(raw, callback, scopes);
    u.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return u.toString();
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** The service's name without what comes after it: "Atlassian: Jira and Confluence" is Atlassian. */
export const shortName = (a: Pick<CatalogApp, 'name'>) => a.name.split(/[:(]/)[0].trim();

const fieldInput = (f: CatalogField): StepInput => ({ name: f.name, label: f.label, secret: !!f.secret, ...(f.optional ? { optional: true } : {}), ...(f.placeholder ? { placeholder: f.placeholder } : {}), ...(f.help ? { help: f.help } : {}), field: f });

function input(name: string, a: CatalogApp): StepInput | null {
  if (name === 'clientId') return { name, label: 'Client ID', secret: false };
  if (name === 'clientSecret') return { name, label: 'Client secret', secret: true };
  if (name === 'key') return { name, label: 'Key', secret: true };
  const f = a.fields?.find((x) => x.name === name);
  return f ? fieldInput(f) : null;
}

/** Whether the service takes an app or a key made there first: its own steps, before signing in. */
export const hasSetup = (a: Pick<CatalogApp, 'auth'>) => a.auth.type !== 'none' && !!a.auth.setup?.steps.length;

/**
 * The steps to connect `a`, up to the button that ends them (Sign in, Connect): none for a service that only needs
 * that button. `callback` is where the service sends the person back to (callbackAddress).
 */
export function connectSteps(a: CatalogApp, callback: string): ConnectStep[] {
  if (a.server.transport === 'builtin' || a.auth.type === 'none') return [];
  const scopes = a.auth.type === 'oauth' ? a.auth.scopes ?? [] : [];
  const setup = a.auth.setup?.steps;
  if (setup?.length)
    return setup.map((s) => ({
      do: s.do,
      ...(s.text ? { text: s.text } : {}),
      ...(s.open ? { open: { label: s.open.label, url: stepUrl(s.open, callback, scopes) } } : {}),
      ...(s.copy ? { copy: callback } : {}),
      inputs: [...(s.ask ?? []), ...(onThisComputer(callback) ? [] : s.askWeb ?? [])].map((n) => input(n, a)).filter((x): x is StepInput => !!x),
    }));
  if (a.auth.type !== 'api_key') return [];
  // A key: where to get it, then where it goes.
  const remote = a.server.transport !== 'stdio';
  const secrets = (a.fields ?? []).filter((f) => f.secret);
  const url = a.auth.url ?? secrets.find((f) => f.url)?.url;
  const asks: StepInput[] = remote ? [{ name: 'key', label: 'Key', secret: true }] : secrets.map(fieldInput);
  if (!url) return [];
  return [
    { do: `Get a key from ${shortName(a)}`, ...(a.auth.help ? { text: a.auth.help } : {}), open: { label: `Open ${hostOf(url)}`, url }, inputs: [] },
    // The title says what to do with the field, so an empty one says nothing more.
    { do: 'Paste it here', inputs: asks.map((i) => ({ placeholder: '', ...i })) },
  ];
}

/** The fields the steps do not ask for: the dialog shows them by themselves. */
export function otherFields(a: CatalogApp, steps: ConnectStep[]): CatalogField[] {
  const asked = new Set(steps.flatMap((s) => s.inputs.map((i) => i.name)));
  return (a.fields ?? []).filter((f) => !asked.has(f.name));
}
