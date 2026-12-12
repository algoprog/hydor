---
title: The best part of an AI recipe is the plus button
description: Dinner was supposed to be for four. Two more are coming, and you’re halfway through an onion.
date: 2026-11-07
tags: Product, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Turquoise water fills a glass chart, a map pin and a grid.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

A message from a friend lights up the kitchen counter.

> Can we bring the twins?

You unlock your phone with the one finger that doesn’t smell of onion, say yes and count the eggs in the fridge.

Earlier, you asked your AI agent for a shakshuka recipe. In [Hydor](/), that recipe comes back as a card right in the conversation. Tap the plus sign twice and the ingredient list catches up with dinner. Six eggs become nine. One onion becomes one and a half. You have enough eggs. You’re going to need the other onion.

<!-- figure: use -->

When the peppers hit the pan, tap the eight-minute timer beside the first step. The recipe has grown by half. The onions get the same eight minutes.

## What happens when you tap +

The agent asks Hydor’s `find_ui` tool for a recipe card. It gets back a schema and an example. Its part of the job is to fill in the data. Here’s a stripped-down version of the JSON in the reply.

```json
{
  "servings": 4,
  "ingredients": [{ "item": "eggs", "amount": 6 }]
}
```

Hydor can start drawing the card as the data arrives. The code that runs the card ships with the app. Every tap recalculates the amounts from the original recipe. Six servings divided by four gives a multiplier of 1.5. Go back to four and you get the original amounts, even if the card rounded a fraction along the way. None of those taps calls the model.

Look closely at step four in the recording. It says to make **six wells** in the sauce. Even when you have nine eggs.

That six is buried in a sentence. The card scales numbers in the ingredient list and leaves the instructions alone. A cook knows which other numbers should change. A useful follow-up for the agent might be “Will all nine fit in a 10-inch skillet?”

When we design a card, that’s the question behind every control. **What would you reach for next?**

If you’re comparing apartments, it might be a slider. Give the commute a little more weight and see which apartment comes out on top. If you’re learning Greek, it might be a button that hides the translation until you’ve had a guess. Hydor can put those controls in the reply, too.

Try it with the ingredients you’ve got. Ask for a one-pan dinner with a timer for each step that needs one. Leave a little room in the pan.
