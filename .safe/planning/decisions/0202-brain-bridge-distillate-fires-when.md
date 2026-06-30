---
id: 0202
area: brain-bridge
status: confirmed
recommended: run-finish-only
chosen: run-finish-only
confirmed_by: user (batch review)
affects_milestones: [m-bb1, m-bb2]
---

## Question

When does the distillate-to-Brain capture fire — only when a run FINISHES (end-of-run ritual), or also
on every `/threadmill-scr` (each mid-run context shed)?

## Options

- **run-finish-only** (recommended): emit the Brain capture once, at run end, from the final accumulated
  distillate. The `## Run distillate` section is still WRITTEN/updated on every scr (so nothing is lost
  across clears), but only the run-end state is shipped to the Brain. Tradeoff: a run abandoned mid-way
  ships nothing — acceptable, abandoned runs rarely carry durable learnings, and the handoff still holds them.
- **also-on-each-scr**: open a Brain PR on every scr. Tradeoff: a long run with many context sheds opens
  many noisy, overlapping PRs into a LOW-write curated store — exactly what the Brain is unfit for; floods
  the human who lands PRs.
- **manual-only**: never automatic; only ship when the user says "add this to the brain". Tradeoff: loses
  the whole point of automatic self-improvement capture; covered already by the existing manual brain flow.

## Recommendation

Pick **run-finish-only**. The distillate ACCUMULATES across every scr (m-bb1 keeps it current and
clear-safe), but it ships to the Brain once, at run end — one clean PR per run, matching the Brain's
low-write curated nature. Pairs with decision 0203 (auto vs ask) for the actual firing.
