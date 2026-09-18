---
id: 20260918-0250-a-safety-check-that-passes-the-case-it-was-written-for
title: "The uninstall runbook's pre-flight grep read the exact shape it was written to catch as 'safe to proceed' — a fourth test-that-cannot-fail, caught only by the lane's own /simplify"
status: open
tracked_by: "unassigned"
type: reference
priority: low
created: 2026-09-18T02:50:00Z
updated: 2026-09-18T02:50:00Z
origin: "run:traktor-zero · tz14 caught its own check failing, on its own branch, after four commits"
cites:
  - "backlog:20260918-0225 — the data-loss shape the check was written to detect"
  - "milestone:tz9 — vacuous fixture 1; milestone:tz13 — vacuous check 2; milestone:tz8 S52c — vacuous fixture 3"
---

## What happened

tz14 added a pre-flight `grep` to the uninstall runbook so an agent could detect the unpaired-fence
shape before pointing `--uninstall` at a file it had not read. The check was **wrong in the dangerous
direction**, and lived on its branch for four commits before its own `/simplify` pass caught it:

- `grep -c` returns **one number**, so "openers and closers pair up" was never derivable from it;
- the second alternative was a **substring of the first**;
- it knew only the **canonical** stem, while `OPEN_FENCE`/`CLOSE_FENCE` are alternations over both.

So the pre-rebrand-orphan-above-canonical-block shape — **the exact reproduced fixture in
`20260918-0225`** — counted as 2 and read as *safe to proceed*.

## The replacement, and why it is the right shape

An unconditional `cp` before the destructive command and a `diff` in the read-back. **No parsing, no
branch, correct on every shape.** A check that cannot be wrong about which shape it is looking at
beats a check that is clever about shapes.

## Why this is filed as a reference rather than a defect

The bad version never left the lane. It is recorded because it is the **fourth** instance in this run
of one failure mode:

| where | what could not fail |
|---|---|
| tz9 | fixture keyed the way real legacy state never was |
| tz13 | `0.0M — an ESTIMATE` printed over nothing scanned |
| tz8 / S52c | orphan fence tested ALONE, never above a block |
| tz14 | pre-flight grep reading its own target shape as safe |

Four lanes, four files, one habit: **a check written from the author's mental model of the failure,
then verified against that same model.** Each was caught by an adversarial pass — a review, a
non-vacuity drill, a `/simplify` — and none by the aggregate gate, which was green throughout.

tz14's own formulation is the line worth keeping: *a safety check that passes the case it was written
for is worse than no check*, because it converts "I have not looked" into "I have looked and it is
fine".

## Also recorded by tz14

The runbook's warning now cites `20260918-0225` inline, so `grep -n 20260918-0225` finds every line to
delete when that ticket closes — the workaround is removable in one command instead of rotting.
