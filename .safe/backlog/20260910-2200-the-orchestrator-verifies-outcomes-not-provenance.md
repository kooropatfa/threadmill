---
id: 20260910-2200-the-orchestrator-verifies-outcomes-not-provenance
title: The orchestrator verified that work LANDED, never that the author's commit did — and never closed its own tickets
status: fixed
fixed_by: cb7
priority: high
type: bug
created: 2026-09-10T22:00:00Z
updated: 2026-09-10T22:05:00Z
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

---

## Fixed by `cb7` (run `close-the-books`) — contract, not code

Both gaps were the orchestrator's, and both are now stated in the contract the next orchestrator
reads. No tool enforces either; a later run may gate them.

**Gap 1 — provenance.** `references/launch-modes.md` → *Collecting a milestone — assert PROVENANCE,
and stamp the tickets it closed* (§1), reached from the wave runbook's step 2, which now names
flipping `done` as the collection step. It states the three rules this ticket asked for:

- a milestone whose job is to land an existing PR carries
  `git merge-base --is-ancestor gh/<branch> HEAD` in its own `done_when` — in `done_when` and nowhere
  else, so the Peasant reads the merge-or-reimplement decision before it starts and the orchestrator
  re-runs one command on the collected tree instead of interpreting the word "landed";
- a Peasant that intends to REIMPLEMENT rather than merge says so in its report, in those words, with
  the reason, BEFORE the collection;
- a reimplementation is closed as superseded-by-implementation with the evidence, never as merged,
  because GitHub cannot auto-close a PR whose commits are not ancestors.

The #41 timeline is carried with it, including why the window closes: `+68/-157` had already
rewritten the region, so a late merge would have conflicted and reintroduced the pre-library shape.

**Gap 2 — the stamp.** Same section, §2: verify on the collected tree, stamp
`status: fixed` + `fixed_by:` + evidence, tick `<SAFE>/checklist.md` — **one commit**, staged
together so the two can never disagree. It says explicitly that `tracked_by:`/`fixed_by:` binds the
collector and not only incoming reports (the exact way `open-pr-repair` failed to apply its own
rule), and that a ticket which cannot be stamped at collection is a scoping signal — its milestone's
`done_when` never covered it — rather than a deferral. The PR #47 precedent is carried verbatim.

**The record side.** `references/handoffs.md`'s STATUS contract now names an unstamped closed ticket
a **resume hazard**, because a successor's first act is to triage from `<SAFE>/backlog/`. STATUS
gained `Backlog stamped through:` so a successor can read whether the stamping happened; the
Review & backlog table is scoped to verdicts and DEFERRED work only.

**Why, stated plainly, in both files:** neither gap cost correctness. Both cost *truth about state* —
the one thing the record exists to hold. The entire argument for a git-backed safe is that a later
reader trusts it without reconstructing the session, and a stale `open` and a mis-attributed close
are exactly the two ways that trust is spent.

### Evidence

- `skills/threadmill/references/launch-modes.md` — commit `d28c5f5`, +75/-1: new
  `### Collecting a milestone` with `#### (1)` and `#### (2)`, plus the step-2 pointer.
- `skills/threadmill/references/handoffs.md` — commit `b979901`: STATUS `Backlog stamped through:`,
  the resume-hazard note in the shape's rules, the Review & backlog scoping comment.
- Branch-model threading with `cb5` (same wording, `safe-protocol.md` → *Where the safe lives*):
  commits `2eae438` (launch-modes) and `b947fcb` (handoffs); thread
  `2026-09-10-2157-cb7-asks-cb5-branch-model-pointer-wording`.
- Gate: `node skills/threadmill/bin/selftest.mjs` → exit 0, four PASS (safe-selftest 112/112,
  panel-selftest 78, panel-config, scr-audit 34/34) — identical to the pre-change baseline measured
  on the same tree. Run it unsandboxed; sandboxed, panel-selftest cannot bind a loopback port and
  the aggregate reports COULD-NOT-RUN / exit 2.
- This stamp and `cb7`'s checklist tick are in ONE commit — rule (2) applied to its own ticket.

### Not closed by this milestone

`20260910-1617-branch-model-drift-in-five-unowned-documents` stays **open**. `cb7` fixed only the
three `handoffs.md` lines that ticket names (`:48`/`:74`/`:78`) plus the two `launch-modes.md` lines
`fc5` left; `docs/feature-catalog.md`, `confer-protocol.md`, `field-yml-schema.md`, `remediation.md`
and the `threadmill-*` skills are `cb5`'s. Per the rule above, the milestone that lands the rest
writes that ticket's `fixed_by:` — not this one.
