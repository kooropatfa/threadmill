---
id: 1204-ledger-purge-hard-error-fallback
area: ledger-purge
raised_by: plan-ledger-purge
created: 2026-07-10T23:55:00Z
status: confirmed
recommended: hard-error-plus-hint
chosen: hard-error-plus-hint
confirmed_by: confer-consensus
confirmed_at: 2026-07-10T20:52:21Z
affects_milestones: [rd2a]
options:
  - key: hard-error-plus-hint
    label: ".ledger/ (and .agents-hub/) resolver fallback becomes a hard error printing a working one-command migrate hint"
    tradeoff: no silent stragglers — every legacy repo surfaces loudly with its own fix command; recommended
  - key: silent-read-both
    label: keep today's read-both/write-new precedence
    tradeoff: zero friction, but hides legacy repos forever — contradicts the user directive that ledger must be GONE
  - key: warn-fallback
    label: keep the fallback but warn on stderr
    tradeoff: middle ground; agents routinely miss stderr warnings, so stragglers persist
---
## Decision
After the purge, what does the safe toolchain do when it finds only a legacy `.ledger/` (no `.safe/`)?

## Why this matters now
rd2a rewrites `resolveSafeDir` and the read-path precedence in safe-write.mjs; the selftest legacy-only/half-migrated/migration cases assert this exact contract.

## Resolution (confer consensus, 2026-07-10-2202)
Hard error + migrate hint, never silent fallback: "silent compat hides stragglers" (confer record, tradeoffs). The printed hint must be a real, working one-command migration to `.safe` (spec text names `--migrate-legacy`; today's flags split `--migrate-legacy`/`--migrate-ledger` — rd2a converges them so the hint works verbatim). `LEDGER_*` env stays orthogonal (decision 1201). Cites spec §5.3.
