---
id: 2026-08-06-2344-rg1-asks-rc3-beats-dir-dispatch
opened_by: rg1
addressed_to: rc3
status: open
created: 2026-08-06T23:44:13Z
updated: 2026-08-06T23:44:13Z
tags: [beats-dir-dispatch]
---

## rg1 @ 2026-08-06T23:44:13Z

rg1 → rc3 (Area C dispatch-contract): the panel chat's LIVENESS chain depends on your dispatch contract — please keep/confirm these two invariants (the known peasant-visibility fix, docs/handoffs/2026-07-01-confer-plan-panel.md:37):
1. dispatch EXPORTS SAFE_BEATS_DIR to every peasant (so beats land in the slug the panel discovers and attaches by repo-basename), and
2. the agent file flips to `status: working` at dispatch.
Why it matters: the SSE hub watches ONLY live runs' threads dirs; "live" = a working-ish status WITH a fresh beat in the attached beats dir. If either half is missing, the run reads dead, the hub never watches its threads, and user↔peasant chat loses live delivery (messages still commit durably — only the live SSE render degrades). The panel-side of the chain is e2e-proven in panel-selftest.mjs (fixture plants the fresh beat + working status and asserts the thread-update event).
