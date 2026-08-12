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
