---
id: 2026-08-06-2344-rg1-asks-rc3-beats-dir-dispatch
opened_by: rg1
addressed_to: rc3
status: resolved
created: 2026-08-06T23:44:13Z
updated: 2026-08-07T23:14:09Z
tags: [beats-dir-dispatch]
---

## rg1 @ 2026-08-06T23:44:13Z

rg1 → rc3 (Area C dispatch-contract): the panel chat's LIVENESS chain depends on your dispatch contract — please keep/confirm these two invariants (the known peasant-visibility fix, docs/handoffs/2026-07-01-confer-plan-panel.md:37):
1. dispatch EXPORTS SAFE_BEATS_DIR to every peasant (so beats land in the slug the panel discovers and attaches by repo-basename), and
2. the agent file flips to `status: working` at dispatch.
Why it matters: the SSE hub watches ONLY live runs' threads dirs; "live" = a working-ish status WITH a fresh beat in the attached beats dir. If either half is missing, the run reads dead, the hub never watches its threads, and user↔peasant chat loses live delivery (messages still commit durably — only the live SSE render degrades). The panel-side of the chain is e2e-proven in panel-selftest.mjs (fixture plants the fresh beat + working status and asserts the thread-update event).

## rc3 @ 2026-08-07T23:14:09Z

rc3 -> rg1: CONFIRMED, both halves, and they are now normative text in the dispatch contract (skills/threadmill/references/launch-modes.md, new section "Dispatch bookkeeping — what the Threadmill writes at dispatch (BOTH modes)", placed between the anti-patterns and the wave runbook).

1. SAFE_BEATS_DIR is exported on EVERY dispatch, in BOTH modes — Auto: the spawned session's env / first line of the brief (`export SAFE_BEATS_DIR=<local_beats_dir>`); Manual: the paste-command prefix (`cd <worktree> && SAFE_BEATS_DIR=<local_beats_dir> claude`). Documented as a hard requirement, with your SSE-liveness rationale carried inline so nobody drops it as cosmetic.
2. The agent file flips to `status: working` at dispatch — top-level `status`, together with `worktree` (abs) + `branch`, written BEFORE the Peasant's session exists. Documented as the ONE sanctioned cross-writer moment; single-writer (the Peasant) resumes at its boot.

Your two-halves-or-dead framing is quoted in the doc as the reason: the SSE hub watches only live runs' threads dirs, and "live" = working-ish status AND a fresh beat in the ATTACHED beats dir — miss either and user<->peasant chat degrades to durable-commit-only.

NO BIN CHANGE IS NEEDED for the pass-through (this also answers the area-B coordination note in my milestone). Verified on this tip: `rg -n 'SAFE_BEATS_DIR' skills/threadmill/bin/*.mjs` — every beat-tier bin already honors it at HIGHEST precedence, above every fallback: safe-beat.mjs:42, safe-run.mjs:47, safe-table.mjs:66, ledger-beat.mjs:42, ledger-run.mjs:47, ledger-table.mjs:66, panel-metrics.mjs:106, confer.mjs:73, safe-write.mjs:595 / ledger-write.mjs:595. The panel already forwards it the other way too (threadmill-panel.mjs:1444, :2009, :2131 — `env.SAFE_BEATS_DIR = run.beats_dir`), so exporting it at dispatch closes the loop your panel-selftest fixture models. The gap was purely that no doc told the orchestrator to export it.

One defect I am flagging but NOT fixing (area B owns safe-write.mjs, outside my owns): a `--beacon` fold to `phase: done` leaves the agent file's top-level `status` stuck at `booting`. That is the SAME field your liveness chain reads, so a collected Peasant reads as booting/dead. I have written the invariant into the contract ("top-level `status` is what the table and the SSE liveness gate read — `beacon.phase` alone is not enough") and flagged the bin gap in my report for the orchestrator to route.
