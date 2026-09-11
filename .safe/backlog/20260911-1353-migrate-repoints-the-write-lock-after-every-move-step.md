---
id: 20260911-1353-migrate-repoints-the-write-lock-after-every-move-step
title: "safe-write's migrate patches the write-lock path after each of four move steps — a new die() between them re-opens the 120s wedge"
status: open
tracked_by: "unassigned"
type: refactor
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (altitude agent)"
cites: ["commit:7b2dc30"]
---
id: bk-migrate-repoints-the-write-lock-after-every-move-step
slug: migrate-repoints-the-write-lock-after-every-move-step
scope: cs8 fixed the migrate wedge (the exit-time releaseLock removing the OLD lock path after the
  record dir moved) by calling `repointWriteLock()` after each of the migrate block's move steps. It
  works, but it is a per-step patch on shared infrastructure: any `die()` added between two steps
  without its own repoint releases the wrong path and the next writer waits out the stale-lock TTL.
owns:
  - skills/threadmill/bin/safe-write.mjs (repointWriteLock / releaseLock and the migrate block)
done_when: releaseLock needs no per-step bookkeeping — it removes whichever of the pre-move and the
  migrate-destination lock dirs exists (the destination set ONCE, before the first move) — the
  repoint calls are gone, and the migrate scenarios (S105..S110-cs8 neighbourhood) stay green.
out_of_scope:
  - The lock's semantics (atomic mkdir, TTL, fencing).
  - The migrate's record moves themselves.
  - Any other mode's lock handling.

## Repro

`rg -n "repointWriteLock" skills/threadmill/bin/safe-write.mjs` — one definition, a call after each
move step.

## Proposed fix

Record the migrate destination's lock dir before moving anything; `releaseLock()` tries the live
`writeLockDir` then that destination. Then delete `repointWriteLock` and its call sites.
