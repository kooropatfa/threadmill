---
id: m8
slug: panel-metrics-reporter
owns:
  - skills/traktor/bin/panel-metrics.mjs
depends_on: []
done_when: "node skills/traktor/bin/panel-metrics.mjs --report --fill <0..1> writes beacon.metrics.context_fill to the agent's local beacon so the next git fold publishes it to agents/<id>.json and ledger-table.mjs --json shows beacon.metrics in the agent row — verifiable on a fixture agent without a live run."
---

## Scope
I own a standalone, zero-dependency bin the agent calls in its beat loop to estimate its own context fill and write beacon.metrics (at minimum context_fill 0..1; optionally tokens_used/tokens_remaining/compaction_window) into its agent file via the EXISTING beacon channel — WITHOUT touching production Ledger bins. I define the beacon.metrics contract that the dashboard (m4) renders and the 75/95% thresholds enforce. I own no HTTP, no UI, no YAML engine; I do not edit ledger-run.mjs / ledger-write.mjs / ledger-beat.mjs (I write through their public beacon-fold or the local beacon mirror, not their code).

## Out of scope
- Any HTTP server / SSE / route (m1) and the baton/threshold UI (m4; I only supply the data).
- Editing ledger-run.mjs / ledger-write.mjs / ledger-beat.mjs or any other foreign bin (I write only through the public beacon contract).
- Rendering or the dashboard (m4).
- The actual token measurement from the model API (MVP: estimate / parameter; an exact counter is future).
- Remote / multi-repo aggregation.

## Expected coordination
None (Wave 1 root). Consumer m4 (render + thresholds) and m1 (the /api/compact route) open a thread if they need an extra field in beacon.metrics.
