---
id: 1503-orchestrator-run-base-branch
area: orchestrator
raised_by: planner
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: planning-branch-is-the-run-base
chosen: planning-branch-is-the-run-base
confirmed_by: planner (orchestrator ruling, /code-review finisher)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca1-land-37-on-integration, ca3-confer-docs-truthful, ca4-claude-round-live-proof]
options:
  - key: planning-branch-is-the-run-base
    label: The run's base is `planning/open-pr-audit`; one PR from it to `main` is the single promote gate
    tradeoff: "Solves both blockers at once. Peasants branch off a base that ALREADY CARRIES the plan, its artifacts and its threads — none of which exist on `main` — so every `read the artifact` instruction resolves. And `ca1` can be collected normally (the model stamps `done` at collection) without #37 reaching `main`, because collection lands on the run branch, not on `main`. The honesty guarantee moves to where it is actually enforceable: `ca3` (wave 3) writes the label `ca4`'s verdict earned, and only then does a human merge the run PR under `promote: ask-each-time`. Precedent: PR #35 carried an entire 31-milestone run this way. Cost: a long-lived branch and one large PR. Recommended."
  - key: land-plan-to-main-first-then-run-on-main
    label: Merge the plan PR to `main`, then run with `base_branch: main`
    tradeoff: "Keeps PRs small and the plan reviewable on its own. But it re-opens blocker 2 with no fix: `launch-modes.md:76-77` collects a peasant by merging into base and `:128` stamps `done` at collection, so `ca1` collecting into `main` puts #37 on `main` in wave 2 — before `ca4` has run a single live round. That is precisely the locked constraint and decision 1800's gate. Rejected."
  - key: separate-integration-branch-for-ca1-only
    label: Give `ca1` a private integration branch that is never collected
    tradeoff: "Closest to the original wording. But a milestone that is never collected never flips to `done`, and `ca2`, `ca3`, `ca4` and `pn1` all gate on `ca1` — four milestones would never launch. The peasant model has no 'collected but not promoted' state. Rejected as unexpressible."
---
## Decision
Two blockers surfaced in the `/code-review` finisher, and one ruling closes both. What is the run's
base branch?

## Blocker 1 — the plan does not exist where the Peasants would look
`.safe/planning/` on `main` still carries the **v8** milestone set (`ra0`…`rg4`) and the previous
run's seven areas. This run's 16 milestones, four area briefs, five artifacts and six threads live
only on `planning/open-pr-audit`. A Peasant dispatched against `main` would find none of them, and
`bootstrap-agents.mjs .safe/planning/milestones` run from the main clone would seed **the old 25**.
Decision 1502 authorised pushing the branch and opening a PR; it never said the plan had to LAND
before bootstrap, and Wave 0's ordered list never merged it.

## Blocker 2 — "integration branch, never `main`" is not expressible
The locked constraint says #37 lands on an integration branch and is not promoted to `main` until one
real `--with claude` round is recorded. But `references/launch-modes.md:76-77` collects a peasant by
merging its branch into the base, and `:128` stamps `done` **at collection**. `ca2`, `ca3`, `ca4` and
`pn1` all gate on `ca1` being `done`. So the original wording forced a choice between promoting #37
early and never launching four milestones.

## Why this ruling closes both
Making the run's base the planning branch means collection is safe (nothing reaches `main` by
collecting) and the plan is present (the base carries it). The promote gate moves to the one place a
human already stands: the run PR, under `promote: ask-each-time`. `ca3` runs in wave 3, after `ca4`
reports, so the label is written **before** any human is asked to merge.

## What this obliges
- Wave 0 sets `run.json.base_branch` to `planning/open-pr-audit` as part of `.safe` hygiene — the
  same field that currently names the dead `repair/comprehensive` and that already refused a write
  during planning.
- The locked constraint's wording changes from "integration branch" to "the run branch; `main` only
  via the run PR, after `ca3`".
- No milestone changes owner or scope.
