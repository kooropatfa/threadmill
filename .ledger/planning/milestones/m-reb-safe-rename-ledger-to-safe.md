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
done_when: "The threadmill skills + tools read/write .safe/, a .ledger/ left by an old run still resolves (compat per the decision), ledger-selftest passes, and rg -i \"\\\\bledger\\\\b\" over skills/docs returns only allowlisted historical mentions."
---

## Scope
Rename the coordination record "Ledger" -> "Safe" (PL "sejf"): the ledger-*.mjs bin filenames (ledger-write->safe-write, ledger-run, ledger-beat, ledger-table; ledger-selftest handled with the doc sweep), the LEDGER_* env vars (LEDGER_BASE/LEDGER_REMOTE/LEDGER_BEATS_DIR -> SAFE_*), the .ledger/ dir name (-> .safe/), and every doc/skill/README mention of "Ledger" the coordination record. DECISION at exec: hard-rename the on-disk .ledger/ dir, or keep a .ledger/->.safe/ read-fallback for one transition (mirror the existing legacy .agents-hub/ fallback). The .ledger/ dir rename runs at the VERY END, after any v7 run that writes to it completes.

## Out of scope
- Peasant/parobek/kierat/field/harvest vocabulary
- the brand hue
- git branch/worktree names
- the Traktor->Threadmill rename (m-reb-slug/ui/bin-docs)
- rewriting git history

## Expected coordination
depends_on m-reb-slug (skill renames settled) + m-reb-bin-docs (avoid double-touching the bins/docs). The on-disk .ledger/ dir rename is LAST — it is the live record; rename only against a quiesced Safe. Mirror the legacy .agents-hub fallback for compat.
