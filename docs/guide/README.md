# The Hydor guide

Every part of the app, described for the people using it. The app shows this guide under **Help** on the rail, its search box (Ctrl+K) finds its sections, and the agents in the app read it to answer questions about the app and to change things in it for you. Links that start with `/` point to places in the app.

The guide is also in [German (Deutsch)](de/), [Spanish (Español)](es/), [French (Français)](fr/), [Brazilian Portuguese (Português)](pt/), [Greek (Ελληνικά)](el/), [Japanese (日本語)](ja/) and [Chinese (简体中文)](zh/), every topic but the API: the app shows them when it is in that language.

- [Getting started](01-start.md)
- [Sessions](02-sessions.md)
- [Agent Guidelines](03-guidelines.md)
- [Projects and knowledge](04-projects.md)
- [Agents](05-agents.md)
- [Memory](06-memory.md)
- [Wiki memory](28-wiki-memory.md)
- [Search and the browser](07-web.md)
- [Deep research, second opinions and several agents](08-research.md)
- [Goals](29-goals.md)
- [Documents, images, videos and voice](09-documents-voice.md)
- [Apps](10-apps.md)
- [Pages, documents and pictures](11-library.md)
- [Scheduled tasks](12-tasks.md)
- [Skills](13-skills.md)
- [Plugins](23-plugins.md)
- [Connected apps, keys and tools](14-connections.md)
- [Inbox and notifications](15-inbox.md)
- [Agents, accounts and models](16-agents-models.md)
- [Custom, the app's own agent](17-custom.md)
- [Usage, limits and costs](18-usage.md)
- [Files, Git, Terminal and Preview](19-files-git.md)
- [Phones, other machines and sharing](20-devices.md)
- [Look, language and updates](21-app.md)
- [Let agents work the app for you](22-ask-agents.md)
- [Experiments](24-experiments.md)
- [Jobs](31-jobs.md)
- [Research: papers, writing and the lab](25-researchers.md)
- [Engineering: CI, issues, dependencies and incidents](26-engineering.md)
- [Hydor in a terminal](27-terminal.md)
- [Every setting](30-settings.md)
- [The app's API](90-api.md)

Each topic shows a picture of its part of the app, from [images](images/) (a dark and a light one), taken from a demo copy of the app with made-up data by [scripts/guide-shots](../../scripts/guide-shots/).

## How a topic is written

People skim the guide for the one thing they want to do, often on a phone. Write each topic so it can be read that way:

- **A picture for each part of the app a section describes.** A `##` section about something on screen shows it: one
  picture, after the section's first paragraph, as `![What the picture shows, in a sentence](images/<topic>-<part>.webp)`
  on a line of its own (the words under it are its caption). Each picture has a dark and a light version
  (`<name>.webp`, `<name>-light.webp`), taken by [scripts/guide-shots](../../scripts/guide-shots/) from the demo app,
  cut to the part the section is about rather than the whole window. Not every `###` needs one.
- **A diagram for a process.** Where a section explains how something moves along (what happens when a usage limit
  is hit, the stages of a goal, which rule wins), draw it as a ```mermaid diagram (Help, hydor.app and GitHub all draw
  them): short labels, no colours or theme of its own, `flowchart TD` once it has more than five steps. One or two a
  topic, where they explain more than words.
- **Short paragraphs.** At most three or four sentences (about 80 words). A paragraph that runs longer becomes a short
  lead sentence and a list, or two paragraphs.
- **Steps as numbers, choices as bullets, comparisons as tables.** Anything done in order is a numbered list; options
  and buttons are bullets that start with the label in bold; things compared on the same points (modes, plans,
  providers) are a small table.
- **Short bullets.** A bullet holds one point in one or two sentences. One that runs on gets its detail as sub-bullets
  or a sentence after the list.
- **The headings stay.** Other topics, the app and the translations link to a section by its heading, so a heading is
  not renamed or removed when a topic is rewritten; a new `###` may be added to split a long section.

To change the guide, see "Docs" in [CLAUDE.md](../../CLAUDE.md).
