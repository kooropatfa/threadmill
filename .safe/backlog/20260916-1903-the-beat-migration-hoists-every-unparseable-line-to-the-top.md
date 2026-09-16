---
id: 20260916-1903-the-beat-migration-hoists-every-unparseable-line-to-the-top
title: "`tools/migrate-legacy-orch-artifacts.mjs` says an unparseable line 'keeps its place' and then sorts every one of them to the top of the merged beat file"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-16T19:03:00Z
updated: 2026-09-16T19:03:00Z
origin: "run:traktor-zero · /code-review high over gh/main...gh/run/traktor-zero, finding 8"
---

## The defect

The comment at line 94 says an unparseable line "keeps its place". It does not: such a line gets
`ts = 0`, and the stable sort at line 97 hoists **every** one of them to the top of the merged file,
ahead of all timestamped beats.

The line this hits is precisely the one the tolerance was written for — a truncated tail, which is
exactly what `safe-beat`'s own newest-of(last ts, mtime) rule exists to survive. So the migration
silently reorders the merged clock's history at the one point the format expects damage.

## Why it is filed low but should not be filed away

A reordered beat file is not corrupt, and nothing crashes. But a beat tier is read to answer "what
was this agent doing when it died", and the answer is read off the tail. A migration that moves
damaged lines to the head changes what that read returns, silently, forever.

## Fix sketch (decide in the lane)

- Either make the comment true (carry unparseable lines at their original index) or make the
  behaviour deliberate and say so in the same breath.
- Whichever: a fixture with a truncated tail line must pin the chosen order.
