---
id: m-bs3
slug: panel-save-baton-broadcast
depends_on:
  - m-bs2
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-metrics.mjs
---
## Scope
Generalize the panel save-baton from per-Peasant to fleet-wide. Today `apiCompact`
(threadmill-panel.mjs:1698) delivers `/threadmill-scr` to ONE id at the 75%/95% fill thresholds
(panel-metrics.mjs:3-4). Add a panel-side "broadcast save" affordance that delivers the same exact
command to every currently-live Peasant in the run via the m-bs2 delivery path, so a human (or an
orchestrator-going-down event) sheds the whole fleet's context in one action. The existing
single-id baton stays.

## Done when
The panel exposes a broadcast-save action (button/route) that, given a run, delivers `/threadmill-scr`
to all live Peasant ids through the m-bs2 mechanism and surfaces each one's ack/fill in the table,
verifiable by hitting the route against a two-Peasant run and seeing both receive the command.

## Out of scope
- The orchestrator-side going-down enumeration + clear-gating (m-bs1).
- The delivery mechanism + Peasant receive/ack contract itself (m-bs2 owns it; this only invokes it).
- Changing the 75%/95% fill thresholds or the off-model fill estimation (panel-metrics.mjs:186-209).
- The `threadmill-save` skill body.
- Defining "live Peasant" — consumes decision 0403; the panel filters by whatever it specifies.

## Expected coordination
Consumes decision 0403 (live-Peasant set the broadcast targets). Depends on m-bs2 for the delivery
path it calls. Touches `threadmill-panel.mjs`, which the `brain-bridge` area's scr-distillate work
and the `safe-branch` area's panel-reads-safe-branch milestone (decision 0103) also touch — surface
this panel-file overlap to synthesis; sequence or single-owner the panel edits.
