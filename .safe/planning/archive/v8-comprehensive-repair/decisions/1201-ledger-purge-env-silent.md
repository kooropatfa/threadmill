---
id: 1201-ledger-purge-env-silent
area: ledger-purge
raised_by: plan-ledger-purge
created: 2026-07-10T23:55:00Z
status: confirmed
recommended: silent-accept
chosen: silent-accept
confirmed_by: confer-consensus
confirmed_at: 2026-07-10T20:52:21Z
affects_milestones: [rd2a]
options:
  - key: silent-accept
    label: LEDGER_* env aliases stay silently accepted; docs stay silent
    tradeoff: zero breakage for existing scripts/sessions; legacy strings survive in code (allowlisted); recommended
  - key: deprecate-warn
    label: accept but print a deprecation warning
    tradeoff: nudges migration; noisy on every invocation, pollutes tool output agents parse
  - key: drop
    label: remove LEDGER_* env reads entirely
    tradeoff: purest purge; silently breaks any environment still exporting LEDGER_BASE/LEDGER_WORKTREE/LEDGER_BEATS_DIR
---
## Decision
Do the `LEDGER_*` environment fallbacks (`LEDGER_REMOTE/BASE/WORKTREE/BEATS_DIR/LOCK_TTL_MIN/TAKEOVER_GRACE/TRAKTOR_DEAD_MIN`, read across safe-write.mjs, confer.mjs et al.) survive the §5 purge?

## Why this matters now
rd2a's done_when is a grep over live files; without a settled allowlist the purge target is undefined. Env reads are the largest legitimate survivor class.

## Resolution (confer consensus, 2026-07-10-2202)
Code accepts `LEDGER_*` silently as fallbacks behind `SAFE_*`; documentation never mentions them again. Cites spec §5.3.
