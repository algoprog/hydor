// What every cloud provider's adapter does, behind one interface: its sizes and prices, making a box, getting Hydor
// running there, running a command on it, removing it, and listing the boxes this Hydor made (to remove the ones it no
// longer knows). An adapter keeps nothing of its own: what it needs to reach a box again is the handle it returns, which
// the box's record keeps. Keys come in from the vault on every call and are never kept, logged or returned.
import type { BoxStep, CloudProviderId, CloudRegion, CloudSize } from '../../shared/cloud.ts';

/** The provider's keys, by their vault names (HETZNER_API_TOKEN, MODAL_TOKEN_ID…). */
export type Keys = Record<string, string>;

/** What it takes to reach a box again and to remove it, kept in its record (no secret in it). */
export interface BoxHandle {
  /** The provider's id of the box (a Hetzner server id, a Modal or E2B sandbox id). */
  providerId: string;
  /** More the adapter keeps (Hetzner: the SSH key's id at Hetzner and the address). */
  extra?: Record<string, string>;
}

/** Everything a box is made from. */
export interface StartSpec {
  /** Hydor's id of the box. */
  box: string;
  /** Its name at the provider: hydor-<id>. */
  name: string;
  /** This Hydor's own id: the provider's tag or label that says the box is this Hydor's. */
  owner: string;
  size: CloudSize;
  region?: string;
  /** Where Hydor comes from: its repository and the tag of this version. */
  repo: string;
  ref: string;
  version: string;
  /** The box's own folder on this computer (its SSH keys and known_hosts, for Hetzner). */
  dir: string;
}

/** How this server reaches the box's Hydor: by an address, or over SSH with the box's own key. */
export type BoxAddress = { via: 'url'; url: string } | { via: 'ssh'; host: string; user: string; sshPort: number; port: number };

/** The box runs Hydor: where it answers, the access token made there for this server, and the home folder there. */
export interface Ready {
  address: BoxAddress;
  token: string;
  home: string;
  /** The provider ends the box by itself then (ms). */
  endsAt?: number;
}

export interface ExecResult {
  code: number;
  out: string;
  err: string;
}

/** What the adapter says of its progress (an install's last line, an image being built). */
export type Say = (step: BoxStep, note?: string) => void;

export interface CloudProvider {
  id: CloudProviderId;
  name: string;
  about: string;
  /** The vault names of its key (one, or an id and a secret). */
  keyNames: string[];
  billing: 'second' | 'hour';
  maxHours?: number;
  /** The steps a start goes through, in its order. */
  steps: BoxStep[];
  /** The sizes it offers, with their prices (Hetzner reads its own; the others are set from their pricing pages). */
  sizes(keys: Keys, o: { region?: string; eurUsd: number }): Promise<CloudSize[]>;
  regions?(): CloudRegion[];
  /** Makes the box; returns as soon as the provider has given it an id, so the record can keep it before anything else. */
  create(keys: Keys, spec: StartSpec, say: Say): Promise<BoxHandle>;
  /** Waits until the box runs Hydor, installing it first where the box does not come with it. */
  prepare(keys: Keys, spec: StartSpec, handle: BoxHandle, say: Say): Promise<Ready>;
  /** Runs a bash script on the box, as the user Hydor runs as there; `stdin` is given to it. A nonzero exit is a result. */
  exec(keys: Keys, spec: StartSpec, handle: BoxHandle, script: string, o?: { stdin?: Buffer; timeoutMs?: number }): Promise<ExecResult>;
  /** Removes the box and whatever was made for it (Hetzner: its SSH key). A box already gone is not an error. */
  remove(keys: Keys, handle: BoxHandle): Promise<void>;
  /** The boxes at the provider that this Hydor made (its owner tag), with Hydor's box id when the tag has it. */
  list(keys: Keys, owner: string): Promise<{ providerId: string; box?: string; extra?: Record<string, string> }[]>;
}

/** An error to show as it is: the provider's own words, with no key in them. */
export class ProviderError extends Error {
  constructor(
    message: string,
    public status?: number,
    /** It cannot be put right by trying again (a refused key, a size that does not exist). */
    public final = false,
  ) {
    super(message);
  }
}
