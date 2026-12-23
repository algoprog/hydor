// The cloud boxes this Hydor starts, from a press of Start to their removal. A start (after the person saw the price per
// hour) makes the box at its provider, gets Hydor running there, joins it as a machine (the machine link), copies the
// folder, signs its agent in where a key here allows it, and starts the session there. From then on a watcher looks at
// the session every minute: one that has been idle for the set time, or was deleted, or whose machine was taken out of
// Settings → Machines, has its changes brought back (a branch or a patch) and its box removed, with the SSH key made for
// it. So is a box near the end its provider gives it. When the app starts, boxes it was starting or removing are
// finished off, and every box at a provider that carries this Hydor's tag and that it no longer knows is removed. Each
// box's hours count toward the budgets (server/budget/period.ts) at the price per hour it started with.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { boxCost, DEFAULT_CLOUD_SETTINGS, IDLE_CHOICES, perHour, type BoxBack, type BoxEnd, type BoxState, type BoxStep, type BoxView, type CloudProviderId, type CloudProviderView, type CloudQuote, type CloudSettings, type CloudSize, type CloudStartBody } from '../../shared/cloud.ts';
import type { MachineView } from '../../shared/types.ts';
import { apiKeyOf } from '../accounts.ts';
import { teamOf } from '../assistants/tiers.ts';
import { HttpError } from '../auth.ts';
import { readSecret, redact } from '../connections/vault.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { source, q } from './setup.ts';
import { accessFile } from './sshkeys.ts';
import { ProviderError, type BoxHandle, type CloudProvider, type Keys, type StartSpec } from './types.ts';
import { bringBack, folderInfo, sendFolder, type Sent } from './work.ts';
import { knownHostsFile } from '../webapps/remote/ssh.ts';

/** What the boxes need of the machine link (server/machines.ts). */
export interface BoxMachines {
  list(): MachineView[];
  addBox(b: { name: string; via: 'url' | 'ssh'; url?: string; ssh?: string; port?: number; token: string; box: { id: string; provider: string; key?: string; knownHosts?: string; sshPort?: number } }): Promise<MachineView>;
  get(id: string): { call<T>(method: string, p: string, timeoutMs?: number, body?: unknown): Promise<T> };
  remove(id: string): Promise<void>;
}

/** A box as it is kept: its view's facts, the handle to reach it at its provider and what was sent. Never a key. */
export interface BoxRecord {
  id: string;
  name: string;
  provider: CloudProviderId;
  size: CloudSize;
  region?: string;
  state: BoxState;
  step?: BoxStep;
  note?: string;
  createdAt: number;
  /** When the provider was asked for it: the hours count from here. */
  billedFrom?: number;
  readyAt?: number;
  endedAt?: number;
  endsAt?: number;
  handle?: BoxHandle;
  home?: string;
  machine?: string;
  session?: string;
  title?: string;
  cwd?: string;
  agent?: string;
  sent?: Sent;
  back?: BoxBack;
  lastActive?: number;
  /** When its machine last answered. */
  seenAt?: number;
  idleMinutes: number;
  error?: string;
  end?: BoxEnd;
  /** Removing it was asked while it was starting. */
  cancel?: boolean;
  /** Removing it at the provider failed: tried again by the watcher. */
  retry?: number;
}

export interface CloudDeps {
  db: DB;
  machines: BoxMachines;
  providers: CloudProvider[];
  /** This Hydor's own id: the tag on every box it makes. */
  owner: () => string;
  /** The box list changed. */
  emit: () => void;
  /** A budget used up, in words (none: spending may go on). */
  budgetHeld?: () => string | null;
  /** Custom's OpenRouter key, to sign in a box's Custom. */
  openRouterKey?: () => string | undefined;
  /** A box was removed: what to tell the person. */
  told?: (box: BoxView, words: string) => void;
  dataDir: string;
  now?: () => number;
}

const LIVE: BoxState[] = ['starting', 'ready', 'bringing', 'removing'];
/** How many removed boxes are kept to show. */
const KEEP = 40;
/** A box whose machine has not answered this long (and is past its idle time) is taken as lost. */
const LOST_MS = 10 * 60_000;
/** A box is ended this long before its provider would end it, so its changes can come back. */
const BEFORE_END_MS = 10 * 60_000;

export class CloudBoxes {
  private timer: NodeJS.Timeout | null = null;
  private busy = new Set<string>();
  /** Boxes this run of the app started: the clean-up at its start leaves them to their own run. */
  private mine = new Set<string>();
  private sizesCache = new Map<string, { at: number; sizes: CloudSize[]; error?: string }>();

  constructor(private d: CloudDeps) {}

  private now() {
    return this.d.now?.() ?? Date.now();
  }

  // ---- kept -----------------------------------------------------------------------------------------------------------

  records(): BoxRecord[] {
    try {
      return JSON.parse(kvGet(this.d.db, 'cloud.boxes') ?? '[]');
    } catch {
      return [];
    }
  }
  private write(list: BoxRecord[]) {
    const live = list.filter((r) => LIVE.includes(r.state));
    const done = list.filter((r) => !LIVE.includes(r.state)).sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt)).slice(0, KEEP);
    kvSet(this.d.db, 'cloud.boxes', JSON.stringify([...live, ...done]));
  }
  /** Changes one box's record (read fresh: several boxes change at once). */
  private patch(id: string, p: Partial<BoxRecord>): BoxRecord | undefined {
    const list = this.records();
    const r = list.find((x) => x.id === id);
    if (!r) return undefined;
    Object.assign(r, p);
    this.write(list);
    this.d.emit();
    return r;
  }
  get(id: string): BoxRecord | undefined {
    return this.records().find((r) => r.id === id);
  }

  settings(): CloudSettings {
    try {
      return { ...DEFAULT_CLOUD_SETTINGS, ...JSON.parse(kvGet(this.d.db, 'cloud.settings') ?? '{}') };
    } catch {
      return { ...DEFAULT_CLOUD_SETTINGS };
    }
  }
  setSettings(b: any): CloudSettings {
    const s = this.settings();
    if (b?.idleMinutes !== undefined) {
      const n = Number(b.idleMinutes);
      if (!Number.isInteger(n) || n < 5 || n > 24 * 60) throw new HttpError(400, `Idle time: whole minutes from 5 to 1440 (${IDLE_CHOICES.join(', ')} are offered)`);
      s.idleMinutes = n;
    }
    if (b?.eurUsd !== undefined) {
      const n = Number(b.eurUsd);
      if (!Number.isFinite(n) || n < 0.5 || n > 3) throw new HttpError(400, 'A euro in dollars: a number from 0.5 to 3, like 1.16');
      s.eurUsd = Math.round(n * 10_000) / 10_000;
      this.sizesCache.clear();
    }
    if (b?.hetznerLocation !== undefined) {
      const p = this.provider('hetzner');
      const loc = String(b.hetznerLocation);
      if (p?.regions && !p.regions().some((r) => r.id === loc)) throw new HttpError(400, `Hetzner location: one of ${p.regions().map((r) => r.id).join(', ')}`);
      s.hetznerLocation = loc;
      this.sizesCache.clear();
    }
    if (b?.signIn !== undefined) s.signIn = !!b.signIn;
    if (b?.provider !== undefined) {
      if (!this.provider(b.provider)) throw new HttpError(400, 'No such provider');
      s.provider = b.provider;
    }
    if (b?.sizes && typeof b.sizes === 'object') for (const [k, v] of Object.entries(b.sizes)) if (this.provider(k as CloudProviderId) && typeof v === 'string') s.sizes[k as CloudProviderId] = v.slice(0, 40);
    kvSet(this.d.db, 'cloud.settings', JSON.stringify(s));
    this.d.emit();
    return s;
  }

  // ---- providers --------------------------------------------------------------------------------------------------------

  provider(id: CloudProviderId): CloudProvider | undefined {
    return this.d.providers.find((p) => p.id === id);
  }

  /** The provider's keys from the vault, or null when one is missing. Read for the call, never kept. */
  keys(p: CloudProvider): Keys | null {
    const out: Keys = {};
    for (const name of p.keyNames) {
      const v = readSecret(this.d.db, name)?.value;
      if (!v) return null;
      out[name] = v;
    }
    return out;
  }

  private keysOrThrow(p: CloudProvider): Keys {
    const k = this.keys(p);
    if (!k) throw new HttpError(409, `There is no ${p.name} key in the vault: add it in Settings → Cloud`);
    return k;
  }

  private region(p: CloudProvider): string | undefined {
    return p.regions ? this.settings().hetznerLocation : undefined;
  }

  async sizesOf(p: CloudProvider, fresh = false): Promise<{ sizes: CloudSize[]; error?: string }> {
    const keys = this.keys(p);
    if (!keys) return { sizes: [] };
    const s = this.settings();
    const k = `${p.id}:${this.region(p) ?? ''}:${s.eurUsd}`;
    const hit = this.sizesCache.get(k);
    if (hit && !fresh && this.now() - hit.at < (hit.error ? 30_000 : 10 * 60_000)) return hit;
    let v: { at: number; sizes: CloudSize[]; error?: string };
    try {
      v = { at: this.now(), sizes: await p.sizes(keys, { region: this.region(p), eurUsd: s.eurUsd }) };
    } catch (e) {
      v = { at: this.now(), sizes: [], error: clean(e) };
    }
    this.sizesCache.set(k, v);
    return v;
  }

  async providerViews(): Promise<CloudProviderView[]> {
    const s = this.settings();
    return Promise.all(
      this.d.providers.map(async (p) => {
        const hasKey = !!this.keys(p);
        const { sizes, error } = hasKey ? await this.sizesOf(p) : { sizes: [] as CloudSize[], error: undefined };
        const picked = s.sizes[p.id];
        return {
          id: p.id,
          name: p.name,
          about: p.about,
          hasKey,
          keyNames: p.keyNames,
          sizes,
          ...(error ? { error } : {}),
          billing: p.billing,
          ...(p.maxHours ? { maxHours: p.maxHours } : {}),
          ...(p.regions ? { regions: p.regions(), region: this.region(p) } : {}),
          ...(sizes.length ? { size: sizes.some((x) => x.id === picked) ? picked : sizes[0].id } : {}),
        };
      }),
    );
  }

  // ---- views ------------------------------------------------------------------------------------------------------------

  costOf(r: BoxRecord, until = this.now()): number {
    if (!r.billedFrom || !r.handle) return 0;
    const p = this.provider(r.provider);
    return boxCost(r.size.usdPerHour, p?.billing ?? 'second', r.billedFrom, r.endedAt ?? until);
  }

  view(r: BoxRecord): BoxView {
    const p = this.provider(r.provider);
    return {
      id: r.id,
      name: r.name,
      provider: r.provider,
      providerName: p?.name ?? r.provider,
      size: r.size,
      ...(r.region ? { region: r.region } : {}),
      state: r.state,
      steps: p?.steps ?? ['create', 'install', 'join', 'send', 'session'],
      ...(r.step && r.state === 'starting' ? { step: r.step } : {}),
      ...(r.note && LIVE.includes(r.state) ? { note: r.note } : {}),
      createdAt: r.createdAt,
      ...(r.readyAt ? { readyAt: r.readyAt } : {}),
      ...(r.endedAt ? { endedAt: r.endedAt } : {}),
      ...(r.endsAt ? { endsAt: r.endsAt } : {}),
      ...(r.machine ? { machine: r.machine } : {}),
      ...(r.session ? { session: r.session } : {}),
      ...(r.title ? { title: r.title } : {}),
      ...(r.cwd ? { cwd: r.cwd } : {}),
      ...(r.agent ? { agent: r.agent } : {}),
      ...(r.back ? { back: r.back } : {}),
      costUsd: Math.round(this.costOf(r) * 10_000) / 10_000,
      ...(r.lastActive ? { lastActive: r.lastActive } : {}),
      idleMinutes: r.idleMinutes,
      ...(r.error ? { error: r.error } : {}),
      ...(r.end ? { end: r.end } : {}),
    };
  }

  views(): BoxView[] {
    return this.records()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.view(r));
  }

  /** What every box cost since `start` (ms), in dollars: for the budgets. */
  spentSince(start: number, until = this.now()): number {
    let usd = 0;
    for (const r of this.records()) {
      if (!r.billedFrom || !r.handle) continue;
      const end = r.endedAt ?? until;
      if (end <= start) continue;
      usd += r.billedFrom >= start ? this.costOf(r, until) : boxCost(r.size.usdPerHour, 'second', start, end);
    }
    return usd;
  }

  // ---- starting ---------------------------------------------------------------------------------------------------------

  /** What a start would send and cost: the dialog that asks first shows it. */
  async quote(b: { provider?: unknown; size?: unknown; cwd?: unknown; agent?: unknown; acpAgent?: unknown }): Promise<CloudQuote> {
    const p = this.provider(b.provider as CloudProviderId);
    if (!p) throw new HttpError(400, 'Pick a provider');
    this.keysOrThrow(p);
    const { sizes, error } = await this.sizesOf(p, true);
    if (error) throw new HttpError(502, error);
    const size = sizes.find((s) => s.id === b.size) ?? sizes[0];
    if (!size) throw new HttpError(502, `${p.name} offered no size`);
    const folder = await folderInfo(typeof b.cwd === 'string' && b.cwd ? b.cwd : undefined);
    const held = this.d.budgetHeld?.();
    return {
      provider: p.id,
      providerName: p.name,
      size,
      idleMinutes: this.settings().idleMinutes,
      ...(p.maxHours ? { maxHours: p.maxHours } : {}),
      ...(folder ? { folder } : {}),
      signIn: this.signInOf(String(b.agent ?? ''), String(b.acpAgent ?? '')),
      ...(held ? { budget: held } : {}),
    };
  }

  /** Which key from here signs the box's agent in, if any. */
  private signInOf(agent: string, acpAgent: string): CloudQuote['signIn'] {
    if (!this.settings().signIn) return { none: 'Signing the box in from here is off (Settings → Cloud): sign in on the box.' };
    if (agent === 'claude') return apiKeyOf(this.d.db, undefined) ? { key: 'CLAUDE_API_KEY' } : { none: 'Claude Code has no API key here (Settings → Accounts): sign in on the box once it is ready.' };
    if (agent === 'acp' && acpAgent === 'console') return this.d.openRouterKey?.() ? { key: 'OpenRouter' } : { none: 'Custom has no OpenRouter key here: add a model on the box once it is ready.' };
    return { none: 'Sign in on the box once it is ready: open it from the sidebar, then Settings → Accounts.' };
  }

  /** Starts a box for a session: checked here, then the rest runs on its own and the pages follow it. */
  async start(b: CloudStartBody): Promise<BoxView> {
    const p = this.provider(b?.provider);
    if (!p) throw new HttpError(400, 'Pick a provider');
    this.keysOrThrow(p);
    const st = b.start ?? ({} as CloudStartBody['start']);
    if (st.agent !== 'claude' && st.agent !== 'codex' && st.agent !== 'acp') throw new HttpError(400, 'Pick an agent');
    if (typeof st.prompt !== 'string' || !st.prompt.trim()) throw new HttpError(400, 'Write what the session should do');
    const { sizes, error } = await this.sizesOf(p, true);
    if (error) throw new HttpError(502, error);
    const size = sizes.find((s) => s.id === b.size);
    if (!size) throw new HttpError(400, `${p.name} has no size ${String(b.size)}`);
    // Nothing starts at a price the person did not see.
    const seen = Number(b.seenUsdPerHour);
    if (!Number.isFinite(seen) || seen + 1e-9 < size.usdPerHour) throw new HttpError(409, `${p.name}'s ${size.id} costs ${perHour(size.usdPerHour)} an hour now, not what was shown: look at the price again, then start.`, { usdPerHour: size.usdPerHour });
    const held = this.d.budgetHeld?.();
    if (held) throw new HttpError(409, held);
    const folder = await folderInfo(st.cwd || undefined);
    if (folder?.tooBig) throw new HttpError(400, 'The folder is too big to send to a box (more than 300 MB, leaving out node_modules and the like)');
    const id = crypto.randomBytes(4).toString('hex');
    const short =
      (st.cwd ? path.basename(st.cwd) : '') ||
      st.prompt
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join(' ');
    const rec: BoxRecord = {
      id,
      name: `Cloud: ${short}`.slice(0, 36),
      provider: p.id,
      size,
      ...(this.region(p) ? { region: this.region(p) } : {}),
      state: 'starting',
      step: p.steps[0],
      createdAt: this.now(),
      ...(st.cwd ? { cwd: st.cwd } : {}),
      agent: st.agent === 'acp' ? (st.acpAgent ?? 'acp') : st.agent,
      title: st.prompt.trim().slice(0, 120),
      idleMinutes: this.settings().idleMinutes,
    };
    this.write([...this.records(), rec]);
    this.setSettings({ provider: p.id, sizes: { [p.id]: size.id } });
    this.d.emit();
    this.mine.add(rec.id);
    void this.run(rec.id, b);
    return this.view(rec);
  }

  specOf(r: BoxRecord): StartSpec {
    const src = source();
    return { box: r.id, name: `hydor-${r.id}`, owner: this.d.owner(), size: r.size, ...(r.region ? { region: r.region } : {}), ...src, dir: this.boxDir(r.id) };
  }

  boxDir(id: string) {
    return path.join(this.d.dataDir, 'cloud', 'boxes', id);
  }
  patchFile(id: string) {
    return path.join(this.d.dataDir, 'cloud', 'patches', `${id}.patch`);
  }

  private say(id: string) {
    let last = 0;
    return (step: BoxStep, note?: string) => {
      // At most a few changes a second reach the pages.
      const r = this.get(id);
      if (!r || r.state !== 'starting') return;
      if (r.step === step && r.note === note) return;
      if (r.step === step && this.now() - last < 300) return;
      last = this.now();
      this.patch(id, { step, note });
    };
  }

  /** Runs a script on the box, through its provider. */
  runner(r: BoxRecord) {
    const p = this.provider(r.provider)!;
    return (script: string, o?: { stdin?: Buffer; timeoutMs?: number }) => {
      const keys = this.keys(p);
      if (!keys) throw new ProviderError(`There is no ${p.name} key in the vault any more`);
      if (!r.handle) throw new ProviderError('The box was never made');
      return p.exec(keys, this.specOf(r), r.handle, script, o);
    };
  }

  private async run(id: string, b: CloudStartBody) {
    const p = this.provider(b.provider)!;
    const say = this.say(id);
    const stopped = () => this.get(id)?.cancel;
    try {
      let r = this.get(id)!;
      const spec = this.specOf(r);
      fs.mkdirSync(spec.dir, { recursive: true, mode: 0o700 });
      const keys = this.keysOrThrow(p);
      this.patch(id, { billedFrom: this.now() });
      const handle = await p.create(keys, spec, say);
      r = this.patch(id, { handle, billedFrom: this.get(id)?.billedFrom ?? this.now() })!;
      if (stopped()) return void (await this.end(id, 'asked'));
      const ready = await p.prepare(keys, spec, handle, say);
      r = this.patch(id, { handle, home: ready.home, ...(ready.endsAt ? { endsAt: ready.endsAt } : {}) })!;
      if (stopped()) return void (await this.end(id, 'asked'));
      // Joined as a machine, through the machine link.
      say('join', ready.address.via === 'ssh' ? `Over SSH to ${ready.address.host}` : 'At its address');
      const a = ready.address;
      const m = await this.d.machines.addBox({
        name: r.name,
        token: ready.token,
        ...(a.via === 'url' ? { via: 'url', url: a.url } : { via: 'ssh', ssh: `${a.user}@${a.host}`, port: a.port }),
        box: { id, provider: p.id, ...(a.via === 'ssh' ? { key: accessFile(spec.dir), knownHosts: knownHostsFile(spec.dir), sshPort: a.sshPort } : {}) },
      });
      r = this.patch(id, { machine: m.id, seenAt: this.now() })!;
      if (stopped()) return void (await this.end(id, 'asked'));
      // The folder.
      say('send', b.start.cwd ? `From ${b.start.cwd}` : 'An empty folder');
      const folderName = (b.start.cwd ? path.basename(b.start.cwd) : 'work').replace(/[^A-Za-z0-9._-]+/g, '-') || 'work';
      const sent = await sendFolder(this.runner(r), { cwd: b.start.cwd || undefined, box: id, name: folderName, home: ready.home });
      r = this.patch(id, { sent })!;
      // Its agent's sign-in, where a key here allows it.
      await this.signIn(r, b).catch((e) => this.patch(id, { note: `Not signed in from here: ${clean(e)}` }));
      if (stopped()) return void (await this.end(id, 'asked'));
      say('session', 'Starting the session there');
      const machine = this.d.machines.get(m.id);
      // A box is a new install: whether its sessions lead subagents is what is set here.
      await machine.call('PUT', '/api/models/tiers', 30_000, { team: teamOf(this.d.db) }).catch(() => {});
      const s = await machine.call<{ key: string }>('POST', '/api/sessions', 120_000, {
        agent: b.start.agent,
        ...(b.start.acpAgent ? { acpAgent: b.start.acpAgent } : {}),
        prompt: b.start.prompt,
        cwd: sent.cwd,
        ...(b.start.model ? { model: b.start.model } : {}),
        ...(b.start.effort ? { effort: b.start.effort } : {}),
        ...(b.start.mode ? { mode: b.start.mode } : {}),
        startId: `new-cloud${id}`,
      });
      this.patch(id, { session: s.key, state: 'ready', step: undefined, readyAt: this.now(), lastActive: this.now(), seenAt: this.now(), note: this.get(id)?.note?.startsWith('Not signed in') ? this.get(id)!.note : undefined });
    } catch (e) {
      // A box that did not start costs money all the same: it goes at once.
      this.patch(id, { error: clean(e) });
      await this.end(id, 'failed');
    }
  }

  /** Signs the box's agent in with a key from here (never through a command line: over standard input). */
  private async signIn(r: BoxRecord, b: CloudStartBody) {
    const how = this.signInOf(b.start.agent, b.start.acpAgent ?? '');
    if (!how || 'none' in how) {
      if (how && 'none' in how) this.patch(r.id, { note: how.none });
      return;
    }
    if (b.start.agent === 'claude') {
      const key = apiKeyOf(this.d.db, undefined);
      if (!key) return;
      // Claude Code's own setting for a key from a program: the key in a file only that user reads.
      const run = this.runner(r);
      const x = await run(
        [
          'set -e',
          'd="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; mkdir -p "$d"; umask 077',
          'cat > "$d/hydor-key"',
          `node -e ${q("const fs=require('fs'),p=process.argv[1]+'/settings.json';let s={};try{s=JSON.parse(fs.readFileSync(p,'utf8'))}catch{};s.apiKeyHelper='cat '+JSON.stringify(process.argv[1]+'/hydor-key');fs.writeFileSync(p,JSON.stringify(s,null,2))")} "$d"`,
        ].join('\n'),
        { stdin: Buffer.from(key), timeoutMs: 60_000 },
      );
      if (x.code !== 0) throw new Error('Claude Code’s key could not be put on the box');
    } else if (b.start.agent === 'acp' && b.start.acpAgent === 'console') {
      const key = this.d.openRouterKey?.();
      if (key && r.machine) await this.d.machines.get(r.machine).call('PUT', '/api/models', 30_000, { openrouterKey: key });
    }
  }

  // ---- ending -----------------------------------------------------------------------------------------------------------

  /** Removing a box asked by the person (or an agent through the API, which the person allows): its changes come back first unless `discard`. */
  async removeAsked(id: string, o: { discard?: boolean } = {}): Promise<BoxView> {
    const r = this.get(id);
    if (!r) throw new HttpError(404, 'No such box');
    if (r.state === 'starting') {
      this.patch(id, { cancel: true });
      return this.view(this.get(id)!);
    }
    if (!LIVE.includes(r.state)) return this.view(r);
    void this.end(id, 'asked', o);
    return this.view(this.get(id)!);
  }

  /** Brings the changes back now, and leaves the box running. */
  async bringBackNow(id: string): Promise<BoxView> {
    const r = this.get(id);
    if (!r) throw new HttpError(404, 'No such box');
    if (r.state !== 'ready' || !r.sent) throw new HttpError(409, 'The box has nothing to bring back now');
    const back = await bringBack(this.runner(r), r.sent, { name: r.name.replace(/^Cloud:\s*/, '').trim() || r.id, patchFile: this.patchFile(r.id) }).catch((e) => {
      throw new HttpError(502, clean(e));
    });
    return this.view(this.patch(id, { back })!);
  }

  /**
   * Ends a box: its changes come back (unless discarded, or it never had any), the box goes at its provider with what was
   * made for it, its machine goes from the list and its folder here goes. A provider that fails to remove it is asked
   * again by the watcher until it does.
   */
  async end(id: string, why: BoxEnd, o: { discard?: boolean } = {}): Promise<void> {
    if (this.busy.has(id)) return;
    this.busy.add(id);
    try {
      let r = this.get(id);
      if (!r || r.state === 'removed') return;
      if (r.sent && !o.discard && r.state !== 'removing' && why !== 'failed') {
        this.patch(id, { state: 'bringing', note: 'Bringing the changes back' });
        const back = await bringBack(this.runner(r), r.sent, { name: r.name.replace(/^Cloud:\s*/, '').trim() || r.id, patchFile: this.patchFile(r.id) }).catch((e): BoxBack => ({ kind: 'none', why: `They could not be brought back: ${clean(e)}`, at: this.now() }));
        r = this.patch(id, { back })!;
      } else if (r.sent && o.discard && !r.back) r = this.patch(id, { back: { kind: 'none', why: 'You removed it without bringing the changes back', at: this.now() } })!;
      this.patch(id, { state: 'removing', note: 'Removing the box', end: r.end ?? why });
      const p = this.provider(r.provider);
      if (r.handle && p) {
        const keys = this.keys(p);
        try {
          if (!keys) throw new ProviderError(`There is no ${p.name} key in the vault to remove it with: add it again in Settings → Cloud`);
          await p.remove(keys, r.handle);
        } catch (e) {
          this.patch(id, { error: `Removing it failed, trying again: ${clean(e)}`, retry: (r.retry ?? 0) + 1 });
          return;
        }
      }
      if (r.machine) await this.d.machines.remove(r.machine).catch(() => {});
      fs.rmSync(this.boxDir(id), { recursive: true, force: true });
      const done = this.patch(id, { state: 'removed', endedAt: this.now(), step: undefined, note: undefined, end: r.end ?? why, retry: undefined, ...(why === 'failed' ? {} : { error: undefined }) })!;
      this.d.told?.(this.view(done), endWords(this.view(done)));
    } finally {
      this.busy.delete(id);
    }
  }

  // ---- watching -----------------------------------------------------------------------------------------------------------

  /** Every minute: each box's session, its idle time and its end; boxes to remove again. */
  async tick(): Promise<void> {
    const now = this.now();
    for (const r of this.records()) {
      if (this.busy.has(r.id)) continue;
      if (r.state === 'removing' || (r.state === 'bringing' && !this.busy.has(r.id))) {
        await this.end(r.id, r.end ?? 'asked');
        continue;
      }
      if (r.state !== 'ready') continue;
      if (r.endsAt && now >= r.endsAt - BEFORE_END_MS) {
        await this.end(r.id, 'ended');
        continue;
      }
      // Its machine taken out of Settings → Machines: the box goes too (its changes come back through the provider).
      if (r.machine && !this.d.machines.list().some((m) => m.id === r.machine)) {
        this.patch(r.id, { machine: undefined });
        await this.end(r.id, 'gone');
        continue;
      }
      let lastActive = r.lastActive ?? r.readyAt ?? r.createdAt;
      let seenAt = r.seenAt ?? now;
      try {
        const s = await this.d.machines.get(r.machine!).call<{ summary?: { title?: string; updatedAt?: number; helpers?: number; jobs?: number } | null; live?: { status?: string } | null }>('GET', `/api/sessions/${encodeURIComponent(r.session!)}`, 15_000);
        seenAt = now;
        const working = ['working', 'starting', 'stopping'].includes(s.live?.status ?? '') || !!s.summary?.helpers || !!s.summary?.jobs;
        if (working) lastActive = now;
        else if (s.summary?.updatedAt) lastActive = Math.max(lastActive, s.summary.updatedAt);
        this.patch(r.id, { lastActive, seenAt, ...(s.summary?.title ? { title: s.summary.title.slice(0, 120) } : {}) });
      } catch (e) {
        if ((e as { status?: number }).status === 404) {
          await this.end(r.id, 'deleted');
          continue;
        }
        this.patch(r.id, { seenAt });
      }
      const idle = now - lastActive >= r.idleMinutes * 60_000;
      if (idle && now - seenAt < LOST_MS) await this.end(r.id, 'idle');
      else if (idle && now - seenAt >= LOST_MS) await this.end(r.id, 'gone');
    }
  }

  /**
   * At the app's start: boxes it was starting go (they cannot be picked up half way), boxes being removed are removed, and
   * every box at a provider with this Hydor's tag that it no longer knows is removed. Boxes the provider no longer has
   * are marked gone.
   */
  async reconcile(): Promise<void> {
    for (const r of this.records()) {
      // A box started since the app started (the page was open across a restart) is no leftover: its own run goes on.
      if (this.mine.has(r.id) || this.busy.has(r.id)) continue;
      if (r.state === 'starting') {
        this.patch(r.id, { error: 'The app stopped while the box was starting' });
        await this.end(r.id, 'restart');
      } else if (r.state === 'bringing' || r.state === 'removing') await this.end(r.id, r.end ?? 'restart');
    }
    for (const p of this.d.providers) {
      const keys = this.keys(p);
      if (!keys) continue;
      let there: Awaited<ReturnType<CloudProvider['list']>>;
      try {
        there = await p.list(keys, this.d.owner());
      } catch (e) {
        console.warn(`[cloud] could not list ${p.name}'s boxes: ${clean(e)}`);
        continue;
      }
      const known = this.records().filter((r) => r.provider === p.id && LIVE.includes(r.state));
      for (const x of there) {
        // Known by its handle, or by its tag while its start has not yet heard the provider's answer.
        if (known.some((r) => r.handle?.providerId === x.providerId || (x.box && r.id === x.box))) continue;
        try {
          await p.remove(keys, { providerId: x.providerId, extra: { ...(x.extra ?? {}), ...(x.box ? { box: x.box } : {}) } });
          this.write([
            ...this.records(),
            { id: crypto.randomBytes(4).toString('hex'), name: `A box this app no longer knew (${x.providerId})`, provider: p.id, size: { id: '?', label: 'Unknown', cpus: 0, memoryGb: 0, usdPerHour: 0 }, state: 'removed', createdAt: this.now(), endedAt: this.now(), end: 'unknown', idleMinutes: 0 },
          ]);
          this.d.emit();
        } catch (e) {
          console.warn(`[cloud] could not remove ${p.name}'s box ${x.providerId}: ${clean(e)}`);
        }
      }
      // Boxes the provider no longer has: their machine goes, and they are marked gone.
      for (const r of known) {
        if (r.state !== 'ready' || !r.handle || there.some((x) => x.providerId === r.handle!.providerId)) continue;
        if (r.machine) await this.d.machines.remove(r.machine).catch(() => {});
        fs.rmSync(this.boxDir(r.id), { recursive: true, force: true });
        this.patch(r.id, { state: 'removed', endedAt: this.now(), end: 'gone', back: r.back ?? { kind: 'none', why: `${p.name} had ended the box`, at: this.now() } });
      }
    }
  }

  startWatching(everyMs = 60_000) {
    this.stopWatching();
    this.timer = setInterval(() => void this.tick().catch((e) => console.warn(`[cloud] ${clean(e)}`)), everyMs);
    this.timer.unref();
  }
  stopWatching() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/** What a box's removal tells the person. */
export function endWords(v: BoxView): string {
  const why: Record<BoxEnd, string> = {
    idle: `its session was idle for ${v.idleMinutes} minutes`,
    deleted: 'its session was deleted',
    asked: 'you removed it',
    unknown: 'this app no longer knew it',
    ended: `${v.providerName} ends it after ${Math.round(((v.endsAt ?? 0) - v.createdAt) / 3_600_000) || 24} hours`,
    failed: 'it did not start',
    restart: 'the app stopped while it was busy',
    gone: 'it could no longer be reached',
  };
  const back = !v.back ? '' : v.back.kind === 'branch' ? ` Its changes are on the branch ${v.back.branch}.` : v.back.kind === 'patch' ? ` Its changes are in a patch (${v.back.files} file${v.back.files === 1 ? '' : 's'}) in Settings → Cloud.` : ` ${v.back.why}.`;
  return `Removed the cloud box ${v.name}: ${why[v.end ?? 'asked']}. It cost ${v.costUsd < 0.01 ? 'under $0.01' : `$${v.costUsd.toFixed(2)}`}.${back}${v.error && v.end === 'failed' ? ` ${v.error}` : ''}`;
}

/** An error's words, with any known secret masked, one line. */
export function clean(e: unknown): string {
  const m = String((e as Error)?.message ?? e)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
  try {
    return redact(m);
  } catch {
    return m;
  }
}
