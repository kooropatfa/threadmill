---
id: 20260918-0210-t-liveness-sits-exactly-on-the-commit-cadence
title: "`T_liveness` (10 min) sits exactly on the fleet's commit cadence (10-11 min), so healthy members cross it in both directions nearly every cycle — the constant was never calibrated against how often members actually commit"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-18T02:10:00Z
updated: 2026-09-18T02:10:00Z
origin: "run:traktor-zero · the Threadmill measuring its own fleet for four hours; tz11 confirmed it in code and declined to pick a number"
cites:
  - "milestone:tz11 — the watcher lane; it halved the flapping and refused to retune the constant"
  - "field.yml multi_agent.timeouts.T_liveness"
---

## The measurement

Over four hours of a six-lane wave, every lane committed every **10-11 minutes**. `T_liveness` is
**10 minutes**. So a healthy member's commit clock crossed the threshold in BOTH directions nearly
every cycle, and the watcher emitted `STALE … FRESH … STALE …` about four working agents all night.

**Every one of those is a real transition.** That is what makes it a calibration problem rather than
a filtering one: suppressing non-transitions — which is what the watcher's own contract asks for —
cannot quiet a signal that genuinely oscillates. The threshold is sitting on the workload's natural
period.

## What tz11 did and deliberately did not do

Did: re-state the refusal only on the way INTO staleness, which halves the flapping; and record the
measurement in the file beside the constant, naming the two candidate fixes (**hysteresis** — separate
thresholds for entering and leaving; or a **minimum dwell time** before an emit) and why neither is
applied.

Did not: pick a number. Both fixes require choosing one, and that is an operator decision about how
long silence should mean something, not a judgement to bury inside a milestone about message
accuracy. The code now points at this ticket.

## Why it matters beyond noise

A staleness signal that fires constantly about healthy agents is worse than no signal: it trains
whoever reads it to ignore the one that is real. This run produced the proof — four lanes died
together on a session limit, and the alerts that would have distinguished that from the ordinary
flapping looked exactly like the flapping.

## The decision

1. Measure the real commit cadence across more than one run before choosing. This run's figure is one
   workload on one machine.
2. Then pick: hysteresis, minimum dwell, or a larger `T_liveness` — and state which, with the cadence
   number the choice was made against, so the next person can tell whether it still holds.
3. Whatever is chosen, `T_liveness` should carry a comment naming the cadence it was calibrated for.
   Its current value carries no such justification, which is how it came to sit on the period.
