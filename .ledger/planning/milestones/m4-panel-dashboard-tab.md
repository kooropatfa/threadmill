---
id: m4
slug: panel-dashboard-tab
owns:
  - skills/traktor/bin/panel/dashboard.js
depends_on:
  - m1
  - m2
done_when: "With a live (or fixture) ledger the Dashboard tab renders a SECTION per discovered run (grouped by repo) with one row per agent (status dot, current task/step, confer membership, a context_fill bar when present); at context_fill >= 0.75 it shows a blinking non-red baton whose click POSTs /api/compact; at >= 0.95 it shows a highlighted non-red banner with the continuation command; it refreshes live over SSE; with no run it renders an empty state without error."
---

## Scope
I own the Dashboard tab module — the HEART. I render the live status of ALL runs/traktors discovered on the machine, GROUPED BY traktor/run (a section per run = repo + its agents below; agent row: id, milestone, task, status dot, PR, help, ETA, ages, blocked-on, attention), each agent's current step and which confer it is in, and a context_fill bar per agent/traktor when beacon.metrics is present. I enforce the compact mechanism: ~75–80% → a blinking, NON-RED baton "force compact" that POSTs m1's /api/compact (sends `compact-when-ready`); >= 95% → a blinking, strongly-highlighted (non-red) banner with the continuation command (`traktor continue`/`resume`) + a "press here" button. I consume m1's multi-run ledger route + SSE for live refresh. I own this one served file.

## Out of scope
- The config form / schema rendering (m5), the comment/messaging/plan-gate UI (m6), and the confer live-stream view (m7).
- The YAML reader/writer (m3).
- Owning the server process, SSE transport, run discovery, or the /api/compact route (m1); I only consume the multi-run JSON and POST.
- Producing context_fill / metrics — that is m8 (panel-metrics.mjs); I only render beacon.metrics and enforce the thresholds.
- Remote / multi-machine aggregation (m1 scans the local machine; I only group what I receive).
- I never edit traktor-panel.mjs; a missing route → a thread to m1.

## Expected coordination
m1: I need the multi-run /api/ledger JSON shape (list of {repo, run, rows[]}), the SSE beat-event contract, and the /api/compact route contract (what I POST, what returns) — open a thread. m2: I need the dashboard mount point and the SSE event-dispatch hook — open a thread for the mount/dispatch contract. m8: I need the beacon.metrics shape (context_fill 0..1, optional tokens_*, compaction_window) — open a thread for the metrics contract.
