---
id: 0703-throttle-wave-semantics
area: throttle
raised_by: plan-throttle
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: dag-levels
chosen: dag-levels
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [th1, th2]
artifact: null
options:
  - key: dag-levels
    label: waves keep meaning DAG levels (today); the cap only times launches within/across levels
    tradeoff: run.json readers unchanged (ledger-table.mjs renders "wave current/total"; members stays the DAG cache); "wave" no longer equals "launched together" — waves.launched per-agent stamps carry the real chunk timing
  - key: launch-batches
    label: waves become launch batches; every top-up appends a new members key
    tradeoff: waves mirror actual dispatch chunks exactly, but waves.total is unknowable mid-run, the current/total render breaks, and the recompute-from-DAG cache rule stops holding
---
## Decision
With chunked launching, does run.json `waves` keep meaning DAG levels, or become the record of actual launch batches?

## Why this matters now
`waves.members` is contractually a CACHE recomputable from the depends_on DAG, and ledger-table.mjs renders `wave current/total` — batch semantics would break both.

## Recommendation & assumption (planning proceeds under this)
dag-levels: chunking is a launch-timing policy inside the existing wave structure, not a new structure — `waves.max_parallel` sits alongside `current/total/members/launched`, `launched` stamps record when each chunk actually went out, and the cache doctrine survives untouched.
