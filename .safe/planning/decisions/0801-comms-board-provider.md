---
id: 0801-comms-board-provider
area: comms
raised_by: plan-comms
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: issue-backed
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [c1, c2, c3]
artifact: null
options:
  - key: issue-backed
    label: Issue-backed GitHub Projects — Threadmill speaks the Issues API only
    tradeoff: Zero Projects-scope risk (gh issue + "Closes #N"; columns move via the board's built-in auto-workflows), but column granularity is limited to what those workflows infer.
  - key: projects-native
    label: Drive Projects v2 item fields directly (gh project item-edit)
    tradeoff: Precise column/status control, but fine-grained PATs need the project scope (a known 403 trap) and it adds a GraphQL surface to maintain.
  - key: provider-neutral
    label: Generic board adapter (configurable commands per provider)
    tradeoff: Works beyond GitHub, but heavy config surface and against the zero-dep, gh-only constraint.
---
## Decision
Which board surface does Threadmill integrate with, and how do PRs link to tickets?

## Why this matters now
Jonathan is setting the board up this sprint; the announcement target, pick-up path, and approval-ask location all hang off this choice.

## Recommendation & assumption (planning proceeds under this)
issue-backed: board items are repo Issues; Threadmill uses only Issues-scope `gh` calls plus `Closes #N` in PR bodies, and we ask the board owner to enable the board's auto-add/auto-close workflows.

## Status note (batch review 2026-07-02)
PARKED — user: "na razie pomiń" (skip the board for now). The whole comms transport package
(decisions 0801–0804, milestones c1–c3) waits until the team board exists (Jonathan, ~Monday).
Approval delivery falls back to the terminal until then. Resume = re-invoke /threadmill-pp
(planning resume keys off index.md).
