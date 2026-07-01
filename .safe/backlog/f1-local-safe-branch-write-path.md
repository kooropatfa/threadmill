---
id: bk-f1
slug: local-safe-branch-write-path-DEFERRED
owns:
  - skills/threadmill/bin/safe-write.mjs
status: deferred
reason: half-rebuilt, multiple code paths inconsistent — needs a dedicated, careful pass
---
## Scope
Make the raw safe live on a dedicated, never-pushed local `safe` branch (decisions 0101-B, 0102-A).
DEFERRED from the safe-brain-and-skill-fixes run: f1's implementation is half-rebuilt and NOT
integrated. The other 9 milestones shipped on the OLD (remote-push) write-path.

## Bugs found during integration (fix these in the dedicated pass)
1. **worktree lands on `main` not `safe`** — `git worktree add -B safe <path> <base>` didn't move the
   worktree onto `safe` in the fixture; ended up `[main]`. Root: base-ref resolution / master-main skew.
2. **`worktreeHasRecord()` bootstrap deadlock** — readiness required an existing `.safe/` dir, but on
   the FIRST write the freshly-branched `safe` worktree has no record dir yet → 10 retries → die.
   (Partial fix drafted on a WIP commit: key readiness on "worktree checked out on `safe`" instead.)
3. **`*_WORKTREE` pointing at a SEPARATE clone** (the old shared-hub-clone model, e.g. the selftest
   fixture's `hub`) can't host `git worktree add` → misleading "race did not settle".
   (Partial fix drafted: ignore a separate-clone override, fall back to main-clone `_safe`.)
4. **Other modes assume the OLD worktree location** — after `ensureSafeWorktree`, `--acquire-lock`
   (and likely --claim/--send/--run/--migrate) still look for `.ledger/` in the old spot. The file is
   INCONSISTENTLY half-rebuilt: f1 reworked one path, not all. Needs a coherent single pass defining
   where the worktree + record live across EVERY mode.

## Done when
On a fresh repo AND the selftest fixture (LEDGER_WORKTREE set), every mode (--claim/--send/
--acquire-lock/--run/--migrate) writes to a never-pushed local `safe` branch in a main-clone `_safe`
worktree, nothing is pushed, and the retargeted selftest (see below) is fully green.

## Out of scope
- The other 9 milestones (already shipped).
- Changing the read-both resolvers (f4 done).
- Deleting the remote-push path before the local model is proven.

## Also needed (paired)
Retarget ~25 selftest scenarios (S5-S28, S30, S35, S59, S60 etc.) from reading the bare remote
(`remoteJSON`/`remoteHas`/`commitCount` on `main`) to reading the local `safe` ref — ONLY after the
write path above is coherent. f3's S64/S65 already cover the local model and are self-adapting.

## Partial-fix commits (on the abandoned integration attempt / f1 branch)
- f1 branch: bbfe53a, cb902e7 (f1's original two commits)
- WIP repair: the commit "partial f1 repair — ignore separate-clone *_WORKTREE, key worktree-ready on 'safe'"
  (on the first integration branch, now rebuilt) — salvage the worktreeReady + resolveSafeWorktree ideas.
