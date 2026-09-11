---
id: 20260808-0400-safe-table-rows-carry-no-metrics
title: "safe-table rows carry no metrics, so the panel's fill baton and banner are inert"
status: fixed
type: defect
priority: medium
created: 2026-08-08T04:00:00Z
updated: 2026-09-11T07:15:07Z
tracked_by: "cs2"
fixed_by: "cs2"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "`rg metric skills/threadmill/bin/safe-table.mjs` → 0 hits. Still open."
---
id: bk-safe-table-no-metrics
slug: safe-table-rows-carry-no-metrics
scope: safe-table.mjs builds agent rows with no metrics field, so every consumer that reads
  context fill off a row sees null. This made the panel's 75%/95% context-fill baton and
  banner INERT from the day they shipped — the feature existed, drew nothing, and no test
  caught it because the fixtures never carried a metrics series either.
owns:
  - skills/threadmill/bin/safe-table.mjs
done_when: safe-table rows carry the agent's newest real metrics point (estimated zeros excluded),
  a selftest scenario pins it, and the dashboard's row-first fill path resolves without the
  series fallback.
out_of_scope:
  - The dashboard's own fallback path (rg2 shipped it; it stays as defence in depth).
  - panel-metrics.mjs and how fill is sourced off-model.
  - The beat cadence.
Repro: run safe-table.mjs against a run whose agents have <id>.metrics.jsonl series; inspect the
  emitted rows — no metrics key on any row (safe-table.mjs:217-232). Confirmed by the orchestrator
  independently of the reporting peasant.
Proposed fix: fold the newest non-estimated point of <id>.metrics.jsonl into each row as
  `metrics`, mirroring what the dashboard's agentFillOf now does client-side.
Provenance: found by rg2 during fill-alerts-dashboard. rg2 worked around it inside its own file
  (row-first, series fallback) rather than reaching into safe-table.mjs, which it does not own.

## Resolution — cs2, run clear-the-shelf (2026-09-11T07:15:07Z)

Fixed by `cs2` (`98d31b3`), collected at `b9cbe27`, pinned by `S85c-cs2`. `row.metrics` carries the newest real point of `<beats_dir>/<id>.metrics.jsonl` (newest-first), falling back to the committed `beacon.metrics`, under decision 1404's unknown rule — an estimated ZERO is excluded, an estimated non-zero is carried with its flag — plus `source: "series"|"beacon"`. Exactly the shape cs7 confirmed on thread `2026-09-11-0146`, so the two halves of the fill chain agree by construction rather than by luck.
