// Memory's routes for the pages: the switches (memory, search by meaning, how many notes agents
// start with, the tidy-up by itself and learning from conversations), the user's profile, every entry with its history, searches, edits and end dates, notes no agent
// needed for long, what a topic sums up, the judged sample, the tidy-up (run now, undo one of its changes), undoing a change from the
// note under a reply, export and clearing all, and bringing in what other assistants know.
import path from 'node:path';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import type { MemoryBasis, MemoryChange, MemoryEntry, MemoryKind, MemoryListEntry, MemoryNoteData, MemoryScope, MemoryState } from '../../shared/memory.ts';
import { isSummary, isUserProfile, PROFILE_WORDS_MAX, PROFILE_WORDS_MIN, scopeName, TOP_K_MAX, wordCount } from '../../shared/memory.ts';
import { HttpError } from '../auth.ts';
import { crowlerState, setCrowlerOn } from '../crowler/state.ts';
import type { Deps } from '../features/types.ts';
import { getNote, updateNote } from '../notes.ts';
import { getRequestUser } from '../users/request.ts';
import { refreshWikiKnowledge } from '../wiki/knowledge/index.ts';
import { meaningState, setMeaning, warmMeaning } from './embed.ts';
import { clearQuality, qualityReport } from './quality.ts';
import { fitProfile, helperText, profileFit, saveProfile, userProfile } from './profile.ts';
import { agentsSuggestions, applySuggestion, conventionsFile, dismissSuggestion } from './agentsmd.ts';
import { bringinRoutes } from './bringin/index.ts';
import { findingWords } from './findings.ts';
import { exportMemoryBundle, importMemoryBundle, previewMemoryImport } from './portable.ts';
import { PORTABLE_BODY_LIMIT } from './portable-wiki.ts';
import { findNotes } from './search.ts';
import { secretIn } from './secrets.ts';
import {
  addEntry,
  childrenOf,
  clearAll,
  deleteEntry,
  dropBlocks,
  entries,
  eraseEntry,
  getEntry,
  history,
  keepEntry,
  memoryCounts,
  memoryOn,
  PROFILE_CHARS,
  profileWords,
  restoreEntry,
  setEnabled,
  setExpiry,
  setProfileWords,
  setLearnOn,
  setTidyOn,
  setTopK,
  staleCount,
  staleEntries,
  learnOn,
  tidyOn,
  topK,
  updateEntry,
  updateFinding,
  words,
  type ChangeBy,
} from './store.ts';
import { helperAsk, lastTidy, tidy, undoTidy } from './tidy.ts';

const SCOPES: MemoryScope[] = ['global', 'repo', 'session'];
/** How a note is known, as the Markdown export says it. */
const BASIS: Record<MemoryBasis, string> = { user: 'you said so', checked: 'checked', inferred: 'not checked yet' };

/** A session's title, looked up once per request. */
function titles(d: Pick<Deps, 'sessions'>) {
  const seen = new Map<string, string | undefined>();
  return (key?: string) => {
    if (!key) return undefined;
    if (!seen.has(key)) seen.set(key, d.sessions.summary(key)?.title);
    return seen.get(key);
  };
}

export function labelled(d: Pick<Deps, 'sessions'>, list: MemoryEntry[]): MemoryListEntry[] {
  const title = titles(d);
  return list.map((e) => ({
    ...e,
    scopeLabel: e.scope === 'global' ? scopeName('global') : e.scope === 'repo' ? path.basename(e.scopeKey) || e.scopeKey : (title(e.scopeKey) ?? 'A session that is gone'),
    sessionTitle: title(e.session),
  }));
}

const idOf = (v: unknown) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'No such entry');
  return id;
};

function checkText(v: unknown): string {
  const text = String(v ?? '').trim();
  if (text.length < 2) throw new HttpError(400, 'The note is empty');
  const secret = secretIn(text);
  if (secret) throw new HttpError(400, `That seems to hold ${secret}: secrets are never kept in memory`);
  return text;
}

/** An end date from the page: a time from now to five years on, or null to take it away. */
function checkExpiry(v: unknown): number | null {
  if (v === null) return null;
  const t = Number(v);
  if (!Number.isFinite(t) || t <= Date.now() || t > Date.now() + 5 * 365 * 86400_000) throw new HttpError(400, 'The end date should be from now to five years on');
  return Math.round(t);
}

function exportMarkdown(list: MemoryListEntry[]): string {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  const out = ['# Memory', '', `Exported from Hydor on ${day(Date.now())}.`];
  const groups = new Map<string, MemoryListEntry[]>();
  for (const e of list) {
    const k = `${e.scope}\u0000${e.scopeKey}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const s of SCOPES)
    for (const [k, es] of groups) {
      if (!k.startsWith(`${s}\u0000`)) continue;
      const e0 = es[0];
      out.push('', `## ${s === 'global' ? 'About you' : s === 'repo' ? `Project: ${e0.scopeLabel} (${e0.scopeKey})` : `Session: ${e0.scopeLabel} (${e0.scopeKey})`}`, '');
      for (const e of es) {
        const what = [
          e.kind !== 'note' && (isUserProfile(e) ? 'your profile' : e.kind),
          e.finding?.evidence.length && `evidence: ${e.finding.evidence.map((x) => `${x.kind} ${x.ref}`).join(', ')}`,
          e.basis && BASIS[e.basis],
          `added ${day(e.createdAt)}`,
          e.updatedAt !== e.createdAt && `changed ${day(e.updatedAt)}`,
          e.expiresAt && `until ${day(e.expiresAt)}`,
        ]
          .filter(Boolean)
          .join(', ');
        // The profile's lines stay lines, under its bullet.
        out.push(`- ${e.text.replace(/\n+/g, '\n  ')} _(${what})_`);
      }
    }
  return out.join('\n') + '\n';
}

export function memoryState(d: Pick<Deps, 'db' | 'sessions'>): MemoryState {
  const { db } = d;
  const p = userProfile(db);
  return {
    enabled: memoryOn(db),
    counts: memoryCounts(db),
    profile: p ? labelled(d, [p])[0] : null,
    profileWords: profileWords(db),
    profileFit: profileFit(),
    topK: topK(db),
    meaning: meaningState(db),
    crowler: crowlerState(db),
    tidyOn: tidyOn(db),
    learnOn: learnOn(db),
    tidy: lastTidy(db),
    stale: staleCount(db),
  };
}

/** Plain matching for the deleted ones (the index only searches the active): every word, in any order. */
const matches = (text: string, q: string) => words(q).every((w) => text.toLowerCase().includes(w));

export function memoryRoutes(d: Deps) {
  const { app, db } = d;
  const changed = () => d.broadcast({ t: 'feature', id: 'memory', data: { changed: true } });
  /** The user changed what agents get: sessions take it from their next start, not an hour on. */
  const edited = () => (dropBlocks(db), changed());
  const ownerOnly = async (req: FastifyRequest) => {
    if (!getRequestUser(req).isOwner) throw new HttpError(403, 'Only the owner can back up or restore memory');
  };
  // Who did it says enough for your own changes; only an undo says more.
  const byUser = (why?: string): ChangeBy => ({ source: 'user', why });
  /** The user's profile is one: an earlier version brought back takes the place of the one there was. */
  const oneProfile = (id: number) => {
    const e = getEntry(db, id);
    if (!e || !isUserProfile(e) || e.status !== 'active') return;
    for (const other of entries(db, { scope: 'global', scopeKey: '', kinds: ['profile'] })) if (other.id !== id) deleteEntry(db, other.id, byUser('An earlier version was brought back'));
  };

  app.get('/api/memory', async () => memoryState(d));
  app.put('/api/memory', async (req) => {
    const b = (req.body ?? {}) as { enabled?: unknown; meaning?: unknown; crowler?: unknown; retry?: unknown; tidy?: unknown; learn?: unknown; topK?: unknown; profileWords?: unknown };
    if (b.topK !== undefined) {
      const k = Number(b.topK);
      if (!Number.isInteger(k) || k < 1 || k > TOP_K_MAX) throw new HttpError(400, `The number of notes should be from 1 to ${TOP_K_MAX}`);
      setTopK(db, k);
    }
    if (b.profileWords !== undefined) {
      const n = Number(b.profileWords);
      if (!Number.isInteger(n) || n < PROFILE_WORDS_MIN || n > PROFILE_WORDS_MAX) throw new HttpError(400, `The profile's length should be from ${PROFILE_WORDS_MIN} to ${PROFILE_WORDS_MAX} words`);
      setProfileWords(db, n);
      // Fewer words than the profile has: the helper shortens it to fit.
      fitProfile(db, helperText(db), changed);
    }
    if (typeof b.enabled === 'boolean') setEnabled(db, b.enabled);
    if (typeof b.tidy === 'boolean') setTidyOn(db, b.tidy);
    if (typeof b.learn === 'boolean') setLearnOn(db, b.learn);
    if (typeof b.meaning === 'boolean' || b.retry === true) setMeaning(db, { on: typeof b.meaning === 'boolean' ? b.meaning : undefined, retry: b.retry === true });
    if (typeof b.crowler === 'boolean') setCrowlerOn(db, b.crowler);
    changed();
    return memoryState(d);
  });

  /** The user's profile: every agent gets it while memory is on. */
  app.get('/api/memory/profile', async () => {
    const p = userProfile(db);
    return { profile: p ? labelled(d, [p])[0] : null, maxWords: profileWords(db) };
  });

  /**
   * Writes the profile as the user; empty text clears it (it stays among the deleted notes for 30 days). Longer than its
   * words, it is kept as written and the helper shortens it to fit, in the background (`fitting`).
   */
  app.put('/api/memory/profile', async (req) => {
    const raw = (req.body as { text?: unknown } | undefined)?.text;
    if (typeof raw !== 'string') throw new HttpError(400, 'text should be the profile, or empty to clear it');
    const text = raw.trim();
    if (text.length > PROFILE_CHARS) throw new HttpError(400, `That is too long for a profile: at most ${PROFILE_CHARS.toLocaleString('en')} characters`);
    if (text) {
      const secret = secretIn(text);
      if (secret) throw new HttpError(400, `That seems to hold ${secret}: secrets are never kept in memory`);
    }
    const r = saveProfile(db, text, byUser());
    const fitting = fitProfile(db, helperText(db), changed);
    if (r.changed || fitting) changed();
    return { profile: r.profile ? labelled(d, [r.profile])[0] : null, maxWords: profileWords(db), fitting };
  });

  /** Shortens the profile to fit its words now (after the helper could not): false when it fits already. */
  app.post('/api/memory/profile/fit', async () => {
    const started = fitProfile(db, helperText(db), changed);
    if (started) changed();
    return { started };
  });

  /** Entries: all of them, a search, one place, one kind, deleted or archived ones (`status`), the ones no agent needed for long (`stale=1`), or some by id. */
  app.get('/api/memory/entries', async (req) => {
    const q = req.query as { q?: string; scope?: string; key?: string; status?: string; ids?: string; kind?: string; stale?: string };
    const scope = SCOPES.includes(q.scope as MemoryScope) ? (q.scope as MemoryScope) : undefined;
    const status = q.status === 'deleted' || q.status === 'archived' || q.status === 'all' ? q.status : 'active';
    const kinds = q.kind === 'note' || q.kind === 'topic' || q.kind === 'profile' || q.kind === 'finding' ? [q.kind as MemoryKind] : undefined;
    const ids = q.ids
      ? q.ids
          .split(',')
          .map(Number)
          .filter((n) => Number.isInteger(n) && n > 0)
          .slice(0, 200)
      : undefined;
    if (q.stale === '1') return { entries: labelled(d, staleEntries(db, { limit: 100 })) };
    const text = q.q?.trim();
    if (text && status === 'active' && !ids) {
      // One place (a project's notes) is searched alone: searching them all and keeping its notes after would lose its matches to the others'.
      const places =
        scope && q.key != null
          ? [{ scope, scopeKey: q.key }]
          : scope
            ? (db.prepare('select distinct scope, scope_key as scopeKey from memory_entries where scope = ?').all(scope) as { scope: MemoryScope; scopeKey: string }[])
            : 'all';
      const found = await findNotes(db, { places, query: text, limit: 100, kinds, mode: 'all' });
      return { entries: labelled(d, found.map((f) => f.entry).filter((e) => q.key == null || e.scopeKey === q.key)) };
    }
    let list = entries(db, { scope, scopeKey: q.key, status: ids ? 'all' : status, ids, kinds });
    if (text) list = list.filter((e) => matches(e.text, text));
    return { entries: labelled(d, list) };
  });

  app.post('/api/memory/entries', async (req) => {
    const b = (req.body ?? {}) as { scope?: string; key?: string; text?: unknown; expiresAt?: unknown };
    const scope = SCOPES.includes(b.scope as MemoryScope) ? (b.scope as MemoryScope) : 'global';
    if (scope !== 'global' && !b.key) throw new HttpError(400, 'Which project or session is it for?');
    const expiresAt = b.expiresAt == null ? undefined : (checkExpiry(b.expiresAt) ?? undefined);
    // A note the user writes is known because they said so.
    const e = addEntry(db, { scope, scopeKey: scope === 'global' ? '' : String(b.key), text: checkText(b.text), expiresAt, basis: 'user' }, byUser());
    edited();
    return { entry: labelled(d, [e])[0] };
  });

  /** A new text, a new end date (null: none), or both. A finding takes its verdict and words (`finding`) instead. */
  app.patch('/api/memory/entries/:id', async (req) => {
    const id = idOf((req.params as { id: string }).id);
    const b = (req.body ?? {}) as { text?: unknown; expiresAt?: unknown; finding?: { verdict?: unknown; statement?: unknown; learned?: unknown } };
    const cur = getEntry(db, id);
    if (!cur) throw new HttpError(404, 'That entry is gone');
    if (cur.kind === 'finding') {
      if (b.text !== undefined || b.expiresAt !== undefined) throw new HttpError(400, 'A finding’s verdict and words can be changed, not its text or an end date');
      if (b.finding) {
        if (!cur.finding || cur.status !== 'active') throw new HttpError(404, 'That finding is not there to change: restore it first');
        let words: ReturnType<typeof findingWords>;
        try {
          words = findingWords({ verdict: b.finding.verdict ?? cur.finding.verdict, statement: b.finding.statement ?? cur.finding.statement, learned: b.finding.learned ?? cur.finding.learned });
        } catch (e) {
          throw new HttpError(400, (e as Error).message);
        }
        // Its evidence, what it replaces and who recorded it stay; learned given as empty is taken away.
        const { learned: _, ...kept } = cur.finding;
        updateFinding(db, id, { ...kept, ...words }, byUser());
      }
    } else if (b.finding !== undefined) throw new HttpError(400, 'That note is not a finding');
    if (b.text !== undefined) {
      const text = checkText(b.text);
      if (cur.status === 'deleted') {
        restoreEntry(db, id, byUser(), text);
        oneProfile(id);
      } else updateEntry(db, id, text, byUser());
    }
    if (b.expiresAt !== undefined) setExpiry(db, id, checkExpiry(b.expiresAt), byUser());
    edited();
    return { entry: labelled(d, [getEntry(db, id)!])[0] };
  });

  /** Deletes an entry (it can be restored), or with `forever=1` erases it and its history. */
  app.delete('/api/memory/entries/:id', async (req) => {
    const id = idOf((req.params as { id: string }).id);
    if ((req.query as { forever?: string }).forever === '1') eraseEntry(db, id);
    else deleteEntry(db, id, byUser());
    edited();
    return { ok: true };
  });

  /** Brings back a deleted entry, or an archived one (an event note: it is given to agents again). */
  app.post('/api/memory/entries/:id/restore', async (req) => {
    const id = idOf((req.params as { id: string }).id);
    if (!restoreEntry(db, id, byUser())) throw new HttpError(404, 'That entry is not deleted or archived');
    oneProfile(id);
    edited();
    return { entry: labelled(d, [getEntry(db, id)!])[0] };
  });

  /** Keeps a note suggested for removal: it counts as needed now. */
  app.post('/api/memory/entries/:id/keep', async (req) => {
    keepEntry(db, idOf((req.params as { id: string }).id));
    changed();
    return { ok: true };
  });

  app.get('/api/memory/entries/:id/history', async (req) => {
    const id = idOf((req.params as { id: string }).id);
    const title = titles(d);
    return { history: history(db, id).map((h) => ({ ...h, sessionTitle: title(h.session) })) };
  });

  /** The notes a topic or a profile sums up. */
  app.get('/api/memory/entries/:id/children', async (req) => {
    const id = idOf((req.params as { id: string }).id);
    return { entries: labelled(d, entries(db, { ids: childrenOf(db, id), status: 'all', limit: 500 })) };
  });

  /** Someone is writing a message that may start a session: search by meaning's model starts, so its notes are found by meaning too. */
  app.post('/api/memory/warm', async () => ({ ready: memoryOn(db) && warmMeaning(db) }));

  /** Tidies up now (in the background; the state says when it is done). */
  app.post('/api/memory/tidy', async () => {
    if (!memoryOn(db)) throw new HttpError(400, 'Memory is off');
    void tidy(db, helperAsk(db), { learn: learnOn(db) }).then(changed);
    changed();
    return { started: true };
  });

  app.post('/api/memory/tidy/undo', async (req) => {
    const i = Number((req.body as { index?: unknown } | undefined)?.index);
    try {
      const r = undoTidy(db, i);
      edited();
      return { tidy: r };
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
  });

  /** Undoes one change of a note under a reply: an added entry goes, an updated one gets its old text back, a deleted one returns. */
  app.post('/api/memory/notes/:id/undo', async (req) => {
    const note = getNote(db, (req.params as { id: string }).id);
    if (!note || note.kind !== 'memory') throw new HttpError(404, 'That note is gone');
    const data = note.data as MemoryNoteData;
    const i = Number((req.body as { index?: unknown } | undefined)?.index);
    const c: MemoryChange | undefined = data.changes?.[i];
    if (!c) throw new HttpError(400, 'No such change');
    if (c.undone) return { note };
    const cur = getEntry(db, c.entry);
    const by = { ...byUser('Undone from the conversation'), session: note.key };
    if (c.action === 'added') {
      if (cur) deleteEntry(db, c.entry, by);
    } else if (c.action === 'updated') {
      if (!cur) throw new HttpError(404, 'That entry is gone');
      if (cur.kind === 'finding') throw new HttpError(400, 'A finding is changed on its project’s Memory tab');
      if (cur.status === 'deleted') {
        restoreEntry(db, c.entry, by, c.before);
        oneProfile(c.entry);
      } else updateEntry(db, c.entry, c.before ?? cur.text, by);
    } else if (c.action === 'expiry') {
      if (cur) setExpiry(db, c.entry, c.expiredBefore ?? null, by);
    } else if (cur) {
      restoreEntry(db, c.entry, by);
      oneProfile(c.entry);
    }
    const next: MemoryNoteData = { ...data, changes: data.changes.map((x, j) => (j === i ? { ...x, undone: true } : x)) };
    edited();
    return { note: updateNote(db, note.id, next) };
  });

  app.get('/api/memory/export', async (req, reply) => {
    const query = req.query as { format?: string; project?: string };
    const md = query.format === 'md';
    const day = new Date().toISOString().slice(0, 10);
    if (query.format === 'bundle') {
      await ownerOnly(req);
      if (query.project !== undefined && typeof query.project !== 'string') throw new HttpError(400, 'Choose one project to back up');
      const bundle = exportMemoryBundle(db, query.project);
      return reply.header('Cache-Control', 'no-store')
        .header('Content-Disposition', `attachment; filename="hydor-memory-backup-${day}.json"`)
        .type('application/json; charset=utf-8').send(bundle);
    }
    const list = labelled(d, entries(db));
    reply.header('Content-Disposition', `attachment; filename="hydor-memory-${day}.${md ? 'md' : 'json'}"`);
    if (md) return reply.type('text/markdown; charset=utf-8').send(exportMarkdown(list));
    const out = { exportedAt: new Date().toISOString(), entries: list.map((e) => ({ ...e, history: history(db, e.id), sumsUp: isSummary(e) ? childrenOf(db, e.id) : undefined })) };
    return reply.type('application/json; charset=utf-8').send(JSON.stringify(out, null, 2));
  });

  const importOptions = {
    bodyLimit: PORTABLE_BODY_LIMIT,
    onRequest: ownerOnly,
    errorHandler: (error: FastifyError, _req: FastifyRequest, reply: FastifyReply) => {
      if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') return reply.code(413).send({ error: 'Memory imports are limited to 64 MiB per request' });
      return reply.send(error);
    },
  };
  app.post('/api/memory/import/preview', importOptions, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return previewMemoryImport(req.body, db);
  });
  app.post('/api/memory/import', importOptions, async (req) => {
    const outcome = importMemoryBundle(req.body, db);
    if (outcome.memoryChanged) changed();
    for (const { space, root } of outcome.restored) {
      try {
        refreshWikiKnowledge(db, root);
      } catch (e) {
        req.log.warn(e, 'Could not update the wiki search index after import');
      }
      d.broadcast({ t: 'feature', id: 'wiki', data: { space } });
    }
    return outcome.result;
  });

  /** Clears every entry and all history; the body must say { confirm: "all" }. */
  app.delete('/api/memory', async (req) => {
    if ((req.body as { confirm?: unknown } | undefined)?.confirm !== 'all') throw new HttpError(400, 'Clearing all memory needs a confirmation');
    const n = clearAll(db);
    clearQuality(db);
    changed();
    return { cleared: n };
  });

  /** How often notes given without asking were judged clearly helpful lately. */
  app.get('/api/memory/quality', async () => qualityReport(db));

  /** Sentences the tidy-up suggests for a project's AGENTS.md (newest first), each with the note it came from and the file it would go to. */
  app.get('/api/memory/agents-suggestions', async () => ({
    suggestions: agentsSuggestions(db).map((s) => ({ ...s, project: path.basename(s.repo) || s.repo, file: conventionsFile(s.repo) ?? undefined, note: getEntry(db, s.entry)?.text })),
  }));

  /** Adds a suggested sentence to the project's AGENTS.md, or its CLAUDE.md when it has no AGENTS.md (under "Learned conventions") and removes its note. */
  app.post('/api/memory/agents-suggestions/:id/apply', async (req) => {
    try {
      const s = applySuggestion(db, idOf((req.params as { id: string }).id));
      edited();
      return { suggestion: s };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, (e as Error).message);
    }
  });

  /** The user does not want a suggested sentence: it stays dismissed and its note stays. */
  app.post('/api/memory/agents-suggestions/:id/dismiss', async (req) => {
    try {
      const s = dismissSuggestion(db, idOf((req.params as { id: string }).id));
      changed();
      return { suggestion: s };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(404, (e as Error).message);
    }
  });

  // Bring in: what other assistants know, read by the helper and picked from (bringin/).
  bringinRoutes(d, edited);
}
