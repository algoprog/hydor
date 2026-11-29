# Word suggestions: grey text after the caret

*What Hydor does with them (29 November 2026). The engine behind them, its models and its numbers moved to
[Grayling](https://github.com/algoprog/grayling), a repository of its own: Hydor only uses it.*

## What it is

While someone types in Hydor, the rest of the word they are typing appears after the caret in grey, and the word after it dimmer
still. **Tab** takes the word (pressed again, the next one), **→** at the end of the text takes both, **Esc** hides them until the
next word. Inside a text, with text after the caret on its line, the word shows on a small chip over the caret, chosen to fit what
follows; a word typed wrong is marked, with the right word on a chip over it (Tab puts it in, Esc keeps the word as typed, for good).
Everything runs on the person's own computer: nothing typed leaves it. It is on from the start, and sets itself up the first time
someone types in a message box or a document (about 1.3 GB are downloaded then; a server no one types on downloads nothing):
**Settings → Capabilities → Word suggestions**, where every part of it can be set, and where it is turned off.

## Where the parts are

| Part | Where |
|---|---|
| The engine: the small model (49M parameters, 200 languages) and Qwen3.5-0.8B through llama.cpp, mixing, the language guess, typos, learning from the person's writing | Grayling's `grayling` program (Rust, [docs/engine.md](https://github.com/algoprog/grayling/blob/main/docs/engine.md), [docs/suggestions.md](https://github.com/algoprog/grayling/blob/main/docs/suggestions.md)). How the models were trained: [`training/`](https://github.com/algoprog/grayling/tree/main/training) there. |
| One engine for a person and computer, shared by every program that uses it; Grayling's own desktop app; how a client finds, starts and talks to it | [docs/design.md](https://github.com/algoprog/grayling/blob/main/docs/design.md) ("One engine per person and computer"), [docs/protocol.md](https://github.com/algoprog/grayling/blob/main/docs/protocol.md), [docs/host.md](https://github.com/algoprog/grayling/blob/main/docs/host.md) |
| Hydor's server | `server/suggest/`: `service.ts` (the one connection, the state the pages show, sessions, claims), `settings.ts` (Hydor's own settings), `texts.ts` (what learning reads), `adopt.ts` (what an earlier version kept), `index.ts` (the routes) |
| Shared types | `shared/suggest.ts`: the `grayling` package's types and limits |
| Hydor's web app | `web/src/features/suggest/`: the grey text, chips and keys are the `grayling` package's (`grayling/web`, `grayling/react`), joined to the app's look in `look.tsx` and `controller.tsx`; Docs' own parts (`useDocSuggest.tsx`, `docmap.ts`); the Settings section |

## What Hydor tells the engine, and what it keeps

- **One connection** (`grayling/node`), made the first time suggestions are wanted (a message box used, or the switch turned on), and at
  start when they were wanted before. A server nobody types on never starts an engine. When the engine is not running Hydor starts the
  `grayling` program (found as `GRAYLING_BIN`, in the platform package that comes with the `grayling` npm package, or downloaded); one
  that runs already (Grayling's desktop app, another Hydor) is used as it is, and Hydor only connects. The status says why when it
  cannot (`failed`, with the reason), and it is tried again after ten minutes, then twenty, forty, at most a day, never with every
  keystroke. When the engine ends or is replaced the connection comes back by itself.
- **Who it is**: client `hydor`, and an instance that is empty for the default data folder, else a short hash of it, so that two Hydors
  share one engine but keep their own counts, chat sessions and texts. A scratch copy of Hydor has a `HOME` of its own (docs/development.md),
  so it has an engine of its own too.
- **The program it claims**: while suggestions are on, `com.hydor.app` / `Hydor` / `hydor`, so that Grayling's desktop app leaves Hydor's
  own windows alone, and the boxes carry the class `grayling-box` (the package's text boxes and Docs' editor do), so that it leaves them
  alone in a browser too: suggestions show once.
- **The texts learning reads** (`texts.ts`): when a learning run begins the engine asks, and Hydor writes into the file it names the
  person's own typed words from sessions (with memory on, not confidential, not subagents', minus what the app and other sessions put
  into a turn that was never typed), each with the agent reply it answered; agents' replies; memory notes the person wrote; pages and
  documents the person wrote. Each source has its switch in Settings. The files are the engine's, private, and deleted when the run ends.
- **Chat sessions**: the earlier text of a session goes to the engine's session cache, once and again when it has grown.
- **What an earlier version kept** is brought over once for each data folder (a mark in the database): `<data>/suggest/{personal,llama,venv,
  venv-gpu}`, the downloaded models, and what the database held (counts, guesses judged, words kept as typed, settings). The engine takes
  each only where it has none, and the old folder goes when it is empty. Programs an earlier Hydor left running are ended first.
- **Settings**: the engine's (language model and its size, threads, learning, its schedule, the weight of the person's words, threads and
  the graphics card for learning) are the engine's, shared by every program that uses it: `PUT /api/suggest` hands them to it and
  `GET /api/suggest` shows its. Hydor's own (on or off, where, how sure, the next word, inside a text, typos, words read, per-language switch,
  the session cache, the sources) are kept in the database (`suggest.settings`) and go with each request.

## The API

The routes, bodies and answers are in the guide ([docs/guide/90-api.md](../guide/90-api.md), area "Word suggestions"). `GET /api/suggest`
gives `{settings, status}`; `POST /api/suggest` a `SuggestResponse` or 204; the counts of what suggestions did, the guesses judged and the
words kept as typed go to the engine, which keeps them (for this Hydor's instance), fits how sure a suggestion must be from them, and
never sees any text but the kept words. The same request and response types are the `grayling` package's.

## The web app

- **Message boxes** (the session's and the start page's composer, and with "other text boxes" on: follow-ups, the queue's and an earlier
  prompt's editors, the Ask panels, notes), **Docs** (a paragraph; while a word suggestion shows, the AI "Suggest as I type" one waits) and
  the keys are the package's: when it asks, what shows, what Tab, → and Esc take. Its README says how.
- **Looks and words**: `look.tsx` gives the package this app's Tailwind classes, the English sentences the app's translations know, and the
  attributes the app's own parts look for (the tip, a click on a chip leaving the caret); `controller.tsx` joins its send, switches
  (`store.ts`), tab id, counts (`usage.ts`) and kept words. The chat context is `chat.ts`.
- **Settings → Capabilities → Word suggestions**: the switch and the status (set-up progress, the language model's state and why, the model
  in use, when it last learned, learning under way), then every option, in groups. **How it's helping** shows the keystrokes saved and the
  suggestions right.

## Environment (docs/configuration.md)

`HYDOR_SUGGEST=off` (and `GRAYLING=off`) never connect and never start an engine. `GRAYLING_INSTALL=off` never downloads the engine's program. `GRAYLING_BIN` (the program), `GRAYLING_HOME` (the
engine's folders), `GRAYLING_MODEL_DIR`, `GRAYLING_GGUF`, `GRAYLING_LLAMA_SERVER`, `GRAYLING_GPUS`, `GRAYLING_NVIDIA_SMI` are the
engine's; the older `HYDOR_SUGGEST_MODEL_DIR`, `_GGUF`, `_LLAMA_SERVER`, `_GPUS` and `_NVIDIA_SMI` are passed on to it under those names
(a name the engine already has wins). `HYDOR_SUGGEST_PYTHON` is gone: the engine fetches the Python it needs for learning itself.
