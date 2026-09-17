---
id: 20260917-2155-dispatched-subagent-lanes-never-beat-so-every-liveness-clock-is-blind
title: "Lanes dispatched as plain subagents never run `safe-beat.mjs`, so the beat tier is EMPTY and every liveness consumer — the watcher, the table, and `/t-r` — reasons from fabricated state"
status: open
tracked_by: "unassigned"
type: defect
priority: high
created: 2026-09-17T21:55:00Z
updated: 2026-09-17T21:55:00Z
origin: "run:traktor-zero · the Threadmill watching its own six-lane wave be reported dead while every lane was working"
cites:
  - "milestone:tz11 — the watcher lane; 'never beaten' is the NORMAL case here, not an edge case"
  - "R4 — a member is stale only when its beat AND its branch commit clock are both stale"
---

## The defect

This run dispatches its Peasants as plain background subagents. **They never execute
`safe-beat.mjs`.** Verified on 2026-09-17 with six lanes actively working:

```
ls /tmp/claude/safe/threadmill/ | grep -E 'tz(8|9|1[0-3])'   ->  nothing
agents/tz8*.json   last_heartbeat = null   status = blocked  (the orchestrator's last write)
agents/tz9*.json   last_heartbeat = null   status = blocked
agents/tz10*.json  last_heartbeat = null   status = idle     (bootstrap's seed value)
```

So the beat tier — the *first* of the three liveness clocks — is not stale for these lanes. **It does
not exist.** And `status` is not the agent's own report; it is whatever the orchestrator last wrote,
frozen.

## What reasons from it, and what each concludes

- **`tools/fleet-watch.mjs`** emitted, while all six lanes were mid-work:
  `STALE tz8: both clocks stale — no beat since dispatch 11 min ago (status blocked, last commit 11 min ago)`
  Guaranteed false positive, forever, for every lane in this dispatch mode.
- **`safe-table.mjs`**'s LIVE / SUSPECT / DEAD verdicts are equally blind — the dots are decoration.
- **`/threadmill-resume`** is the dangerous one. Its classifier sees beat = never, commit = old,
  status = not-done, and concludes **DEAD**. In `launch_mode: auto` the runbook then says re-dispatch.
  **A resume run against this record right now would relaunch six agents that are already working** —
  two sessions under one id, both writing the same worktree.

The protocol's defence against exactly that is the in-lock epoch CAS at boot. These subagents do not
run that either, so the duplicate guard is absent on the same grounds as the beat.

## Why it stayed invisible

Every clock DEGRADES to an answer instead of refusing. "No beat file" is read as an infinitely stale
beat rather than as *this agent does not report*. A clock that cannot distinguish **silent** from
**absent** will always prefer the alarming reading, and it will always be wrong in the same
direction — toward killing and relaunching live work.

## The decision this needs (do not just patch the watcher)

Two coherent answers; pick one deliberately:

1. **Make dispatched lanes real protocol members** — the brief instructs them to claim an epoch and
   beat, and then all three clocks mean what they say.
2. **Make the record state the dispatch mode**, and have every consumer refuse rather than guess:
   an agent that does not report is UNKNOWN, never DEAD, and never auto-relaunched.

Patching only `fleet-watch.mjs` fixes the noisiest symptom and leaves `/t-r` able to relaunch live
agents — the failure that actually costs work.
