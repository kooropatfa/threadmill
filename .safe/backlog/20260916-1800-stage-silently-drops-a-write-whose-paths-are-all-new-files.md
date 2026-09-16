---
id: 20260916-1800-stage-silently-drops-a-write-whose-paths-are-all-new-files
title: "`safe-write --stage` commits nothing, exit 0, when every path it was given is a NEW file — the write-lock exclude pathspec swallows an untracked-only `git add`"
status: open
tracked_by: "unassigned"
type: defect
priority: high
created: 2026-09-16T18:00:00Z
updated: 2026-09-16T18:00:00Z
origin: "run:traktor-zero · the Threadmill hit it live trying to commit two new milestone documents"
cites:
  - "backlog:20260909-2200-write-lock-committed-by-broad-stage — the commit that added the exclude"
---

## The defect

`stageAndCommit` (`safe-write.mjs:1321`) runs:

```js
git(["reset", "-q"], safeWt);
const add = git(["add", ...paths, ...writeLockExclude()], safeWt);
```

`writeLockExclude()` appends `:(exclude)<lock>`. When **every** path in `paths` is untracked, that
add stages **nothing** and still exits 0. The emptiness test one line later is therefore satisfied,
`stageAndCommit` returns false, and the caller prints `safe-write: nothing to commit` and exits 0.

The write is silently lost. The files stay on disk in the coordination worktree as untracked debris —
`rollbackUncommitted` restores tracked modifications and deliberately never removes what an edit-cmd
created — so the next writer inherits a dirty `_safe`.

## Repro (verified 2026-09-16 in the `_safe` worktree)

```sh
git reset -q
# A: exactly what --stage does, with only-new paths
git add new-a.md new-b.md ':(exclude).safe/.write-lock'
git diff --cached --quiet; echo $?      # → 0   NOTHING staged
# B: same files, no exclude
git reset -q; git add new-a.md new-b.md
git diff --cached --quiet; echo $?      # → 1   staged
# C: add ONE tracked path to invocation A and everything stages, new files included
```

C is the tell: the exclude only swallows the add when no pathspec in the invocation matches something
git already knows.

## Why nobody hit it before

Almost every record write touches a tracked file — a beacon folds `agents/<id>.json`, a reply appends
to an existing thread, a run fold rewrites `run.json`. A write whose paths are **all** new is rare:
installing a fresh milestone set, or filing a batch of new tickets. This very ticket needed the
workaround to land.

## Severity

Silent loss with a success-shaped message, in the one bin the whole coordination record is written
through. An orchestrator that installs a wave's milestone documents and reads `nothing to commit`
has no reason to suspect the wave was never recorded — the exit code says it worked.

## Fix sketch (decide in the lane, do not assume)

- The exclude exists so a broad stage cannot sweep the live lock into a commit (`20260909-2200`).
  It must keep doing that.
- `unstageWriteLock()` already re-reads the index and drops anything under the lock that reached it
  anyway — the bin's own belt-and-braces. If that post-condition is genuinely sufficient, the
  pathspec is redundant and can go; if it is not, the exclude has to be applied by a mechanism that
  does not change what `git add` matches.
- Whichever way: **the emptiness test must be able to tell "nothing changed" from "the add matched
  nothing"**, because today they are the same value. A write that names paths which exist on disk
  and stages none of them is a failure, not a no-op.
- A fixture must stage a write whose paths are ALL new files and assert the commit lands. Prove it
  non-vacuous by restoring the current add and watching it fail.
