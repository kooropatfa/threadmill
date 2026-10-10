# `--stage` of one new file by its exact path commits nothing

**Reported:** 2026-10-10, familyhub planning run `lejek-sprzedazowy` (first reproduction already on
2026-09-19 in the `warsztaty-szkoly` run, worked around there with a hand-rolled committer).
**Severity:** a silently dropped safe write - the corruption the bin's own header names. Exit 0,
`safe-write: nothing to commit`, the file sits untracked in the record worktree. Every planner and
Peasant brief prescribes staging single files, so a whole wave of drafts can "land" nowhere while
every call reports success.
**Status:** fixed in this PR; regression case S27d in `safe-selftest.mjs`.

## Measured (git 2.45.2, macOS)

In the record worktree, with `.safe/planning-x/index.md` untracked:

| command | staged |
|---|---|
| `git add .safe/planning-x/index.md` | 1 |
| `git add .safe/planning-x/index.md ':(exclude).safe/.write-lock/'` | 0 |
| `git add .safe/planning-x/index.md ':!.safe/.write-lock'` | 0 |
| `git add .safe/planning-x ':(exclude).safe/.write-lock'` | 10 |

A directory pathspec beside the exclude works; a lone new file beside it does not. `stageAndCommit`
built the second form, so `git diff --cached --quiet` was true and the bin returned "nothing to
commit". S27b (the coarse stage of the whole record dir) stayed green because it names a directory.

## Fix

`git add -- <paths>` with no exclude pathspec. The held write-lock is kept out of the commit by
`unstageWriteLock()`, which already re-read the index and reset anything under the lock - it was the
belt, it is now the only strap. Naming the lock in `--stage` is still refused before the edit-cmd
runs (`refuseWriteLockPaths`, S27c).

## Regression

S27d stages one new file by its exact path while the lock is held and asserts: the commit lands,
the bin does not print "nothing to commit", an unnamed sibling file does NOT ride along, nothing
under `.write-lock` is in the tree. Drill after the fix: 151/151 PASS.
