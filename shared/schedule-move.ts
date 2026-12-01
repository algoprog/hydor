// A schedule (a scheduled task) moved from one machine of Settings → Machines to another: it then runs there, and only there.
// What the server and the pages share.
//
// Every Hydor says what a schedule of its own carries, looks whether it has what one arriving needs, makes one from what
// another carries, and lets one leave (the endpoint routes under /api/automations/…). The machine you opened the app on
// drives the rest (the hub routes, /api/machines/schedules/…, which the app always asks of this server): it reads from one
// machine, has the other make it paused, takes it away from the first, and only then turns it on, so it never runs on both.
import type { MachineRef } from './transfer.ts';

/**
 * One thing a schedule needs on the machine it moves to. `project`, `folder`: where it works; `agent`: the agent it starts as;
 * `program`: what runs it (Claude Code, Codex…); `app`: the app it runs; `connection`: a connected account it uses; `key`: a key
 * of the vault its words name; `watch`: what it watches; `clock`: the time zone its times are in; `webhook`: its address;
 * `session`: the conversation it posts into.
 */
export type MoveNeed = 'project' | 'folder' | 'agent' | 'program' | 'app' | 'connection' | 'key' | 'watch' | 'clock' | 'webhook';

export interface MoveCheck {
  need: MoveNeed;
  /** What it is, by name: "Shop", "Paper scout", "Claude Code", "Notion", "GITHUB_TOKEN". */
  name: string;
  /** ok: it is there. warn: it can move, and something is worth knowing first. stop: it cannot run there like this. */
  state: 'ok' | 'warn' | 'stop';
  /** In words, when not ok: "It is not signed in there". */
  why?: string;
}

/** A project of the machine it moves to, to pick from; `match`: why it is the one (kept in sync with this one, the same folder, the same name). */
export interface MoveProject {
  id: string;
  name: string;
  folder: string;
  match?: 'linked' | 'folder' | 'name';
}

/** What moving a schedule would come to (GET /api/machines/schedules/plan). */
export interface MovePlan {
  task: { id: string; name: string; /** "Every day at 08:00". */ when: string; enabled: boolean };
  from: { machine: MachineRef; name: string };
  to: { machine: MachineRef; name: string };
  checks: MoveCheck[];
  /** Where it would work there: a project (its folder comes with it), or a folder alone. */
  place: { project?: string; folder: string };
  /** The projects there to pick from (only for a schedule that works in one; the matching one first). */
  projects: MoveProject[];
  /** The agents there it could start as, when it starts as one that is not there. */
  agents?: { id: string; name: string }[];
  /** The agent it would start as there ('' for none), when it starts as one. */
  agent?: string;
  /** It can move as planned (no check says stop). */
  can: boolean;
}

/** A move (POST /api/machines/schedules/move). */
export interface MoveRequest {
  from?: MachineRef;
  task: string;
  to: MachineRef;
  /** A project there, or a folder there for one that works in no project: what the plan says when left out. */
  project?: string;
  folder?: string;
  /** The agent there it starts as, '' for none: what the plan says when left out. */
  agent?: string;
}

/** What came of it. */
export interface Moved {
  /** The schedule on its new machine: `enabled` false when it was paused, or could not be turned on (`why` says so). */
  task: { id: string; name: string; enabled: boolean; nextAt?: number };
  machine: MachineRef;
  machineName: string;
  why?: string;
}
