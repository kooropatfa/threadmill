---
id: f4
slug: safe-readboth-compat
depends_on:
  - f1
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/safe-table.mjs
done_when: A repo whose record still uses the old committed-`.ledger/`-dir model resolves and renders under the new local-`safe`-branch model, with no `.ledger/` deletion or `--migrate` step.
---
## Scope
Preserve back-compat so a repo whose record still uses the OLD committed-`.ledger/`-dir model keeps resolving under the new local-`safe`-branch model. Keep the read-both resolvers that prefer `.safe`, then `.ledger`, then legacy `.agents-hub`, and the half-migrated both-exist guard, in bootstrap-agents.mjs (resolveSafeDir, :26-30) and safe-table.mjs (the `[".safe",".ledger",".agents-hub"]` loop, :47). These read whatever dir is checked out — committed-on-default OR the `safe`-branch `_safe` worktree — with no `.ledger/` deletion or `--migrate`.

## Done when
A repo on the old committed-`.ledger/`-dir model resolves and renders under the new model, no `.ledger/` deleted, no `--migrate` run.

## Out of scope
- The write path (f1).
- Panel discovery flip (f2).
- Removing any read-both fallback (gated on a later user "git OK").
- Mass-migrating `.ledger/` anywhere.

## Expected coordination
Depends on f1. f3's resolver selftest scenarios assert this behavior stays green.
