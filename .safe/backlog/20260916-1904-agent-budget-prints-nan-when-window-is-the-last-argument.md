---
id: 20260916-1904-agent-budget-prints-nan-when-window-is-the-last-argument
title: "`tools/agent-budget.mjs` prints `NaN%` for every fill when `--window` is the last argument, and `Invalid Date` when a rejection has no `resetsAt`"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-16T19:04:00Z
updated: 2026-09-16T19:04:00Z
origin: "run:traktor-zero · /code-review high over gh/main...gh/run/traktor-zero, finding 9"
cites:
  - "decision:1404 — an estimated zero is UNKNOWN, never a number"
  - "milestone:tz5 — this tool is the verified prototype tz5 builds on; it must not teach a bad habit"
---

## Two defects

1. `arg("--window", 1_000_000)` at line 28 returns `process.argv[i+1]`, which is `undefined` when
   `--window` is the final argument. `WINDOW` becomes `NaN` and every `fill` / `left` column prints
   `NaN%` — with no error and exit 0.
2. Line 94 formats `new Date(newest.resetsAt * 1000)` without the `newest.resetsAt ?` guard that
   line 80 has, so a `quotaLimits` rejection that lacks `resetsAt` prints `Invalid Date`.

## Why this one matters beyond its size

This tool is the **verified prototype** behind `tz5` and `tz6` — the milestones that put context fill
and the session budget in front of the operator. Decision 1404 is the standing rule that an estimated
zero must render as UNKNOWN rather than as a number. A prototype that answers a malformed flag with
`NaN%` instead of a refusal teaches the opposite habit to the milestones being built on it.

## Fix sketch (decide in the lane)

- A flag that takes a value and is given none is a usage error: exit non-zero and say which flag.
- Missing `resetsAt` renders as unknown, consistently with line 80, not as `Invalid Date`.
- Both paths pinned by a case, since both are silent today.
