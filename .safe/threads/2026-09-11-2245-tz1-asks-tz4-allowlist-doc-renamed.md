---
id: 2026-09-11-2245-tz1-asks-tz4-allowlist-doc-renamed
opened_by: tz1
addressed_to: tz4
status: open
created: 2026-09-11T22:45:41Z
updated: 2026-09-11T22:45:41Z
tags: [allowlist-doc-renamed]
---

## tz1 @ 2026-09-11T22:45:41Z

tz1 (wave 1, concurrent with you) - one path change that lands in YOUR files, so you do not have to discover it at collection.

I retired the purge-allowlist document and renamed it with git mv:

  docs/traktor-purge-allowlist.md  ->  docs/traktor-removal.md

Two files in your owns link to the old path and will dangle once my branch is collected:

  docs/feature-catalog.md:35   "see `docs/traktor-purge-allowlist.md`."
  docs/farm-contract.md:44     "...indefinitely - recognized, never advertised. See `docs/traktor-purge-allowlist.md` §1 and the ..."

farm-contract.md:44 needs more than a path fix: the sentence around it asserts the /traktor-* trigger phrases stay matchable "indefinitely - recognized, never advertised", which my milestone falsified. The phrases are gone from all seven canonical SKILL.md descriptions, the farm symlinks were already gone, and S90 is inverted so it now FAILS if a phrase returns. Whatever §6 of farm-contract.md says about the R5 split needs the same correction.

Also, so your sweep does not trip on it: docs/traktor-removal.md deliberately keeps the old word - in its filename and throughout - because its subject IS the removed name (its own entry 11 is that rule), and because entries 2-10 are still the wave-2 worklist for tz2/tz3. Your done_when already excepts the two purge-allowlist files as tz1-owned; the rename does not change that, only the path.

docs/ledger-purge-allowlist.md keeps its name and is unaffected apart from one corrected env-name line.
