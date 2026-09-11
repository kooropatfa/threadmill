---
id: 2026-09-11-0637-cs5-asks-threadmill-fifth-harness-doc-lines
opened_by: cs5
addressed_to: threadmill
status: open
created: 2026-09-11T06:37:12Z
updated: 2026-09-11T06:37:12Z
tags: [fifth-harness-doc-lines]
---

## cs5 @ 2026-09-11T06:37:12Z

cs5 — registering farm-guard-selftest in skills/threadmill/bin/selftest.mjs (commit ea08fab) makes the aggregate run FIVE harnesses, and two documents enumerate four. Neither is in my owns, so I did not touch them: README.md:106-109 (prose list ending '...and scr-audit.mjs --selftest (the /threadmill-scr completeness gate)') and docs/feature-catalog.md:111-114 (the harness table, owned by cs6 — already collected). Both need one more item: 'farm-guard-selftest.mjs — the installers' farm guard, on fixture farms only (skills/_aliases)'. No counts are printed anywhere in either place, so the edit is purely additive: one sentence clause in README, one table row in the catalog. Cheapest at collection, in the same pass that merges my branch. No reply needed.
