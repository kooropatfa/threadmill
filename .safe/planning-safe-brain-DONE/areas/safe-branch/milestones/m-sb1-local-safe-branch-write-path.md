---
id: m-sb1
slug: local-safe-branch-write-path
depends_on: []
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/SKILL.md
---

## Scope

Make the raw safe live on a dedicated, never-pushed local `safe` branch. Create/reuse the `_safe` worktree with `git worktree add -B safe <path> <base>` (0102-A); replace `refreshToBase` (safe-write.mjs:434-436) and the `pushWithRetry`/reset-and-rerun loop (safe-write.mjs:441-451, 905-998) with a plain in-lock commit on `safe` — read tree, validate, stage-by-name, commit (0101-B). Point read-only `--inbox`/`--check-lock` (safe-write.mjs:297-298, 321-322) at the local `safe` ref. SKILL.md documents the new worktree-create line.

## Done when

Running any `safe-write.mjs` mutation (e.g. `--beacon`, `--claim`, `--send`) inside the `_safe` worktree advances `refs/heads/safe` with one commit carrying the TRAILER and no `git fetch`/`reset --hard`/`push` is executed, and `--inbox`/`--check-lock` read the committed record from the local `safe` ref.

## Out of scope

- Panel discovery/read changes (m-sb2 owns threadmill-panel.mjs).
- Selftest rewrites for the local-branch model (m-sb3 owns safe-selftest.mjs).
- The `.safe`/`.ledger` read-both resolver semantics beyond keeping the existing call (m-sb4 owns the resolver behavior).
- Removing the back-compat `ledger-*.mjs` symlinks or any `--migrate-*` mode.
- Mass-migrating any on-disk `.ledger/` directory.

## Expected coordination

None within this area before m-sb2/m-sb3; those depend on this milestone's write model and CLI surface being settled first.
