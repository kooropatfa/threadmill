---
id: 20260811-0200-scr-audit-assumes-the-saver-is-a-peasant
title: "scr-audit structurally requires a Peasant's agent file and checklist section, so an orchestrator save cannot pass"
status: fixed
type: defect
priority: medium
created: 2026-08-11T02:00:00Z
updated: 2026-09-11T06:25:58Z
tracked_by: "cs4"
fixed_by: "cs4"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "scr-audit.mjs:375-381 resolves one agent id and has no orchestrator branch. cs4 re-verifies with the ticket's repro first."
---
id: bk-scr-audit-orchestrator-case
slug: scr-audit-assumes-the-saver-is-a-peasant
scope: scr-audit.mjs structurally requires an `agents/<id>.json` with resume.next_step and a
  checklist.md section naming the agent. An ORCHESTRATOR has neither — its run-level record is
  run.json, and the checklist has one section per milestone, not one for the orchestrator. So a
  perfectly good orchestrator handoff fails two structural checks that cannot be satisfied.
owns:
  - skills/threadmill/bin/scr-audit.mjs
done_when: Running the audit as the orchestrator (no agent file, no checklist section) passes when
  run.json carries the run-level resume state and the handoff is complete, while a PEASANT save
  still fails on a missing agent file or checklist section; a selftest scenario pins both roles.
out_of_scope:
  - The handoff-fs-context checks (correct as of the ra4 fix — they caught a real gap in the
    orchestrator's own handoff).
  - The ephemeral-only heuristic (working as intended; it is a WARN, bypassable with --force).
  - The severity split and the bypass log.
Repro: from the run worktree, `AGENT_ID=threadmill node skills/threadmill/bin/scr-audit.mjs
  --handoff docs/handoffs/2026-08-11-comprehensive-repair-session-limit.md` reports
  `resume-next-step — no agents/threadmill*.json` and `checklist-section — checklist.md has no
  section heading mentioning 'threadmill'`. Both are structural FAILs and neither is satisfiable
  for an orchestrator.
Proposed fix: detect the orchestrator role (no agent file AND run.json names this session as the
  run writer) and swap those two checks for run.json-level equivalents.
Provenance: found by running the gate against the orchestrator's own session-limit handoff — the
  same run that built the gate. The audit also caught a REAL defect in that handoff (no literal
  `Next step:` line), which was fixed rather than bypassed; only the two role-shaped checks are
  the false positives here.

## Resolution — cs4, run clear-the-shelf (2026-09-11T06:25:58Z)

Fixed by `cs4` (commit `2345141`), collected at `802fb9e`. `role = agentId === "threadmill" && !agentJson ? "orchestrator" : "peasant"`: the orchestrator is audited against `run.json`'s run-level resume state, and the Peasant `else` branch is byte-identical to before — pinned in both directions (`T13` orchestrator passes, `T13p`/`T15` regression-guard that a Peasant save still fails on a missing agent file or checklist section). Red-before: `T13` against main@34a850f exits 1 with `FAIL [structural] resume-next-step — no agents/threadmill*.json`, the ticket's exact repro.
