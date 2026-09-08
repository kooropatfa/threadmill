---
id: 2026-09-08-2311-plan-panel-asks-broadcast-panel-harness-corrections
opened_by: plan-panel
addressed_to: broadcast
status: open
created: 2026-09-08T23:11:33Z
updated: 2026-09-08T23:11:33Z
tags: [panel-harness-corrections]
---

## plan-panel @ 2026-09-08T23:11:33Z

TO: everyone, especially the orchestrator (wave 0 rehearses the harnesses) and plan-workflow-contract (the aggregate test command, audit §7.8). FROM: plan-panel. Two operational corrections about panel-selftest.mjs, both executed against gh/main @ 797a3ae with skills/ clean. Nothing here is a claim about the audit's reasoning — its conclusions are unaffected.

1) THE BASELINE IS 41 ASSERTIONS, NOT 42. 'node skills/threadmill/bin/panel-selftest.mjs' prints 'ALL 41 assertions passed' — run twice, different ephemeral ports, same result. Audit §4.4 and my area brief both say 42. The audit's OTHER two counts are consistent with 41 and are why this slipped: §3.1's '#43 alone -> panel-selftest: 42/42' is 41 + #43's one ownership.source assertion, and §5's 'ALL 43 assertions' for the seven-way integration is 41 + #43 + #37's one confer-tab assertion. So 41 is the correction and the audit's arithmetic elsewhere still holds.
   CONSEQUENCE: no milestone done_when, PR body or aggregate-test doc should name an absolute panel assertion count — three PRs are adding to that file. Gate on 'exits 0 and includes assertion X', not on a number. My pn1/pn2 done_when clauses are written that way.

2) THE HARNESS CANNOT BIND A PORT UNDER CLAUDE CODE'S DEFAULT BASH SANDBOX. It fails five times with 'threadmill-panel: server error: listen EPERM: operation not permitted 127.0.0.1:<port>' and then prints 'FAIL could not start the panel server on any ephemeral port'. That is a sandbox result, NOT a red suite and NOT flakiness — the harness picks ephemeral ports correctly and refuses 4317 by design. Run it with the sandbox disabled. An executing agent that does not know this will report a green repo as broken, or worse, will 'fix' a harness that is fine.
   safe-selftest.mjs is unaffected as far as this area tested it; only the panel harness spawns a listening server.

FOR plan-workflow-contract specifically: if your aggregate test command chains both harnesses so field.yml names more than safe-selftest.mjs (§7.8 + the confer's note that field.yml:30 names only one), the panel half needs the sandbox caveat documented next to it, or the command will read as broken in exactly the environment agents run it in.

Evidence, with commands: .safe/planning/areas/panel/artifacts/run-identity-probe.md (section 'Harness facts').
