---
id: cs7
slug: an-estimated-zero-is-unknown
area: context-fill
depends_on: []
owns:
  - skills/threadmill/bin/panel-metrics.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/panel/**
  - skills/threadmill/bin/panel-selftest.mjs
  - skills/threadmill/SKILL.md
done_when: A metrics series row keeps its `estimated` flag end to end, so an agent whose newest point is an estimated zero renders as unknown (never a confident 0% that clears a CRIT alert); safe-beat's fill-signal behaviour and every contract statement about it agree; safe-beat refuses AGENT_ID=traktor exactly as safe-write does; the per-Peasant save baton and --broadcast-save deliver the same /threadmill-scr instruction; the run-level fill alert renders for a run whose detail was never fetched and for a stopped run — each pinned by a panel-selftest or safe-selftest assertion that is red against main@34a850f.
cites:
  - "backlog:20260812-0200-code-review-remaining — the five fill-chain items"
  - "decision:1404"
---
## Scope

Five findings from the 2026-08-12 high-effort review, all on the context-fill chain. The first is the
highest-value item left in the whole backlog.

- **`estimated` dropped.** panel-metrics series rows drop the flag, so decision 1404's "an estimated
  zero is UNKNOWN" is inert on real data: an agent at 96% that gets one `--report` without `--fill`
  renders a confident 0% and its CRIT alert disappears. panel-selftest passes only because its fixture
  hand-writes a shape production never emits — fix the fixture to production's shape too.
- **`hasFillSignal`.** safe-beat's gate contradicts its own comment, SKILL.md and peasant-comms.md,
  which promise every beat grows the series. Either the gate goes or the contract changes — choose,
  and make all of them agree (SKILL.md is yours; thread cs6 for peasant-comms.md).
- **`AGENT_ID=traktor`.** safe-beat accepts it while safe-write refuses it, so a session on the old id
  looks live to the panel while every git-tier write it attempts dies.
- **Two instructions for one intent.** The per-Peasant baton delivers a chat-worded line;
  `--broadcast-save` writes the `/threadmill-scr` form.
- **The run-level alert** cannot render for a run whose detail was never fetched, and completed/dead
  sections collapse by default — a ≥95% agent in a stopped run never raises it.

Re-verify each item FIRST.

## Out of scope

- The auto-nudge at the fill threshold — cs9's, in wave 3, after you release `panel-metrics.mjs`.
- `safe-table.mjs` rows (cs2 carries the metrics point onto rows).
- The beat cadence and the beacon schema.
- `bin/lib/**` — import it, never edit it.

## Expected coordination

cs2 will read the series row shape — publish it on a thread to cs2 once `estimated` is carried.
panel-selftest picks its own port; never assume a fixed one. `safe-selftest.mjs` is in nobody's
`owns`: suffixed block, distinct region, never the file tail, never a total count (decision 1802).
