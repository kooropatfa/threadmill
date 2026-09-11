---
id: 20260911-1130-the-mirror-cannot-create-a-new-run-branch
title: "The safe.push mirror can never start on a new run branch — a missing remote ref is reported as 'unreachable' forever"
status: fixed
tracked_by: "cs1"
fixed_by: "cs1"
type: defect
priority: high
created: 2026-09-11T01:35:52Z
id_note: "the id's HHMM was assigned before the clock was read — `created` is the true time"
updated: 2026-09-11T07:15:04Z
origin: "run:clear-the-shelf · wave 0 · the orchestrator's first safe-write on a fresh run branch"
cites: ["decision:1302"]
---
# A fresh run branch is never mirrored, and the marker says the network is down

## Repro

With `safe.push: true`, a run branch created locally and never pushed (every new run):

```sh
AGENT_ID=threadmill SAFE_BASE=run/clear-the-shelf node ~/.claude/skills/threadmill/bin/safe-write.mjs --stage … 
# safe-write: MIRROR-PENDING: mirror unreachable — committed locally; retrying on next write
git fetch gh run/clear-the-shelf      # fatal: couldn't find remote ref run/clear-the-shelf  (exit 128)
git push --dry-run gh HEAD:run/clear-the-shelf   # * [new branch]  — the remote is perfectly reachable
```

`safe-write.mjs:1303-1305`: the mirror phase fetches `<remote> <base>` BEFORE pushing and treats any
non-zero fetch as unreachable. A ref that does not exist yet can never be fetched, so every later
write retries the same fetch and soft-fails the same way. The mirror never starts; the record never
leaves this machine; and the one marker that should say so blames the network.

## Why it matters

`safe.push: true` is the switch that makes the cross-machine view exist at all (decision 1302).
With this bug it is silently OFF for every new run until someone pushes the branch by hand — the
opposite of what the config says. It is the second defect in the path that opens a run (see
20260911-1120), and like that one it is invisible to every gate because the local commit is truth
and lands first.

## Proposed fix

Distinguish an ABSENT remote ref (`git ls-remote --exit-code <remote> refs/heads/<base>` → exit 2, or
fetch's "couldn't find remote ref") from an unreachable remote. Absent ⇒ skip fetch/reconcile and push
`HEAD:<base>` to create it (still never `--force`). Pin with a safe-selftest scenario over a bare
fixture remote that lacks the branch: first write mirrors and reports in-sync.

## What wave 0 did

Created the ref once, by hand, from the main checkout: `git push gh run/clear-the-shelf` — a run
branch, never base/deploy. Every later write mirrors normally.

## Out of scope

- The reconcile paths (content rebase-replay, JSON CAS re-run).
- Mirror budget and backoff constants.
- Any force-push.

## Resolution — cs1, run clear-the-shelf (2026-09-11T07:15:04Z)

Fixed by `cs1` (`8c38e51`), collected at `b9cbe27`, pinned by `S101-cs1`. An absent remote ref is distinguished from an unreachable remote: absent ⇒ push to create, never `--force`; unreachable still reports `MIRROR-PENDING`. Independently corroborated by this run's own history: every safe-write after wave 0's one-time hand push mirrored cleanly (local == remote at each commit).
