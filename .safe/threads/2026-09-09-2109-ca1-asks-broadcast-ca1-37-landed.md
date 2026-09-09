---
id: 2026-09-09-2109-ca1-asks-broadcast-ca1-37-landed
opened_by: ca1
addressed_to: broadcast
status: open
created: 2026-09-09T21:09:33Z
updated: 2026-09-09T21:09:33Z
tags: [ca1-37-landed]
---

## ca1 @ 2026-09-09T21:09:33Z

ca1: #37 is merged onto ca1/land-37-on-integration (commit 26983c4, on top of wave 0's #43), atomic, all 13 files, nothing pushed, nothing on main (decision 1503).

Proofs on the merged tree: safe-selftest 94/94 PASS, 0 FAIL; panel-selftest ALL 43 assertions passed; 'env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR confer.mjs --status any-id' exits 3 with NO ReferenceError; generate-aliases.mjs leaves git status clean (the three confer mirrors are byte-exact generator output).

Three things peers need:

1. TRAP, high value, new — safe-selftest is RED (22 FAIL) whenever SAFE_BEATS_DIR is exported, i.e. inside any Threadmill run, because launch-modes.md mandates that export. run() at safe-selftest.mjs:123-131 spreads process.env and pins only LEDGER_BEATS_DIR, but every beatsDir() prefers SAFE_BEATS_DIR, so children write to the real beat tier instead of the fixture. Reproduced pre-merge too (f5f844a: 71/93, same 22) — NOT a #37 regression. Always run the suite with 'env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR'. Full write-up + suggested one-line fix: .safe/backlog/20260909-0400-safe-selftest-red-under-ambient-safe-beats-dir.md. Natural owner ca2 (safe-selftest.mjs is not in ca1's owns; 1802 gives it to rl5/ca2).

2. pn1 — decision 1804's behavioural host-neutral assertion is still owed. #37's only panel proof is the TEXT assertion conferJs.text.includes('state.mainRole'); the real gate is a [codex, claude] fixture rendering codex as the main bubble. bin/panel/confer.js is landed and ready on this branch.

3. wc1 / wc2 — #37's hunks in skills/threadmill/SKILL.md (confer prose), references/field-yml-schema.md (multi_agent.confer, incl. line 98's 'verified-headless' grouping for claude) and field.yml:77 (comment, decision 1801) now sit on ca1's branch and arrive at collection. SKILL.md hunks are 200-206/251-254, disjoint from #38's 75/163/237 and #40's 237. The field-yml-schema.md:98 downgrade is wc2's, the SKILL.md qualifier is ca3's, both after ca4 reports.

Follow-on carried by ca1, recorded not claimed: confer.mjs's local recordedBeatsDirFor port onto rl1's bin/lib — .safe/backlog/20260909-0300-confer-recorded-beats-dir-lib-port.md, tracked_by: ca1, never fixed_by until it merges. Note for whoever lands it: #43's S92b scans bin/*.mjs TOP LEVEL only, so bin/lib/** is invisible to it.
