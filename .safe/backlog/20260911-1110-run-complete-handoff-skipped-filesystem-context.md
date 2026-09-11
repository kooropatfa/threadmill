---
id: 20260911-1110-run-complete-handoff-skipped-filesystem-context
title: "The run-complete handoff shipped without `## Filesystem context`, and nothing gated it"
status: fixed
tracked_by: "cs4"
fixed_by: "cs4"
type: defect
priority: medium
created: 2026-09-11T01:34:37Z
id_note: "the id's HHMM was assigned before the clock was read — `created` is the true time"
updated: 2026-09-11T06:25:58Z
origin: "run:clear-the-shelf · found by /threadmill-resume step 4 on close-the-books' final handoff"
---
# The resume anchor was missing from the one handoff a resume reads first

## Repro

```sh
git show gh/main:docs/handoffs/2026-09-11-close-the-books-run-complete.md | grep -c 'Repo (ABS)'
# 0
```

`references/handoffs.md` makes `## Filesystem context` MANDATORY and FIRST; `/threadmill-resume`
step 4 uses its `Repo (ABS)` bullet as the repo-anchor guard. The final handoff of `close-the-books`
starts at `## STATUS`, so the next resume degraded to "repo anchor unchecked". Degrading is the
designed behaviour and it worked — but the guard that exists to stop a resume writing into the wrong
checkout was silently switched off by the orchestrator's own last write.

## Why nothing caught it

`scr-audit.mjs` already checks the fs-context section — but it only runs on the `/threadmill-scr` path.
A run-end handoff written directly is never audited, and it is exactly the handoff a cold successor
reads first.

## Proposed fix

Make the fs-context check runnable on any handoff (a narrow `scr-audit.mjs` mode, or a documented
invocation of the existing check), and name it in `references/handoffs.md`'s end-of-run step so the
orchestrator runs it before committing the final handoff. Pin with a scr-audit selftest case over a
handoff that lacks the section.

## Out of scope

- Rewriting historical handoffs (they stay as written).
- The resume runbook's degrade path — correct as designed.
- The rest of scr-audit's completeness heuristics.

## Resolution — cs4, run clear-the-shelf (2026-09-11T06:25:58Z)

Fixed by `cs4` (commits `f083eb3` + `d53c03d`), collected at `802fb9e`. Both halves: `--fs-context` runs the Filesystem-context check alone on ANY handoff, and `references/handoffs.md:259` names that invocation in the end-of-run step, to be run before the final handoff is staged. Re-verified ON THE COLLECTED TREE: the `close-the-books` run-complete handoff → `RESULT: FAIL — this handoff cannot anchor a resume`; this run's handoff → `RESULT: PASS`. Red-before: `--fs-context` did not exist (`unknown arg`, exit 3) and main's `handoffs.md` had zero occurrences of `fs-context`.
