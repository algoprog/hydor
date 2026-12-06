// A memory backup can be opened on another installation without carrying its settings or conversations.
import crypto from 'node:crypto';
import path from 'node:path';
import { findingOf, type FindingData } from '../../shared/findings.ts';
import { MEMORY_BASES, MEMORY_TYPES } from '../../shared/memory.ts';
import type { Space } from '../../shared/spaces.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { allSpaces } from '../spaces/index.ts';
import { addDispute, authoritySchema } from './authority.ts';
import { keysOf, keysSchema, type Key } from './keys.ts';
import { exportPortableWiki, PORTABLE_BUNDLE_LIMIT, readPortableWiki, restorePortableWiki, type PortableWikiFile } from './portable-wiki.ts';
import { exposedIds, provenanceSchema, recordProvenance } from './provenance.ts';
import { portableEntries, portableEntriesChanged, portableEntryWriter, repoRoot, type Place, type PortableEntry } from './store.ts';
import { supersedeSchema } from './supersede.ts';
import { parseWhen, triggersOf, triggersSchema, whenText, type StoredTrigger } from './triggers.ts';

const FORMAT = 'hydor-memory';
const VERSION = 1;
const ORIGIN = 'memory.portable.origin';
const memoryKey = (folder: string) => repoRoot(folder) ?? folder;
type Trigger = Omit<StoredTrigger, 'entry'>;
type NoteKey = Omit<Key, 'entry' | 'id'>;
type Note = PortableEntry & { triggers: Trigger[]; keys: NoteKey[]; exposed: boolean };
interface Contents { entries: Note[]; wiki: PortableWikiFile[] }
interface Group extends Contents { key: string; name: string; projectId?: string; folder?: string; scopeKey?: string }
type Relation =
  | { kind: 'summary' | 'replacement'; from: number; to: number }
  | { kind: 'dispute'; from: number; to: number; at: number }
  | { kind: 'supersession'; from: number; to: number; at: number; trueUntil: number };
interface Backup {
  format: typeof FORMAT;
  version: typeof VERSION;
  origin: string;
  exportedAt: string;
  groups: Group[];
  personal: Contents;
  relations: Relation[];
}

function originOf(db: DB): string {
  const old = kvGet(db, ORIGIN);
  if (old) return old;
  const id = crypto.randomUUID();
  kvSet(db, ORIGIN, id);
  return id;
}

function noteOf(e: PortableEntry, triggers: StoredTrigger[] | undefined, keys: Key[] | undefined, exposed: boolean): Note {
  const finding = e.finding && { ...e.finding, replaces: undefined };
  return {
    ...e, finding, triggers: (triggers ?? []).map(({ entry: _entry, ...t }) => t),
    keys: (keys ?? []).map(({ entry: _entry, id: _id, ...k }) => k), exposed,
  };
}

function relationsOf(db: DB, rows: ReturnType<typeof portableEntries>): Relation[] {
  authoritySchema(db);
  supersedeSchema(db);
  const relations: Relation[] = [];
  const ids = new Set(rows.map(({ entry }) => entry.id));
  const keep = (edge: Relation) => {
    if (edge.from !== edge.to && ids.has(edge.from) && ids.has(edge.to)) relations.push(edge);
  };
  for (const { entry } of rows) if (entry.finding?.replaces) keep({ kind: 'replacement', from: entry.id, to: entry.finding.replaces });
  for (const r of db.prepare('select parent, child from memory_links').iterate() as Iterable<{ parent: number; child: number }>) {
    keep({ kind: 'summary', from: r.parent, to: r.child });
  }
  for (const r of db.prepare('select entry, target, at from memory_disputes').iterate() as Iterable<{ entry: number; target: number; at: number }>) {
    keep({ kind: 'dispute', from: r.entry, to: r.target, at: r.at });
  }
  for (const r of db.prepare('select entry, superseded_by, at, true_until from memory_supersede').iterate() as Iterable<{ entry: number; superseded_by: number; at: number; true_until: number }>) {
    keep({ kind: 'supersession', from: r.entry, to: r.superseded_by, at: r.at, trueUntil: r.true_until });
  }
  return relations;
}

export function exportMemoryBundle(db: DB, selected?: string): string {
  const projects = allSpaces(db);
  const project = selected === undefined ? undefined : projects.find((p) => p.id === selected);
  if (selected !== undefined && !project) throw new HttpError(404, 'No such project');
  const budget = { bytes: PORTABLE_BUNDLE_LIMIT };
  const rows = portableEntries(db, project && memoryKey(project.folder));
  const ids = rows.map(({ entry }) => entry.id);
  const triggers = triggersOf(db, ids);
  const keys = keysOf(db, ids);
  const exposed = exposedIds(db, ids);
  const repoNotes = new Map<string, Note[]>();
  const personal: Contents = { entries: [], wiki: project ? [] : exportPortableWiki(db, null, budget) };
  for (const { scope, scopeKey, entry } of rows) {
    const note = noteOf(entry, triggers.get(entry.id), keys.get(entry.id), exposed.has(entry.id));
    if (scope === 'global') personal.entries.push(note);
    else {
      let list = repoNotes.get(scopeKey);
      if (!list) repoNotes.set(scopeKey, list = []);
      list.push(note);
    }
  }
  const using = new Map<string, number>();
  const included = project ? [project] : projects;
  for (const p of included) {
    const key = memoryKey(p.folder);
    using.set(key, (using.get(key) ?? 0) + 1);
  }
  const groups: Group[] = [];
  for (const p of included) {
    const scopeKey = memoryKey(p.folder);
    const entries = using.get(scopeKey) === 1 ? repoNotes.get(scopeKey) ?? [] : [];
    const wiki = exportPortableWiki(db, p.id, budget);
    if (project || entries.length || wiki.length) groups.push({ key: p.id, name: p.name, projectId: p.id, folder: p.folder, scopeKey, entries, wiki });
    if (using.get(scopeKey) === 1) repoNotes.delete(scopeKey);
  }
  // One note set can serve multiple registered projects. It can also outlive the last project that used it.
  for (const [scopeKey, entries] of repoNotes) {
    groups.push({ key: `scope:${scopeKey}`, name: path.basename(scopeKey) || scopeKey || 'Unassigned project memory', scopeKey, entries, wiki: [] });
  }
  const backup: Backup = { format: FORMAT, version: VERSION, origin: originOf(db), exportedAt: new Date().toISOString(), groups, personal, relations: relationsOf(db, rows) };
  const json = JSON.stringify(backup);
  if (Buffer.byteLength(json) > PORTABLE_BUNDLE_LIMIT) throw new HttpError(413, 'The memory backup exceeds 64 MiB. Export one project at a time.');
  return json;
}

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new HttpError(400, message);
}
function object(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Expected an object in the memory backup');
  return value as Record<string, unknown>;
}
const int = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const id = (v: unknown): v is number => int(v) && v > 0;
const optionalText = (v: unknown): v is string | undefined => v === undefined || typeof v === 'string';
const time = (v: unknown): v is number => int(v) && Math.abs(v) <= 8_640_000_000_000_000;
const optionalTime = (v: unknown): v is number | undefined => v === undefined || time(v);
const oneOf = <T>(v: unknown, values: readonly T[]): v is T => values.includes(v as T);
const SOURCES = ['auto', 'user', 'agent'] as const;
const ACTIONS = ['added', 'updated', 'deleted', 'restored', 'expiry', 'basis', 'moved', 'archived'] as const;

function readFinding(value: unknown): FindingData {
  const f = object(value);
  check(Array.isArray(f.evidence) && f.replaces === undefined && optionalText(f.learned), 'Invalid finding in backup');
  for (const raw of f.evidence) {
    const item = object(raw);
    check(optionalText(item.label), 'Invalid finding evidence');
  }
  if (f.run !== undefined) {
    const run = object(f.run);
    check(typeof run.id === 'string' && optionalText(run.app), 'Invalid finding run');
  }
  const finding = findingOf(f);
  check(finding && finding.evidence.length === f.evidence.length, 'Invalid finding in backup');
  return finding;
}

function readNote(value: unknown): Note {
  const e = object(value);
  check(id(e.id) && typeof e.text === 'string' && !!e.text.trim() && oneOf(e.kind, ['note', 'topic', 'profile', 'finding'] as const) &&
    oneOf(e.status, ['active', 'archived'] as const) && oneOf(e.source, SOURCES) && typeof e.exposed === 'boolean' &&
    time(e.createdAt) && time(e.updatedAt) && int(e.uses) && e.uses >= 0 && int(e.given) && e.given >= 0 && int(e.hits) && e.hits >= 0 &&
    optionalTime(e.expiresAt) && optionalTime(e.usedAt) && optionalTime(e.givenAt) && optionalTime(e.hitAt) &&
    optionalText(e.title) && optionalText(e.area) && (e.basis === undefined || oneOf(e.basis, MEMORY_BASES)) &&
    (e.type === undefined || oneOf(e.type, MEMORY_TYPES)) && Array.isArray(e.history) && Array.isArray(e.triggers) && Array.isArray(e.keys), 'Invalid memory entry in backup');
  check(e.finding === undefined || e.kind === 'finding', 'Invalid finding entry');
  const history = e.history.map((raw) => {
    const { at, action, before, after, why, source } = object(raw);
    check(time(at) && oneOf(action, ACTIONS) && oneOf(source, SOURCES) && optionalText(before) && optionalText(after) && optionalText(why), 'Invalid memory history');
    return { at, action, before, after, why, source };
  });
  const seen = new Set<string>();
  const triggers = e.triggers.map((raw): Trigger => {
    const { kind, pattern, here, hard, source } = object(raw);
    check(oneOf(kind, ['cmd', 'tool', 'end'] as const) && typeof pattern === 'string' && typeof here === 'boolean' &&
      typeof hard === 'boolean' && !(hard && kind === 'end') && oneOf(source, ['agent', 'auto'] as const), 'Invalid memory trigger');
    const literal = whenText({ kind, pattern, here });
    // Moving a project note to personal memory keeps its previous triggers.
    const parsed = parseWhen(literal, { project: true });
    check('trigger' in parsed && parsed.trigger.kind === kind && parsed.trigger.pattern === pattern && parsed.trigger.here === here && !seen.has(literal), 'Invalid or duplicate memory trigger');
    seen.add(literal);
    return { kind, pattern, here, hard, source };
  });
  const keys = e.keys.map((raw): NoteKey => {
    const { text, createdAt, source } = object(raw);
    check(typeof text === 'string' && !!text.trim() && time(createdAt) && oneOf(source, ['agent', 'helper'] as const), 'Invalid memory search key');
    return { text, createdAt, source };
  });
  return {
    id: e.id, kind: e.kind, text: e.text, title: e.title, basis: e.basis, type: e.type, area: e.area, status: e.status,
    createdAt: e.createdAt, updatedAt: e.updatedAt, expiresAt: e.expiresAt, usedAt: e.usedAt, uses: e.uses,
    givenAt: e.givenAt, given: e.given, hitAt: e.hitAt, hits: e.hits, source: e.source,
    finding: e.finding === undefined ? undefined : readFinding(e.finding), history, triggers, keys, exposed: e.exposed,
  };
}

function readContents(value: unknown): Contents {
  const c = object(value);
  check(Array.isArray(c.entries), 'Expected a list of memory entries');
  return { entries: c.entries.map(readNote), wiki: readPortableWiki(c.wiki) };
}

function readBackup(value: unknown): Backup {
  const o = object(value);
  check(o.format === FORMAT && o.version === VERSION, 'Expected a Hydor memory bundle, version 1');
  check(typeof o.origin === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(o.origin) &&
    typeof o.exportedAt === 'string' && Array.isArray(o.groups) && Array.isArray(o.relations), 'Invalid memory backup header');
  const personal = readContents(o.personal);
  const keys = new Set<string>();
  const groups = o.groups.map((value): Group => {
    const { key, name, projectId, folder, scopeKey } = object(value);
    check(typeof key === 'string' && !!key && !keys.has(key) && typeof name === 'string' && !!name.trim() &&
      optionalText(projectId) && optionalText(folder) && optionalText(scopeKey), 'Invalid or duplicate memory project group');
    keys.add(key);
    return { key, name, projectId, folder, scopeKey, ...readContents(value) };
  });
  const byId = new Map<number, Note>();
  for (const group of [personal, ...groups]) for (const e of group.entries) {
    check(!byId.has(e.id), 'Duplicate memory entry ID');
    byId.set(e.id, e);
  }
  const relationKeys = new Set<string>();
  const disputes = new Map<number, number>();
  const relations = o.relations.map((raw): Relation => {
    const { kind, from, to, at, trueUntil } = object(raw);
    check(id(from) && id(to) && from !== to && byId.has(from) && byId.has(to) &&
      oneOf(kind, ['summary', 'replacement', 'dispute', 'supersession'] as const), 'Invalid memory relationship');
    const key = JSON.stringify([kind, from, ...(kind === 'summary' ? [to] : [])]);
    check(!relationKeys.has(key), 'Duplicate memory relationship');
    relationKeys.add(key);
    if (kind === 'replacement') {
      check(byId.get(from)?.finding && byId.get(to)?.kind === 'finding', 'Invalid finding replacement');
    }
    if (kind === 'dispute') {
      check(time(at), 'Invalid memory dispute');
      disputes.set(from, to);
      return { kind, from, to, at };
    }
    if (kind === 'supersession') {
      check(time(at) && time(trueUntil), 'Invalid memory supersession');
      return { kind, from, to, at, trueUntil };
    }
    return { kind, from, to };
  });
  const checked = new Set<number>();
  for (const start of disputes.keys()) {
    const chain = new Set<number>();
    for (let next: number | undefined = start; next !== undefined && !checked.has(next); next = disputes.get(next)) {
      check(!chain.has(next), 'Cyclic memory dispute');
      chain.add(next);
    }
    for (const item of chain) checked.add(item);
  }
  return { format: FORMAT, version: VERSION, origin: o.origin, exportedAt: o.exportedAt, groups, personal, relations };
}

function candidate(group: Group, projects: Space[], scopeKeys: Map<string, string>): string | undefined {
  if (group.projectId && projects.some((p) => p.id === group.projectId)) return group.projectId;
  const name = group.name.trim().normalize('NFC').toLowerCase();
  const matches = projects.filter((p) => p.folder === group.folder || scopeKeys.get(p.id) === group.scopeKey ||
    (group.projectId && p.name.trim().normalize('NFC').toLowerCase() === name));
  return matches.length === 1 ? matches[0].id : undefined;
}

export function previewMemoryImport(body: unknown, db: DB) {
  const backup = readBackup(object(body).backup);
  const projects = allSpaces(db);
  const scopeKeys = new Map(projects.map((p) => [p.id, memoryKey(p.folder)]));
  return {
    groups: backup.groups.map((g) => ({ key: g.key, name: g.name, entries: g.entries.length, wikiFiles: g.wiki.length, suggestedProject: candidate(g, projects, scopeKeys) })),
    projects: projects.map(({ id, name, folder }) => ({ id, name, folder })),
    personal: { entries: backup.personal.entries.length, wikiFiles: backup.personal.wiki.length },
  };
}

interface Selection extends Contents { place: Place; project: string | null; name: string }

/** A revision is the note and its history, independent of retrieval counters and relationship availability in a scoped export. */
function revision(e: Note): string {
  return crypto.createHash('sha256').update(JSON.stringify([
    e.kind, e.text, e.title, e.basis, e.type, e.area, e.status, e.createdAt, e.updatedAt, e.expiresAt, e.source, e.finding,
    e.history.map((h) => [h.at, h.action, h.before, h.after, h.why, h.source]),
    e.triggers.map((t) => [t.kind, t.pattern, t.here, t.hard, t.source]),
    e.keys.map((k) => [k.text, k.createdAt, k.source]), e.exposed,
  ])).digest('hex');
}

type Revision = { entry: Note; place: Place; hash: string };
type Receipt = { id: number | null; status: string | null; updated_at: number | null };

function exactKey({ entry, place, hash }: Revision): string {
  return JSON.stringify([place.scope, place.scopeKey, hash, entry.usedAt, entry.uses, entry.givenAt, entry.given, entry.hitAt, entry.hits]);
}

function uniqueRevisions(rows: Revision[]): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const note of rows) {
    const key = exactKey(note);
    result.set(key, result.has(key) ? null : note.entry.id);
  }
  return result;
}

function incidentRelations(edges: Relation[]) {
  const from = new Map<number, { to: number; label: string }[]>();
  const add = (id: number, to: number, label: string) => {
    let list = from.get(id);
    if (!list) from.set(id, list = []);
    list.push({ to, label });
  };
  for (const e of edges) {
    const attributes = JSON.stringify([e.kind, 'at' in e ? e.at : null, 'trueUntil' in e ? e.trueUntil : null]);
    add(e.from, e.to, 'from:' + attributes);
    add(e.to, e.from, 'to:' + attributes);
  }
  return from;
}

/** Adopt a copy from another origin only when every note and edge of its connected set has a unique exact match. */
function exactCopies(
  incoming: (Revision & { receipt?: Receipt })[], local: Revision[], sourceEdges: Relation[], localEdges: Relation[],
): Map<number, number> {
  const source = uniqueRevisions(incoming);
  const destination = uniqueRevisions(local);
  const reserved = new Map<number, number>();
  const receipts = new Map<number, Receipt>();
  for (const { entry, receipt } of incoming) if (receipt) {
    receipts.set(entry.id, receipt);
    if (receipt.id != null) reserved.set(receipt.id, entry.id);
  }
  const matches = new Map<number, number>();
  for (const [key, id] of source) {
    const target = destination.get(key);
    if (id == null || target == null) continue;
    const receipt = receipts.get(id);
    if (receipt && (receipt.id !== target || receipt.status === 'deleted')) continue;
    if (!reserved.has(target) || reserved.get(target) === id) matches.set(id, target);
  }
  if (!matches.size) return matches;
  const sourceLinks = incidentRelations(sourceEdges);
  const destinationLinks = incidentRelations(localEdges);
  const bad: number[] = [];
  for (const [id, target] of matches) {
    const left = sourceLinks.get(id) ?? [];
    const right = destinationLinks.get(target) ?? [];
    const expected = new Set(right.map((edge) => JSON.stringify([edge.to, edge.label])));
    if (left.length !== right.length || left.some((edge) => !expected.has(JSON.stringify([matches.get(edge.to), edge.label])))) bad.push(id);
  }
  // A mismatch is enough to leave the entire connected set distinct.
  for (let i = 0; i < bad.length; i++) {
    const id = bad[i];
    if (!matches.delete(id)) continue;
    for (const edge of sourceLinks.get(id) ?? []) if (matches.has(edge.to)) bad.push(edge.to);
  }
  return matches;
}

function restoreNotes(db: DB, backup: Backup, selections: Selection[]) {
  const put = portableEntryWriter(db);
  authoritySchema(db);
  supersedeSchema(db);
  triggersSchema(db);
  provenanceSchema(db);
  keysSchema(db);
  const seen = db.prepare(`select e.id, e.status, e.updated_at from memory_portable_imports i left join memory_entries e
    on e.id = i.entry and e.scope = i.scope and e.scope_key = i.scope_key
    where i.origin = ? and i.source_id = ? and i.revision = ? and i.scope = ? and i.scope_key = ?`);
  const remember = db.prepare('insert into memory_portable_imports (origin, source_id, revision, scope, scope_key, entry) values (?, ?, ?, ?, ?, ?)');
  const addTrigger = db.prepare('insert into memory_triggers (entry, kind, pattern, here, hard, source) values (?, ?, ?, ?, ?, ?)');
  const addKey = db.prepare('insert into memory_keys (entry, text, source, created_at) values (?, ?, ?, ?)');
  const addLink = db.prepare('insert or ignore into memory_links (parent, child) values (?, ?)');
  const rememberRelation = db.prepare('insert or ignore into memory_portable_relations (kind, parent, child) values (?, ?, ?)');
  const hasDispute = db.prepare('select 1 from memory_disputes where entry = ?');
  const insertDispute = db.prepare('insert into memory_disputes (entry, target, at) values (?, ?, ?)');
  const addSupersession = db.prepare('insert or ignore into memory_supersede (entry, superseded_by, true_until, at) values (?, ?, ?, ?)');
  const replace = db.prepare(`update memory_entries set finding = json_set(finding, '$.replaces', ?)
    where id = ? and finding is not null and json_type(finding, '$.replaces') is null`);
  const activeProfile = db.prepare("select 1 from memory_entries where scope = 'global' and scope_key = '' and kind = 'profile' and status = 'active' limit 1");
  return db.transaction(() => {
    const incoming = selections.flatMap(({ place, entries }) => entries.map((entry) => {
      const hash = revision(entry);
      const identity = [backup.origin, entry.id, hash, place.scope, place.scopeKey];
      const receipt = seen.get(...identity) as Receipt | undefined;
      return { entry, place, hash, identity, receipt };
    }));
    if (!incoming.length) return { added: 0, skipped: 0, linked: 0 };
    const sameOrigin = backup.origin === kvGet(db, ORIGIN);
    // Ordinary retries already have receipts for every selected note and need no snapshot comparison.
    const compare = incoming.some((n) => !n.receipt);
    const current = compare ? portableEntries(db) : [];
    const ids = current.map(({ entry }) => entry.id);
    const triggers = triggersOf(db, ids);
    const keys = keysOf(db, ids);
    const exposed = exposedIds(db, ids);
    const local = current.map(({ scope, scopeKey, entry }) => {
      const note = noteOf(entry, triggers.get(entry.id), keys.get(entry.id), exposed.has(entry.id));
      return { entry: note, place: { scope, scopeKey }, hash: revision(note) };
    });
    const byId = sameOrigin ? new Map(local.map((note) => [note.entry.id, note])) : undefined;
    const copies = !sameOrigin && current.length ? exactCopies(incoming, local, backup.relations, relationsOf(db, current)) : new Map<number, number>();
    let added = 0;
    let skipped = 0;
    let linked = 0;
    const mapped = new Map<number, { id: number; unchanged: boolean; adopted?: boolean }>();
    for (const { place, entry: e, hash, identity, receipt } of incoming) {
      if (receipt) {
        if (receipt.id !== null && receipt.status !== 'deleted') mapped.set(e.id, { id: receipt.id, unchanged: receipt.updated_at === e.updatedAt });
        skipped++;
        continue;
      }
      const original = byId?.get(e.id);
      if (original?.hash === hash && original.place.scope === place.scope && original.place.scopeKey === place.scopeKey) {
        mapped.set(e.id, { id: e.id, unchanged: false });
        skipped++;
        continue;
      }
      const copy = copies.get(e.id);
      if (copy !== undefined) {
        // Keep a receipt so later retries also respect edits or deletion of this exact copy.
        remember.run(...identity, copy);
        mapped.set(e.id, { id: copy, unchanged: false, adopted: true });
        skipped++;
        continue;
      }
      // Keep the destination profile current. The incoming profile and its history remain available in Archived.
      const status = e.kind === 'profile' && e.status === 'active' && place.scope === 'global' && activeProfile.get() ? 'archived' : e.status;
      const id = put(e, place, status);
      remember.run(...identity, id);
      for (const t of e.triggers) addTrigger.run(id, t.kind, t.pattern, Number(t.here), Number(t.hard), t.source);
      for (const k of e.keys) addKey.run(id, k.text, k.source, k.createdAt);
      if (e.exposed) recordProvenance(db, id, { exposed: true, at: e.updatedAt });
      mapped.set(e.id, { id, unchanged: true });
      added++;
    }
    // A validated dispute graph on fresh IDs has no cycles. When extending an existing graph,
    // check cycles against the destination too.
    const allNew = added === mapped.size;
    for (const edge of backup.relations) {
      const from = mapped.get(edge.from);
      const to = mapped.get(edge.to);
      if (from?.adopted && to) {
        if (copies.get(edge.to) === to.id) rememberRelation.run(edge.kind, from.id, to.id);
        continue;
      }
      if (!from?.unchanged || !to || from.id === to.id || !rememberRelation.run(edge.kind, from.id, to.id).changes) continue;
      if (edge.kind === 'summary') linked += addLink.run(from.id, to.id).changes;
      else if (edge.kind === 'replacement') linked += replace.run(to.id, from.id).changes;
      else if (edge.kind === 'dispute') {
        if (allNew) linked += insertDispute.run(from.id, to.id, edge.at).changes;
        else if (!hasDispute.get(from.id)) linked += Number(addDispute(db, from.id, to.id, edge.at));
      }
      else if (edge.kind === 'supersession') linked += addSupersession.run(from.id, to.id, edge.trueUntil, edge.at).changes;
    }
    return { added, skipped, linked };
  }).immediate();
}

export function importMemoryBundle(body: unknown, db: DB) {
  const request = object(body);
  const backup = readBackup(request.backup);
  const projects = allSpaces(db);
  const destinations = new Map(projects.map((p) => [p.id, p]));
  const choices = object(request.projects);
  check(typeof request.personal === 'boolean', 'Choose whether to import personal memory');
  const keys = new Set(backup.groups.map((g) => g.key));
  check(Object.keys(choices).every((key) => keys.has(key)), 'Unknown memory backup group');
  const selections: Selection[] = [];
  let omitted = request.personal ? 0 : backup.personal.entries.length;
  for (const g of backup.groups) {
    check(Object.hasOwn(choices, g.key), `Choose a destination or skip “${g.name}”`);
    const choice = choices[g.key];
    if (choice === null) {
      omitted += g.entries.length;
      continue;
    }
    const project = typeof choice === 'string' ? destinations.get(choice) : undefined;
    check(project, `Choose an existing project or skip “${g.name}”`);
    selections.push({ ...g, project: project.id, name: project.name, place: { scope: 'repo', scopeKey: memoryKey(project.folder) } });
  }
  if (request.personal) selections.push({ ...backup.personal, project: null, name: 'Shared wiki', place: { scope: 'global', scopeKey: '' } });
  const { added, skipped, linked } = restoreNotes(db, backup, selections);
  if (added || linked) portableEntriesChanged(db);
  const wikiConflicts: string[] = [];
  const restored: { space: string | null; root: string }[] = [];
  for (const item of selections) {
    const wiki = restorePortableWiki(db, item.project, item.wiki);
    if (wiki.conflict) wikiConflicts.push(`${item.name}: ${wiki.conflict}`);
    if (wiki.root) restored.push({ space: item.project, root: wiki.root });
  }
  return { result: { added, skipped: skipped + omitted, wikisRestored: restored.length, wikiConflicts }, restored, memoryChanged: !!(added || linked) };
}
