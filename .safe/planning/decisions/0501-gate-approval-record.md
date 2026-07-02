---
id: 0501-gate-approval-record
area: gate
raised_by: plan-gate
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: safe-approvals-json
chosen: safe-approvals-json
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [g1, g2, g3]
artifact: null
options:
  - key: safe-approvals-json
    label: One .safe/approvals/<id>-<slug>.json per milestone, written only via safe-write.mjs
    tradeoff: One new safe dir, but git-audited, restart-proof, machine-checkable (matches locks/), and single-writer clean
  - key: milestone-frontmatter
    label: approved_by fields appended to the milestone document's own frontmatter
    tradeoff: Zero new dirs, but mutates the planner's artifact, can't hash-bind to its own content, and plan_source may live outside the safe
  - key: agent-file
    label: An approval block inside agents/<id>.json
    tradeoff: No new files, but breaks the sole-writer-is-that-agent invariant for every post-boot approval write
---
## Decision
Where is the human ready-to-build approval durably recorded?

## Why this matters now
Every enforcement point (bootstrap, wave launch, Peasant gate) and comms' green-tick delivery read this location; it must be fixed before g2/g3.

## Recommendation & assumption (planning proceeds under this)
`.safe/approvals/<id>-<slug>.json` in the git tier — audit-per-commit, survives restarts by construction, single writer = the human (via the printed one-liner or a Threadmill relay of an explicit human approval).
