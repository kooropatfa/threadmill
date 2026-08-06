---
id: 2026-08-06-2334-ra3-asks-rb5-scr-audit-selftest
opened_by: ra3
addressed_to: rb5
status: open
created: 2026-08-06T23:34:34Z
updated: 2026-08-06T23:34:34Z
tags: [scr-audit-selftest]
---

## ra3 @ 2026-08-06T23:34:34Z

ra3 landed scr-audit.mjs (branch ra3/scr-audit-bin, commit 310cf25) with a BUILT-IN --selftest (34 cases: severity split, bypass log, symlink invocation with non-empty output per §11.2) — safe-selftest.mjs stays untouched per my spec's out-of-scope. Offer, your call: if you'd rather register an scr-audit case inside safe-selftest.mjs (e.g. spawn 'node bin/scr-audit.mjs --selftest' and assert exit 0 + non-empty stdout), the bin is ready for it; note your §11.3 static audit already covers it — scr-audit.mjs ships NO entrypoint guard at all (pure CLI, always runs main). Nothing blocking; close this thread as you see fit.
