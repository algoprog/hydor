---
title: Dynamic UIs: answers you can use, not just read
description: Compare robot vacuums, adjust a recipe or plot your own data. Hydor draws from 232 interactive cards as the agent replies.
date: 2026-11-07
tags: Product, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: A stream of glowing turquoise water pours across a dark mirror floor and fills clear glass shapes standing on it: the bars of a chart, a map pin, a ring and a small grid, each holding the water at its own level.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Ask a chatbot which robot vacuum to buy and you get an essay. The price is in the second paragraph, the battery life in the fourth. You read to the end to find out which one it recommends. What you wanted was a table, a few numbers and a decision.

A trip calls for a map and a plan for each day. A recipe needs quantities and timings. If you’re revising for an exam, you might want questions you can answer. In a chat window, all three tend to come back as a column of text.

Hydor puts the vacuums side by side and marks the best value in each row. For a trip, you get a map with numbered pins. Change the servings in a recipe and the quantities change with them. You can work through practice problems right in the reply. We call these answer UIs. Hydor has 232 of them, and they start filling in while the agent writes.

The pictures and clips come from Hydor in dark mode, using the app’s gallery and a demo account with fictional sessions.

## One question, two answers

Compare the two replies below. They use the same facts about the same vacuums. The first follows a preference for plain text in your guidelines. The second lets the agent choose the format.

<!-- figure: versus -->

The first reply leaves you to scan every cell for the best value in each row. The second highlights the winners. The recommended vacuum gets its own column. You can see the trade-offs at a glance.

Further down, beyond the figure, four key numbers get a tile each. Nine dollar amounts in a paragraph on running costs become three bars.

The first sentence does the most important job. It tells you which vacuum to buy and why. The agent keeps the advice, reasoning and caveats in its own words. Short answers, conversation and code changes stay in text. A card is for the part you’d otherwise have to rebuild in your head.

## How a card gets into a reply

To make that comparison, the agent writes a short block in the reply. It gives the name of the card and the data to fill it.

````text
```ui comparison
{"title": "Robot vacuums under $500",
 "items": [{"name": "Roomi S5", "subtitle": "Self-emptying", "badge": "Pick"}, …],
 "rows": [{"label": "Price", "values": [429, 349, 499], "prefix": "$", "best": "low"}, …],
 "winner": 0}
```
````

Hydor already knows how to draw a comparison. The block only has to say what to compare. As soon as the first values arrive, the card appears and starts filling in. You can read today's forecast while the agent is still writing the one for the end of the week.

<!-- figure: stream -->

The agent fills in a ready-made interface. That choice has three advantages.

- **Speed.** The data for a card is small. The examples in the app's own gallery have a median of about 1,200 characters, a few seconds of writing. A page of HTML, styles and scripts for the same card would be several times that, and you would wait for all of it.
- **The same look every time.** A comparison is the same comparison whether Claude Code, Codex or a model on your own computer wrote its data. It follows the app's theme, light or dark, and it fits a phone. You learn where things are once.
- **Nothing the model wrote has to run.** A card is the app's own code drawing data. The block is read, never executed.

Describing all 232 cards up front would leave less room for your work. Instead, the agent can request cards by name or describe what it needs, like “places to eat on a map” and “a packing list”, in a single lookup. Hydor combines rankings by words and by meaning, the same way it [finds your memory notes](/blog/how-hydor-remembers#how-notes-are-found). For one query it returns up to eight candidates, with the data format and an example for the top two.

## 232 of them, for most kinds of question

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>answer UIs</span></div><div class="stat"><b data-count-to="15">15</b><span>groups, from recipes to code</span></div><div class="stat"><b data-count-to="1">1</b><span>lookup to find the ones that fit</span></div></div>

They cover summaries, comparing and deciding, shopping, places and travel, food and fitness, time and plans, work and business, numbers and charts, money, learning, science and the sky, media and events, people and sports, writing, and code. Here are five of them, each with the kind of request that brings it up:

<!-- figure: kinds -->

One answer can hold several, one for each of its parts: a trip's itinerary, its weather and a packing list. You can also ask for one in plain words: "compare them in a table", "put them on a map", "quiz me on it", "mark up my essay with what to fix".

Whatever a card names that you may want to open, such as a place, a product, a paper or a book, links to its own page, with a small ↗ beside it so that it reads as a link on a phone too.

## Cards you use

A table in a chat is finished the moment it is written. To see it sorted another way you ask again, wait again, and pay for the tokens again. A card keeps working after it arrives.

<!-- figure: use -->

Sort and filter a table. Switch a chart to its numbers. Tick off a checklist, start a recipe's timers, flip flashcards. Drag the weights of a decision and watch the ranking change, or move the sliders of a plot until the curve fits. It all happens at once, in the page. Nothing goes back to the model. The next time you open the conversation on that device, what you ticked or answered is still there.

Some cards answer the agent for you. Pick an option and **Send my choice** sends it as your next message, as if you had typed it. A quiz sends your score, practice problems send your results, and **Follow-ups** at the end of an answer are the likely next questions, as buttons.

A few go further than you might expect of a card:

- **Practice problems** check what you type on the spot (a number within a tolerance, words without minding capitals), give hints one at a time, then show the worked solution.
- **A code playground** runs JavaScript, Python or a small web page in place, sealed off from the app. **Send my code** hands your version to the agent.
- **A program run step by step** shows the line it is on, its variables and what it has printed so far, and can ask you to predict the output first.
- **A fact check** goes through claims one by one, each with a verdict, the evidence for and against, and its sources.
- **Annotated text** marks up your own writing: tap a passage for its note and the change it suggests, then switch between the original and the corrected text.

## Cards that read your data

A card can read its numbers straight from one of your [spreadsheets](/docs/library#spreadsheets) or from a CSV or JSON file in the conversation's folder. Tables, charts, key figures, rankings, histograms and maps can all add up, group, filter and sort the data themselves. The agent only has to say where the data is and what to show. It never has to copy the numbers into the reply.

A line under such a card says where its numbers came from and when they were read. **Read again** reads them once more, and when you save the spreadsheet, the card redraws.

## Keep the ones that matter

Point at a card or reach it with the keyboard. A small bar appears in the corner with **Show the data**, **Copy as text** and **Full screen**. Open **…** and choose **Save as picture** for a PNG you can use in a slide or a message. **Pin to a board** keeps a copy beside other cards on a [board](/docs/library#boards) of your own.

![A board called The shop this week: four tiles with the week's revenue, orders, conversion and returns, a chart of sales by day pinned from a session, and a weather forecast. Two of the cards say when they were last updated and what that cost.](/img/app-boards.webp "A board of cards pinned from replies. The numbers and the forecast keep themselves up to date.")

Choose **Keep it up to date…** on a pinned card and Hydor tells you roughly what a refresh costs. An agent can ask the same question every hour, every day or every week to keep the week's numbers or the forecast current. Under a reply with cards, **Do this again…** turns the request into an [app](/docs/apps) that answers with those cards, or into a scheduled task.

Because the app draws the cards, they fit whatever screen they are on, a phone included:

<!-- figure: phone -->

## When no card fits

Not every idea has a ready-made UI, and not every one should. Agents also write maths that is drawn as in a textbook, and diagrams (flowcharts, sequences, timelines, mind maps) in the app's colours. When an idea needs something of its own, they write a small figure or tool that runs inside the reply: a chart, a calculator, a simulation with sliders. That one is a page the model wrote, so it runs sealed off from the app and from your files.

![A reply explaining how BM25 scores a document: the formula drawn as in a textbook, a flowchart of a search pipeline from the query to the top ten, and a small figure with a slider under it.](/img/blog/dynamic-uis/more-maths.webp "A formula, a diagram and a small live figure in one reply. The slider moves the curve.")

## The rest of the session

Answers are half of a session. The other half is the work, and you can follow it as it happens.

<!-- figure: session -->

The same care goes into reading what an agent made:

<!-- figure: more -->

- **Documents open beside the conversation.** On a wide screen, a report, spreadsheet or page opens as the agent writes it, provided it is the only document the agent creates or edits that turn. Close it and it stays closed until the agent writes it again.
- **Zoom belongs to the conversation.** <kbd>Ctrl</kbd> with <kbd>+</kbd> and <kbd>−</kbd> (<kbd>⌘</kbd> on a Mac), or a pinch on the trackpad, makes the text, code, cards and pictures bigger or smaller, from 67% to 200%, while the sidebar and the message box stay as they are.
- **Tables, code and diagrams open full screen**, where they zoom too, and a drag moves you about.
- **Every change is a diff.** Under a reply, the files the turn changed are listed with the lines added and removed. Click one to read exactly what changed.

## Try it

Press <kbd>Ctrl</kbd> <kbd>K</kbd> and type **Answer UIs** to see an example of every card. Press play to watch one fill in as it would in a reply. Another button shows the data behind it.

You can ask the question without knowing the name of a single card. Prefer plain text? Say so in your message, or put it in your [guidelines](/docs/guidelines) once for every agent.

[The sessions guide](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) has everything a card can do, and [Meet Hydor](/blog/meet-hydor) is the place to start if you are new here. Hydor is named after water, which takes the shape of whatever holds it. An answer should do the same.
