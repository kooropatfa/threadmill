---
id: m-sb4
slug: read-both-ledger-compat
depends_on:
  - m-sb1
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/safe-table.mjs
---

## Scope

Preserve back-compat so a repo whose record still uses the OLD committed-`.ledger/`-dir model keeps resolving under the new local-`safe`-branch model. Keep the read-both resolvers that prefer `.safe`, then `.ledger`, then legacy `.agents-hub`, and the half-migrated both-exist guard, in bootstrap-agents.mjs (resolveSafeDir, bootstrap-agents.mjs:26-30) and safe-table.mjs (the `[".safe",".ledger",".agents-hub"]` loop, safe-table.mjs:47). These read whatever dir is checked out — committed-on-default OR the `safe`-branch `_safe` worktree — with no `.ledger/` deletion or `--migrate` step.

## Done when

A repo with only a committed `.ledger/` (old model) and a repo using the local `safe`-branch `.safe/` (new model) both resolve and render through bootstrap-agents.mjs and safe-table.mjs, and a half-migrated repo with both `.safe` and `.ledger` still refuses with the manual-resolution error.

## Out of scope

- The resolver inside safe-write.mjs (resolveSafeDir / refLedgerDirName) — m-sb1 owns that file; this milestone only keeps the cross-file contract consistent with it.
- Panel discovery resolver (m-sb2 owns threadmill-panel.mjs) and panel-metrics.mjs.
- Deleting, moving, or `git mv`-migrating any `.ledger/` directory — explicitly forbidden by the run's hard constraints.
- Adding a `--migrate-ledger` mode or removing back-compat shims.
- Selftest assertions (m-sb3 owns safe-selftest.mjs).

## Expected coordination

m-sb1's safe-write.mjs resolver is the reference implementation; keep the bootstrap-agents.mjs / safe-table.mjs resolvers byte-compatible in precedence and the both-exist guard. m-sb3's S60/S63 resolver scenarios assert this behavior — coordinate the contract before m-sb3 finalizes its assertions.
