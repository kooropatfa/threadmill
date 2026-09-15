---
id: tz5
slug: the-fill-number-is-measured
area: context-fill
depends_on:
  - tz3
owns:
  - skills/threadmill/bin/panel-metrics.mjs
  - skills/threadmill/bin/lib/**
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/references/peasant-comms.md
done_when: A member's context fill is MEASURED from its own session transcript — the largest single turn's `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` against the model's window — and reported through the existing chain (`panel-metrics --report` → `<id>.metrics.jsonl` → `safe-table` row.metrics → the panel's chart, its 75%/95% alerts, cs9's nudge and the save baton), with `estimated: false` so decision 1404 stops rendering it unknown; a transcript whose shape the parser does not recognise yields UNKNOWN, never a guess; and a selftest fixture proves both the measured path and the degrade.
cites:
  - "decision:1404 — an estimated zero is UNKNOWN"
  - "backlog:20260911-0900 — the fill rule already has two strategies; do not add a third"
  - "operator 2026-09-11 — per-agent context usage must be visible to manage handoffs"
---
## Scope

The whole fill chain already exists — cs7 made `estimated` travel end to end, cs2 put the newest real
point on every table row, cs9 added the nudge, the panel has the chart and the CRIT. It is **starved**:
the only source is an env figure the harness may or may not expose, else a coarse estimate, and
because an estimate renders as unknown (correctly), the operator sees nothing. This milestone feeds it
a measured number.

**The source, verified before this milestone was written.** Every agent session — the orchestrator's and
every dispatched member's — has a JSONL transcript on disk, and **every turn carries `usage`**:
`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`. The largest
single turn's input side is that agent's context high-water mark. Measured on run `clear-the-shelf`:
cs13 peaked at 500k (50% of a 1M window), cs12 429k, cs14 408k, the orchestrator 862k (86%).

- **Find the transcript for an id.** A member's is the task transcript the orchestrator launched; the
  orchestrator's is its own session file. The dispatcher knows the handle — record it in the agent file
  at dispatch (`transcript` next to `worktree`/`branch`) rather than guessing by mtime. Absent or
  unreadable ⇒ unknown, not zero.
- **Never read a transcript INTO a context.** Parse it in a child process and emit only numbers. This
  is a hard rule: the files are megabytes of conversation.
- **One rule, not a third strategy.** `20260911-1350` already records that the unknown-fill rule is
  shared two opposite ways; do not add another copy. Put the parser in `bin/lib/` and let every reader
  import it.
- **The window size** is the model's, not a constant you invent: take it from config with a documented
  default, and say which was used.

## Out of scope

- The session/weekly quota — `tz6`.
- Changing the 75%/95% thresholds or the `/clear` vs `/threadmill-scr` recommendation (cs9 took those
  from the dashboard's own core; keep it that way).
- Rendering changes in the panel beyond what a real number makes appear.
- Reading another user's transcripts, or anything outside this machine's own agent files.

## Expected coordination

`tz3` hands you `panel-metrics.mjs`, `safe-table.mjs` and `lib/**` — read its collection notes first.
`tz6` runs beside you and owns the quota side; the two meet only in the panel's header, so agree there
by thread rather than both editing it.

## The performance contract — the operator's own scar, and it is binding

The operator's machine once overheated because of an unoptimised dashboard; that incident is why this
project briefly gated fan-outs at all. The chart is **not** the risk — it already exists and is already
the cheap shape: SSE-driven (never polling), beats coalesced by `REFRESH_DEBOUNCE_MS = 500`, a beat
flags only the agent that beat (a dirty bit, not a refetch of everyone), the orchestrator's meter
capped by `ORCH_TTL_MS = 15000`, and the sparkline is zero-dependency inline SVG.

**The risk is WHERE the number is computed.** These are requirements, not advice:

1. **The agent computes its own fill, at its own beat** — nobody computes it for everybody. That is
   already the chain's shape (`panel-metrics --report` → `<id>.metrics.jsonl`); keep it.
2. **The dashboard and the panel server NEVER parse a transcript.** They read the series, which is
   already a tiny append-only JSONL. A transcript is megabytes of conversation.
3. **The read is INCREMENTAL.** Remember the byte offset (and inode/size, so a rotated or replaced file
   is detected and re-read from zero); parse only the new tail at each beat. A full re-parse per beat
   grows without bound — that is the overheating pattern rebuilt with new ingredients.
4. **Never on the server's event loop.** `threadmill-panel.mjs` documents that a `spawnSync` stalls
   every concurrent SSE poll behind it. If the panel ever needs a number it does not have, it asks for
   it asynchronously or does without — it does not block to compute one.
5. **Measure and report the cost** the way backlog `20260911-1356` did for the run's other hot paths
   (it counted spawns per write and per render). State, in the milestone report, the added cost per
   beat and per render in the same units.
6. Unreadable, missing or unrecognised ⇒ **unknown**, and the meter renders unknown — never a zero, and
   never a stall while something is computed.
