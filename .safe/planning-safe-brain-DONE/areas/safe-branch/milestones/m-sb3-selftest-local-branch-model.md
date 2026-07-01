---
id: m-sb3
slug: selftest-local-branch-model
depends_on:
  - m-sb1
  - m-sb4
owns:
  - skills/threadmill/bin/safe-selftest.mjs
---

## Scope

Cover the local `safe`-branch write model in selftest, keeping it green. The harness today builds a bare remote and pushes to origin/main (safe-selftest.mjs:61-90); the `_safe` worktree is created with `--detach ... main` (812). Retarget it to `git worktree add -B safe ... main`. The cross-machine push-race scenario S26 (571-585) and its pre-push hook (134-169) no longer apply to a never-pushed branch — replace with a local-branch advance assertion. Keep S27 write-lock serialization and the resolver scenarios S28/S59/S60/S63.

## Done when

`node skills/threadmill/bin/safe-selftest.mjs` exits 0 with the local `safe`-branch write path exercised — including same-machine write-lock serialization and a "no push happened, `safe` advanced by one commit" assertion replacing the obsolete cross-machine push-race check.

## Out of scope

- Production write-path code (m-sb1 owns safe-write.mjs).
- Panel code (m-sb2 owns threadmill-panel.mjs); a panel-discovery selftest case here only reads, never edits the panel.
- The resolver read-both behavior itself (m-sb4 owns it); this milestone only asserts it stays green.
- Changing the assertion count target (selftest must stay green; exact count is whatever the rewrite settles on).
- Removing legacy `ledger-selftest.mjs` symlink coverage.

## Expected coordination

Depends on m-sb4 because the read-both resolver scenarios (S60/S63) assert behavior m-sb4 defines; sequence this after m-sb4 lands so the resolver expectations are stable.
