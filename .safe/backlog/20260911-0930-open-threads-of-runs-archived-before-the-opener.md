---
id: 20260911-0930-open-threads-of-runs-archived-before-the-opener
title: "The opener now closes an archived run's open threads — but only for runs it archives; the threads of v8-v11, archived by hand before it existed, stay open"
status: open
tracked_by: "unassigned — a one-time sweep for the orchestrator, or a decision to widen the opener"
type: task
priority: low
created: 2026-09-11T09:30:00Z
updated: 2026-09-11T09:35:00Z
origin: "run:clear-the-shelf · cs12, the remainder of 20260911-0615"
cites: ["backlog:20260911-0615-finished-runs-leave-their-threads-open"]
---
# Option (a) closes the class going forward; it does not reach backwards

## What landed (cs12, 96c6af4 — pending collection)

`safe-write.mjs --run --open` resolves every still-open thread whose `opened_by` is a member of the run
it ARCHIVES (read from `agents/*.json` before the move), with one appended `closed with run <prev>` line
(S117-cs12). So the next open — the one that archives `clear-the-shelf` — closes the open threads cs1-cs12
opened, and every later open does the same for its predecessor.

## What it does not reach

Runs v8-v11 were archived BY HAND before the opener existed, so no open ever walked their members. Their
open threads stay open indefinitely, and 0615's repro keeps reproducing on them — 29 threads, counted by script (status
open, `opened_by` looked up in each archive's `record/agents/`) as of `_safe` @ e8acfe1:

- v8-comprehensive-repair — `rg1` (-> rf2), `rg2` (-> rg1)
- v9-open-pr-repair — `ca1`, `rl1` x2, `rl2`, `rl4`, `rl6` x5, `pn2`
- v10-finish-the-class — `fc6` (-> fc5), `fc2` (-> threadmill)
- v11-close-the-books — `cb1` x2, `cb5`, `cb3` x2
- and eleven `plan-*` broadcasts (`plan-confer-adapter`, `plan-record-location`, `plan-panel`,
  `plan-workflow-contract`) from v9's parallel-planning session — planners, not members, so no
  member-based rule reaches them at all.

Each archived run's member list is recoverable: `planning/archive/v<N>-<run_id>/record/agents/*.json`.

## Proposed fix (pick one)

(a) A ONE-TIME orchestrator sweep: for each archived run, `--reply <tid> --resolve` every open thread its
members opened (the orchestrator allowance permits it), message `closed with run <run_id> (archived
before the run opener existed)`; the `plan-*` broadcasts with `closed with the planning of
open-pr-repair`. No code change; nothing to maintain.

(b) Widen the opener to also consult `planning/archive/*/record/agents/` — a behaviour change to a
mode that displaces records, so a decision, not a mechanical fix. (a) is recommended.

## Out of scope

- Rewriting or moving any thread body (history stays verbatim).
- The opener's own rule (landed, pinned by S117-cs12).
