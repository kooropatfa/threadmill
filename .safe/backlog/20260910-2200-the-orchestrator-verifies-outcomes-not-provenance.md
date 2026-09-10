---
id: 20260910-2200-the-orchestrator-verifies-outcomes-not-provenance
title: The orchestrator verified that work LANDED, never that the author's commit did — and never closed its own tickets
status: open
priority: high
type: bug
created: 2026-09-10T22:00:00Z
updated: 2026-09-10T22:00:00Z
cites: ["run:open-pr-repair", "run:finish-the-class"]
---
# Two collection-time gaps, both the orchestrator's, both found after the fact

## 1. Provenance was never checked, only outcome

Across sixteen collections in `open-pr-repair` the orchestrator verified, every time, that the
*behaviour* had landed — greps, line numbers, a green aggregate. It never once ran
`git merge-base --is-ancestor <author-branch> HEAD`.

For six of the seven PRs that did not matter, because their Peasants **merged** the author's branch.
For **#41** it did: `rl2` reported *"#41 landed on that ladder"*, which the orchestrator read as
*merged* and which meant *reimplemented*. The behaviour was on the run branch; the author's commit
`70d5fcd` was not. GitHub therefore could not auto-close #41 as *merged*, and by the time this was
noticed the region had been rewritten (`+68/-157`) so a late merge would have conflicted and
reintroduced the pre-library shape.

The author still got a precise superseded-by-implementation close with the evidence. But the choice
between *merge the author's commit* and *reimplement* was made silently by a Peasant, discovered by
the orchestrator only after `main` had moved, and it is the difference between an author keeping
their commit and not.

**Fix:** collection asserts provenance, not just outcome. When a milestone's job is to land an
existing PR, `git merge-base --is-ancestor gh/<branch> HEAD` is part of its `done_when`, and a
Peasant that intends to reimplement instead of merge says so in its report *before* the collection.

## 2. `fixed_by:` was locked as a rule and then not applied by the party that owed it

`open-pr-repair` locked the constraint: *a report may carry `tracked_by:`; only the milestone that
actually merges the fix writes `fixed_by:`.* It was applied correctly to the incoming reports.

It was **not** applied to the run's own output. `finish-the-class` closed ten backlog tickets in
code, was collected, gated, merged as PR #47 — and every one of those ten tickets still read
`status: open` afterwards, because closing them was nobody's `done_when` and the orchestrator did not
do it either. They were stamped a run later, by hand, after re-verifying each against `main`.

A backlog whose `status` lags the code is worse than no status: the next run triages from it and
re-plans work that is already merged. This run nearly did.

**Fix:** stamping the tickets a milestone closes is part of collecting it, with the same evidence
discipline as the code gate — verify on the collected tree, then stamp, in the same commit as the
checklist tick. If a milestone's tickets cannot be stamped at collection, that is a signal its
`done_when` did not actually cover them.

## Why this is priority-high

Neither cost correctness. Both cost *truth about state* — the one thing the record exists to hold.
The whole argument for a git-backed safe is that a later reader can trust it without reconstructing
the session. A stale `open` and a mis-attributed close are exactly the two ways that trust is spent.
