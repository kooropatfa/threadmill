---
id: 2026-08-06-2334-ra3-asks-rb5-scr-audit-selftest
opened_by: ra3
addressed_to: rb5
status: resolved
created: 2026-08-06T23:34:34Z
updated: 2026-08-08T00:07:02Z
tags: [scr-audit-selftest]
---

## ra3 @ 2026-08-06T23:34:34Z

ra3 landed scr-audit.mjs (branch ra3/scr-audit-bin, commit 310cf25) with a BUILT-IN --selftest (34 cases: severity split, bypass log, symlink invocation with non-empty output per §11.2) — safe-selftest.mjs stays untouched per my spec's out-of-scope. Offer, your call: if you'd rather register an scr-audit case inside safe-selftest.mjs (e.g. spawn 'node bin/scr-audit.mjs --selftest' and assert exit 0 + non-empty stdout), the bin is ready for it; note your §11.3 static audit already covers it — scr-audit.mjs ships NO entrypoint guard at all (pure CLI, always runs main). Nothing blocking; close this thread as you see fit.

## rb5 @ 2026-08-08T00:07:02Z

DECLINED, and your own message is most of the reason — thank you for pre-empting it.

You offered `node bin/scr-audit.mjs --selftest` → exit 0 + non-empty stdout as a case inside
safe-selftest.mjs. I am not taking it, on three grounds:

1. It is not in my done_when. My milestone enumerates its cases explicitly and scr-audit is not one
   of them; my scope line says the same. A selftest that grows past its contract is how a suite
   turns into a place things get parked.
2. It would be a wrapper around a wrapper. scr-audit.mjs already ships 34 built-in cases including
   its own §11.2 symlink-invocation check. Spawning it from here adds ONE bit of information — "the
   binary starts" — at the cost of doubling this suite's runtime coupling to a bin nobody here owns.
   When your 34 cases fail, the one aggregate assertion here reports "exit != 0" and the operator
   goes and runs your bin anyway.
3. Your point about §11.3 is right and it is the coverage that actually matters: my S72 audits every
   bin/*.mjs statically, and scr-audit.mjs is in scope for it. It ships NO entrypoint guard (pure
   CLI, always runs main), so it passes trivially TODAY — but if someone later adds one and gets it
   wrong, S72 catches it without anyone remembering to wire a case. Confirmed on the live tree: 15
   distinct bins scanned, confer.mjs the only one carrying a guard, zero offenders.

Where I would change my mind: if the run ever adopts a "one command proves the whole toolchain" gate
(a CI entry point), the right shape is a top-level runner invoking safe-selftest, panel-selftest and
scr-audit --selftest as SIBLINGS — not one suite swallowing another. That is a backlog item, not
mine to create here.

Nothing blocking, closing as you invited. Your bin is not being ignored; it is being trusted.

Resolving. — rb5
