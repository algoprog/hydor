// Cloud sandboxes: a session that runs on a disposable machine at a provider the person has a key for (Runs on → In
// the cloud). Hydor starts a box, installs Hydor there, joins it as one of its machines, runs the session, brings the
// changes back as a branch or a patch and removes the box once the session has been idle long enough. What the server
// (server/cloud/) and the pages share.

/** The providers a person can use; `fake` is the stand-in the tests and the screenshots' demo use (HYDOR_CLOUD_FAKE). */
export type CloudProviderId = 'hetzner' | 'modal' | 'e2b' | 'fake';
export const CLOUD_PROVIDERS: CloudProviderId[] = ['hetzner', 'modal', 'e2b'];

/** One size a provider offers, with what an hour of it costs. */
export interface CloudSize {
  /** The provider's own name for it (a Hetzner server type, a Modal GPU, an E2B template size). */
  id: string;
  /** "2 vCPU · 4 GB", "T4 GPU · 4 vCPU · 16 GB". */
  label: string;
  cpus: number;
  memoryGb: number;
  diskGb?: number;
  gpu?: string;
  /** What an hour costs, in US dollars: what budgets count. */
  usdPerHour: number;
  /** The provider's own price, when it is in another currency (Hetzner bills in euros). */
  price?: { perHour: number; currency: string };
}

export interface CloudRegion {
  id: string;
  label: string;
}

/** A provider as the pages see it: whether its key is saved, and its sizes with their prices. */
export interface CloudProviderView {
  id: CloudProviderId;
  name: string;
  /** One line on what it gives. */
  about: string;
  /** Its key is in the vault: nothing is offered without it. */
  hasKey: boolean;
  /** The vault names its key is kept under (never a value). */
  keyNames: string[];
  sizes: CloudSize[];
  /** Reading its sizes or prices failed (a refused key, no network). */
  error?: string;
  /** How it bills: by the second, or by each hour begun. */
  billing: 'second' | 'hour';
  /** It ends a box by itself after this many hours (E2B: 24). */
  maxHours?: number;
  regions?: CloudRegion[];
  region?: string;
  /** The size picked last, or the cheapest. */
  size?: string;
}

/** What a box goes through: each provider names the ones it has, in its order. */
export type BoxStep = 'create' | 'install' | 'join' | 'send' | 'session';
export const BOX_STEP_LABEL: Record<BoxStep, string> = {
  create: 'Starting the box',
  install: 'Installing Hydor there',
  join: 'Joining it as a machine',
  send: 'Copying the folder',
  session: 'Starting the session',
};

export type BoxState = 'starting' | 'ready' | 'bringing' | 'removing' | 'removed' | 'failed';

/** Why a box was removed. */
export type BoxEnd = 'idle' | 'deleted' | 'asked' | 'unknown' | 'ended' | 'failed' | 'restart' | 'gone';

/** What came back from a box: a branch in the folder's repository, a patch, or nothing (and why). */
export type BoxBack =
  | { kind: 'branch'; branch: string; repo: string; commits: number; at: number }
  | { kind: 'patch'; files: number; at: number }
  | { kind: 'none'; why: string; at: number };

export interface BoxView {
  id: string;
  /** Its machine's name in the sidebar and Settings → Machines. */
  name: string;
  provider: CloudProviderId;
  providerName: string;
  size: CloudSize;
  region?: string;
  state: BoxState;
  /** The steps it goes through, and the one it is on while starting. */
  steps: BoxStep[];
  step?: BoxStep;
  /** A word on the step (how far an install is). */
  note?: string;
  createdAt: number;
  readyAt?: number;
  endedAt?: number;
  /** The provider ends it by itself then (E2B's 24 hours). */
  endsAt?: number;
  /** Its machine here (/m/<machine>/), once joined. */
  machine?: string;
  /** The session it runs, on its machine. */
  session?: string;
  title?: string;
  /** The folder here it was given, copied to the box. */
  cwd?: string;
  /** The program the session runs on. */
  agent?: string;
  back?: BoxBack;
  /** What it has cost so far (or in all, once removed), in dollars. */
  costUsd: number;
  /** When its session last worked or changed. */
  lastActive?: number;
  idleMinutes: number;
  error?: string;
  end?: BoxEnd;
}

export interface CloudSettings {
  /** A box whose session has been idle this long is removed, after its changes are brought back. */
  idleMinutes: number;
  /** Hetzner bills in euros: what a euro is counted as in dollars, for budgets. */
  eurUsd: number;
  /** Where Hetzner makes its boxes. */
  hetznerLocation: string;
  /** The size picked last for each provider. */
  sizes: Partial<Record<CloudProviderId, string>>;
  /** The provider picked last. */
  provider?: CloudProviderId;
  /** The box gets a copy of the program's API key from the vault (Claude Code's, Custom's OpenRouter key), so its agent is signed in there. */
  signIn: boolean;
}

export const DEFAULT_CLOUD_SETTINGS: CloudSettings = { idleMinutes: 30, eurUsd: 1.16, hetznerLocation: 'fsn1', sizes: {}, signIn: true };
export const IDLE_CHOICES = [10, 15, 30, 60, 120, 240];

/** What the start page sends to start a session in the cloud. */
export interface CloudStartBody {
  provider: CloudProviderId;
  size: string;
  /** The price per hour the person was shown: the start is refused when the box would cost more. */
  seenUsdPerHour: number;
  /** The session as the start page would start it here. */
  start: {
    agent: string;
    acpAgent?: string;
    prompt: string;
    model?: string;
    effort?: string;
    mode?: string;
    /** The folder here: copied to the box (its last commit when it is a git repository). Empty for none. */
    cwd?: string;
  };
}

/** What starting would send and cost, for the dialog that asks first (POST /api/cloud/quote). */
export interface CloudQuote {
  provider: CloudProviderId;
  providerName: string;
  size: CloudSize;
  idleMinutes: number;
  maxHours?: number;
  /** The folder: a repository's branch and last commit, or a plain folder and its size. */
  folder?: { path: string; git: boolean; branch?: string; commit?: string; uncommitted?: number; mb?: number; tooBig?: boolean };
  /** Whether the box's agent gets a sign-in from here, and which key. */
  signIn?: { key: string } | { none: string };
  /** A budget that is used up: starting waits until it is raised. */
  budget?: string;
}

/** A box's cost from its start to now (or its end): by the second, or by each hour begun. */
export function boxCost(usdPerHour: number, billing: 'second' | 'hour', from: number, to: number): number {
  const ms = Math.max(0, to - from);
  const hours = billing === 'hour' ? Math.max(1, Math.ceil(ms / 3_600_000)) : ms / 3_600_000;
  return Math.round(usdPerHour * hours * 1e6) / 1e6;
}

/** "$0.0083 an hour": small prices keep their digits. */
export function perHour(usd: number): string {
  const n = usd >= 1 ? usd.toFixed(2) : usd >= 0.1 ? usd.toFixed(3) : usd.toFixed(4);
  return `$${n}`;
}
