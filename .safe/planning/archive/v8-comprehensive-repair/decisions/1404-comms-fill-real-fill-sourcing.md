---
id: 1404
area: comms-fill
raised_by: plan-comms-fill
created: 2026-07-11T03:30:00Z
status: confirmed
recommended: A
chosen: A
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rg2, rg3]
title: "Sourcing real context-fill values + rendering unknown fill"
cites: ["§8.2"]
---

## Question

The every-beat auto-report exists (f5) but ships `context_fill: 0, estimated: true` whenever no
`--fill`/env is available (`panel-metrics.mjs:207-213`) — so today every series is flat zero,
thresholds never fire, and the dashboard shows a confidently-wrong "0%". §8.2's thresholds are
inert until real values flow. What is the contract for real values, and how is "unknown" shown?

## Options

- **A (recommended): document the two-tier contract + render unknown as "no data"** — (1) the
  automatic every-beat report stays as-is (liveness of the series); (2) agents PASS `--fill` from
  whatever real signal they hold — harness context warnings, a known window estimate at fold
  boundaries, immediately on crossing ~75%/~95% (rg3 documents this in peasant-comms.md); (3) the
  dashboard treats `estimated: true` + fill 0 as UNKNOWN ("no data" styling), never 0% (rg2).
  Honest, zero new infrastructure, and thresholds work as soon as any real value arrives.
- **B: build a transcript-size estimator** — explicitly rejected before (panel-metrics.mjs:207-213
  rationale: monotone transcript growth over-states fill, fires false 75/95 alarms).
- **C: wait for a harness env (`CONTEXT_FILL`)** — keeps §8.2 inert indefinitely; UNVERIFIED that
  any current harness exposes it.

## Impact if deferred

rg2/rg3 ship option A's mechanics by default (doc wording + unknown-render are both trivially
revisable); only the agent-facing instruction strength ("SHOULD pass --fill" vs "MUST") waits on
confirmation.
