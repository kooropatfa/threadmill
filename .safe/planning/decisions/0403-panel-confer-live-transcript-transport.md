---
id: 0403-panel-confer-live-transcript-transport
area: panel-confer
raised_by: plan-panel-confer
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: keep-sse-plus-backfill
chosen: keep-sse-plus-backfill
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u4-1-list-plan-and-gate]
options:
  - key: keep-sse-plus-backfill
    label: Keep the existing SSE push + transcript backfill; U4 adds no new transport
    tradeoff: already built and working; zero new server load; recommended
  - key: add-poll-transcript
    label: Add a periodic poll of /api/confer/transcript for the watched confer
    tradeoff: redundant with the SSE the hub already fans; extra request load; only helps if SSE is somehow dropped
---
## Question
How does the live transcript stream — does U4 build any new transport, or does it reuse the SSE `confer` push (already fanned by the stream hub) plus the transcript-backfill seed that confer.js already does?

## Why this matters now
The charter asks for "a LIVE view of the models talking." The mechanism ALREADY exists end to end: the stream hub `fs.watch`es each live run's `confer` dir and fans each new `.jsonl` line as an SSE `confer` event (threadmill-panel.mjs hubScanAndDrain:2499-2513); the frontend subscribes via `panel.on("confer")` and renders bubbles (confer.js:642), and seeds already-running confers from `/api/confer/transcript` via a backfill parser (confer.js:504, parseTranscript:272). The spec's non-goal "No new confer transport" (option A stays) reinforces reusing it.

## Options
- **keep-sse-plus-backfill** — U4 changes nothing about transport. The list gains a `plan` field + the gate; the transcript view is left exactly as-is (it already streams live and backfills). Any UI work is presentation of the plan/badge, not a new data path.
- **add-poll-transcript** — U4 adds a client poll of `/api/confer/transcript` on a timer for the selected confer, as a belt-and-braces fallback to SSE. Redundant: the hub's `fs.watch` + safety re-scan already backstops dropped events; polling re-reads the whole `.md` each tick and re-runs the parser, adding load the "one shared tailer" design (m-opt-1) deliberately removed.

## Recommendation & assumption (planning proceeds under this)
`keep-sse-plus-backfill`. The live view is done and matches the spec's "no new transport" non-goal; adding a poll would fight the panel's single-tailer heat design. m-u4-1 is scoped assuming the transcript view is untouched — U4's only frontend change is rendering the plan link + the review-ready badge on the list/rows, and its only backend change is the `plan` field + the join on `/api/confer/list`. If a gap in the live view is later found, it is a bug in the existing hub, not new U4 scope.
