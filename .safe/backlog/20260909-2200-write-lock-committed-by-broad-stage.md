---
id: 20260909-2200-write-lock-committed-by-broad-stage
title: A transient .write-lock got committed because `--stage ".safe"` is too coarse
status: fixed
type: bug
origin: "run:open-pr-repair · self-inflicted by the orchestrator in commit 4b0ddff, caught during wave-2 collection"
priority: medium
fixed_by: fc3  # run finish-the-class, PR #47
created: 2026-09-09T22:00:00Z
updated: 2026-09-10
cites: ["§8.3"]
---
# `safe-write.mjs --stage ".safe"` captures the write-lock it is holding

## What happened

The orchestrator's wave-0 hygiene write used `--stage ".safe"` — the whole record dir — to archive a
completed run's record in one commit. `safe-write.mjs` holds `.safe/.write-lock/owner` for the
duration of its own write, so the directory-wide stage **captured the live lock file** and committed
it:

```
$ git show 4b0ddff:.safe/.write-lock/owner
32973 2026-09-09T21:23:45Z          # a PID + timestamp, frozen into version control
```

Every later `safe-write` release then showed up as a phantom deletion in a clean tree:

```
$ git status --porcelain
 D .safe/.write-lock/owner
```

which is how it was noticed — during a peer's collection, not by any gate.

## Why it matters

- **A checkout inherits a held lock.** Anyone cloning or checking out that commit gets a lock file
  owned by PID 32973 on a machine that may not have it. `safe-write.mjs`'s liveness recovery is
  designed to break a *stale* lock, but it should never have to reason about one that arrived through
  version control.
- **Every writer dirties the tree.** A transient runtime file under version control means a clean
  worktree is impossible while any write is in flight — noise that trains agents to ignore
  `git status`.
- **It defeats the point of the lock.** The lock's meaning is "someone is writing *right now*". A
  committed one asserts that forever.

## Root cause, and it is a workflow flaw not a code one

`--stage ".safe"` is a legitimate mode, but the record dir contains both durable state
(`agents/`, `run.json`, `planning/`, `backlog/`) and transient runtime state (`.write-lock/`). The
orchestrator reached for the coarse path because it was moving many files at once. No gate stops it.

## Fix applied now

- `git rm --cached .safe/.write-lock/owner` — untracked, contents preserved on disk.
- `.gitignore` gains `.safe/.write-lock/`, beside the existing note that `.safe/` is *intentionally*
  tracked. That note is exactly why the exception has to be written down: "the record is tracked" is
  true and "the lock inside it is not" is the missing half.

## Owed follow-up

`safe-write.mjs` should refuse to stage its own lock path regardless of what the caller passes — a
one-line exclusion in the stage step, next to where the lock is acquired. That is a code fix in
`rl2`'s file, so it is recorded here rather than smuggled into a bookkeeping commit. Natural owner:
whoever next holds `bin/safe-write.mjs`.

## Fixed

Closed by `fc3` in run `finish-the-class` (PR #47). underWriteLock() compares path IDENTITY; refuseWriteLockPaths() dies before --edit-cmd spawns AND inside stageAndCommit; writeLockExclude() narrows every positive pathspec of the same git add; unstageWriteLock() resets the index. Negative control reproduces the literal 4b0ddff symptom.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
