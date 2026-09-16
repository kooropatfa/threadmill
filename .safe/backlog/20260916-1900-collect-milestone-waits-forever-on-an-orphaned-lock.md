---
id: 20260916-1900-collect-milestone-waits-forever-on-an-orphaned-lock
title: "`tools/collect-milestone.sh` spins forever on an orphaned lock that every other writer deliberately steps over"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-16T19:00:00Z
updated: 2026-09-16T19:00:00Z
origin: "run:traktor-zero · /code-review high over gh/main...gh/run/traktor-zero, finding 2"
cites:
  - "safe-write.mjs STALE_LOCK_MS — the 120s stale breaker that exists because orphaned locks are EXPECTED"
---

## The defect

`collect-milestone.sh:32`:

```sh
until mkdir "$LOCK" 2>/dev/null; do sleep 0.3; done
```

No timeout, no stale-lock break. Meanwhile `safe-write.mjs:1133` defines `STALE_LOCK_MS = 120000`
and deliberately breaks any `.write-lock` older than two minutes — **because orphaned locks are an
expected state**, not an anomaly: a `die()` mid-section, a killed agent, a session the operator
stopped. This run produced exactly that situation twice.

So the one writer that cannot tolerate an orphan is the collector: every other writer steps over the
stale lock and proceeds, while the collector hangs forever, silently, with no output and no timeout.

## Why it matters more than it looks

Collection is the step that moves a finished Peasant's work onto the run branch. A collector that
hangs does not just fail — it fails *quietly*, at the end of a milestone, when the operator has
every reason to think the slow part is over.

## Fix sketch (decide in the lane)

- Adopt the same breaker the bin already implements, with the same constant, read from one place
  rather than re-declared — the two must not be able to drift.
- A break must be loud: say which lock, how old, and that it was broken.
- Bound the wait regardless, so a lock that is genuinely held by a live writer ends in a diagnosis
  rather than an indefinite spin.
