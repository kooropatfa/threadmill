---
id: 20260918-0900-the-thread-head-window-is-a-fixed-600-byte-prefix
title: "`fleet-watch.mjs` decides thread identity from a fixed 600-byte prefix, so front matter longer than that makes a thread undecidable"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-18T09:00:00Z
updated: 2026-09-18T09:00:00Z
origin: "run:traktor-zero · tz11 round 9, found in code it had NOT written and correctly refused to fix"
cites:
  - "milestone:tz11 — its (b) rule: pre-existing defects are filed, never fixed, because fixing them is unbounded scope"
---

## The defect

The thread head is read as a **fixed 600-byte prefix**. Front matter longer than that pushes the
content the decision depends on out of the window, and the thread becomes undecidable.

**Latent today**, and only by luck: `safe-write`'s front matter is far under 600 bytes. Nothing
enforces that it stays there, and nothing would report the day it stops — the window does not fail,
it simply stops seeing.

## Why it is filed rather than fixed

tz11 found it in code **it had not written**, in round 9 of a lane already eight rounds deep. Its
standing rule was that pre-existing defects get filed, because fixing them is unbounded scope in a
program that was already shipping. Holding that line is what let the lane stop at all.

## Note for whoever takes it

The fix is not simply a bigger constant — a larger window has the same shape and a later cliff. What
the code needs is either a bounded read that **knows when it was truncated** and says so, or a parse
that ends at the front-matter delimiter rather than at a byte count. Same family as the defects tz11
spent nine rounds on: a measurement that cannot tell "I looked and found nothing" from "I could not
see that far".
