---
id: m-ctx-report
slug: peasant-reports-context-fill
depends_on: []
owns:
  - "skills/traktor/bin/panel-metrics.mjs"
  - "skills/traktor/references/peasant-comms.md"
  - "skills/traktor/SKILL.md"
done_when: "A running Peasant's <beats_dir>/<id>.metrics.jsonl grows with {ts,context_fill} points at the stated cadence (every few beats + immediately on crossing 75%/95%); env (CONTEXT_TOKENS_USED/WINDOW) is used when present, the session transcript when not, a coarse estimate as last resort (marked estimated); reporting adds ~zero model-token cost when env/transcript supply the number."
---

## Scope
Make every Peasant report its context fill on the beat loop via `panel-metrics --report`, with a cheap cascade: env CONTEXT_TOKENS_USED/CONTEXT_WINDOW (or CONTEXT_FILL) → count tokens from the on-disk session transcript → coarse self-estimate (marked estimated). Cadence: every few beats + immediately on crossing 75%/95% (smooth chart, instant alarm, tiny IO — honors v8 cooling). panel-metrics already writes the series + beacon.metrics (estimateFill at :176-194, series append at :257-268) — this wires the CALLER into the beat loop and the SKILL.md + peasant-comms.md instruction telling Peasants to do it. The figure the harness shows (e.g. "130.4k tokens") is computed OFF-model, so sourcing it costs ~0 model tokens.

## Out of scope
- The chart render in the panel (m-ctx-chart owns dashboard.js).
- The /threadmill-scr command (m-ctx-scr).
- The panel save baton (m-ctx-baton).

## Expected coordination
Owns panel-metrics.mjs + the beat-loop instruction hunks in peasant-comms.md + SKILL.md. panel-metrics reads LEDGER_BEATS_DIR → inherits the SAFE_* shim from m-safe-resolver (no edge needed). Publishes the series shape m-ctx-chart consumes via /api/agent/beats.
