---
id: f3
slug: safe-selftest-local-model
depends_on:
  - f1
  - f4
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: Selftest builds the `_safe` worktree with `git worktree add -B safe ... main`, replaces the cross-machine push-race S26 with a local-branch advance assertion, keeps S27 + resolver scenarios, and the suite is fully green.
---
## Scope
Cover the local `safe`-branch write model in selftest, keeping it green. The harness today builds a bare remote and pushes to origin/main (safe-selftest.mjs:61-90); the `_safe` worktree is created `--detach ... main` (812). Retarget to `git worktree add -B safe ... main`. The cross-machine push-race S26 (571-585) and its pre-push hook (134-169) no longer apply to a never-pushed branch — replace with a local-branch advance assertion. Keep S27 write-lock serialization and resolver scenarios S28/S59/S60/S63.

## Done when
Selftest builds the `_safe` worktree on the `safe` branch, replaces S26 with a local-branch advance assertion, keeps S27 + resolver scenarios, and the suite is fully green.

## Out of scope
- The write-path change itself (f1).
- Read-both resolver code (f4 — this only tests it).
- Panel tests (f2).
- Adding net-new feature coverage beyond the safe-branch model.

## Expected coordination
Depends on f1 (the new write path it tests) and f4 (the resolvers whose scenarios it keeps green).
