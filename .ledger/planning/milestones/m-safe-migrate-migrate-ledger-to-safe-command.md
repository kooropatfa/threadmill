---
id: m-safe-migrate
slug: migrate-ledger-to-safe-command
depends_on:
  - "m-safe-resolver"
owns:
  - "skills/traktor/bin/ledger-write.mjs"
done_when: "In a repo with only .ledger/, `node ledger-write.mjs --migrate-ledger` renames it to .safe/ preserving git history, sweeps the literal .ledger/→.safe/ refs in threads/escalations/checklist/README, commits once with a trailer; idempotent no-op when .safe/ already exists; refuses when BOTH exist; node --check passes."
---

## Scope
Add an explicit, idempotent `--migrate-ledger` mode mirroring the existing `--migrate-legacy` (ledger-write.mjs:871-919): `git mv .ledger .safe` (preserve blobs/history) + literal-substring `.ledger/`→`.safe/` sweep over threads/, human-escalations/, backlog/, checklist.md, README.md + one commit with the standard trailer + push. Opt-in ONLY — never auto-runs; a half-finished old run is never forced to migrate (the user runs it when convenient). Same guard discipline as the legacy migrator: both-exist → manual resolution; only-new → idempotent no-op.

## Out of scope
- The resolver precedence (m-safe-resolver — same file, SEQUENCED before this).
- The discovery scan (m-safe-discovery).
- Auto-migration / triggering it for the user.
- The bin filename git-mv (m-safe-binmv).

## Expected coordination
Owns the new --migrate-ledger hunk of ledger-write.mjs; SEQUENCED after m-safe-resolver (same file). Copy the --migrate-legacy mechanism verbatim, swapping the dir pair. The selftest (m-safe-selftest) exercises the round-trip.
