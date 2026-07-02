---
id: th1
slug: throttle-knob-schema
owns:
  - skills/threadmill/references/field-yml-schema.md
  - skills/threadmill/references/ledger-protocol.md
depends_on: []
done_when: "Reading field-yml-schema.md and ledger-protocol.md alone, a fresh Threadmill session can state the knob name, its three value cases (int cap / 0 unlimited / absent ask-once-recommend-3), where run.json records it (waves.max_parallel), and why a capped-out queue is never a deadlock."
---
## Scope
Document the throttle. field-yml-schema.md: add `multi_agent.max_parallel` — int ≥1 caps concurrently-launched Peasants; 0 = unlimited (today); absent = ask once at wave 0 recommending 3, then persist (brain.choice ask-once pattern, decision 0701); fresh profiles seed 3. run.json: add `waves.max_parallel`, copied from field.yml at wave 0; absent in an older run.json = unlimited. Wave numbering stays DAG-level (decision 0703) — the cap only times launches. ledger-protocol.md: note the field, and that capped-out idle agents never enter the wait-for graph.

## Out of scope
- Runbook enforcement wording in launch-modes.md and the resume skill (th2)
- Any `bin/` tooling changes — no scheduler binary; `ledger-write.mjs --run` already folds arbitrary run.json fields
- Panel / ledger-table rendering of a queued state (comms area, optional)
- A `priority:` field in the milestone contract (rejected under decision 0702)

## Expected coordination
- gate: field-yml-schema.md and ledger-protocol.md are also in gate's primary owns (workflow.* / approval sections) — disjoint keys, same files; synthesis merges the edits or sequences the milestones
- Legacy alias to document: readers treat a top-level `concurrency_cap` (the Hooper run's hand-rolled improvisation) as `waves.max_parallel` when the canonical field is absent
