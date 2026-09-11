---
id: 20260911-0220-dispatch-brief-never-asks-for-a-beacon-fold
title: "The dispatch brief orders a beacon fold only at FINISH, so the git tier reads `booting` and `resume: null` for the whole milestone"
status: fixed
tracked_by: "cs1"
fixed_by: "cs1"
type: defect
priority: high
created: 2026-09-11T02:20:00Z
updated: 2026-09-11T07:15:04Z
origin: "run:clear-the-shelf · wave 1 died on a session limit and every member's committed state was still `booting` / `resume: null`"
cites: ["backlog:20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead"]
---
# Twenty minutes of real work, and the record still said "booting"

## What happened

`clear-the-shelf` wave 1 dispatched eight members with a brief that mandates the beat (the (c)
paragraph of `launch-modes.md` → Dispatch bookkeeping) and orders `--beacon` **once, in the Finish
section**. All eight were killed by an external `HTTP 429` after ~20 minutes, having produced 24
commits between them. The committed record at that moment:

```
cs1 epoch=1 status=booting phase=booting resume=null      (4 commits on its branch)
cs6 epoch=1 status=booting phase=booting resume=null      (10 commits)
…all eight identical
```

The beat tier had the truth (`step`, ts, ≤60s fresh). The git tier — the tier that survives the
machine, feeds the wave gate, and is ALL a cold successor gets — had nothing but the seed.

## Why it matters

- **`resume` is the successor contract** (`safe-protocol.md` → Run metadata / Phase 0 step 4). With
  `resume: null` a revival cannot read `next_step` at all; it must re-derive intent from the beat
  tail (machine-local, wiped on reboot) and `git log`. The one tier designed to survive is empty.
- **Top-level `status` gates the wave** (`launch-modes.md` → "Top-level `status` is the field readers
  read"). Eight members deep in their milestones read `booting`, which every reader — table, gate,
  panel SSE — treats as un-started.
- The existing mandate (c) fixed the BEAT and says nothing about the fold, so a brief that copies it
  verbatim — as ours did — still produces this. `20260910-0030` fixed the false-dead direction of the
  same split; this is the false-un-started direction.

## Proposed fix

Add a (d) to Dispatch bookkeeping, verbatim-pasteable like (c): **fold at the first material
transition and every ≥10 min thereafter**, not only at finish —

```
node ~/.claude/skills/threadmill/bin/safe-write.mjs --beacon --epoch <n>
```

with `.agent-beacon.local.json` carrying `phase: "working"` and `.agent-resume.local.json` carrying a
true `next_step`, so the fold advances top-level `status` to `working` (`safe-write.mjs:1386-1393`
already keeps the two consistent) and publishes `resume`. Pin it with a selftest case: a member that
has beaten and committed but never folded is a CONTRACT failure the dispatcher can detect.

## Out of scope

- The beat cadence and the beat mandate (c) — correct as they are.
- The ≥10 min safety-fold interval itself (`multi_agent.safety_fold`).
- Making the orchestrator write another agent's beacon — it must never.

## Resolution — cs1, run clear-the-shelf (2026-09-11T07:15:04Z)

Fixed by `cs1` (`35fa8bf`), collected at `b9cbe27`. `references/launch-modes.md` → Dispatch bookkeeping gained **(d)**: fold the beacon at the first material transition and every ≥10 min, verbatim-pasteable like (c), with `phase: "working"` and a true `resume.next_step`. Filed by the orchestrator against its OWN wave-1 brief; every revival brief and the wave-2 dispatch already carry it, and the effect was visible immediately — wave 1's revived members flipped `booting -> working` in the record within two minutes of boot, where the first dispatch had left all eight at `booting`/`resume: null` for twenty.
