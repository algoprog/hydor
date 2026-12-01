// Skills, plugins and connections kept the same on two machines (Settings → Machines → a machine's ⋯ → Skills, plugins and
// connections…), each only when picked. What the server and the pages share.
//
// What is kept in step is the thing itself: a skill's text and files, which plugin it is and its version, which account is
// connected and what each of its tools may do, an MCP server's address or command. Whether it is on, its sign-in, its keys and
// the values it is given stay each machine's own and never travel.
//
// Every Hydor lists its own, gives one and takes one (the endpoint routes, /api/items…). The machine you opened the app on
// keeps which ones are in step with each of its machines and runs the rounds (the hub routes, /api/machines/:id/items).

/** A skill of your own, an installed plugin, a connected account (Apps → Connected apps), or an MCP server (Settings → MCP servers). */
export type ItemKind = 'skill' | 'plugin' | 'connection' | 'mcp';
export const ITEM_KINDS: ItemKind[] = ['skill', 'plugin', 'connection', 'mcp'];

/** One of them as a machine has it (GET /api/items). */
export interface MachineItem {
  kind: ItemKind;
  /** The skill's, plugin's or connection's id; an MCP server's program and name ("custom:files"). The same on every machine. */
  id: string;
  title: string;
  /** A line about it: what it is for, its version, its address. */
  detail?: string;
  /** Two machines have the same when these are equal. */
  sig: string;
  /** When it last changed there (ms), when that is known. */
  at?: number;
  /** It is on there. */
  on: boolean;
  /** It cannot go to another machine by itself, and why in words ("Sign in to it there"): it is in step once it is there too. */
  stays?: string;
}

/** One of them on two machines (GET /api/machines/:id/items): what each has, and whether it is kept in step. */
export interface ItemPair {
  kind: ItemKind;
  id: string;
  title: string;
  detail?: string;
  /** On this machine, on the other: absent when it is not there. */
  here?: { on: boolean; at?: number };
  there?: { on: boolean; at?: number };
  /** Both have it and it is the same. */
  same: boolean;
  /** Picked to be kept in step. */
  kept: boolean;
  /** How that stands: in step; waiting for something a person does (a sign-in there); a round that failed. */
  state?: 'ok' | 'waiting' | 'error';
  /** What it waits for or what went wrong, in words. */
  note?: string;
  /** Where a person does something about it: on this machine or on the other (absent: on either). */
  side?: 'here' | 'there';
  /** When it was last brought in step. */
  at?: number;
}
