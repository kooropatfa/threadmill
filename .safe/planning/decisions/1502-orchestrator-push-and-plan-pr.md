---
id: 1502-orchestrator-push-and-plan-pr
area: orchestrator
raised_by: planner
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: push-branch-and-open-plan-pr
chosen: push-branch-and-open-plan-pr
confirmed_by: user (batch review 2026-09-09)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: []
options:
  - key: push-branch-and-open-plan-pr
    label: Push `planning/open-pr-audit` and open a PR carrying the audit, the confer record and the milestones
    tradeoff: "The record stops being one-machine-deep and becomes reviewable by a human or a teammate's agent. `promote: ask-each-time` still governs the merge, so nothing reaches `main` without an explicit go-ahead. Cost: the plan becomes public in the repo before it is executed — which is the point. Recommended, and confirmed by the user."
  - key: local-only
    label: Keep everything local
    tradeoff: "Zero outward action. The record is committed and survives a restart or crash, but not the loss of this machine, and no one else can see or review it. Contradicts the stated reason the safe exists."
  - key: push-without-pr
    label: Push the branch as a backup, open no PR
    tradeoff: "Durability without the review invitation. Cheapest safe option, but nobody is asked to look, so the plan gets no second human read before execution."
---
## Decision
`field.yml` sets `safe.push: true`, which would mirror every git-tier fold straight to `gh/main`. This
run disabled it (`SAFE_PUSH=0`) throughout, so nothing has left the machine. What happens now?

## Why this matters now
`safe.push: true` combined with a mirror target of the base branch means the default behaviour is to
write planning commits directly to `main` — an outward action nobody in this run authorised. The
override was deliberate and every staged write in this plan used it. This decision records the
authorised exit path: push the *branch*, open a PR, and leave the merge to a human.
