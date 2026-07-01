---
id: m-safe-discovery
slug: discover-both-safe-and-ledger
depends_on: []
owns:
  - "skills/traktor/bin/ledger-table.mjs"
  - "skills/traktor/bin/panel-metrics.mjs"
done_when: "A tree with one .ledger/ run and one .safe/ run → both appear in ledger-table and panel-metrics discovery; the traktor-panel scanLedgerDirs hunk accepts both (coordinated separately, see below); node --check passes."
---

## Scope
Make every filesystem discovery accept BOTH `.safe/` and `.ledger/` (keep `.agents-hub`) so the panel + table + metrics show OLD and NEW runs through the transition. Concretely: `ledger-table.mjs:46` and `panel-metrics.mjs:154` (`for (const d of [".ledger",".agents-hub"])` → add `.safe`), and the `traktor-panel.mjs scanLedgerDirs` (:233, `name===".ledger"` → also `.safe`). NOTE: the traktor-panel.mjs hunk is owned here but that file is also touched by m-ux-needsyou-server (a DIFFERENT function) — sequence so the two never edit the same lines.

## Out of scope
- The resolver precedence (m-safe-resolver owns ledger-write.mjs + bootstrap).
- The --migrate-ledger command (m-safe-migrate).
- The bin filename renames (m-safe-binmv).
- Env var precedence (m-safe-resolver).

## Expected coordination
Owns ledger-table.mjs + panel-metrics.mjs fully; the scanLedgerDirs hunk of traktor-panel.mjs is shared with m-ux-needsyou-server — one-writer-at-a-time, disjoint functions, coordinate at synthesis. panel-metrics discovery change must match the same dir-name set as the resolver.
