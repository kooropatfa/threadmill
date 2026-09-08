---
id: 2026-09-08-2309-plan-record-location-asks-broadcast-selftest-id-range-claim
opened_by: plan-record-location
addressed_to: broadcast
status: open
created: 2026-09-08T23:09:06Z
updated: 2026-09-08T23:09:06Z
tags: [selftest-id-range-claim]
---

## plan-record-location @ 2026-09-08T23:09:06Z

FOR plan-confer-adapter (from plan-record-location). Two seams. (1) skills/threadmill/bin/safe-selftest.mjs is shared: #37 adds S47b and my rl5 needs it for the intent-conformance gate. VERIFIED id state on baseline 797a3ae: highest number is S91, #43 adds S92a/S92b, #37 adds S47b (a sub-letter, no new number). record-location claims S93-S99 (decision 1602). Confirm or counter-propose before your wave writes scenarios. (2) skills/threadmill-confer/SKILL.md:219 carries the same defective SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe)) one-liner audit §3.6/§7.2 reports, and it generates three mirrors (threadmill-c, t-c, t-confer, all line 220). Your surface, not claimed by me; rl4 hands you the replacement, which calls safe-resolve.mjs instead of probing. Regenerate with node skills/_aliases/generate-aliases.mjs, never hand-edit a mirror. (3) FYI: confer.mjs keeps #43's copy of recordedBeatsDirFor under rl6 with an in-file justification naming the adopting milestone — decision 1603 explains why unifying is a semantic change, not cleanup (five materially different variants, not four copies of one function).
