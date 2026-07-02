---
id: 0603-anchor-out-of-doc-default
area: anchor
raised_by: plan-anchor
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: defer-backlog
chosen: defer-backlog
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [a1, a2]
artifact: null
options:
  - key: defer-backlog
    label: Out-of-doc work → ONE decision file, recommended defer; on confirm, a `<SAFE>/backlog/` ticket in the existing self-remediation shape
    tradeoff: conservative — nothing ships unordered ("more features than ordered" cannot recur); the finding is never lost; reuses two existing shapes, zero new schema
  - key: recommend-add
    label: Decision file recommending "add to plan", pending batch confirm
    tradeoff: keeps momentum but planners keep scoping under the addition — re-invites the scope creep the meeting banned
  - key: drop
    label: Planner drops out-of-doc ideas silently
    tradeoff: purest scope discipline but loses genuinely valuable findings with no record
---
## Decision
When a planner finds valuable work NOT traceable to the source doc, what is the default disposition?

## Why this matters now
a1 embeds this rule in the brief template and a2 in the must-NOT list; the recommended default decides what planners scope under meanwhile.

## Recommendation & assumption (planning proceeds under this)
defer-backlog: never a silent milestone; the decision queue is the only add-path, defer is the default, and planning proceeds WITHOUT the out-of-doc work.
