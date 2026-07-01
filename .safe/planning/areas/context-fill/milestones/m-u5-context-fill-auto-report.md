---
id: m-u5
slug: context-fill-auto-report
depends_on: []
owns:
  - skills/threadmill/bin/safe-beat.mjs
---

## Scope

Make the panel's per-agent context-fill chart fill itself. Today `safe-beat.mjs` only fires the off-model `panel-metrics.mjs --report` side-effect when a peasant passes `--report-fill`, which peasants never do — so `<id>.metrics.jsonl` stays empty and `/api/agent/beats` returns `series:[]`. You own removing the opt-in gate: fire the same non-fatal, off-model report on EVERY beat, so the series grows on the ordinary heartbeat with no brief change and no peasant behavior change.

## Done when

After N ordinary beats (`node safe-beat.mjs <id> "<step>"`, no `--report-fill`), `GET /api/agent/beats?id=<id>` returns a `series` with N `{ts, context_fill}` points (was `[]`); and a beat still exits 0 even when the report sub-process fails (report stays non-fatal). Selftest stays green (add a "series grows on a plain beat" scenario).

## Out of scope

- NOT modifying `panel-metrics.mjs` itself (its `--report` output shape, its fill estimation, its series-file format) — you only change WHEN it is invoked, never what it writes.
- NOT changing the beat cadence, the beat-line schema, `--check-traktor`, `--ack`, the beacon mirror, or any other `safe-beat.mjs` behavior.
- NOT touching the chart frontend, `/api/agent/beats` (the consumer), `threadmill-panel.mjs`, or `readTurns`/`readSeries` — you only feed the series file the endpoint already reads.
- NOT adding a git commit, network call, or model call to the beat path — the report must stay a cheap, swallowed, off-model spawn.
- NOT changing how `beats_dir` / `<id>.metrics.jsonl` is resolved.

## Expected coordination

None — fully independent root (`depends_on: []`). Feeds `/api/agent/beats`, but that endpoint is owned by the panel-confer area (U4); you only populate the `<id>.metrics.jsonl` series file it already reads, so no shared edit. If back-compat for the now-redundant `--report-fill` flag needs a call (keep as no-op alias vs remove), see decision 0501.
