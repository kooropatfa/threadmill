---
id: 0203
area: brain-bridge
status: confirmed
recommended: ask-once-per-run-default-yes
chosen: ask-once-per-run-default-yes
confirmed_by: user (batch review)
affects_milestones: [m-bb2]
---

## Question

Does shipping the distillate to the Brain happen automatically, or does Threadmill ask the user first?
(Note: opening a Brain PR touches a shared knowledge repo and the human who lands PRs — not a silent
internal write.)

## Options

- **ask-once-per-run-default-yes** (recommended): at run end (when a Brain is bound), show the user the
  distillate and ask one yes/no — "ship this run's learnings to <brain> as a capture PR?" — defaulting to
  yes. One prompt per run, never per scr. Tradeoff: one interaction at run end; trivial, and it keeps the
  human in control of what enters their curated Brain.
- **fully-automatic**: open the PR with no prompt whenever a Brain is bound. Tradeoff: writes into a
  shared, human-curated repo without consent; the user's working agreement is that they OPEN Brain PRs
  deliberately — silent auto-PRs violate the spirit even though they never auto-merge.
- **fully-manual**: only on explicit "add to brain". Tradeoff: same as 0202's manual-only — defeats
  automatic self-improvement; already covered by the existing manual flow.

## Recommendation

Pick **ask-once-per-run-default-yes**. It honors the global agreement ("I open Brain PRs; a human lands
them") by keeping a human in the loop, but makes the default frictionless. The ask is a run-end gate, not
a mid-run blocker. The whole behavior is gated on a Brain being bound (m-bb2 / `plan-brain-bootstrap`).
