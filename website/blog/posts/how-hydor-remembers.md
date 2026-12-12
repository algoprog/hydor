---
title: Can Codex remember what you told Claude Code?
description: The fate of 400 conference badges depends on one empty spreadsheet column.
date: 2026-10-31
tags: Memory, Projects
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Glowing cards linked by threads of light over dark water.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

According to the first badge off the printer, your keynote speaker works for Chicken.

The next three speakers all work for Vegetarian.

Good thing this is a test print. You dropped the company question from the registration form this year. When you deleted the empty column from the spreadsheet, everyone’s lunch order moved one place to the left.

You fix the export with Claude Code and leave it a note in Hydor.

> Remember this for the conference project. Leave column C blank in the badge file. The printer reads it as the company name.

A week later, the final guest list comes in. You start a fresh conversation with Codex.

> Could you clean up the badge file and get rid of any unused columns?

You could stare at those 400 empty cells all afternoon and never guess what they’re doing there.

In [Hydor](/), Claude Code and Codex share the same [project notes](/docs/memory). Hydor can bring the printer note into the new conversation before Codex touches the file. The keynote speaker gets to keep their lunch plans to themselves.

## How do you find a note when the words change?

Imagine you’d written “Keep the third field empty.” A week later you ask, “Can I drop unused columns?” There isn’t a single word in common.

Two searches can help here. SQLite’s BM25 ranking rewards shared words, especially rare ones. With search by meaning enabled, a model on your computer turns the question into a vector. Hydor ranks the notes by the cosine similarity of their vectors to that one. Try “keep it brief” below and watch which list finds the note about short answers.

<!-- figure: hybrid -->

The two scores live on different scales. So Hydor combines **ranks**. In [reciprocal rank fusion](/docs/memory-internals#fusion-and-ranking), a first-place finish contributes the list’s weight divided by 61, second place by 62, and so on.

Why put the ranks so close together? Switch to the Stripe question. The right note comes second by meaning. A single match on the word “Stripe” is enough to push it into first place, even though the keyword list carries just a tenth of the weight of the vector list.

A filename like `badges.csv` can bring a third list into play. An exact match on a rare identifier gets the same weight as a match by meaning. That’s a good reason to put the filename in the note.

Next year, the print shop switches to software that reads column headings. Suddenly that empty column really is clutter. You can edit the note once for both agents.

Think of the last time you sent an agent a hurried second message beginning “Wait, I forgot to mention…” Try asking Claude Code to remember the rest for your project. Then ask Codex what it knows.
