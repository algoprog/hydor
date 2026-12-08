// Example fixtures shared by the compact workflow and the full Hydor preview.
window.hydorWorkExamples = {
  "goals": {
    "coding": {
      "title": "Fix the checkout tests",
      "goal": "Checkout tests pass and expired cards are handled.",
      "rule": "No new dependencies",
      "checks": [
        "Tests pass",
        "Types check",
        "Coverage 84 / 90 %",
        "Expired cards"
      ],
      "steps": [
        "Run the checkout tests first to see what fails",
        "Apply the discount first and round once, at the end",
        "Both checkout tests should pass now. Running the whole suite to make sure nothing else broke."
      ],
      "rounds": [
        "Where things stand",
        "Fix the discount maths first",
        "Test the card form’s edge cases",
        "Move the card checks into one place",
        "Reject an expired card before the order is placed"
      ],
      "details": [
        "1 of 4 checks hold at the start.",
        "Coverage 71 → 78 %. Applied the discount before tax and rounded once.",
        "Coverage 78 → 83 %. Added edge cases for card details.",
        "Undone: the Tests pass check stopped holding.",
        "Coverage 83 → 84 %. Expired cards are rejected before checkout."
      ],
      "swarmTitle": "Why are some customers charged twice?",
      "members": [
        "Reproduce it under load",
        "Read the retry code",
        "Check the payment webhooks",
        "Bisect the last commits"
      ],
      "posts": [
        [
          "Reproduce it under load",
          "Finding",
          "With a timeout forced after the charge, 20 of 20 orders were charged twice."
        ],
        [
          "Lead",
          "Note",
          "Force a timeout after the charge has gone through: that should show it."
        ],
        [
          "Read the retry code",
          "Finding",
          "A retry makes a new idempotency key, so a timeout can charge again."
        ],
        [
          "Check the payment webhooks",
          "Question",
          "Does a retried charge arrive as a new event?"
        ]
      ]
    },
    "research": {
      "title": "Map proactive retrieval research",
      "goal": "Build a sourced review of proactive retrieval methods.",
      "rule": "Keep test data out of training",
      "checks": [
        "Sources verified",
        "Methods compared",
        "Coverage 18 / 25 papers",
        "Open questions"
      ],
      "steps": [
        "Find work on proactive retrieval and information needs",
        "Compare how methods decide when to retrieve",
        "Checking the evidence and citations for the review."
      ],
      "rounds": [
        "Where things stand",
        "Find the core papers",
        "Compare retrieval triggers",
        "Group papers by task",
        "Check the evaluation settings"
      ],
      "details": [
        "The initial outline has 6 papers.",
        "Found and checked 10 core papers.",
        "Compared when each method decides to retrieve.",
        "Undone: the grouping obscured differences in evaluation.",
        "Checked datasets and evaluation settings across 18 papers."
      ],
      "swarmTitle": "How do agents know when to retrieve?",
      "members": [
        "Find proactive retrieval papers",
        "Compare retrieval triggers",
        "Review evaluation methods",
        "Trace related work"
      ],
      "posts": [
        [
          "Find proactive retrieval papers",
          "Finding",
          "The papers use different signals to anticipate an information need."
        ],
        [
          "Lead",
          "Note",
          "Record the task and trigger alongside each paper."
        ],
        [
          "Compare retrieval triggers",
          "Finding",
          "Some methods retrieve on uncertainty; others anticipate a future question."
        ],
        [
          "Review evaluation methods",
          "Question",
          "Which evaluations measure the timing of retrieval?"
        ]
      ]
    }
  },
  "gitFiles": [
    {
      "name": "total.ts",
      "dir": "src/checkout",
      "plus": 4,
      "minus": 7,
      "lines": [
        ["","","","@@ -1,12 +1,9 @@","h"],
        ["1","1","","import type { Cart } from '../cart';"],
        ["2","2","",""],
        ["3","","−","/** The cart's total in cents: items, then the discount, then tax. */","del"],
        ["","3","+","/** The cart's total in cents, rounded once at the end. */","add"],
        ["4","4","","export function total(cart: Cart, taxRate: number): number {"],
        ["5","5","","  let sum = 0;"],
        ["6","","−","  for (const item of cart.items) {","del"],
        ["7","","−","    const line = item.price * item.qty * (1 + taxRate);","del"],
        ["8","","−","    sum += Math.round(line);","del"],
        ["9","","−","  }","del"],
        ["10","","−","  if (cart.discount) sum -= Math.round(sum * cart.discount);","del"],
        ["11","","−","  return sum;","del"],
        ["","6","+","  for (const item of cart.items) sum += item.price * item.qty;","add"],
        ["","7","+","  if (cart.discount) sum *= 1 - cart.discount;","add"],
        ["","8","+","  return Math.round(sum * (1 + taxRate));","add"],
        ["12","9","","}"]
      ]
    },
    {
      "name": "total.test.ts",
      "dir": "src/checkout",
      "plus": 8,
      "minus": 0,
      "lines": [
        ["","","","@@ -12,3 +12,11 @@","h"],
        ["12","12","","describe(\"total\", () => {"],
        ["","13","+","  it(\"rounds once after discount and tax\", () => {","add"],
        ["","14","+","    expect(total(cart, 0.08)).toBe(973);","add"],
        ["","15","+","  });","add"],
        ["13","16","","});"]
      ]
    }
  ],
  "experimentRuns": [
    {
      "seed": 1,
      "score": "0.431",
      "color": "var(--viz-1)"
    },
    {
      "seed": 2,
      "score": "0.433",
      "color": "var(--viz-2)"
    },
    {
      "seed": 3,
      "score": "0.435",
      "color": "var(--viz-3)"
    }
  ],
  "draft": "We walked around the pond in the afternoon. A red paper boat drifted between the reeds and lily pads. The water was still except for a few ripples.",
  "latexSource": "For a query $q$, we retrieve candidate documents from the index and retain a candidate $d$ when its retrieval score meets the threshold:\n\n\\[\n  s(q,d) \\geq \\tau .\n\\]\n\nRetained candidates are passed to the downstream reranker.",
  "latexUnresolved": "Retained candidates are passed to the downstream reranker.",
  "latexResolved": "The threshold $\\tau$ is selected on a development set to balance recall and candidate-set size before downstream reranking.",
  "draftBefore": "The water was still except for a few ripples.",
  "draftAfter": "Gentle ripples moved across the otherwise still water.",
  "videoClips": [
    {
      "start": 0,
      "title": "The Big Bang"
    },
    {
      "start": 7,
      "title": "The Milky Way"
    },
    {
      "start": 15,
      "title": "The Earth and the Moon"
    }
  ]
};
