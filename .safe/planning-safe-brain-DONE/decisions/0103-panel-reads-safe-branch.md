---
id: 0103
area: safe-branch
status: confirmed
recommended: A
chosen: A
confirmed_by: user (batch review)
affects_milestones: [m-sb2]
---
## Question
Today the panel discovers a run by scanning worktrees for an on-disk `.ledger/`/`.safe/` directory
(scanLedgerDirs, threadmill-panel.mjs:248-272) and reads committed state by reading the
checked-out files in that dir (rowsFromAgentFiles reads `<safePath>/agents/*.json` directly,
threadmill-panel.mjs:734-759; run.json likewise). With the record now living on a dedicated `safe`
branch — checked out in a sibling `_safe` worktree, NOT in the run's own feature worktree — the
run's own worktree no longer contains a `.safe/` dir. How does the panel find and read the record?

## Options
- key: A
  label: Point discovery at the `_safe` worktree's checked-out `.safe/` dir (the same path safe-write writes to) and read its files directly, as today
  tradeoff: Discovery scans `<repo>-worktrees/_safe/.safe/` (it already special-cases and SKIPS `_safe`/`_ledger` as a phantom run at threadmill-panel.mjs:259 — that skip must FLIP to "this IS where the record lives"). Reads stay plain fs reads of checked-out files (no git). The run's identity (project/branch/worktree) still comes from the feature worktree; only the record path moves to `_safe`. Smallest read-side change; reuses rowsFromAgentFiles/scanAgents verbatim.
- key: B
  label: Panel reads the record via `git show safe:.safe/...` against the run's repo, no worktree dependency
  tradeoff: Works even if the `_safe` worktree was pruned, and is robust to a dirty working tree. But it rewrites every direct fs read (scanAgents, rowsFromAgentFiles, run.json reads) into git plumbing calls — many spawnSync per refresh, on the panel's hot path — and the panel is explicitly tuned to avoid per-run git spawns (the projectName cache, the 30s discover memo). Higher cost + bigger diff.
- key: C
  label: Keep reading /tmp beats only for live state; drop committed-record reads from the panel entirely
  tradeoff: Loses the beatless fallback (idle/finished runs with agent files but no beats, threadmill-panel.mjs:681-684) — those runs vanish from the dashboard. Regression.

## Recommendation
A. The panel already reads checked-out files, not git; keeping that and just relocating the record
path to the `_safe` worktree is the minimal, performance-preserving change. The one real edit is the
phantom-run skip at threadmill-panel.mjs:259 (`if (base === "_ledger" || base === "_hub") return;`):
under the dedicated-branch model the `_safe` worktree is no longer a phantom — it IS the record — so
discovery must associate that `.safe/` with the correct RUN (by the run's feature worktree/branch
recorded in run.json), not surface `_safe` itself as a run. This is the crux and belongs in m-sb2.
Option B's git-per-read cost fights the panel's existing performance design; C drops the beatless
fallback. CROSS-AREA: broadcast-save also edits threadmill-panel.mjs (save-baton/apiCompact) — flag a
git thread so the two panel edits don't collide.
