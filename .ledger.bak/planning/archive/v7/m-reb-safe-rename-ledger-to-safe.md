---
id: m-reb-safe
slug: rename-ledger-to-safe
owns:
  - skills/traktor/bin/ledger-write.mjs
  - skills/traktor/bin/ledger-run.mjs
  - skills/traktor/bin/ledger-beat.mjs
  - skills/traktor/bin/ledger-table.mjs
  - skills/traktor/references/ledger-protocol.md
depends_on: ["m-reb-slug", "m-reb-bin-docs"]
done_when: "The threadmill skills + tools read/write .safe/, `safe-write --migrate-ledger` converts a .ledger/ in place AND a tool run against an un-migrated .ledger/ prints the exact migration+resume instruction (never silently fails or corrupts it), ledger-selftest passes, and rg -i \"\\\\bledger\\\\b\" over skills/docs returns only allowlisted historical mentions."
---

## Scope
HARD-rename the coordination record "Ledger" -> "Safe" (PL "sejf"): the ledger-*.mjs bin filenames (ledger-write->safe-write, ledger-run, ledger-beat, ledger-table; ledger-selftest with the doc sweep), the LEDGER_* env vars (-> SAFE_*), the .ledger/ dir name (-> .safe/), and every doc/skill/README mention of "Ledger" the coordination record. CRITICAL — other Traktors on OTHER worktrees have live runs saved in their own .ledger/; a hard rename must NOT break their restartability. So this milestone MUST ship: (1) a one-time `safe-write --migrate-ledger` that renames an existing .ledger/ -> .safe/ in place (mirroring the existing `.agents-hub/` --migrate-legacy path); (2) every tool, on encountering a .ledger/ but no .safe/, prints the EXACT continuation instruction the user runs (`/threadmill-resume` after migrate) instead of silently failing or corrupting it; (3) the resume/report skills detect a legacy .ledger/ and offer the migration (same idiom as the .agents-hub offer). The on-disk .ledger/ rename in THIS repo runs at the VERY END, after any v7 run that writes to it completes.

## Out of scope
- Peasant/parobek/kierat/field/harvest vocabulary
- the brand hue
- git branch/worktree names
- the Traktor->Threadmill rename (m-reb-slug/ui/bin-docs)
- rewriting git history
- auto-migrating other worktrees' .ledger/ without the user invoking it (we ship the migrate command + the printed instruction; the user runs it per worktree, exactly as they'd run /threadmill-resume)

## Expected coordination
depends_on m-reb-slug (skill renames settled) + m-reb-bin-docs (avoid double-touching the bins/docs). The on-disk .ledger/ dir rename is LAST — it is the live record; rename only against a quiesced Safe. Hard rename + a `--migrate-ledger` one-time converter + a printed "run /threadmill-resume" instruction on any un-migrated .ledger/, mirroring the existing legacy `.agents-hub/` migration so other Traktors' in-flight runs stay restartable.
