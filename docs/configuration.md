# Configuration

Settings, where the app keeps its data, and resetting the password. [Back to the README](../README.md).

Everything is optional. Set these in the environment (or in `.env` for Docker Compose, or in `~/.config/hydor.env`
for the service and the desktop apps; on Windows `%USERPROFILE%\.config\hydor.env`):

| Variable | Default | What it does |
| --- | --- | --- |
| `HOST` | `127.0.0.1` (`0.0.0.0` in Docker) | Address to listen on |
| `PORT` | `8790` | Port to listen on |
| `APPS_PORT` | `8792` | Port of the server your web apps are opened at (`0` turns web apps off) |
| `APPS_DOMAIN` | none | A domain whose subdomains lead to that server: each web app then has `<name>.<domain>` as its address, which is also where the links it mails point. Without it they point at `<name>.localhost`, which only this computer knows. Either way an app opens only for someone who opened it from Hydor |
| `APPS_ORIGIN` | none | The address browsers reach that server at, when it is not this computer on `APPS_PORT` (a reverse proxy, a tunnel) |
| `PREVIEW_CF_PORT` | `8443` | Behind Cloudflare (a tunnel, or a name it proxies), previews are at Hydor's own name on this port, which Cloudflare carries to the same tunnel or server; 2053, 2083, 2087 and 2096 work too, `0` turns this off, and `PREVIEW_ORIGIN` wins when set |
| `DATA_DIR` | `~/.hydor` (`~/.web-agent` where an older install made it) | The app's own data (see below) |
| `DEFAULT_CWD` | your home folder (`/workspace` in Docker) | Folder new sessions and terminals start in |
| `ALLOWED_ORIGINS` | none | Extra addresses the app is opened at, comma-separated, when a proxy changes the `Host` header. The first is also the address the links the app hands out start with (chat apps' Open in Hydor, links agents give to sessions and pages); without one, they use the Tailscale address while Settings → App → Use on your phone serves the app, else `http://127.0.0.1:<PORT>`. That Tailscale address needs nothing here: the app keeps it beside these |
| `TAILSCALE_BIN` | `tailscale` on the `PATH`, else where Tailscale's installers put it | The `tailscale` command Use on your phone runs. Named here, it is the only one used |
| `IDLE_STOP_HOURS` | `3` | Stop an agent process after this long without activity (`0`: never). History is kept, and it resumes on the next message |
| `UPLOAD_KEEP_DAYS` | `14` | Delete the app's copies of attachments after this many days |
| `UPLOAD_MAX_MB` | `2048` | And keep at most this much of them, oldest deleted first |
| `CLAUDE_BIN` | `~/.local/bin/claude`, else `claude` | The Claude Code executable. One named here is used as it is: the app does not update it |
| `CODEX_BIN` | the Codex installed with the app | The Codex executable. One named here is used as it is: the app does not update it |
| `DISABLE_AUTOUPDATER` | unset (`1` in Docker) | Claude Code's own: `1` turns its updates off, and the app's daily update then leaves your Claude Code alone too (**Update now** in Settings → Accounts → Agent programs still updates it) |
| `CLAUDE_CONFIG_DIR` | `~/.claude` | Where Claude Code keeps its data. Set for the app (or a `HOME` of its own given it), its agents' Claude Code uses it too, so they keep their sign-in and sessions where the app reads them |
| `CLAUDE_CODE_TMPDIR` | your `TMPDIR`, else `/tmp` | Claude Code's own: where it keeps its temporary files (in `claude-<your user id>`). Set here or in your shell, the agents' Claude Code uses it. Unset and where Claude Code can't make that folder (`/tmp` closed to you), the app points it at `tmp/` in `DATA_DIR`, since Claude Code does not start without it |
| `CODEX_HOME` | `~/.codex` | Where Codex keeps its data. Set for the app (or a `HOME` of its own given it), its agents' Codex uses it too |
| `HYDOR_SHELL_TOOLS` | `on` | `0` (or `off`): agents get no `waitfor`, `job`, `edits`, `sym` and `leancheck` commands on their `PATH` and hear nothing about them (a goal's check cannot use `leancheck` then, and agents' long work is not run as `job` jobs; background tasks still show in Jobs). By default the app writes a launcher for each into `shelltools/bin` in `DATA_DIR` at every start, tries it once, and puts that folder first on the `PATH` of every session it starts, telling the session about the commands that worked (and last on the `PATH` that goal checks run with). Sessions already running keep what they started with |
| `HYDOR_JOBS_TAGGER` | `on` | `0`: the helper model is not asked to tag each piece of background work that has no tag, with the broad kind of work it is (it otherwise is when the Jobs section or `job list` shows that work, once a day at most for each piece, and never for work of a confidential session); tags given with `job run --tag` or on the page work as before |
| `HYDOR_EMBED` | `on` | `off`: search by meaning starts off on a new install, so the app never sets it up on its own (a test's or a demo's copy); Settings → Memory still turns it on. Once Settings has turned it on or off, that wins |
| `HYDOR_EMBED_THREADS` | half the CPU's cores, at most 4 | Threads memory's search by meaning uses (it runs on the CPU, through ONNX Runtime) |
| `HYDOR_EMBED_PYTHON` | a private environment the app sets up | A Python with ONNX Runtime 1.23+, tokenizers and NumPy to run it with instead |
| `HYDOR_EMBED_MODEL_DIR` | `~/.cache/hydor/mDenseOn-ONNX-<revision>` (`~/Library/Caches/hydor/…` on a Mac, `%LOCALAPPDATA%\hydor\cache\…` on Windows, the data folder in Docker) | Where its model's files are kept (`model_q8.onnx`, `tokenizer.json`, `tokenizer_config.json`, from algoprog/mDenseOn-ONNX on Hugging Face) |
| `HF_ENDPOINT` | `https://huggingface.co` | A Hugging Face mirror to download that model from, and the models of word suggestions; also the Hub that Experiments' Hugging Face Jobs places use, unless a place gives its own address |
| `HF_TOKEN` | unset | The token a Hugging Face Jobs place in Experiments uses when the vault has no key of that name for huggingface.co (the vault's key wins). Only a key of a Hugging Face name (`HF_…`, `HUGGING…`) is read from the environment, and never for a place with its own address |
| `HYDOR_SUGGEST` | `on` | `off`: word suggestions never connect to the Grayling engine on this server, and never start it (Settings → Capabilities → Word suggestions says so): for a test's or a demo's copy, where they would otherwise set themselves up the first time a message box got the focus. `GRAYLING=off` does the same, for every program that uses Grayling |
| `GRAYLING_BIN` | the `grayling` program in the platform package that comes with the app (`node_modules/grayling-<platform>-<arch>/bin`), else one downloaded into Grayling's own data folder | The `grayling` program to start when no engine runs: word suggestions' engine, shared by every program on this computer that uses it. Where none is published for the system (musl, 32-bit), build one and point this at it |
| `GRAYLING_INSTALL` | `on` | `off`: the engine's program is never downloaded (a server that must not fetch it; point `GRAYLING_BIN` at one, or use the platform package that comes with the app) |
| `GRAYLING_HOME` | Grayling's own folders (`~/.local/share/grayling`, `~/Library/Application Support/Grayling` on a Mac, `%USERPROFILE%\.grayling` on Windows; its models in your user cache, `GRAYLING_HOME/cache` in Docker) | One folder for everything of the engine: its settings, counts, learning, socket and models. A scratch copy of the app or a test gives it a folder of its own, or a `HOME` of its own, so that it never reaches your engine |
| `GRAYLING_MODEL_DIR`, `GRAYLING_GGUF`, `GRAYLING_LLAMA_SERVER`, `GRAYLING_GPUS`, `GRAYLING_NVIDIA_SMI` | what the engine downloads and finds itself | The engine's own: a folder that holds the small model's files, used as it is with no download; a GGUF file to run as the language model instead; a `llama-server` of your own (one built for your graphics card, say; where llama.cpp has no ready-made build for the system, word suggestions need it); the NVIDIA cards learning may use, by number as `nvidia-smi` lists them (`1,3`); the `nvidia-smi` program it asks. The older `HYDOR_SUGGEST_MODEL_DIR`, `HYDOR_SUGGEST_GGUF`, `HYDOR_SUGGEST_LLAMA_SERVER`, `HYDOR_SUGGEST_GPUS` and `HYDOR_SUGGEST_NVIDIA_SMI` still work: the app passes them on to an engine it starts under these names (one the engine has already wins). `HYDOR_SUGGEST_PYTHON` is gone: the engine fetches the Python it needs for learning itself |
| `HYDOR_PICTURES_DEVICE` | the graphics card when there is one they can use | `cpu`: the picture tools (taking backgrounds out, erasing) run on the CPU and set up without ONNX Runtime's NVIDIA build (2.1 GB), leaving the graphics card to other work. Otherwise an NVIDIA GPU runs them through CUDA (the GPUs in `CUDA_VISIBLE_DEVICES` when it is set) and a Mac's through Core ML |
| `HYDOR_FFMPEG`, `HYDOR_FFPROBE` | `ffmpeg`, `ffprobe` on the `PATH` | The ffmpeg programs that take videos' frames and stills (and the pictures of videos in a project's Files) and sounds' lengths and shapes, and voice samples are read with |
| `HYDOR_UPDATE_FEED` | the newest GitHub release's `hydor-mac.json`, `hydor-windows.json` or `hydor-linux.json` | Where a desktop app looks for new versions |
| `HYDOR_CLOUD_REPO` | `https://github.com/algoprog/hydor.git` | Where a cloud box gets Hydor from (Runs on → In the cloud): a fork's repository, cloned at this version's tag |
| `HYDOR_CLOUD_FAKE` | unset | `local`: Settings → Cloud and Runs on → In the cloud also offer a stand-in provider, "Test cloud", whose boxes are Hydor servers from this copy's build on this computer, with no key and no cost: for a demo's or a test's copy, never the app you use |
| `HYDOR_URL`, `HYDOR_TOKEN` | this computer's Hydor, with the command line's own token | For the `hydor` command: another computer's Hydor, by its address and an access token made there (the same as `--server` and `--token`) |
| `NO_COLOR`, `FORCE_COLOR` | colours in a terminal, none when piped | For the `hydor` command: `NO_COLOR` turns its colours off, `FORCE_COLOR` on |

## What it stores

In `DATA_DIR`: the password hash (`auth.json`), the session index and search database (`hydor.db`; `naget-agent.db` or `web-agent.db` in older installs),
the agents' programs the app installed (`clients/`), logs of running agents (`runs/`), Claude Code's temporary files where `/tmp` can't have them (`tmp/`), attachments waiting to be sent (`uploads/`), files deleted in the file
browser (`trash/`), the pictures of files shown in a project's Files, kept for a month (`thumbs/`), the kept images, videos and sounds with their stills and frames (`media/`), the folders the kept
notebooks run in (`notebooks/`), notebook kernels and the terminal server, the `hydor` command's token (`cli-token`)
and its input history (`terminal-history`), and search by meaning's private Python
environment (`memory/venv`: set up a minute after the app first starts, unless it was turned off in Settings → Memory). Its model goes to Hugging Face's cache
(`~/.cache/huggingface`, or `memory/hf` in Docker). Word suggestions' models, llama.cpp and the small model that learned from what you write belong to the Grayling engine, which keeps them in its own folders (`GRAYLING_HOME`; readable by you alone), shared with the other programs that use it; what an older version kept in `suggest/` here is brought over to it once. Conversations themselves stay where the agents
write them (`~/.claude/projects`, `~/.codex/sessions`); the app only reads them.

Wiki memory's files are not in `DATA_DIR`: they are plain Markdown in the wiki folder from Settings → Memory → Wiki memory, an
absolute path on the computer running Hydor (at first `.wiki` in the task folders' root, `~/Hydor/.wiki`), with each project's wiki
inside it under `projects/` (or, if you choose that setting, in each project's own folder). In Docker, keep it in a folder you
mount, so it outlives the container. The setting itself, and whether wiki memory is on, are kept in `DATA_DIR`.

## Password

The password is only for opening Hydor from a web address: a browser on this or another computer, or a phone. The
desktop apps (Mac, Windows, Linux) never ask for it: the app signs its own window in over a private channel with its
server, and wrong-password limits never lock it out. In the desktop app there is none until you choose one in Settings →
App → Password (**Choose a password**), and **Change password** there asks for no current password; saving or changing
it signs out every browser and lifts the pause after wrong passwords, and the desktop app stays signed in. So if you
forget it, set a new one in the desktop app: nothing else is lost. A browser that reaches a desktop app's server before
any password is chosen is told to choose one in the app first.

In a browser, change it in Settings → App → Password: **Change password** asks for the current password, then the new
one twice, and signs out every other browser. Copies installed from git, the installer's service or Docker choose it on
their first page, with the setup link. If you forget it there, or have no desktop app:

```bash
node dist/server/cli.js set-password                                        # without Docker
docker compose exec -it hydor node dist/server/cli.js set-password  # with Docker
```

Either way, every browser is signed out, and addresses paused after ten wrong passwords can sign in again.

### Accounts for other people

That password is the owner's. To let others use the same Hydor, the owner adds accounts in Settings → App → Users: each has a
username and a password of its own, a role (Admin, Member or Viewer), what it may do (create projects, use sandboxed agents,
run sandboxed commands) and a monthly AI budget, and sees only the projects, pages, files, folders and sessions it was given. The
sign-in page then shows a **Username** field; leaving it blank signs in the owner with the password alone. An account's
password is changed by its person in Settings → My account, or reset by an admin in Settings → Users; the `set-password`
command above is only for the owner's. Accounts are kept in `DATA_DIR`'s database, and each account's agents work in a folder of their own
there. See [Give other people accounts of their own](guide/21-app.md#give-other-people-accounts-of-their-own).
