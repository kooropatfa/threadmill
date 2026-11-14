---
id: 0502-lifecycle-pr53-mid-run-retirement
area: lifecycle
raised_by: plan-lifecycle
created: 2026-11-14T00:05:00Z
status: superseded
recommended: fold-in
chosen: merged-into-0002
confirmed_by: planner (batch-review simplification)
confirmed_at: 2026-11-14T00:50:00Z
affects_milestones: [life1, life2]
artifact: areas/lifecycle/artifacts/end-of-run-sections.md
options:
  - key: fold-in
    label: Park each finished Peasant's folder as soon as its PR lands; close #53
    tradeoff: folders go during the run, not only at its end, each one with its restore line; #53's disk check before a new worktree is kept as one sentence; about two extra test cases; you close #53 yourself; recommended
  - key: end-only
    label: Folders go only when the whole run ends; close #53
    tradeoff: least work; a long run still keeps every folder until its last PR lands - the case #53 measured (155 worktrees, 174 GB, 116 MB free)
---
## Decision
When one Peasant's PR lands in the middle of a run, should its folder be parked right away, as your open PR #53 asks, or only when the whole run ends?

## Why this matters now
PR #53 ("Retire Peasant workspaces when their PR lands; check disk before creating one") has been
open since 2026-09-15. Checked read-only on 2026-11-14: open, not merged, head branch
`worktree-reclaim`, two files (`skills/threadmill/SKILL.md` +4, a field report under `docs/bugs/`).

It overlaps `life1`, which parks a run's folders only at the end of the run. If both merged, the
skill would teach two different ways to remove a Peasant's folder. Two things in #53 as written
are risky or ineffective:

- It removes the folder with `git worktree remove` once `git status` is empty. `git status` does
  not show ignored files, and that command deletes them: `.env`, keys, local notes. Parking copies
  them aside first and can bring the folder back.
- Its second check (no commits ahead of the base branch) almost never passes when PRs land by
  squash, as they do in familyhub, so the rule would rarely fire there.

The idea itself is sound and it is about your first problem, disk: a fifteen-milestone run holds
fifteen folders until its last PR lands.

## Recommendation & assumption (planning proceeds under this)
`fold-in`. The end-of-run command gets a one-member form: when the orchestrator sees a Peasant's
PR merged and its record says done, it parks that one folder - the same checks, the same restore
line, the branch kept. #53's second idea, checking free disk before creating a worktree, becomes
one sentence in the skill pointing at `/t-w`. You close #53 with a pointer to this plan (agents do
not close your PRs). Cost: two test cases and part of one mutation in `life1`, two sentences in
`life2`. A folder whose Peasant session ended minutes ago may still be refused for a while
(lifecycle thread T5); the end-of-run sweep catches it.

Not raised here, for the orchestrator: open PR #60 (planning skill, 2 files) and open PR #63
(rewrites `SKILL.md` into a router and touches `safe-protocol.md`, `selftest.mjs`,
`safe-selftest.mjs`, `generate-aliases.mjs` and the planning skill) edit files this plan edits.
They change merge order, not what you see.

## Resolution (2026-11-14)
Superseded: merged with `0303` into `0002-planner-when-finished-folders-go`. Option
`merge-53-first` dropped as unsafe (`git worktree remove` deletes ignored `.env` files and keys).
PRs #60 and #63 are a merge-order note for the orchestrator, carried in `synthesis.md`.
