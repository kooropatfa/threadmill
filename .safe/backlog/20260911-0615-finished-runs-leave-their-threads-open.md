---
id: 20260911-0615-finished-runs-leave-their-threads-open
title: "Threads from finished runs stay `status: open`, so every new member's inbox triage inherits them"
status: fixed
tracked_by: "unassigned — no milestone in clear-the-shelf owns threads/"
fixed_by: "cs12"
type: defect
priority: low
created: 2026-09-11T06:15:00Z
updated: 2026-09-11T09:23:06Z
origin: "run:clear-the-shelf · orchestrator triage while writing the revival briefs"
---
# Fifteen open threads, none of them from this run

## Repro

```sh
cd /Users/m/projects/threadmill-worktrees/_safe/.safe/threads
for f in *.md; do printf "%s %s\n" "$(grep -m1 '^status:' "$f")" "$f"; done | grep open
```

Fifteen threads dated 2026-09-08 / 2026-09-09 — from `planning/confer-plan-panel`, `ca1`, `rl1`,
`rl4`, `rl6`, all of whose runs finished and whose records are archived under
`planning/archive/` — still read `status: open`, and eleven of them are `addressed_to: broadcast`.

## Why it matters

Phase 0 step 7 tells every booting member: *"threads where `addressed_to: broadcast` AND open AND not
yours → decide if it is in scope"*. So each of this run's eight members had to read and dismiss
fifteen threads belonging to runs that no longer exist, on every boot and every inbox re-check. It is
a cost paid per member per boot, and it trains members to skim the one channel that carries real
coordination.

The archive ritual moves `run.json`, `agents/` and the milestones into `planning/archive/<vN>-<run_id>/`
(see `git show ac311d9`) and deliberately does NOT move `threads/` — thread history is worth keeping
in place. But "keep the file" and "keep it OPEN" are different things.

## Proposed fix

Either (a) the run opener (backlog `20260911-1120`, cs1) resolves every still-open thread whose
`opened_by` belongs to the run being archived, stamping `status: resolved` with a one-line reason
(`closed with run <run_id>`), or (b) the boot-time triage filters threads by the current run's member
ids and says so in `safe-protocol.md` Phase 0 step 7. (a) keeps the read cheap for every reader and is
one more thing the opener already has the information to do; (b) leaves the record honest about what
was never answered. Pick one, pin it with a selftest case over a record holding a foreign open thread.

## Out of scope

- Deleting or rewriting any thread body (history stays verbatim).
- Moving `threads/` into the archive.
- The fast-lane inbox (`inbox-<id>.md`) — ephemeral, not affected.

## Resolution — cs12, run clear-the-shelf (2026-09-11T09:23:06Z)

Fixed by `cs12` (`96c6af4`, pinned by `S117-cs12`), collected at `db86954` — option (a): `--run --open` now resolves every still-open thread whose `opened_by` belongs to the run it archives, stamping a one-line reason, and its receipt names every thread it closed. cs8's ownPaths contract is honoured and proven: two deliberately broken versions (thread paths left out of `paths`; reconcile ignoring ownPaths) each turn S117 red, and a push race keeps the other machine's reply. **Scope, stated honestly:** this closes the class for every FUTURE opening. The 31 threads left open by runs v8–v11 (archived by hand, before the opener existed) are not reached by it — filed as `20260911-0930` with a one-time sweep recommended.
