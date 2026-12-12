# Collaboration layer: ideas adopted from Agents&

Source: Shannon Shen, "Lessons from designing the collaboration layer for human‑agent teams" (agentsand.app/blog/collaboration-layer,
10 Dec 2026) and the Agents& Hub, ID and Launcher help pages. Hydor already has what most of it sells (agents that keep one
conversation, Continue in another agent, idle sessions stopped and woken, sessions that know about each other, usage-limit resume,
share links). These six fill what it lacks. Each is finished on its own branch with its tests, guide (English and the seven
translations), docs/features.md, find-catalog and vectors where they apply, UI strings in all eight languages, and agent-facing text.
The lead bumps the version and writes CHANGELOG.md.

Wave 1: features 1–4, in parallel. Wave 2: features 5 and 6 (5 builds on 1).

## 1. Delivery marks on messages between sessions, and a chain limit

Today `message_session` (server/children/peers.ts) shows only on the receiving side ("From …"); the sender learns nothing after
"Sent" or "Queued", and a session may send 20 messages an hour (`PEER_HOURLY`).

- **Record each message** sent between sessions (id, from, to, text, sent at, state, state at, detail) in the app's database.
  States: `queued` (waiting for the other turn to end), `delivered` (went into the other agent's turn), `working` (that turn is
  under way: detail = what the session is doing now, as the sidebar / sessions_at_work already words it), `answered` (the other
  session wrote back to the sender with message_session during or right after that turn), `done` (the turn ended without writing
  back), `stopped` (the turn ended on an error: detail = the error's first line, with links, keys, addresses and paths removed),
  `limit` (a usage limit stopped it: detail = when it continues, if the app will continue it).
- **Show it on the sender's page**: the message_session step in the sending conversation shows a small live mark under it:
  ✓ Sent / Queued, ✓✓ Delivered, a pulsing "Working on it: <what it is doing>", then **Answered** (links to the answer below),
  **Done, no reply**, a red **Stopped:** with the error, or an amber **Usage limit, back ~21:00**. Clicking the session's name opens it.
  It updates live (the same push the page uses for sessions' states).
- **Tell the sending agent when it matters**: on `stopped` and `limit` only, the sending session gets a short note as a message
  from the app ("The session "X" stopped on an error before answering your message: …" / "… hit its usage limit; it continues
  at 21:00 and may answer then"), through the same queue other app notes use. Nothing for `done`.
- **Chain limit instead of an hourly cap**: between any two sessions, at most 6 messages in a row may go either way without the
  person writing in either of them; the person's own message in either session resets the count. Past it, message_session refuses
  with: "Six messages have gone between these sessions since the user last wrote in either. Tell the user what is left to say."
  Keep a generous hourly cap (60) as a backstop. Messages a session sends its own Hydor subagents are not counted (message_child).
- **Agents can read the state**: message_session with `status: <id or key>` returns the recent messages it sent and their states,
  and its success text returns the message's id.
- Docs: the guide's "Sessions that write to each other" section; the API doc if a route is added (e.g.
  `GET /api/sessions/:key/peer-messages`).

## 2. Send later and repeat, from the send button

- An arrow beside the message box's send button (on a phone, a long press on it, plus the same arrow) opens **Send later**: **In an
  hour**, **This evening** (18:00), **Tomorrow morning** (09:00), **Next Monday morning** (09:00), **Pick a time…** (date and time
  in the person's zone) and **Repeat…** (every day, every weekday, every week on <day>, every month on <date>, at a time; optional
  end date). Times already past (This evening at 20:00) are left out of the menu.
- It is a scheduled task underneath (server/scheduler.ts and the tasks store), of a new plain kind: it posts the message's text into
  this session **as the person's own message, word for word**, with none of the wrapper a task run's first message carries
  (no "Scheduled task …" line, no report request, no notes). It runs with the session's own agent, model and permissions, like any
  message the person sends. One-off ones delete themselves after posting.
- **In the conversation**, each scheduled message waits under the queue, above the message box: its text (two lines, then
  "more"), "Sends Mon 09:00" or "Every weekday at 09:00 · next Mon 09:00", and **Send now**, **Edit** (text and time) and
  **Cancel**. It shows on every device.
- If the session is at work when it is due, it goes into the queue like any queued message.
- They also show in Settings → Scheduled tasks with a **Message** mark and their session's name, so they can be found and removed.
- Attachments: not offered for a scheduled message (the menu says "Attachments go only with Send now" when the box holds any).
- Agents: the task tools list these with their kind; agents can schedule one on the person's word ("send this to the session on
  Monday at 9") with the card tasks already use.
- Docs: guide sessions topic (a section "Send later and repeat") and tasks topic (the Message kind); API doc for any route.

## 3. Pinned messages, kept through compaction

- Any message in a conversation (the person's or the agent's reply) gets **Pin** in its menu (⋯ / the hover actions). Pinned
  messages show in a **Pinned** line beside the plan above the conversation ("Pinned · 2"), folded like the plan; unfolded, each
  shows its first lines with **Go to it** (scrolls to and highlights it) and **Unpin**. On a phone, the same line under the title.
- Store a snapshot of each pinned message's text (up to 4,000 characters) and its item id, per session, so a pin survives the
  transcript changing (compaction, Continue in another agent).
- **The agent keeps them**: pinned messages go back to the agent together with the plan after its conversation is compacted and when
  the session starts again (server/plan: the same compaction and resume notes), under "Messages the user pinned in this session:".
  Pinning a message while the agent works tells it with the next message ("The user pinned: …") so it knows they matter.
  plan_get includes them.
- A fork copies the pins (as it copies the plan).
- Agents: a pin of their own is not offered (pins are the person's).
- Docs: guide sessions topic (a section "Pin messages"), API doc for routes.

## 4. How much the agents do for each message you send

The post's main measure of an agent setup is the agent work each message of the person buys. Add to **Usage → Activity**
(server/stats.ts, its page in web/src):

- Tiles: **Agent time** (the hours agents worked: the summed duration of turns, a session's Hydor subagents included) and **Work per
  prompt** (agent minutes per message the person typed: scheduled runs, app runs and messages from other sessions are not the person's
  prompts and do not count as prompts, but their agent time does count). Both with the period-before arrow as the other tiles have.
- Charts and table: the same two per day / week / month / year.
- **Pull requests** (when the app knows any: those opened from sessions, server/pullrequests.ts): opened, merged, the share of the
  closed ones that were merged, and the median time from opened to merged, in the period. Left out when there are none.
- By agent / by project rows get Agent time too.
- Docs: guide usage topic ("See what the agents did over time"), and the stats API doc.

## 5. Address other sessions in a message with &

Builds on 1.

- In the message box, `&` opens a picker of the person's other sessions they may write to (the same rules as message_session: not
  archived, not another's Hydor subagent, not open in VS Code or a terminal, projects that keep to themselves), ranked as
  sessions_at_work ranks them (same checkout and at work first), with a search by title, and the person's agents that keep one
  conversation (Agents page). A pick inserts a chip `&<short title>`.
- On send, the message goes to this session's agent as usual, with a line saying who else got it; and **a copy goes to each named
  session as the person's own message** (marked "From you, in "<this session>"" on that page, with a link back), so its agent
  treats it as the person's request. An agent that keeps a conversation gets it in its Inbox.
- **Answers come back**: when the named session's turn that took the copy ends, its last reply comes back to this conversation as a
  message "From <that session>" (as peer messages show), and this session's agent hears it like any message from another session.
- Each copy gets the delivery marks of feature 1 under the person's message (one row per named session), and counts in no chain
  limit (the person wrote it).
- `&` inside code (`` `&x` ``) is plain text. Up to 5 sessions per message.
- Docs: guide sessions topic (a section "Address other sessions with &"), the message box hints, API doc.

## 6. Pull requests and issues shown as chips in messages

- A link to a GitHub or Gitea pull request or issue in a message or reply (and a `#123` / `owner/repo#123` written next to a
  session whose folder is that repository) shows as a chip: the state's icon and colour (open, draft, merged, closed), the title, the
  number, and checks when known; it opens the page. Data from the source-control accounts the app already has (server/pullrequests.ts,
  gh), cached for a few minutes, fetched by the server only (no token in the browser); without an account, the plain link stays.
- A link to another session of the app (`/s/<key>`) shows as a chip with its title and whether it is at work.
- Docs: guide sessions topic (a line where replies' links are described), features.md.

## Not taken

- A teammate's agent joining a conversation across two Hydors: needs accounts that span machines (docs/plans of multi-user
  accounts); later.
- Agent IDs with a git-saved notebook and forks of an agent: covered by agents that keep a conversation, memory, Continue in, Fork.
- A launcher that puts idle agents to sleep: idle sessions are already stopped after IDLE_STOP_HOURS and wake on the next message.
