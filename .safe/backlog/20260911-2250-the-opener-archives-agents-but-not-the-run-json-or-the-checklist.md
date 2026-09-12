---
id: 20260911-2250-the-opener-archives-agents-but-not-the-run-json-or-the-checklist
title: "`--run --open` archives milestones and agents but leaves the predecessor's run.json and checklist.md behind — so the finished run's checklist stays LIVE"
status: fixed
tracked_by: "tz3 (it owns safe-write.mjs in wave 2)"
fixed_by: "tz3"
type: defect
priority: medium
created: 2026-09-11T22:50:00Z
updated: 2026-09-12T00:12:34Z
origin: "run:traktor-zero · the orchestrator used the new opener for the first time and compared its archive with the two the hand ritual made"
cites: ["backlog:20260911-1120", "decision:1202"]
---
# The first real use of the sanctioned opener left a finished run's checklist live

## Repro

The opener (`safe-write.mjs --run --open`, cs1, backlog `20260911-1120`) was used for the first time to
open run `traktor-zero` over `clear-the-shelf` (commit `0d1cd70`). Compare its archive with the two the
hand ritual produced:

```sh
cd <record>/.safe/planning/archive
ls v11-close-the-books/record/    # checklist.md  run.json  agents/
ls v12-clear-the-shelf/record/    # agents/            ← only this
```

And, the consequence that matters:

```sh
head -1 <record>/.safe/checklist.md
# "# Checklist — run `clear-the-shelf`"      ← still LIVE, in the new run's record
```

## Why it matters

- **A finished run's checklist stays live.** The next run either ticks boxes in a checklist belonging
  to a run that is over, or notices and cleans up by hand — the exact "false record" failure this chain
  has spent three runs closing (`20260910-2200`, the unstamped-ticket precedent). The opener's own
  docstring promises it "archives the predecessor"; a reader reasonably takes that to include the two
  run-level files that are not `agents/`.
- **The predecessor's `run.json` survives only in git history.** Every earlier archive carries it
  (`v8`…`v11`), and it is where a later reader finds that run's waves, its collected shas, its promote
  note. The archive shape silently changed with the mechanism.

## Proposed fix

`mutRunOpen` moves `checklist.md` and the outgoing `run.json` into
`planning/archive/v<N>-<prev_run_id>/record/` in the same blob-preserving commit (`git mv` for the
tracked checklist; the run.json content it is about to replace), and writes a fresh `checklist.md`
stub for the new run — or, if a stub is the wrong call, refuses to leave a checklist whose title names
another run. Pin it with a selftest case that opens over a predecessor holding both files and asserts
the archive has all three (`run.json`, `checklist.md`, `agents/`) and the live checklist names the new
run.

## Out of scope

- The rest of the opener (it archived milestones and agents correctly, closed the predecessor's open
  threads, and wrote a correct fresh `run.json`).
- Rewriting the archives of v8–v11.
- The checklist's format.

## Resolution — tz3, run traktor-zero (2026-09-12T00:12:34Z)

Fixed by `tz3` (`721f099`), collected at `0a9e5fa`, pinned by `S118-tz3` (red-before measured: 149/150 with exactly that scenario failing on the missing archived `run.json`). `--run --open` now archives the predecessor's `run.json` AND `checklist.md` alongside its milestones and agents, and writes a fresh checklist stub for the new run. Filed by the orchestrator after the opener's FIRST real use left `clear-the-shelf`'s checklist live in this run's record — the archive was completed and the checklist replaced by hand at the time; this closes the mechanism.
