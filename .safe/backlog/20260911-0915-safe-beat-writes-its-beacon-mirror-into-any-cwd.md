---
id: 20260911-0915-safe-beat-writes-its-beacon-mirror-into-any-cwd
title: "safe-beat writes `.agent-beacon.local.json` into whatever directory it runs from — a Peasant beating from its session's main-repo cwd rewrites the main checkout's mirror, silently"
status: fixed
tracked_by: "unassigned"
fixed_by: "cs13"
type: defect
priority: low
created: 2026-09-11T09:15:00Z
updated: 2026-09-11T13:28:18Z
origin: "run:clear-the-shelf · cs12, found on itself"
cites: ["backlog:20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries", "backlog:20260911-0220-dispatch-brief-never-asks-for-a-beacon-fold"]
---
# The beat lands in the right beat file and the wrong beacon mirror

## Repro

An in-session Peasant's Bash cwd is reset to the SESSION's directory — the main checkout — between
calls. The dispatch brief's beat one-liner carries the beats dir but no `cd`:

```sh
SAFE_BEATS_DIR=/tmp/claude/safe/threadmill node ~/.claude/skills/threadmill/bin/safe-beat.mjs cs12 "<step>"
```

Run from `/Users/m/projects/threadmill` (on `main`), the beat LINE lands correctly in
`<beats>/cs12.jsonl`. But safe-beat's local mirror write — `BEACON_FILE`, default
`.agent-beacon.local.json`, resolved against the CWD — rewrote
`/Users/m/projects/threadmill/.agent-beacon.local.json`, a PRE-EXISTING file in the main checkout
(its `metrics` block dates 2026-07-02), with cs12's step text and heartbeat, three times before cs12
noticed. The file is gitignored (`.agent-*.local.json`), so `git status` stays clean and nothing flags
it. From a cwd the Bash sandbox refuses (a subdirectory of the worktree) the same call prints
`BEACON NOT WRITTEN … EPERM` — loud and correct, cb1's fix — but the main checkout IS on the sandbox's
write allowlist (it is the session cwd), so there the wrong write succeeds in silence.

## Why it matters

The mirror is what `safe-write.mjs --beacon` folds into the git tier. A Peasant beating from the wrong
cwd leaves its OWN worktree's mirror stale (its next fold publishes an old step) and plants a step
that is not the main checkout's in the file whoever works there reads — the orchestrator runs from
that checkout. The mirror is keyed by nothing, so neither reader can tell.

## Proposed fix

Either (a) safe-beat refuses to write a mirror outside the agent's own checkout — the `<id>`'s agent
file records its `worktree`; a mismatch prints one loud line and the beat line still lands — or (b)
the dispatch brief's beat one-liner carries `cd <worktree> &&` (or `BEACON_FILE=<worktree>/…`) the way
it already carries `SAFE_BEATS_DIR` (`references/launch-modes.md`). (a) protects every caller; (b) is
one line.

## Out of scope

- The beat line itself — it lands where it should.
- The sandbox allowlist.
- Restoring the rewritten file: its prior `step`/`last_heartbeat` are unrecoverable, and the next
  beat from that checkout overwrites them anyway.

## Resolution — cs13, run clear-the-shelf (2026-09-11T13:28:18Z)

Fixed by `cs13` (`503981a` lib, `c4ef9db` safe-beat, `0b7c938` safe-write fold, `4998e2d` S120-cs13), collected at `f788597`. `bin/lib/beacon-mirror.mjs` decides where a member's mirror lives; safe-beat writes by it (and hands the same path to its panel-metrics child), and safe-write's `--beacon` fold and lock snapshot read by it — fixing only safe-beat left S120's leg C red, because the fold still read the main checkout's mirror. **Default accepted by the orchestrator as a technical choice within the ticket, not a product decision:** when nothing identifies an owner, the mirror stays in the cwd (single-agent runs, S29/S88d and the operator's `session-<repo>` hook all rely on it); the loud refusal applies when the cwd's `.agent-session.md` names ANOTHER member and no record gives this member's worktree. Remainder filed by cs13: `20260911-1320` (safe-run and a direct panel-metrics `--report` still key on cwd).
