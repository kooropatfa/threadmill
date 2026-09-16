---
id: 20260916-1902-fleet-watch-floods-on-the-first-tick-and-cries-stale-over-a-never-beating-agent
title: "`tools/fleet-watch.mjs` emits non-transitions on tick 1, and reports `Infinity min ago` STALE for an agent that has never beaten — over a commit clock that is fresh"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-16T19:02:00Z
updated: 2026-09-16T19:02:00Z
origin: "run:traktor-zero · /code-review finding 7, plus the Threadmill watching it misfire live on tz8/tz9"
cites:
  - "R4 — a member is stale only when its beat AND its branch commit clock are BOTH stale"
---

## Two defects, same watcher

**1. The first tick is not silent, despite the header promising it is.** The header says "first tick
seeds state and is silent by design", but only the `STATUS` emit (line 59) is guarded by `!first`.
`ATTENTION` (60) and `STALE` (61) fire on tick 1 for every agent already carrying an attention flag
or already past both clocks. Starting the watcher mid-run floods stdout with events that are not
transitions.

**2. It calls STALE on an agent that has never beaten, against a fresh commit clock.** Observed live
on 2026-09-16 while `tz8` and `tz9` were parked:

```
16:47:54Z STALE tz9: both clocks stale — no beat since dispatch Infinity min ago (status blocked, last commit 19 min ago)
16:56:54Z STALE tz8: both clocks stale — no beat since dispatch Infinity min ago (status blocked, last commit 10 min ago)
```

Two things are wrong in one line. `Infinity min ago` is an age computed from a beat file that does
not exist — "never beaten" is a different state from "beat long ago" and must read as such. And the
message asserts **both** clocks are stale while quoting a commit **10 minutes old** in the same
sentence: that is R4's conjunct — the rule this watcher was specifically written to carry — being
printed and violated simultaneously.

`status: blocked` should also not be reported as staleness at all. A deliberately parked agent is
not a dying one.

## Fix sketch (decide in the lane)

- Gate every emit on `!first`, not just `STATUS`, or state in the header which ones intentionally
  fire on tick 1.
- "Never beaten" gets its own rendering; no arithmetic on a missing file.
- Make R4 structural rather than a message: if the commit clock is fresh, the conjunct is false and
  no STALE is emitted, so the contradiction cannot be printed.
- Terminal and operator-parked statuses are excluded from staleness.
