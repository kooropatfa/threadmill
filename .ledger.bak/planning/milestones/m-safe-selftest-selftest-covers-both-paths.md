---
id: m-safe-selftest
slug: selftest-covers-both-paths
depends_on:
  - "m-safe-resolver"
  - "m-safe-binmv"
owns:
  - "skills/traktor/bin/ledger-selftest.mjs"
done_when: "The selftest (invoked as its renamed self, safe-selftest.mjs, with a thin ledger-selftest shim) passes 100% — including NEW cases: a .ledger/-only repo still resolves (fallback), and a --migrate-ledger round-trip lands on .safe/ preserving history. No existing S-number collisions."
---

## Scope
Rename `ledger-selftest.mjs` → `safe-selftest.mjs` (thin shim kept) and update it to invoke the renamed `safe-*.mjs` bins, and to exercise BOTH the new `.safe/` path AND the `.ledger/` fallback — proving the rename is non-breaking. Add cases: (1) a `.ledger/`-only repo resolves via fallback; (2) a `--migrate-ledger` round-trip renames `.ledger/`→`.safe/` preserving git history and sweeping refs. Renumber/extend without colliding the existing S-numbers (currently up to S58).

## Out of scope
- The resolver/migrate IMPLEMENTATIONS (m-safe-resolver / m-safe-migrate — this only tests them).
- The panel and Track A/C UI.
- The bin rename mechanics (m-safe-binmv — this consumes the renamed bins).

## Expected coordination
Owns ledger-selftest.mjs; depends on m-safe-binmv (renamed bins must exist) and m-safe-resolver (the precedence it tests). This is the safety proof for the whole Track B — must be green before the finisher.
