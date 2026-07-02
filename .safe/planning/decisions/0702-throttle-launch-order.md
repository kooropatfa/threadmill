---
id: 0702-throttle-launch-order
area: throttle
raised_by: plan-throttle
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: id-order
chosen: id-order
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [th2]
artifact: null
options:
  - key: id-order
    label: Natural-sorted milestone id, ascending (m2 before m10)
    tradeoff: Zero new schema, human-predictable, the planner's numbering already encodes intended build order; ignores DAG fan-out
  - key: unblock-most
    label: Most direct dependents first, id-ascending tie-break
    tradeoff: Better throughput (unblocks more downstream work per slot); harder for a human to predict, a two-key rule instead of one
  - key: priority-field
    label: Optional `priority:` in milestone frontmatter
    tradeoff: Explicit planner control; touches the milestone contract + bootstrap-agents.mjs parser and couples into the anchor area's contract ownership
---
## Decision
When the DAG-ready set exceeds the free slots under the cap, which agents launch first?

## Why this matters now
The order must be a pure function of committed data — a resumed successor Threadmill and the watching user must predict the same next launch (the deadlock-victim rule sets this house style).

## Recommendation & assumption (planning proceeds under this)
id-order: natural numeric-aware ascending sort over milestone ids — simplest deterministic rule, no schema change, planner numbering is the priority signal; th2's runbook is written under this.
