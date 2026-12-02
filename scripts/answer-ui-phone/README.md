# Answer UIs on a phone

`check.mjs` draws answer UIs as a reply shows them on a phone and reports what does not fit there. Run it after you add
or change a UI (`shared/answer-ui/`, `web/src/components/answer/`):

```bash
node scripts/answer-ui-phone/check.mjs --only recipe,results --shots             # their gallery examples
node scripts/answer-ui-phone/check.mjs --set long --only recipe --shots          # the same, every free-text field longer
node scripts/answer-ui-phone/check.mjs --w 334 --shots                           # every UI on a narrow Android phone
```

It starts a development server of the app (no build needed), opens `web/answers-check.html` in Playwright's Chromium
headless shell (`npx playwright install chromium-headless-shell` once), and writes `report.json` and, with `--shots`, a
picture of each card to `--out` (a folder in `/tmp` by default). It exits with 1 when a card has a problem of severity 2
or more, and lists them.

- `--w`: the card's width in CSS pixels. **364** (the default) is an iPhone's conversation (a 390 pt screen), **334** a
  360 dp Android phone's. A card on a computer is 600–760 wide.
- `--set examples` (the default) draws each UI's gallery example. `--set long` draws the same with every free-text field
  of the UI's data type made longer, the same way each time (a stress test: names, labels and notes may be long; the added
  words are made up, so judge whether a long label still reads well, not the words).
- `--file cards.json` draws cards of your own: `[{ "name": "table", "code": "{…}" }]` (or `"data": {…}`).
  `real-cards.mjs` makes one from the ```ui blocks in your Claude Code conversations
  (`node scripts/answer-ui-phone/real-cards.mjs > /tmp/cards.json`). They are your conversations: keep the file out of the
  repository.
- `--only` keeps the UIs named, `--theme light` draws them light, `--port` uses a development server that runs.

## What it reports

Severity 3 is the worst. Look at the pictures too: the check measures, it does not judge.

| Problem | What it means |
| --- | --- |
| `spills`, `cut-off` | part of the card past its edge, shown outside it or hidden (3) |
| `squeezed` | text a few letters a line in a box under 90 px (3) |
| `overlap` | text over text (3) |
| `squeezed-beside` | text in many lines in less than half a row, beside something else (2) |
| `truncated`, `cut-text` | text cut short, with … or without; fine for what is secondary, not for a name (2 when less than 60% shows) |
| `tiny-text` | text under 10 px, SVG text after its scaling (2) |
| `small-target` | a control under 24×24 px, not inside a label that is larger (1) |
| `scrolls-sideways` | something scrolls sideways, and how much wider it is (0, a note) |
| `hung` | the page stopped answering while drawing those cards (3) |

Known false alarms: a chess board's coordinates over its pieces.

## How a card stays readable on a phone

- Lay it out by its own width: container queries on the `.aui` container (`@sm:`, `@md:`, `@lg:`) or `useWidth` from
  `charts.tsx`; never window breakpoints, since the conversation is narrower than the window beside a side panel.
- In a wrapping flex row, a text block never grows from nothing (`flex-1`): give it a basis (`grow basis-56`), so that
  what sits beside it goes under it instead of squeezing it.
- Names and labels wrap; cut short only what is secondary, and never only show the rest on hover (phones have none).
  `offUnlessTouch` (kit.tsx) keeps what a tap showed until the next tap.
- Text at least 10 px on a phone, SVG text included; controls at least 24×24 px.
- Wide tables: numbers may scroll sideways with the first column kept in view; text-heavy rows read better stacked.
