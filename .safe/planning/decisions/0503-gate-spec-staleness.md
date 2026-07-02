---
id: 0503-gate-spec-staleness
area: gate
raised_by: plan-gate
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: hash-bind-stale
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [g1, g2, g3]
artifact: null
options:
  - key: hash-bind-stale
    label: Each approval entry carries the sha256 of the milestone doc it approved; any later spec edit auto-stales that tier and forces a re-ask
    tradeoff: Strictest possible "human approved THIS spec" guarantee, at the cost of re-approval after even cosmetic edits
  - key: id-sticky
    label: Approval binds to the milestone id; spec edits after approval do not invalidate it
    tradeoff: No re-approval friction, but an AI could materially amend a spec after the tick — exactly the failure mode the meeting banned
---
## Decision
Does an approval survive edits to the milestone document made after it was granted?

## Why this matters now
It defines the `spec_sha` field's semantics (g1), bootstrap's sha-stale warning (g2), and the launch-time stale check (g3).

## Recommendation & assumption (planning proceeds under this)
Hash-bind: an approval counts only while the doc's sha256 matches; a mismatch flips the record to `stale`, the Threadmill escalates and re-asks — never starts the Peasant.
