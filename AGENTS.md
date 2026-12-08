# Notes for agents working on Hydor

For every agent that works on this repository (Claude Code reads it through CLAUDE.md), and for people too: how the
app is built and tested, and what changes with what. [CONTRIBUTING.md](CONTRIBUTING.md) has the same for people,
with where to start.

## Building and testing

```bash
npm ci                    # Node.js 22.12+, git; tmux on Linux and macOS
npm run build             # the server and the web app into dist/
npm run check             # the type check and the tests that belong to what you changed; prints only failures
npm run typecheck
npm test                  # every test that needs nothing beyond a checkout; npm test -- memory guide/ runs some
```

Run `npm run check` after every change, instead of `tsc` and single tests by hand (or piped through `tail`, which hides
the exit code): it runs the type check and the tests beside what git says changed, plus those the rules in this file bring
in (the guide's, the search box's, the release notes'), under a memory cap. One line when all is well, else only the errors
and the failed tests' messages, and exit code 1. `-- --base main` takes what changed since the branch left `main`,
`-- --plan` says what would run and why, `-- pages server/pages/x.ts` names tests or files. `npm test` and
`npm run typecheck` stay for full runs.

An answer UI you add or change (`shared/answer-ui/`, `web/src/components/answer/`) must read well on a phone: check it with
`node scripts/answer-ui-phone/check.mjs --only <name> --shots` at `--w 364` and `--w 334` and look at the pictures (the
README there has the rules a card follows).

To see a change work in a running copy of the app, not only in its tests, `scripts/verify-env start` starts an isolated scratch
Hydor from a built tree (its own home, data folder, agent folders and ports) and `scripts/verify-env stop` ends it;
`scripts/verify/README.md` says how to drive it and what spoils a check. Build the tree in your worktree, never in the checkout
the app you use runs from.

Each test is a script beside the code it checks (`*-test.ts`, `tests.ts`), run with a scratch `DATA_DIR`
(docs/development.md). Nothing here may use a GPU: keep `CUDA_VISIBLE_DEVICES` empty. A scratch copy of the app gets
its own `HOME`, `CLAUDE_CONFIG_DIR` and `CODEX_HOME` under `/tmp` as well, and never a copy of the app's sessions: one
that shares your Claude Code folder carries on with them beside the app at work (docs/development.md).

## Releases: every version has its release notes

Each version has notes in `CHANGELOG.md`, newest first, and the app shows them (Settings → General →
Release notes, the search box, and a "What's new" note once after an update). When you make a new version:

1. Set it in `package.json` and both places at the top of `package-lock.json`.
2. Add its section at the top of `CHANGELOG.md`: a `## x.y.z · D Month YYYY` heading, one line that sums
   the version up, then bullets in plain words on what changed for the people using it (not file names).
   Write them from the commits since the last version (`git log --oneline <last release>..HEAD`).
3. Commit it as `x.y.z: what it brings` (the repository's release commits look like that).

`server/releases/releases-test.ts` fails while the version in `package.json` has no notes at the top.

## Docs: every place that describes a feature changes with it

The app's features are described in several places, and people and agents rely on each. Whenever you add, change,
rename or remove something users can see or do (a page, a button, a setting or an option in one, a menu item, an
`/api/` route, a tool agents get, a behaviour), update all of these in the same commit:

1. **The guide**, `docs/guide/NN-<topic>.md`: the app's Help page shows it, the search box (Ctrl+K) finds its
   sections, and agents read it (`app_guide`) to answer questions about the app and to know how to change it for
   the user. Change the section that describes the feature, and its topic's "Ask an agent" examples. The guide is
   also in German, Spanish, French, Brazilian Portuguese, Greek, Japanese and Chinese (`docs/guide/<lang>/`: every
   topic but the API), shown when the app is in that language: change the translations with the English, in the
   same commit (`npm run i18n:translate -- guide --lang <ids> --topics <file> --force` translates a changed topic
   with the glossaries in `scripts/i18n-style/`; read what it wrote).
   A translation keeps the English topic's headings in the same places (they take its section ids) and the same
   link addresses in the same order, on-screen labels as the app's own dictionaries translate them
   (`web/src/i18n/*.json`, in bold as in English); a topic out of step shows in English. Each language's register
   and glossary are in `scripts/i18n-style/<lang>.md`: informal "du" in German (one word per concept as
   `web/src/i18n/de.json` has it: Paper, Subagent, Pull-Request, Unterhaltung, Computer, Tab…), "tú" in Spanish,
   "vous" in French, "você" in Brazilian Portuguese, です・ます in Japanese, polite plural in Greek.
   A Settings section or option: run `npm run guide:settings`, which writes `30-settings.md` in all eight
   languages from `shared/find-catalog.ts` and the dictionaries. Give the option its row in
   `server/tui/settings-table.ts`, which says how it is read and changed (a browser-kept one gets a `device` row):
   `hydor settings` and agents (`GET /api/settings`, `PUT /api/settings/:id`) both use it. When the row leaves it to
   a page or a command, say how an agent does it, or why only the person can, in `WAYS` (`server/guide/settings.ts`).
   A setting each browser keeps goes in `shared/device.ts` too, which pages report and agents set (`PUT /device`).
   `settings-test.ts` and `guide-test.ts` fail when one is left out.
   An `/api/` route goes in `docs/guide/90-api.md`, one bullet in its area:
   `` - `METHOD /api/path/:param` — what it does. Body: `{ field: type — meaning }`. Returns: `{ … }`. `` (routes
   agents must not use are listed in `server/guide/api.ts` RULES, which refuses them, and in the test's
   `UNDOCUMENTED`). Write as the guide does: plain words for people who are not programmers, second person, the
   UI's own labels in bold with arrows (**Settings → Capabilities → Memory**), links to the place
   (`/settings?s=<section>&find=<option>`, `/guide/<topic>#<section>`), no source file names. Each topic shows a
   picture of its part of the app (`docs/guide/images/<topic>.webp`, and `-light.webp`, under its intro in all
   four languages): when that part's look changes, take it again with `scripts/guide-shots` (its README says how).
2. **The GitHub docs**: `README.md` (what the app is and does) and `docs/features.md` (everything, by area), plus the
   ones the change touches: `docs/install.md`, `docs/configuration.md`, `docs/how-it-works.md`, `docs/machines.md`,
   `docs/remote-access.md`, `docs/search-providers.md`, `docs/development.md`.
3. **What agents are told**: a capability's `spawn` instructions and its tools' descriptions are all an agent knows
   of it; keep them saying what the app does now.
4. **The search box and translations**: `shared/find-catalog.ts` and the shipped vectors (below; the guide's sections
   are searchable too, so a changed section needs `npm run find:vectors`), and new UI text in `web/src/i18n`
   (`npm run i18n:extract`, then translate it into the seven other languages: `npm run i18n:translate -- ui --lang
   de,es,fr,pt,el,ja,zh` fills in what is missing). Where a page shows what people or agents
   wrote (names, descriptions, notes, captions), mark it `translate="no"`; write dates and times with `LOCALE`
   (`web/src/i18n/locale.ts`).
5. **Release notes** in `CHANGELOG.md` when you make a version (above).

`server/guide/guide-test.ts` fails when a guide link points nowhere, a Settings section is not named in the guide,
an `/api/` route is missing from `docs/guide/90-api.md`, or a translation is missing or out of step:

```bash
OUTDIR=dist/dev node scripts/build-server.mjs server/guide/guide-test.ts && DATA_DIR=/tmp/hydor-test-guide node dist/dev/guide-test.js
```

## Search embeddings: keep the shipped vectors current

The search box (Ctrl+K) and memory find things by meaning with an embedding model that runs on the user's
own computer (`server/memory/embed.ts`). Users never compute vectors for what ships with the app: those are
made ahead of time and committed in `server/find/shipped-vectors.json`. Whatever users make themselves
(sessions, memory notes, apps, scheduled tasks, assistants, learned skills, pages, connected apps) gets its
vector on their machine the moment it is made or changed (`server/find/index.ts`, `server/memory/`); that
needs nothing from you.

So whenever you add, rename or reword anything users can search for that comes with the app, make the
vectors again before you commit:

- a page, an action, a Settings section or an option in one, or a built-in theme: update
  `shared/find-catalog.ts` first (its labels must say exactly what the page shows: the search box points at
  an option by its words);
- an app template (`server/apps/templates.ts`), a built-in assistant (`server/assistants/builtins.ts`) or a
  bundled skill (`skills/`);
- the embedding model or its codebook (`server/memory/codebook.ts`): then every vector is made again.

```bash
npm run find:vectors   # embeds only the texts without a vector yet, on the CPU; commit shipped-vectors.json
```

It needs a Python with ONNX Runtime 1.23+, tokenizers and NumPy: the app's own one once search by meaning is turned on
in Settings → Memory, or `HYDOR_EMBED_PYTHON=/path/to/python`. `server/find/find-test.ts` fails while a
shipped text has no vector, or the catalog no longer matches the Settings pages:

```bash
OUTDIR=dist/dev node scripts/build-server.mjs server/find/find-test.ts && DATA_DIR=/tmp/hydor-test-find node dist/dev/find-test.js
```
