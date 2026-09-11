---
id: 20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead
title: The liveness clock reads a healthy in-session Peasant as dead — beats only exist if it happens to call safe-run
status: fixed
type: bug
origin: "run:open-pr-repair · observed by the orchestrator across three waves of dispatch"
priority: medium
fixed_by: fc5  # run finish-the-class, PR #47
created: 2026-09-10T00:30:00Z
updated: 2026-09-10
cites: ["§8.3"]
---
# A Peasant that never calls `safe-run.mjs` has no pulse, however healthy it is

## What was observed

`safe-table.mjs` painted `ca2` **R** — the decision tree's "presumed dead or hung" class — with a
12-minute stale beat. The agent was fine: 77 seconds later it committed
`safe(ca2): drop ambient beat-tier env at the fixture door…`, exactly the work it was dispatched for.
The same false red appeared transiently for other members across all three waves.

## Mechanism

The liveness clock is the tail of `<local_beats_dir>/<id>.jsonl`, and `references/peasant-comms.md`
specifies it as "**emitted by the agent's loop**" roughly every minute at step boundaries, via
`safe-run.mjs` / `safe-beat.mjs`. That holds for a Peasant driving a terminal loop.

It does **not** hold for a Peasant dispatched as an in-session agent, which is how this entire run was
launched. Such a Peasant emits a beat only when it *happens* to wrap a command in `safe-run.mjs`.
A long stretch of reading, reasoning and file edits — the bulk of most milestones here — produces
**no beat at all**, so the clock ages while the agent works.

## Why it matters

The orchestrator's mandated monitor pass runs the silent-peasant decision tree over exactly this
signal. In this dispatch mode the tree's inputs are wrong in the dangerous direction: it reports
**dead** for working agents. Acting on that verdict means restarting or reclaiming a healthy Peasant's
lock mid-work. This run avoided it only because the orchestrator cross-checked branch commit times by
hand every time a dot went red — which is precisely the manual step the three clocks exist to remove.

The commit column *was* honest throughout, which is the hint at the fix.

## Suggested directions (not a decision)

- Make the dispatch brief mandate a beat at every step boundary, not only around wrapped commands —
  i.e. `safe-beat.mjs` calls the agent makes itself, not as a side effect of `safe-run.mjs`.
- Or teach the tree a second liveness input for in-session members: branch commit recency, which the
  table already renders and which was correct in every false-red case here.
- Or have the orchestrator stamp a beat on the member's behalf at dispatch and at each collection,
  bounding the staleness window to something the tree can reason about.

## Scope note

Out of doc — the anchor covers the eight open PRs, not the liveness model. Recorded here rather than
folded into a milestone. It is a live correctness gap in the monitoring half of the skill, and it will
mislead the next orchestrator that dispatches Peasants as in-session agents.

## Fixed

Closed by `fc5` in run `finish-the-class` (PR #47). commit recency is the tree's SECOND liveness input: R4 needs beat_age > T_liveness AND last_commit_age > T_liveness; the beat mandate lands in launch-modes.md's dispatch brief. fc2 later gated the dot itself with S93d (three clocks, mutation-checked).

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
