# Wiki memory development

Wiki memory (formerly the LLM Wiki) is the `wiki` capability registered in `server/features/index.ts`, with the document digest `wiki-digest` and the session checkpoints `wiki-session`.

- Its implementation and tests live under `server/wiki/`.
- Its pages are in `web/src/features/wiki/` and the project's Memory tab (`web/src/features/spaces/memory/`, opened from `SpacePage.tsx`).
- The shared types are in `shared/wiki.ts`, and a project's own switch is `Space.wikiMemory` (`shared/spaces.ts`).

It is one part of Hydor's memory with memory notes (`server/memory/`) and documents (`server/knowledge/`): see [How it works](how-it-works.md), [How memory works](memory.md) for what it does and [Memory internals](memory-internals.md) for the tables, search, delivery and the schedule of every background job.

- It is on by default for every project (Settings → Memory → Wiki memory has the default; a project's Settings tab can override it).
- The file layer works with existing file-backed wiki hubs and project wikis. It resolves active wikis, reads their Markdown, preserves source text and applies changes with expected hashes.
- Agents synthesize linked articles from sources, and the document digest does so with the helper model; the deterministic file layer does not generate contents.

```mermaid
flowchart TD
    K[server/knowledge indexes a document] -->|indexed event| D[server/wiki/digest with the helper model]
    C[A project's conversations and commit messages] --> D
    D --> A[Wiki articles and memory notes]
    A --> U[The project's Wiki updates list]
```

## Boundaries

- `server/wiki/roots.ts` decides whether wiki memory is on for a project and where its folder is: that is the one place to change where a wiki may live.
  - The shared wiki is the hub folder.
  - A project's wiki is `<hub>/projects/<dir>` (or inside the project's folder, or the folder its `AGENTS.md` names).
  - Every folder must resolve inside the hub or its project.
- `server/wiki/core.ts` owns wiki file access and basic structural checks. `tools.ts` exposes the agent workflow and `browse-feature.ts` provides the project view's read-only endpoints.
- `server/wiki/knowledge/` binds wiki folders to Hydor's existing Knowledge index and search. `server/knowledge/` continues to own indexing, retrieval and citations.
- `server/wiki/digest/` listens to knowledge's `indexed` event (`server/knowledge/events.ts`) and, with the helper model, turns new and changed documents, a project's conversations and its commit messages into wiki articles and memory notes, gently, with every outcome recorded for the project's Wiki updates list.
  - Conversations are `work.ts`, picked by `signal.ts`, read daily and when a session goes quiet; commit messages are `commits.ts`.
  - `write.ts`, `history.ts` and `split.ts` keep the safeguards of a rewrite (snapshots, removed statements with reasons, splitting long articles).
  - `anchors.ts` and `drift.ts` tie articles to the code.
  - `limit.ts` and `overviews.ts` handle a place with more documents than its limit (`wiki.documentLimit` in Settings, `Space.wikiDocumentLimit` for a project): it reads the pinned, the most used and the newest, and writes an overview article for each folder of the rest.
  - The schedule and the numbers are in [Memory internals](memory-internals.md#the-wiki).
- `server/wiki/session/` records permitted session checkpoints (one per session, on compaction). Hydor's agent and session implementations supply lifecycle events; support depends on the event each agent exposes.
- `server/wiki/plans/` is the only way to create or change anything under `output/projects/` (`area.ts` holds the rule; `core.ts` refuses a generic write there).
  - It does adoption (`tools.ts`) and revision with a snapshot of the old text kept as ordinary files with a checksum, which works on network drives (`revision.ts`).
  - Execution evidence lives in `output/evidence/`, which `wiki_write` can write and which is never a plan.
- `server/wiki/settings/` stores installation settings and maintains the optional project Git ignore entry.
- `web/src/features/wiki/` has the pieces of a project's wiki the Memory tab uses (the article reader, the wiki's jobs and their progress line, the Wiki updates list) and the Wiki memory settings.
  - The Memory tab itself, one list of notes, wiki articles and documents with a search over all three (`server/wiki/memory-search.ts`, `GET /api/projects/:id/memory/search`), is in `web/src/features/spaces/memory/`.
  - Hydor's i18n system translates application text.

The shared wiki and project wiki remain external data, not module source. Changes should preserve their formats, privacy boundaries and concurrent edits. External writers that do not use Hydor's lock cannot be guaranteed to cooperate with it.

## Checks

Run `npm run typecheck` and `npm test -- wiki/` for this module and its integrations. Changes to shared Knowledge, session or UI behavior also need the relevant existing tests, plus the project's full validation as described in [Contributing](../CONTRIBUTING.md). Follow that document for review and pull request expectations.
