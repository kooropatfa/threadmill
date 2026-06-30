---
id: f1
slug: safe-write-local-branch
depends_on: []
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: A fresh run writes its committed record onto a never-pushed local `safe` branch via the `_safe` worktree, no fetch/reset/push remains in the write path, and the write-lock still serializes concurrent writers.
---
## Scope
Make the raw safe live on a dedicated, never-pushed local `safe` branch (0102-A). Create/reuse the `_safe` worktree with `git worktree add -B safe <path> <base>`; replace `refreshToBase` (safe-write.mjs:434-436) and the `pushWithRetry`/reset-and-rerun loop (safe-write.mjs:441-451, 905-998) with a plain in-lock commit on `safe` — read tree, validate, stage-by-name, commit (0101-B). Point read-only `--inbox`/`--check-lock` at the local `safe` ref. Keep the `.write-lock`, by-name staging, trailer, and every mutation/validation function unchanged.

## Done when
A fresh run writes its committed record onto a never-pushed local `safe` branch via the `_safe` worktree, no fetch/reset/push remains in the write path, and the write-lock still serializes concurrent writers.

## Out of scope
- Panel read-side changes (f2 owns threadmill-panel.mjs).
- Selftest retargeting (f3 owns safe-selftest.mjs).
- Read-both `.ledger` compat resolvers (f4).
- Any `.ledger/` deletion or `--migrate` step.
- SKILL.md prose documenting the worktree-create line (f5 owns SKILL.md).

## Expected coordination
f2/f3/f4 all build on this branch model; this is the area root (depends_on []). The new `safe`-branch read point this publishes is consumed by f2 (panel) and f6 (distillate snapshot) — keep it stable.
