---
id: f5
slug: context-fill-auto
depends_on: []
owns:
  - skills/threadmill/bin/safe-beat.mjs
done_when: after N ordinary beats (no --report-fill flag), /api/agent/beats?id=X series has N points (was []), and a beat still exits 0 when the report subprocess fails.
---
## Scope
Make the per-agent context-fill chart fill itself. Today `safe-beat.mjs` fires the off-model `panel-metrics.mjs --report` ONLY under the opt-in `--report-fill` flag (safe-beat.mjs:148), which peasants never pass — so `/api/agent/beats` returns `series:[]`. Remove the gate: fire the same non-fatal off-model report on EVERY beat (D5), so the series grows on the ordinary heartbeat. Keep `--report-fill` as a no-op alias (0501) so a peasant still passing it doesn't hit unknown-arg. Confirmed cheap: off-model, no git/network.

## Done when
After N plain beats, `/api/agent/beats?id=X` series has N points (was `[]`); a beat exits 0 even if the report subprocess fails.

## Out of scope
- Changing panel-metrics.mjs itself.
- Changing the beat cadence.
- The chart frontend.
- /api/agent/beats (F4-adjacent consumer; not edited here).
- beats-dir resolution.

## Expected coordination
Fully independent (depends_on []). Feeds the `<id>.metrics.jsonl` series that /api/agent/beats already reads — no shared edit with F4.
