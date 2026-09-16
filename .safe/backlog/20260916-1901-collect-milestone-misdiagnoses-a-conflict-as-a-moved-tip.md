---
id: 20260916-1901-collect-milestone-misdiagnoses-a-conflict-as-a-moved-tip
title: "`tools/collect-milestone.sh` reports a merge CONFLICT as `_safe moved under us`, then names a tip the conflict did not happen on"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-16T19:01:00Z
updated: 2026-09-16T19:01:00Z
origin: "run:traktor-zero · /code-review high over gh/main...gh/run/traktor-zero, finding 3"
---

## The defect

If the under-lock re-merge `mergeOnto "$now"` (line 39) conflicts, `ok` stays 0 and control falls
through to line 51, which prints `_safe moved under us — retry` — **the wrong diagnosis** — and
loops.

`_collect` is still mid-merge at that point, so the next iteration's `git checkout -q --detach
"$tip"` fails, and the script exits 2 with `CONFLICT merging $BR onto <old tip>`, naming a tip the
conflict did not happen on. The `merge --abort` that would have cleared the state runs only once,
before the loop.

So a real content conflict is reported first as a race that did not occur, and then against the
wrong commit. Someone debugging it starts from a false premise twice.

## Fix sketch (decide in the lane)

- Distinguish the two failure modes at the point they happen: a moved tip and a conflicted merge are
  different states and must not share an exit path.
- Abort inside the loop, not before it, so every iteration starts from a clean tree.
- Report the tip the merge was actually attempted onto, captured at attempt time.
