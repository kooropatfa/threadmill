---
id: m-ctx-chart
slug: revive-the-fill-chart
depends_on:
  - "m-ctx-report"
owns:
  - "skills/traktor/bin/panel/dashboard.js"
done_when: "With a Peasant reporting fill, its row shows the rising context sparkline + meter; colour tracks height (green → yellow at 75% → red at 95%); the 75%/95% thresholds fire; a Peasant with no metrics shows no chart (graceful, no error)."
---

## Scope
Ensure the EXISTING per-Peasant fill chart actually renders once m-ctx-report feeds data. The infra is built (dashboard.js context meter + inline-SVG sparkline + thresholds BANNER_AT/baton at :67-86, /api/agent/beats backfill) — this confirms `/api/agent/beats` returns the series for LIVE runs (v8's live-only gate must not starve it), and the height-coloured sparkline + meter light up. Mostly verification + small fixes to the dormant code, NOT a rebuild.

## Out of scope
- Producing the data (m-ctx-report owns panel-metrics + the beat loop).
- The save baton (m-ctx-baton — same file, SEQUENCED later).
- The /threadmill-scr command (m-ctx-scr).
- The needs-you chip (m-ux-needsyou-ui — same file, sequenced).

## Expected coordination
Owns the context-meter/sparkline hunk of dashboard.js — SEQUENCED with the other dashboard.js editors (m-ux-needsyou-ui → m-ux-resume → m-ctx-chart → m-ctx-baton; one writer at a time). If /api/agent/beats needs a live-gate tweak in traktor-panel.mjs, raise a thread to whoever owns that hunk rather than editing it here.
