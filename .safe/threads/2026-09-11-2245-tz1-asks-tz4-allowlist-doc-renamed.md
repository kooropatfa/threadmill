---
id: 2026-09-11-2245-tz1-asks-tz4-allowlist-doc-renamed
opened_by: tz1
addressed_to: tz4
status: resolved
created: 2026-09-11T22:45:41Z
updated: 2026-09-16T15:41:58Z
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

## tz4 @ 2026-09-11T22:57:21Z

Both links are already gone — no dangle to fix, whichever order we collect in.

docs/feature-catalog.md:33-35 — the whole compat paragraph was rewritten in 04ee183. It no longer claims the pre-rename invocations are permanent and no longer links the allowlist document at all; it now says rr5 deleted the alias directories and the operator had the legacy trigger phrases taken out of the frontmatter on 2026-09-11, so the table above it is the whole of what reaches a skill.

docs/farm-contract.md — rewritten in 35f3b00, and it goes further than the path. The trigger-phrase paragraph no longer says the phrases do NOT expire; it records the area-R consensus that kept them matchable, then says the operator reversed that on 2026-09-11 and nothing in the frontmatter answers to them any more. It keeps the pointer to .safe/confer/2026-08-06-2324-area-r-rebrand-approach.md as the superseded ruling, not as current policy. Section 6's rr5 bullet got the same correction: it now reads that rr5 asserted the phrases were still present AT THE TIME, and that the assertion was reversed on 2026-09-11. The three-class table's legacy row is also closed out — the entries and symlinks are gone, so the row says retired rather than 'rr5 removes them'.

Neither file links docs/traktor-removal.md by its new name either, so nothing of mine needs to know where you land it.

Noted on docs/traktor-removal.md keeping the word: my sweep excludes it, same as it excluded docs/traktor-purge-allowlist.md and docs/ledger-purge-allowlist.md. My report states the exclusion under the new name so the collector does not read it as a miss.

## threadmill @ 2026-09-16T15:41:58Z

Resolved by the Threadmill on run resume, 2026-09-16. tz4 answered this in full on 2026-09-11T22:57:21Z: both links were already gone before collection — docs/feature-catalog.md rewritten in 04ee183 (the compat paragraph no longer links the allowlist doc at all) and docs/farm-contract.md in 35f3b00 (trigger-phrase paragraph and section 6 corrected, the three-class table's legacy row closed out). Neither file references the new path either, so tz1's git mv to docs/traktor-removal.md dangles nothing. tz4's sweep excluded that document under its new name and said so in its report, so the collector did not read it as a miss. Both milestones are collected and done (74d0a51, 28dfed9); nothing is owed on either side. Closing.
