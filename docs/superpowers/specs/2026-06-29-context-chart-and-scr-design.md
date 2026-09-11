# Design — per-Peasant context-fill chart + /threadmill-safe-compact-resume

> Brainstorming deliverable (superpowers:brainstorming), 2026-06-29. Built as Track C of the
> Threadmill panel v9 run (repo kooropatfa/traktor, PR #18). User-approved before build.

## Context / problem
The user wants to see how full each Peasant's context window is, over time, right next to its row —
and a one-click way to make a Peasant safely shed a bloated context without losing the run. The chart
infrastructure already existed in code (panel-metrics.mjs writes a `context_fill` series; dashboard.js
has the meter + sparkline + 75%/95% thresholds + the `/api/agent/beats` route) but **nothing fed it** —
no caller in the beat loop — so the chart was dead. And the existing 75% "baton" only sent a soft
"compact-when-ready" thread message an agent could miss or ignore; there was no hard, lossless save path.

## Confirmed decisions
- **Fill source — off-model cascade.** A Peasant must report its context fill cheaply. The harness
  computes the "130.4k tokens" figure OFF-model (from the session transcript), so sourcing it costs
  ~zero MODEL tokens. Cascade: env `CONTEXT_TOKENS_USED`/`CONTEXT_WINDOW` (or `CONTEXT_FILL`) the harness
  may expose → else an honest "unknown" placeholder. (We deliberately do NOT estimate from the
  transcript file SIZE: it grows with the whole session, so size/4 over-states fill and fires false
  alarms. Callers with a real measurement pass `--fill`.)
- **Cadence.** Report every few beats + immediately on crossing 75%/95% — smooth chart, instant alarm,
  tiny IO (honors v8's anti-overheat design; never per-beat-per-agent file spam).
- **Save mechanism — save → /clear → resume, NOT /compact.** The key insight: `/compact` is a model
  summary (burns tokens, loses detail); `/clear` is free but loses everything. So: while the agent still
  holds full context it writes a complete, resume-ready handoff to the Seif in EXACTLY the shape
  `/threadmill-resume` reads (docs/handoffs/ + agents/<id>.json resume.next_step + checklist) → `/clear`
  → re-reads its own fresh handoff and resumes from next_step. The Seif handoff REPLACES the model
  summary → cheap, lossless restart, zero re-analysis.
- **Command.** New mini-skill `/threadmill-safe-compact-resume` (alias `/threadmill-scr`; dual-trigger
  `/threadmill-save`/`/threadmill-scr`). Symmetric with `/threadmill-resume` — it writes exactly what resume
  reads.
- **Panel baton.** Beside each Peasant's fill chart, a clickable "🔒 save to safe" baton — yellow at
  ≥75%, red at ≥95% — that DELIVERS the `/threadmill-scr` command (one path, the hard contract) via the
  existing /api/compact transport, replacing the old soft nudge.

## Components (4 milestones)
- **m-ctx-report** (panel-metrics.mjs + peasant-comms.md + SKILL.md) — wire the beat-loop caller +
  document the cadence + the off-model source.
- **m-ctx-chart** (dashboard.js) — revive the dormant chart; confirm `/api/agent/beats` serves the
  series for live runs (v8's live-only gate must not starve it); height-coloured sparkline + meter.
- **m-ctx-scr** (new skills/threadmill-save/SKILL.md) — the command + the save↔resume symmetry contract.
- **m-ctx-baton** (dashboard.js + threadmill-panel.mjs) — the save baton + apiCompact delivering the command.

## Verification
A Peasant reporting fill shows a rising sparkline (green→yellow 75%→red 95%); the baton appears yellow
at ≥75% / red at ≥95% and delivers `/threadmill-scr`; running the command writes a handoff the
`/threadmill-resume` skill reads back losslessly. Reporting adds ~zero model tokens (env source) and a
bounded tail read on the panel side. All headless-verified; the eyes-on browser pass is deferred (D5).

## Out of scope / deferred
- Auto-launching the save (the command is delivered/shown; the agent runs it).
- A precise per-window token counter (we use the harness's off-model figure or report "unknown").
