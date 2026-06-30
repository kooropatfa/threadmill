---
id: f2
slug: panel-reads-and-fleet-baton
depends_on:
  - f1
  - f8
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-metrics.mjs
done_when: The dashboard reads the record from the `_safe` worktree on the `safe` branch attached to the correct run, the `_safe` phantom-skip is flipped, and the save-baton fires fleet-wide (all live Peasants) as well as per-Peasant.
---
## Scope
Two panel changes on one file plus its metrics. (a) Read the record from the `_safe` worktree on the `safe` branch (0103-A): flip the phantom-run skip at threadmill-panel.mjs:259 so `_safe`/`.safe/` IS the record, attached to the run keyed by run.json's feature worktree/branch — never surface `_safe` as a run; reuse `rowsFromAgentFiles`/`scanAgents` verbatim. (b) Generalize the save-baton (apiCompact path) from per-Peasant to fleet-wide broadcast, keeping the single-id baton.

## Done when
The dashboard reads the record from the `_safe` worktree on the `safe` branch attached to the correct run, the `_safe` phantom-skip is flipped, and the save-baton fires fleet-wide as well as per-Peasant.

## Out of scope
- The wire-level fan-out + Peasant receive/ack contract (f8 owns ledger-write.mjs).
- The SKILL.md going-down instruction (f5).
- The safe-branch write path itself (f1).
- Reading via `git show` (rejected — 0103-A keeps plain fs reads).

## Expected coordination
Consolidates m-sb2 (panel reads safe-branch) + m-bs3 (fleet baton) — both owned threadmill-panel.mjs, now one owner. Depends on f1 (the `_safe`/`safe` record path) and f8 (the broadcast wire the baton triggers).
