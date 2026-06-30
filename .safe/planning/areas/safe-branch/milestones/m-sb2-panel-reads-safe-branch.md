---
id: m-sb2
slug: panel-reads-safe-branch
depends_on:
  - m-sb1
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
---

## Scope

Teach the dashboard to read the record from the `_safe` worktree on the `safe` branch (0103-A). Today `scanLedgerDirs` SKIPS the coordination worktree as a phantom run (threadmill-panel.mjs:259). Flip that: the `_safe` worktree's `.safe/` IS the record, and discovery must attach it to the correct RUN keyed by the feature worktree/branch recorded in run.json — never surface `_safe` itself as a run. Reads stay plain fs reads: `rowsFromAgentFiles` (734) and `scanAgents` (1013) are reused verbatim; only the discovered path moves.

## Done when

The panel shows a run whose committed `.safe/` record lives only in the sibling `_safe` worktree (not in the run's feature worktree), binding it to the run's feature branch from run.json, and `_safe` is never rendered as its own phantom run.

## Out of scope

- The write path, branch creation, and CLI read-modes (m-sb1 owns safe-write.mjs).
- Selftest coverage (m-sb3 owns safe-selftest.mjs).
- Read-both `.safe`/`.ledger` resolver internals (m-sb4); this milestone keeps the existing `.safe`-preferred discovery at threadmill-panel.mjs:264-265.
- The save-baton / `apiCompact` panel paths (owned by the broadcast-save area).
- Any change to the /tmp beat-reading hot path or the projectName cache.

## Expected coordination

CROSS-AREA: broadcast-save also edits threadmill-panel.mjs (save-baton / `apiCompact`). Both edits touch the same file — open a git thread and sequence the two landings so they do not collide. brain-bridge reads its distillate source from this same `_safe`/`safe`-branch record surface; do not change that read path without flagging it.
