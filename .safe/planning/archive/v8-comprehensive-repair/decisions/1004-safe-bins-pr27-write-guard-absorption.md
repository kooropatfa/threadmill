---
id: 1004-safe-bins-pr27-write-guard-absorption
area: safe-bins
raised_by: planner
created: 2026-07-11T03:20:00Z
status: confirmed
recommended: absorb-into-B
chosen: absorb-into-B
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rb2-ownership-classifier, rb4-safe-push-impl, rb5-selftest-coverage, rf3]
artifact: null
options:
  - key: absorb-into-B
    label: Fold PR #27's fixes 1+2 into rb2/rb4 done_when; merge the RFC doc verbatim (clean, doc-only); fix 3 → rf3 backlog ticket
    tradeoff: the write-side guard is the natural consumer of the 1001 classifier and rb4 already restructures safe-write's commit/push tail; zero new milestones; recommended
  - key: new-milestone
    label: Add a dedicated rb6 write-guard milestone
    tradeoff: cleaner attribution but serializes behind rb2+rb4 anyway and duplicates their owns
  - key: defer-to-backlog
    label: Ticket the whole RFC for a later run
    tradeoff: leaves a live blocks-fresh-runs bug (hit on familyhub) unfixed by a run whose charter is exactly this repair class
---
## Decision
PR #27 (RFC: Safe cross-branch leak — write-side guard missing, blocks fresh runs; branch
`fix/safe-cross-branch-leak-guard`, doc-only, merge-tree CLEAN vs run branch) arrived after P4.
How does this run absorb it?

## Why this matters now
The RFC's repro is the exact failure class this run repairs (Fix B / inherited run.json): the
read-side resume guard works, but `safe-write.mjs:186-230` (die at 221-222) refuses every write
when an inherited foreign `run.json` sits in the checkout — no write-side guard exists, and the
"fix run.json" escape doesn't stick. Area B is already building the ownership classifier (1001)
and restructuring safe-write's tail (rb4); the guard is their natural consumer.

## Recommendation & normative requirements (confirmed)
`absorb-into-B`, per user directive in chat 2026-07-11 ("przeanalizuj, zainkluduj plan
naprawczy i rob do konca"). Normative requirements folded into B:
- **rb2 (+classifier consumers):** `safe-ownership.mjs` verdicts are the single predicate the
  write path consults; classifier rules per 1001 (unchanged).
- **rb4 (write-side guard, prevent):** before committing `<SAFE>`, safe-write asserts the
  checkout classifies OWNED (via the 1001 classifier); otherwise refuse with the classifier's
  `cd_hint` — symmetric counterpart to the resume-time read guard.
- **rb4 (disambiguate, unblock):** when explicit `LEDGER_BASE`/`SAFE_BASE` disagrees with a
  committed `run.json` that classifies INHERITED (different `base_branch`/`run_id`, or DONE),
  the explicit env wins — treat the record as inherited instead of dying at l.221-222; the
  operator's corrected `run.json` must stick (never restored from the foreign commit).
- **rb5:** selftest cases pin both behaviors (guard refusal + env-wins disambiguation).
- **RFC doc:** merge `pr/27` verbatim onto the run branch at P5 (doc-only, clean) so milestones
  can cite `docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md`.
- **Fix 3 (subtree-scoped Safe + gitignore of foreign subtrees):** exceeds this run's locked
  scope → rf3 files it as a `<SAFE>/backlog/` ticket (area F's format).
