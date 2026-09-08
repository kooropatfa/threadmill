---
id: 1102-dispatch-contract-bookkeeping-provenance
area: dispatch-contract
raised_by: planner-finisher
created: 2026-07-13T00:00:00Z
status: confirmed
recommended: include-in-rc3
chosen: include-in-rc3
confirmed_by: planner (provenance formalization of P4-reviewed scope; surfaced for confer + user visibility)
confirmed_at: 2026-07-13T00:00:00Z
affects_milestones: [rc3]
artifact: null
options:
  - key: include-in-rc3
    label: Dispatch-time agents/<id>.json stamping + SAFE_BEATS_DIR pass-through stay in rc3's scope with this decision as their provenance
    tradeoff: the work was in the P4 plan and P6 synthesis the user reviewed; §8.1/§8.2 (panel liveness) functionally depend on it (rg1's e2e names it as a hard prerequisite); recommended
  - key: defer-to-backlog
    label: Strip both items from rc3, file a ticket
    tradeoff: honors the strict out-of-doc default, but leaves rg1's chat e2e (§8.1, in-spec) failing — Peasants stay invisible to the panel exactly as in the 2026-07-01 incident
---
## Decision
rc3's scope items (a) dispatch-time `agents/<id>.json` stamping (status=working + worktree + branch) and (b) `SAFE_BEATS_DIR=<local_beats_dir>` on every dispatch are not literally traceable to §3.2/§10.3 — the anchored-plan contract requires out-of-doc work to carry a decision-queue entry instead of being silently planned. This entry is that record.

## Why this matters now
The finisher's altitude review flagged the citation gap (sanity-gate point 8). The items are a real repair with live evidence: docs/handoffs/2026-07-01-confer-plan-panel.md:37 records the peasant-visibility fix, and rg1's §8.1 chat e2e depends on dispatch exporting SAFE_BEATS_DIR + status=working (its Expected coordination names the thread `beats-dir-dispatch`). §8's comms surface is in-spec; the dispatch contract is the only lane that can carry the write side.

## Disposition
`include-in-rc3`. Grounds: §3.2 (the dispatch step this bookkeeping rides), §8.1/§8.2 (the in-spec panel liveness that consumes it), and the recorded 2026-07-01 fix. Formalized at the plan finisher (2026-07-13) — the scope itself was present in the P4 drafts and P6 synthesis; this file adds the missing provenance record, flagged for the confer round and the user's visibility rather than silently assumed.
