---
id: 20260918-0730-the-migration-tool-still-truncates-a-live-run-json
title: "`migrate-legacy-orch-artifacts.mjs` still truncates a live `.safe/run.json` with no atomic rename, destroys the block on one orch shape, and reports NOTHING TO MIGRATE for a root that does not exist"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-18T07:30:00Z
updated: 2026-09-18T07:30:00Z
origin: "run:traktor-zero · tz12 named these as still open rather than leaving them for someone to rediscover"
cites:
  - "milestone:tz12 — pinned temp-then-rename everywhere else in the same file"
---

## Three, left open deliberately and named

1. **`writeJSON` truncates a live `.safe/run.json` with no atomic rename.** After tz12's round two it
   is **the only place in that file without the protection it just pinned everywhere else** — and it
   is operating on the more valuable artifact. A crash or a full disk mid-write leaves the run record
   truncated rather than untouched.
2. **`rekeyOrch` destroys the block** on `{"traktor":{…},"threadmill":null}`. A half-migrated shape,
   which is exactly the population a migration tool meets.
3. **A nonexistent `<root>` reports `NOTHING TO MIGRATE`, exit 0.** "I looked and there was nothing"
   and "there was nothing to look at" are different answers; this returns the reassuring one. Same
   family as the `--depth` NaN defect tz12 fixed in the same round, and as `20260918-0250`.

## Why they are filed rather than fixed

tz12 stopped at a clean gate with its mutation matrix complete, and said so plainly instead of
quietly extending scope. These need their own round.

## The context that makes item 1 more than housekeeping

tz12's round two found that **the atomic write was entirely unpinned**: replacing temp-then-rename
with a plain truncating write passed 20/20. The only assertion naming it was "leaves no temp file
behind", which a plain write also satisfies. So the protection existed, was believed to be tested,
and was not. Item 1 is the same mechanism, still unprotected, on the record itself.
