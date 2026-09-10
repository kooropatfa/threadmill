---
id: 20260909-2100-safe-table-ignores-declared-record-location
title: safe-table.mjs resolves the record from cwd only — it honours neither SAFE_WORKTREE nor run.json
status: fixed
type: bug
origin: "run:open-pr-repair · found by the orchestrator during the wave-1 monitor pass"
priority: medium
fixed_by: fc2  # run finish-the-class, PR #47
created: 2026-09-09T21:00:00Z
updated: 2026-09-10
cites: ["§4.3", "§7.1", "§7.4", "§8.1-5"]
---
# `safe-table.mjs` reads whatever record the cwd happens to sit on

## What happened

The Threadmill ran its mandated monitor-pass status table from the main clone and got a **completely
different run**:

```
$ node ~/.claude/skills/threadmill/bin/safe-table.mjs        # cwd = main clone, on `main`
run comprehensive-repair · wave undefined/undefined · pass ? (pre-rebrand run.json — migrate: …) · safe @ a546572
| R | ra0 | … | booting |   ← the ARCHIVED run, 33 days stale
```

The live run is `open-pr-repair`. Setting `SAFE_WORKTREE` made no difference. Re-running with the
coordination worktree as cwd produced the correct table:

```
$ cd <worktrees_root>/_safe && node …/safe-table.mjs
run open-pr-repair · … · safe @ db355b4
| Y | ca1 | … | working | beat 7m
```

## Root cause

`safe-table.mjs:55` derives everything from `git rev-parse --show-toplevel` against `process.cwd()`.
There is **no** `SAFE_WORKTREE` / `LEDGER_WORKTREE` / `HUB_WORKTREE` handling in the file (grep
returns nothing), and no read of `run.json`'s recorded location. So the tool reports on whichever
branch the caller's directory happens to be checked out at.

## Why it matters more than it looks

- `safe-write.mjs:316` and `bootstrap-agents.mjs` both honour the env override. `safe-table.mjs` is
  the odd one out, so the toolchain disagrees with itself about where the record is — the same class
  as audit §4.3, now with a **fourth** member.
- The failure is **silent and plausible**: it printed a full, well-formed table of a completed run
  with every row red, which reads exactly like "your fleet is dead" rather than "you are looking at
  the wrong record". The orchestrator only caught it because the run name in the header was wrong.
- This is the run's own monitoring instrument. A Threadmill that reads a stale record cannot run the
  silent-peasant decision tree correctly.

## Suggested fix

Fold it into the record-location work rather than patching it locally: `safe-table.mjs` should call
`rl1`'s `safe-resolve.mjs --intent read --json` (or import the `bin/lib` resolver) so the precedence
ladder — CLI → env → `field.yml` declaration → probe — applies here too. Until then the operational
workaround is: **always run `safe-table.mjs` with the coordination worktree as cwd.**

## Why this is a backlog ticket and not a milestone

Out of doc: the anchor covers the eight open PRs and what they leave owed, and nothing in it reports
this. Per the plan's defer-to-backlog rule it is recorded here rather than becoming a silent
milestone. It is a natural follow-on once `rl1` lands and `rl3`/`rl6` have shown the adoption shape.

## Fixed

Closed by `fc2` in run `finish-the-class` (PR #47). safe-table.mjs resolves through the 1601 ladder instead of git rev-parse --show-toplevel against the caller's cwd.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
