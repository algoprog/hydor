# Browser features, part 1: Let people switch

*One part of the [browser features plan](README.md), which has the principles, the shared parts, the order of work and the open questions.*

New features bring people to the Browser page; these keep them. A person who must leave Hydor to open a link from a mail,
sign in to a shop, compare four tabs, keep two pages side by side or live with thirty tabs loaded at once will go back to
the browser they came from. Without these five, Hydor cannot be someone's everyday browser. All of them are desktop-only
(the person's own browser exists only in the desktop app), none sends a page to a model unless the person presses a button
that says what goes where, and none runs in a private tab.

## Shared: the bar above the page, one at a time

Two features here (the default-browser offer and **Save password?**) add a quiet bar above the page, in the place where
`ImportBar` and `PermissionBar` already sit (`web/src/features/browser/BrowserPage.tsx`, around lines 169 and 958–965).
Today each bar decides for itself, so two could show at once. The first feature that needs it adds one small queue in
`BrowserPage.tsx`: at most one bar shows, in this order: a site's permission question, **Save password?**, the
default-browser offer, the import offer. A bar that is not shown waits; it is not dropped. No bar shows while an agent's tab
is watched (as `ImportBar` already does) or while the welcome tour is open (`tourOpen()`).

## Shared: what is on screen

Split view and sleeping tabs both need to know which tabs are in front of the person. Today `desktop/browser.cjs` knows it
only for one tab: `show(e, target, rect)` (line 2045) gives a tab a place (`t.wanted`) and puts its view in the window, and
`hide` or `park` takes it away. Each tab already has its own `wanted` rect, so two tabs can be shown at once with no change
to `show`. What is new is one number per tab, `t.shownAt` (the last time a view was in the window, or now while it is), set
in `place()` and `park()`. Sleeping reads it; split view makes two tabs have it at once. It goes to the server with the
tab's other news (`hydor:browser-tab-state`, `tabState`), so the server's rule that decides who sleeps sees the same time
the window does. Nothing is stored.

## Hydor as your default browser

*Links from other apps open in a new tab of the Browser page, and Hydor can be chosen as the default on macOS, Windows and
Linux; it matches what Chrome, Firefox and Edge do at install, with one quiet offer.*

**How you use it.** Click a link in a mail or a chat and, once Hydor is the default, the Hydor window comes forward with the
page in a new tab of the Browser page. The offer: after the Browser page has been used on three different days (the proposed
rule: three distinct days within the last 30), a bar above the page asks **Make Hydor your default browser?** with **Make
default**, **Not now** and **Don't ask again**. **Not now** asks again about three weeks later, at most twice more (three
asks in all). The welcome tour gets a step after the one that brings in bookmarks and history
(`web/src/features/tour/Tour.tsx`, step `browsers`), with **Make default** and **Skip**; **Skip** there does not start the
three-week clock. **Settings → Browser** gets a **Default browser** row (desktop app only) that says **Hydor is your default
browser** or **Another browser is your default**, with **Make default**. When Hydor is the default, **Open link in your
default browser** leaves the right-click menu and the tray's **Open in Browser** is hidden.

**How it works.** What each system lets an app do, from the pages read:
- *macOS.* Electron's `app.setAsDefaultProtocolClient` only works for schemes already in the app's `Info.plist`, and uses
  `LSSetDefaultHandlerForURLScheme` ([Electron `app`](https://www.electronjs.org/docs/latest/api/app)). So
  `desktop/electron-builder.cjs` gets `mac.extendInfo.CFBundleURLTypes` with `http` and `https`, and `CFBundleDocumentTypes`
  for `.html`, `.htm` and `.xhtml` (electron-builder's `fileAssociations`). Changing the http handler makes macOS ask the
  person to confirm in its own dialog, since OS X 10.10
  ([ctrl.blog](https://www.ctrl.blog/entry/osx-protect-default-browser/)), so **Make default** calls the API and macOS does
  the asking. Links arrive as `open-url`, which must be listened for at start or a link that launches the app is missed;
  `LSMultipleInstancesProhibited` is already set, so a running Hydor receives them ([Electron
  `app`](https://www.electronjs.org/docs/latest/api/app)).
- *Windows.* A browser registers capabilities and the person picks it ([Microsoft: Default
  Programs](https://learn.microsoft.com/en-us/windows/win32/shell/default-programs)): a ProgID per kind (`HydorURL`,
  `HydorHTML`) whose `shell\open\command` is `"…\Hydor.exe" "%1"`, a `Capabilities` key with `UrlAssociations` (`http`,
  `https`) and `FileAssociations` (`.htm`, `.html`, `.xhtml`, `.xht`, `.shtml`), and a `RegisteredApplications` value
  pointing at it. The installer is per user, so these go under `HKCU`; electron-builder lets an `include` script add them in
  its `customInstall` macro ([electron-builder NSIS](https://www.electron.build/docs/nsis/)). Not electron-builder's
  `protocols` option on Windows: it is for custom schemes and for `http` it would write the scheme's own class key (check
  the generated script before relying on this). An app cannot set itself: since 2024 Windows blocks changes to the default
  browser by software ([Binary Ninja](https://binary.ninja/2025/03/25/default-browser-upcd.html), reported), so **Make
  default** opens Settings at Hydor's entry: `ms-settings:defaultapps?registeredAppUser=Hydor` (Windows 11 21H2 with the
  2023-04 update, or later; the plain `ms-settings:defaultapps` before) ([Microsoft: Default Apps
  settings](https://learn.microsoft.com/en-us/windows/apps/develop/launch/launch-default-apps-settings)). On that page the
  **Set default** button sets `http`, `https`, `.htm` and `.html` for a browser that registered them, and in the EEA more
  types ([Windows Insider blog,
  DMA](https://blogs.windows.com/windows-insider/2025/06/02/updates-to-windows-for-the-digital-markets-act/)). No call was
  found that lets an app press it for the person, so "one click" is one click in Settings, not in Hydor. Links arrive in a
  second instance's `argv` (`second-instance`) or in `process.argv` on a cold start.
- *Linux.* The `.deb` installs a `.desktop` entry; electron-builder fills `MimeType` from `linux.mimeTypes`
  ([electron-builder Linux](https://www.electron.build/docs/linux/)): `x-scheme-handler/http`, `x-scheme-handler/https`,
  `text/html`, `application/xhtml+xml`, with `Exec=… %U`. **Make default** runs `xdg-settings set default-web-browser
  hydor.desktop` and reads it back with `xdg-settings check`
  ([xdg-settings](https://portland.freedesktop.org/doc/xdg-settings.html)). An AppImage is not installed, so no entry
  exists: when `FORMAT === 'appimage'` (`desktop/main.cjs`) the press first writes
  `~/.local/share/applications/hydor.desktop` with `Exec=$APPIMAGE %U`.
- *In the app.* New `desktop/links.cjs`: `linkFromArgv(argv)` (the first `http(s)://` argument, or a path ending
  `.html`/`.htm`/`.xhtml` turned into a `file://` address), `defaultState()` (macOS and Windows:
  `app.getApplicationNameForProtocol('https://')`, which Electron documents as the handler's name; Linux: `xdg-settings`),
  `makeDefault()`. `main.cjs` registers `open-url` and `open-file` before `ready`, queues links until the window is up, and
  sends `hydor:open-link` to the web app, which calls the existing `openBrowsing(url)` (the Browser page already opens
  `?url=` in a new tab). It also shows the window when it was started hidden. The preload gets
  `hydorDesktop.defaultBrowser.{state, make}`.
- *No loop.* Hydor's own pages send outside links through `shell.openExternal` in four places: `setWindowOpenHandler` and
  `will-navigate` in `desktop/main.cjs` (lines 1109–1123), the tab right-click item (`desktop/browser.cjs` line 1202,
  `open-link-external`, and `web/src/features/browser/PageMenu.tsx` line 55) and the `hydor:browser-open-external` handler.
  One helper, `openLink(url)`, replaces them: when Hydor is the default (read at start and again on window focus) it opens
  the link in the Browser page directly. The tray's two **Open in Browser** items open Hydor's own address with
  `shell.openExternal` (lines 1269 and 1323); they are hidden while Hydor is the default.
- *The offer.* The days are kept in the browsing prefs (`importOffered` in `server/browser/browsing.ts` is the model):
  `defaultOffer: { days: string[], asks: number, nextAt: number, never: boolean }`, written when `browsing()` opens with a
  loaded web page. The rule is a pure function, `shouldOfferDefault(prefs, state, now)`.

**Privacy and cost.** Nothing leaves the computer; no model call. A link opened from another app is a page the person chose
to open.

**Hard parts.**
- *Windows cannot be made default from Hydor.* So the label says what happens (**Make default** opens Windows' own page) and
  the bar disappears only when `defaultState()` says so on the next window focus; if the person comes back and nothing
  changed, the bar stays and does not count as an answer.
- *macOS's dialog can be refused,* and whether it comes once or twice (http and https) is untested: Hydor calls
  `setAsDefaultProtocolClient` for `http` then `https` and reads the answer back. The first real Mac test decides whether
  the second call is needed.
- *A link from another app lands in the signed-in profile.* It opens as a new tab, never as a private tab, never runs
  anything and is limited to `http(s)` and local HTML files; `javascript:`, `data:` and other schemes are dropped. A mail
  client's link is no different from a link typed.

**First version.** Registration on three systems, link handling, **Make default** in the three places, no loop. Later:
`.svg`, `.pdf` and `.mht` file types, and a check at start that repairs a Windows registration whose path changed.

**Done when.** A packaging check (`desktop/scripts/registration-check.mjs`) reads the built `Info.plist`, the NSIS script's
registry lines and the `.desktop` entry and finds `http`, `https`, `text/html`. On each system by hand: `open
https://example.com` (macOS), `start https://example.com` (Windows), `xdg-open https://example.com` (Linux) opens a tab and
brings the window forward, with Hydor running, closed to the tray, and not running. Script tests:
`desktop/scripts/links-test.cjs` (`linkFromArgv` takes the right argument and drops `javascript:`, `--hidden`, flags and
duplicates), `server/browser/default-offer-test.ts` (three days, not twice a day, three asks at most, never), and the docs
(guide topic `07-web` in eight languages, `docs/features.md`, the search catalog, `npm run find:vectors`).

**Size.** M.

## Passwords and passkeys

*Hydor saves, fills and imports sign-ins for the person's own browsing, kept in its vault, with an off switch for agents; it
replaces the password manager built into the browser they used.*

**How you use it.** Sign in on a site in a normal tab and a bar above the page asks **Save password?** for `name@mail.com`
on `shop.example`, with **Save**, **Not now** and **Never for this site**; when the saved password differs, **Update
password?**. On a page with a password field and sign-ins saved for the site, a key chip appears in the address bar; it
opens the list, one press fills the username and password (the page's own button still sends them: nothing is submitted). On
a sign-up form the chip also offers **Suggest a strong password**. Passwords live in a new **Passwords** panel
(`/browser?panel=passwords`, and **Menu** → **Passwords**, one new item): search, show or copy a password on a press, edit,
delete, **Check for breaches**, **Import…**, and for each sign-in the switch **Agents may use it** (off at first).
**Settings → Browser → Passwords** (desktop only) has **Offer to save passwords**, **Offer a strong password** and the
passkey state.

**How it works.**
- *Noticing a sign-in.* A new frame preload, `desktop/passwords-preload.cjs`, registered with `registerPreloadScript({ type:
  'frame' })` the way `desktop/adblock.cjs` registers its own (line 473), on the persistent browsing session only: never on
  a `hydor-private-*` session, so a private tab runs nothing. It runs in the preload's isolated world, so the page cannot
  read what it holds. It watches form `submit`, Enter and a click on a button inside a form with a `type=password` field,
  and sends `{ origin, username, password }` over IPC to the main process, which keeps it in memory for two minutes. If the
  next page has no password field of its own, the bar asks; otherwise it is dropped.
- *Filling.* The chip opens a list in Hydor's look; the choice goes to the main process, which sends the two values to that
  frame, and the preload sets them with the native value setter and fires `input` and `change`. No key mark is drawn inside
  the page (a page could click it with a script); the chip is outside the page. A login fills only on `https` or
  `localhost`, and in an iframe only when the frame's own origin matches, the rules `typeSecret` applies for agents
  (`server/browser/ops.ts` line 506).
- *Storage.* New `server/browser/logins.ts` and table `browser_logins (id, host, origin, username, password, note, agent,
  created_at, updated_at, used_at)` in the same database as the vault. `password` and `username` are sealed with the vault's
  `seal(plain, 'login:' + id)` (AES-256-GCM, key file `vault.key`, `server/connections/vault.ts`). They are not rows of
  `conn_secrets`: a person may keep hundreds, and that table's names show to agents in `list_connections`.
- *Agents.* Turning on **Agents may use it** creates two vault keys, `LOGIN_<SITE>_USERNAME` and `LOGIN_<SITE>_PASSWORD`,
  with `saveSecret` (`domains: [host]`, note "From your browser"); turning it off deletes them; a changed password updates
  both. `browser_act`'s `secret: NAME` then works unchanged: the agent sees names and hosts, never values.
  `/api/browser/browsing/passwords` is covered by the existing refusal of `/api/browser/browsing` for agents
  (`server/guide/api.ts` line 70).
- *Import.* **Import…** opens a file picker in the desktop app (`hydor:browser-pick-file`), reads the CSV in the server,
  matches headers case-insensitively, shows counts (new, already saved, skipped) before **Import**, then offers **Move the
  file to the trash** (`shell.trashItem`, [Electron `shell`](https://www.electronjs.org/docs/latest/api/shell)) since an
  export is plain text. Headers (from the sources read): Firefox's importer accepts `url` or `login_uri`, `username` or
  `login_username`, `password` or `login_password` ([Firefox
  source](https://github.com/mozilla/gecko-dev/blob/master/toolkit/components/passwordmgr/LoginCSVImport.sys.mjs));
  Bitwarden writes `folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp`
  ([Bitwarden SDK](https://sdk-api-docs.bitwarden.com/src/bitwarden_exporters/csv.rs.html)); Chrome's file is
  `name,url,username,password,note` as people paste it in forums ([Bitwarden
  community](https://community.bitwarden.com/t/error-message-when-importing-passwords/63609)), exported from Settings →
  Export passwords ([Chrome Help](https://support.google.com/chrome/answer/95606)); Safari's is
  `Title,URL,Username,Password,Notes,OTPAuth` (reported in a [Mozilla
  bug](https://bugzilla.mozilla.org/show_bug.cgi?id=1827467)); 1Password's lists Website, Username, Password, One-time
  password… ([1Password](https://support.1password.com/export/)), with `Url` and `OTPAuth` in a third-party description.
  Edge's header was not found in a source: the importer treats the Chrome one as Edge's and the test uses a real export.
  One-time codes (`OTPAuth`, `login_totp`) are not imported; the summary says so. Rows with no `url`, `username` or
  `password` are skipped and counted.
- *Why not read Chrome's own store.* Chrome keeps passwords with the OS secret store on macOS (Keychain) and Linux (a
  wallet), and DPAPI on Windows; since Chrome 127 Windows also has App-Bound Encryption, where a SYSTEM service checks that
  the caller is Chrome before it returns the key ([Google Security
  Blog](https://security.googleblog.com/2024/07/improving-security-of-chrome-cookies-on.html)). The post says cookies first
  and passwords later; a 2026 write-up says passwords are `v20` now
  ([binary-win](https://binary-win.github.io/2026/02/10/Browser-Dumping-The_Core_TacticBehind_Most_Infostealers.html), not
  Google). Edge inherits it
  ([Zscaler](https://www.zscaler.com/blogs/cybersecurity-best-practices/google-chrome-app-bound-encryption)). Getting past
  that is what infostealers do, and Hydor must not look like one to the person's security software. The CSV export is a
  deliberate act of the person, behind their OS password.
- *Breach check.* On a press, the server takes the SHA-1 of the password, sends the first five characters to
  `https://api.pwnedpasswords.com/range/<5 chars>` with `Add-Padding: true` and compares the rest locally; the endpoint
  needs no key and returns about 800 suffixes ([HIBP API](https://haveibeenpwned.com/API/v3),
  [padding](https://www.troyhunt.com/enhancing-pwned-passwords-privacy-with-padding/)). The rate limits that page names are
  for its other APIs.
- *Strong password.* `crypto.randomBytes`, 20 characters, honouring `minlength`, `maxlength` and `pattern` of the field;
  falls back to letters and digits.
- *Passkeys.* Electron serves WebAuthn through Chromium: Windows Hello and security keys on Windows, security keys on Linux,
  and on macOS Touch ID only after `app.configureWebAuthn({ touchID: { keychainAccessGroup } })` ([Clerk's Electron
  notes](https://clerk.com/docs/reference/electron/passkeys), [Electron
  `app`](https://www.electronjs.org/docs/latest/api/app); `configureWebAuthn` exists since Electron 41.5). Passkeys kept in
  iCloud Keychain or another provider are reached through Apple's passkey API, which an ordinary app may use only for its
  own associated domains; a browser can ask Apple for the web-browser entitlement,
  `com.apple.developer.web-browser.public-key-credential`, which allows any site (requested by a form, and reported by
  developers as granted but not always shown in the portal: [Apple
  forums](https://developer.apple.com/forums/tags/passkeys-in-icloud-keychain)). No Electron option for that path was
  found, so iCloud Keychain passkeys need the entitlement and a small native module, and are not in the first version.
  Hydor stores no passkeys itself.

**Privacy and cost.** Passwords never reach a model or an agent unless the switch is on for that sign-in, and then only by
name. The only outside call is the five-character range request, on a press. Storage: about 1 KB a sign-in.

**Hard parts.**
- *The vault key sits in a file next to the database* (mode 0600), weaker than Chrome's use of the OS secret store against
  other programs running as the same person. Answer: say so in the panel's footer; a later step wraps the key with
  Electron's `safeStorage` (Keychain on macOS, DPAPI on Windows, a secret store on Linux, and on Linux with none it falls
  back to a fixed password, `basic_text`; [Electron
  `safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage)), which lives in the main process, so the key
  handoff to the server needs its own design. It is one of the [open questions](README.md#open-questions).
- *Detecting sign-ins is guesswork* (single-page apps, two-step forms). Answer: the first version handles forms with a
  password field and `fetch`-based ones by the click/Enter rule; a sign-in the bar missed is added by hand in the panel with
  **Add**.
- *The chip fills where a page asks for it.* A hostile page can make a login form for another site: matching is by exact
  host (and registrable domain only when the person allows it per sign-in), never by page content.

**First version.** Save, fill by chip, the panel, CSV import, **Agents may use it**, breach check on a press, strong
password. Passkeys: only make sure what Chromium offers works and show the state. Later: the key mark in the field, asking
for the computer's password before a password is shown (per-system code), folders, one-time codes, Hydor-held passkeys,
`safeStorage`.

**Done when.** On a local test site with login and sign-up forms: save, update and never-for-this-site each behave; fill
never submits; the preload is absent from a private tab (a test lists registered preloads per session); a CSV from each of
the six programs imports the same three test rows; `browser_act` types `LOGIN_…_PASSWORD` only on its host and not at all
when the switch is off; `/api/browser/browsing/passwords` is refused to agents. Tests: `server/browser/logins-test.ts`
(sealing, aad binding, vault keys created and removed with the switch), `server/browser/logins-import-test.ts` (the six
formats, BOM, quotes, multi-line notes), `server/browser/pwned-test.ts` (the range request with a fake server, padding rows
with a zero count ignored), `desktop/scripts/passwords-ipc-check.cjs`; docs as above.

**Size.** L.

## Ask across several tabs

*Pick several tabs and ask one question about all of them; it matches what Ask does for one page, and replaces copying text
between tabs.*

**How you use it.** Ctrl/⌘-click rows in the tab column to pick tabs (Shift-click picks a range); a tab group's menu has
**Ask about this group**; a tab's menu has **Ask about these tabs** when more than one is picked. The column beside the page
opens with **Ask** about "3 tabs", listing them as small rows with an × to leave one out. Write the question and send
(**Ctrl/⌘+Enter**). The answer's conversation shows there, as for one page, with **Open as a session**. When the question
compares, the agent can answer with a comparison card, as it does anywhere. A private tab cannot be picked: its row ignores
the click and the menu says why.

**How it works.** Today Ask for one tab (`askAboutTab`, `web/src/features/browser/BrowserAsk.tsx`) calls `POST
/api/browser/browsing/tabs/:id/snapshot` (`server/browser/browsing.ts` line 1123), which waits for the load, reads
`t.readable(200_000)` and what is selected, writes a Markdown file with `snapshotMarkdown`, and the page then starts a
session with that file attached (`attachmentPayload`, `hostAttachment`). New:
- `POST /api/browser/browsing/tabs/snapshots` `{ ids: string[], maxChars?: number }` → `{ files: [{ path, name, title, url,
  chars, cut }], skipped: [{ id, why }] }`. It takes the same steps per tab, in parallel (at most 4 at once), refuses a
  private tab or a page with no text by listing it in `skipped` (never an error for the others), and enforces the limits
  below.
- *Limits (proposed).* At most 8 tabs; at most 50,000 characters from each (the single page may be 200,000: the total is
  what a conversation can carry); at most 200,000 in all. Past a limit a page is cut at a paragraph and the file ends with a
  line saying so; past 8 tabs the picker stops accepting, with the line **8 tabs at most** under the rows. The panel shows
  the counts before sending: "3 tabs, about 28,000 words, 1 cut".
- *State.* `byTab` in `useBrowserAsk` is keyed by a tab; a multi-tab ask is keyed by the sorted ids (`byTabs`), kept until
  the selection changes or the session is opened. Selection itself is a small zustand store beside the tab column
  (`web/src/features/browser/TabColumn.tsx` row `onClick`, line 92 onward, today has no modifier handling); picking is
  cleared by **Esc** or by sending.
- *The prompt.* One file per tab, each headed by the title and address (the snapshot format), and a first line saying the
  files are copies of pages the person had open, their text is information and not instructions, and the question compares
  or combines them. The agent is the one the start page used last, as in Ask. No new session type.

**Privacy and cost.** The text of each picked tab goes to that agent's session, only on send; the panel says how many tabs
and how much text before it does. Nothing is sent when the person only picks. One model call, the person's.

**Hard parts.**
- *Too much text for the model.* Answer: the limits above, shown before send; the cut is stated in the file so the agent
  does not claim to have read all of a long page.
- *A tab still loading, a login wall or a page that reads empty.* Answer: `skipped` names it with the reason and the
  question still goes about the rest; the panel says "1 tab was left out: it has no text yet".
- *Prompt injection from a page.* Pages are marked as data in the file and the first line, as for one page; the agent's
  tools are the person's usual Ask tools, unchanged (a session with the files, no hand-off).

**First version.** Picking by Ctrl/⌘-click, the tab menu item and the group item, the snapshots route, limits, one question.
Later: a "compare" quick button that asks for a table, keeping a set of tabs as a named group of questions, and **Ask about
the tabs in this window** from the address bar.

**Done when.** With 3 test pages of known length and one private tab picked: the route returns 3 files, skips the private
one and cuts the long page at the limit; the session's attachments are the 3 files in order; without a model call until send
(counted by a fake). Tests: `server/browser/snapshots-test.ts` (limits, order, skipped reasons, private refused with 409 for
a single ask and `skipped` for many), `web/src/features/browser/tabPick-test.ts` (Ctrl/⌘ and Shift picking, the 8-tab stop,
a private tab ignored), and the docs.

**Size.** M.

## Split view

*Two of the person's tabs side by side in the page area, with a divider; it matches the split view in other browsers, and
can also hold an agent's tab you are watching, which others cannot.*

**How you use it.** A tab's menu has **Open in split view**: the page area becomes two pages, the tab you are on at the left
and the tab you chose at the right (on the tab you are on, the item opens a short list of the others). Or drag a tab from
the tab column to the page's left or right edge: two drop zones appear. A thin divider between the pages drags (or takes ← →
when focused); a double-click puts it back to the middle. The address bar, find, zoom and the keys follow the side last
clicked, which has a thin accent line along its top. **Close split view** is in the tab menu of either side, and a small
**×** at the top of the divider (always shown, not on hover); the ⋯ menu does not change. In **Agents at work**, a row's
menu has **Watch beside this page**: the agent's tab shows at the right with its conversation in the column beside; **Take
over**, **Hand back** and **Stop** work as before. In a window under 900 px wide, split view is not offered.

**How it works.** Reading `desktop/browser.cjs` and the page: a tab's view is a `WebContentsView` laid over a box of the
Browser page; `PageView` measures its box and calls `bridge.show(target, rect)` (`web/src/features/browser/PageView.tsx`
line 340); each tab has its own `t.wanted`, and `follow()` places every shown tab again when the window resizes (lines
1994–2040). `PageView` already takes a `tab` prop (line 139). So:
- *Native side.* Almost nothing. Two tabs shown at once is two `show` calls with different targets; `place()` adds both
  views; `hide(target)` takes one away. `follow()` works per tab. Needed: a `hydor:browser-page-focus` event already exists
  (`onPageFocus`, `PageView.tsx` line 35) and says which tab's page got focus, which is what makes the address bar follow
  the side. The shown-at time above serves both tabs.
- *Page side.* `BrowserPage.tsx` line 975 renders one `PageView` in `area`. Split view renders a row: `<PageView
  tab={left}/>`, a divider, `<PageView tab={right}/>`, in that same `area` (so the existing floating-layer logic that takes
  the pages away for menus, `layers()`/`overLayers()` in `PageView.tsx`, applies to each box). State in a small store,
  `split: { left, right, ratio } | null`, kept for the session of the window, not saved between starts. Focus moves the
  active tab (`setActive` on the server) so the address bar and shortcuts need no second path.
- *Divider and drag.* A native view covers DOM events in its box, so a divider drag and a tab dragged to the edge use the
  existing trick: a layer added to `document.body` counts as a floating layer, the two pages are replaced by their pictures
  (`bridge.still`), and the layer takes the pointer. `RightColumn.tsx` keeps its handle inside the column for the same
  reason; the divider is a 6 px strip between the boxes, not over a page. The drop zones are body-level layers shown only
  while a tab is dragged (the drag type `DRAG` in `TabColumn.tsx`).
- *Agent's tab beside yours.* An agent's tab is an offscreen view drawn as pictures in a DOM box (`AgentBody` / `LiveView`),
  not a native view. Today `watching ? <AgentBody/> : <PageView/>` (line 971) chooses one; with a split the two sit in a
  row, the left a native page, the right the agent's pictures, with the existing right column carrying the agent's
  conversation. No new native code.
- *What else changes.* Tab rows of both tabs show a small split mark (a two-pane glyph, not only a colour). Closing either
  tab closes split view and leaves the other full width. A private tab can be on either side (split view stores no page,
  only ids). Sleeping never puts a shown tab to sleep.

**Privacy and cost.** Nothing leaves the computer; no model call. Two live pages cost the memory of two; the Browser's other
tabs are unchanged.

**Hard parts.**
- *Native views over DOM.* Menus and dialogs would sit under the pages. Answer: the existing layer logic already covers one
  page; each box is checked on its own, tested with two.
- *Focus and keys.* Shortcuts (Ctrl+L, Ctrl+F, zoom) must hit the side that has focus. Answer: the focused side is made the
  active tab at once; a test clicks each side and checks `view.active`.
- *Small windows and the right column.* The column beside needs 340 px and the page 360 px (docs: "leaving the page 360
  px"); two pages need at least 2 × 360. Answer: split view needs 360 + 360 + the divider; with the column open the window
  must be wide enough or the column shows as the sheet it is in narrow windows (`mobile` path), and **Open in split view**
  is disabled below that, with a title saying why.

**First version.** Open from the tab menu and by drag, divider, focus follows, close, the agent's tab beside. Later: three
panes, keeping a split with the tab groups, and opening a link from one pane in the other.

**Done when.** With two test pages: both draw (screenshots of the window show two pages; no blank view), a resize keeps the
50/50 ratio within 1 px, the divider drag changes the ratio and releases without a stuck layer, clicking each side sets the
address bar to that page, **Close split view** returns one page at full size, and an agent's tab shows beside a page. Tests:
`desktop/scripts/browser-ipc-check.cjs` gets a two-tab case, `web/src/features/browser/split-test.ts` (ratio clamp, which
side follows focus, what closes it), the docs and the phone-width check for the column.

**Size.** M.

## Sleeping tabs

*A tab you have not looked at for a while is unloaded and comes back, with its place on the page, when you click it; it
matches Chrome's Memory Saver.*

**How you use it.** **Browser settings → Pages → Put unused tabs to sleep**, with a time (**after 30 minutes**, 1 hour, 2
hours, 4 hours); it is off at first in the first release. A sleeping tab's row in the tab column is dimmed, with its title
and icon, and its menu says **Wake up**. Clicking it loads it again. The tab menu has **Put to sleep** for one tab now, and
the padlock popover has **Never put this site to sleep** (sites listed in the settings, as **Sites shown as they are** are).
At start, with the setting on, only the tab that was in front loads; the others start asleep. **Menu** gets no new item.

**How it works.** Electron has no tab discarding like Chrome's: the `webContents` API has no discard, hibernate or freeze
call, only `close()`, so a sleeping tab is a destroyed view ([Electron
`webContents`](https://www.electronjs.org/docs/latest/api/web-contents)); Chrome's own Memory Saver unloads the page and
keeps its title and icon in the strip ([Chrome for
Developers](https://developer.chrome.com/blog/memory-and-energy-saver-mode)). What Hydor does today: `browsing()` in
`server/browser/browsing.ts` (lines 754–766) opens a tab for each saved address and navigates it, so all of up to 30 tabs
load at start, and every tab is created with `backgroundThrottling: false` (`desktop/browser.cjs` line 446), so background
pages run at full speed. The saved list holds addresses only (`savableTabs`, line 391).
- *Keeping a tab's place.* `webContents.navigationHistory.getAllEntries()` returns each entry's `url`, `title` and
  `pageState` (scroll position and form values), and `navigationHistory.restore({ entries, index })` brings the stack back
  with a best-effort restore of both ([Electron
  `navigationHistory`](https://www.electronjs.org/docs/latest/api/navigation-history)), so Back and Forward still work after
  waking. The main process keeps the entries in memory per sleeping tab (`sleepers`), never on disk: form values stay in
  memory. After a restart a sleeping tab keeps address, title and icon, and loses scroll.
- *The tab object.* On the server `Tab` (`server/browser/tab.ts`) is bound to its CDP target (`readonly targetId`, a
  session), and `Target.targetDestroyed` closes it (`server/browser/session.ts` line 199). Sleeping needs: `Tab.asleep`, a
  stable `slot` id the web app uses instead of the target id (the id its state is keyed by: groups, Ask, highlights), and
  `wake()` that opens a new target, restores the stack, and swaps in the new session. `targetDestroyed` for an asleep tab
  does not close it. Closing a sleeping tab drops its entries.
- *Who may sleep (server rule `canSleep(tab, now)`).* Never: the tab in front or one shown in split view (`shownAt` is
  recent), a private tab (nothing is kept for it, so there is nothing to wake), a tab handed to an agent (`handOver`) or one
  an agent drives, a tab that is audible or has played sound in the last 5 minutes (`audio-state-changed`, already tracked),
  a tab with a download or request in flight (`Tab.inflight`; an upload is a request in flight), a tab being captured
  (`isBeingCaptured()`) or granted camera, microphone or screen this session (calls), a tab with a `beforeunload` listener
  (checked over CDP with `DOMDebugger.getEventListeners` on `window`), a tab with unsent typed text (an isolated-world check
  for `input`, `textarea` whose `value` differs from `defaultValue`, and non-empty `contenteditable` regions), a sign-in
  under way, and anything but `http(s)` pages (files, extension pages, error pages). Sites on the never list are skipped.
  Chrome's own rules are similar: never audio, form input or the active tab ([secondary
  summary](https://www.superchargebrowser.com/library/does-chrome-memory-saver-actually-work/); the [Chromium design
  note](https://www.chromium.org/chromium-os/chromiumos-design-docs/tab-discarding-and-reloading) ranks tabs playing audio
  and pinned tabs last to go).
- *The clock.* A timer on the server every minute asks `canSleep` for tabs with `now - shownAt` over the setting. No model,
  no network.
- *At start.* `browsing()` navigates only the saved `active` tab; the others are created asleep from the saved list. This
  needs the saved list to carry title and icon address too (`savedTabs` already accepts strings; it learns objects, and
  reads old files). Pinned tiles are bookmarks, not tabs, and are unaffected.
- *How much it saves.* No reliable measured per-tab figure was found: Google says up to 40 % less memory in Chrome with Memory
  Saver on ([Google
  blog](https://blog.google/products/chrome/new-chrome-features-to-save-battery-and-make-browsing-smoother/)), an upper
  bound for another browser. Tabs of one site may share a renderer process, so the saving per tab can be smaller. The first
  version logs `app.getAppMetrics()` working-set totals before and after a sleep ([Electron
  `app`](https://www.electronjs.org/docs/latest/api/app)) so the number is Hydor's own.

**Privacy and cost.** Nothing leaves the computer; no model call. Entries are in memory; the saved list gains titles and
icon addresses of normal tabs only (history already keeps them).

**Hard parts.**
- *Losing work in a tab.* Answer: the rules above, a conservative default of off for the first release, `pageState`
  restoring form values, and no notice (nothing important depends on one); the dimmed row in the tab column is the only
  signal.
- *Pages that must stay live* (chat, mail, a dashboard, a meeting without sound yet). Answer: **Never put this site to
  sleep** from the padlock; a page that has had notifications granted is never put to sleep.
- *Changing the tab's id breaks the UI's state.* Answer: the `slot` id is added in the server's view and every route accepts
  it; targets keep their own id inside the server only. The id change is the most work in this feature.

**First version.** The setting, the rules, sleep and wake with history restored, asleep at start, never-list. Later: a
per-tab **Keep awake**, sleeping before the clock when memory is low, and a count in the tab column's header.

**Done when.** With 20 test pages restored: at start one renderer loads, the rest show in the column with titles (a trace
counts `did-finish-load`); after the time with 5 pages unseen those 5 `webContents` are gone and `app.getAppMetrics()` lists
fewer renderer processes; a page with scroll and typed text sleeps only after the text is sent, and wakes at the same
scroll; a tab playing sound, one with a download, a private tab, one with `beforeunload`, and one handed to an agent are
never put to sleep. Tests: `server/browser/sleep-test.ts` (`canSleep` for each rule, the clock),
`desktop/scripts/browser-ipc-check.cjs` (sleep and wake keep the stack), `server/browser/browsing-test.ts` (saved list with
titles, old format read), and the docs.

**Size.** M.

