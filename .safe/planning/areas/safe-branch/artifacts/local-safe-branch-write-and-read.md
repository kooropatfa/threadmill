# Artifact — local `safe`-branch write & read model

Sketch backing decisions 0101 (write path), 0102 (branch seeding), 0103 (panel read).
Cites the current code so the executor reuses, not reinvents.

## Today (remote-coupled, on the DEFAULT branch)

```
caller worktree (feature branch)
   │  safe-write.mjs --beacon/--acquire-lock/...
   ▼
_safe|_ledger worktree  (detached, sits at <remote>/<base>)
   │  withLock(atomic mkdir .write-lock)          safe-write.mjs:404-425
   │  refreshToBase():  git fetch <remote> <base>
   │                    git reset --hard <remote>/<base>   safe-write.mjs:434-437
   │  runMutation() + validate
   │  git add <named paths>  (never -A)
   │  git commit -m ... -m TRAILER
   │  git push HEAD:<base>   (reset-and-rerun on non-ff)    safe-write.mjs:979-998
   ▼
REMOTE <base>  ← single source of truth (the master-record anti-pattern)

panel: scanLedgerDirs finds <run-worktree>/.safe on disk (the feature worktree has
       the committed .safe/ because <base> == default branch == checked out there),
       reads agents/*.json + run.json as plain files.        threadmill-panel.mjs:248-272, 734-759
```

Problem: `fetch`/`reset --hard`/`push` all require the record to live on a REMOTE branch, and
"on the default branch" leaks the high-write record onto master. Both rejected by index.md.

## Target (always local, dedicated `safe` branch)

```
ONE-TIME per repo (m-sb1, decision 0102-A):
   git worktree add -B safe  <repo>-worktrees/_safe  <base>   # dedicated branch off base, never pushed
   (re-run: git worktree add <path> safe  — reuse existing branch)

caller worktree (feature branch)
   │  safe-write.mjs  (same CLI, same modes)
   ▼
_safe worktree  (checked out ON the `safe` branch — NOT detached, NO remote)
   │  withLock(.write-lock)                       ← UNCHANGED serializer
   │  read fresh state from working tree           ← tree IS at branch tip (lock serializes writers)
   │      (replaces refreshToBase fetch+reset)     decision 0101-B
   │  runMutation() + validate                     ← UNCHANGED
   │  git add <named paths> (never -A)             ← UNCHANGED
   │  git commit -m ... -m TRAILER                 ← UNCHANGED
   │  (NO push; NO reset-and-rerun — no remote race to replay)
   ▼
LOCAL refs/heads/safe  ← single source of truth, never pushed, never on master

panel (m-sb2, decision 0103-A):
   discovery associates <repo>-worktrees/_safe/.safe with the RUN (keyed by the run's
   feature worktree/branch from run.json) instead of SKIPPING _safe as a phantom
   (flip threadmill-panel.mjs:259); reads agents/*.json + run.json as plain files — unchanged.
```

## What stays (reuse, do not reinvent)
- `.write-lock` atomic-mkdir + stale-TTL + exit-hook release — safe-write.mjs:395-425. It already
  serializes one machine, which is the whole world for a local-only branch.
- Every mutation fn (mutBeacon, mutAcquire, mutClaim, mutRun, mutSend, ...) and its validation —
  safe-write.mjs:500-890. Only the surrounding fetch/reset/push scaffolding changes.
- Stage-by-name (never -A), the TRAILER, the JSON tmp+rename writes.
- Read-both `.safe`/`.ledger` resolvers (resolveSafeDir, refLedgerDirName) — kept for compat.
- Panel direct-fs reads (rowsFromAgentFiles, scanAgents) — unchanged; only the discovered PATH moves.

## What changes
- refreshToBase → "ensure on `safe`, read tree" (no fetch/reset). safe-write.mjs:434-437.
- pushWithRetry / the reset-and-rerun push loop → plain commit (no remote). safe-write.mjs:441-451, 979-998.
- read-only modes `--inbox`/`--check-lock` use `git show <remote>/<base>:...` (safe-write.mjs:294-341)
  → must read from local `safe` ref (`git show safe:...` or read the `_safe` worktree files). m-sb1.
- run.json gains the link the panel needs: which feature worktree/branch this `safe`-branch record
  serves (so discovery can attach `_safe/.safe` to the right run, not surface `_safe` as a run). m-sb2.
- Branch creation/seeding (decision 0102) — m-sb1.

## Open seams flagged to other areas
- brain-bridge: the snapshot/distillate read point is the `_safe` worktree's `.safe/` on the `safe`
  branch (or `git show safe:.safe/...`). That is the stable read surface to distill from.
- broadcast-save: also edits threadmill-panel.mjs (save-baton/apiCompact). m-sb2 edits the same file
  (discovery + run association). Coordinate via a git thread before either lands.
