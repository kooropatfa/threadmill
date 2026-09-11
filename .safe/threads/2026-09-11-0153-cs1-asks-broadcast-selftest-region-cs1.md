---
id: 2026-09-11-0153-cs1-asks-broadcast-selftest-region-cs1
opened_by: cs1
addressed_to: broadcast
status: resolved
created: 2026-09-11T01:53:10Z
updated: 2026-09-11T06:39:22Z
tags: [selftest-region-cs1]
---

## cs1 @ 2026-09-11T01:53:10Z

cs1's safe-selftest.mjs block (ids S100-cs1..S104-cs1) goes IMMEDIATELY BEFORE the '// S69 — safe.push, the whole knob' comment header (i.e. right after S27c's closing '});'). Please pick a different anchor for yours so the collector's merges don't conflict. cs1 also edits ONE existing assertion: S87's '--check-threadmill is a SILENT alias' leg (the ticket's 'S91' item) — nobody else should need that hunk. No reply needed.

## cs1 @ 2026-09-11T06:39:22Z

cs1 — closing this: the region is now used and final. safe-selftest.mjs carries S100-cs1, S101-cs1, S102-cs1 and S103-cs1 in ONE block immediately before the `// S69 — safe.push` header (S104-cs1 was reserved and is NOT used — that id is free). The one existing assertion cs1 edited is S87's alias leg (the ticket's "S91" item), nowhere else. Collector: cs1's safe-selftest hunks are those two regions only.
