---
id: m-safe-resolver
slug: prefer-safe-fallback-ledger
depends_on: []
owns:
  - "skills/traktor/bin/ledger-write.mjs"
  - "skills/traktor/bin/bootstrap-agents.mjs"
done_when: "With only .ledger/ present the resolver still returns it (old runs unbroken); with .safe/ present it is preferred; the .agents-hub legacy fallback still works; SAFE_BASE overrides LEDGER_BASE (SAFE_*||LEDGER_*||HUB_* precedence) at the enumerated read sites; node --check passes on both files."
---

## Scope
Teach the canonical resolver `resolveLedgerDirName()` (ledger-write.mjs:256) and its mirror in bootstrap-agents.mjs (:24-34) the new precedence **prefer `.safe`, fallback `.ledger`, then `.agents-hub`** — so NEW runs adopt `.safe/` while EVERY existing `.ledger/` run keeps resolving unchanged (no live run of any project breaks). Add `SAFE_*` env precedence (`SAFE_*||LEDGER_*||HUB_*`) at the enumerated LEDGER_* read sites in ledger-write.mjs (REMOTE/BASE/WORKTREE/BEATS_DIR/LOCK_TTL_MIN/TAKEOVER_GRACE/TRAKTOR_DEAD_MIN). This is the safety foundation the whole rename rests on.

## Out of scope
- The filesystem discovery scan (m-safe-discovery owns ledger-table/panel-metrics/scanLedgerDirs).
- The --migrate-ledger command (m-safe-migrate — same file, SEQUENCED after).
- The bin filename git-mv (m-safe-binmv — touches this file's NAME last).
- Panel UI; creating any `.safe/` dir on disk.

## Expected coordination
Owns ledger-write.mjs's resolver+env hunks; SEQUENCED before m-safe-migrate (same file). bootstrap-agents.mjs mirror must match the resolver byte-for-byte in precedence. m-ctx-report's panel-metrics reads LEDGER_BEATS_DIR → it inherits the SAFE_* shim automatically once this lands.
