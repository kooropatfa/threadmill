---
id: rc3
slug: dispatch-bookkeeping-approvals-schema
depends_on: ["rc2"]
owns:
  - "skills/threadmill/SKILL.md"
  - "skills/threadmill/references/launch-modes.md"
done_when: launch-modes.md wave runbook contains the dispatch-stamp rule (agents/<id>.json: status=working + worktree + branch written at dispatch; done at finish) and BOTH mode templates (Auto Agent env, Manual paste-command) pass SAFE_BEATS_DIR=<local_beats_dir>; the wave-gate section documents the minimal approvals read-schema {status, approver, timestamp, cites} with its mapping onto the `<SAFE>/approvals/<id>-<slug>.json` record; SKILL.md's ready-gate note cross-references it — all grep-verifiable.
cites:
  - "§10.3 — execution honors ready-to-build approvals + cites"
  - "§3.2 — dispatch passes the ready worktree path (bookkeeping rides the same dispatch step)"
  - "decision:1101"
  - "decision:1102"
---

## Scope
Make dispatch bookkeeping explicit in the dispatch contract. (a) At dispatch (Auto spawn / Manual paste-print) the Threadmill writes the member's `agents/<id>.json`: `status: working` + `worktree` + `branch` — the one sanctioned cross-writer moment, BEFORE the Peasant's live window; single-writer resumes at Peasant boot; `done` at finish is the Peasant's own write, stamped by the Threadmill at collection only if the Peasant exited without it. (b) Every dispatch passes `SAFE_BEATS_DIR=<local_beats_dir>` (Auto: Agent env; Manual: paste-command prefix) so beats land in one dir and the panel/safe-table show Peasants live. (c) Document the approvals minimal read-schema {status, approver, timestamp, cites} in the wave-gate section, mapped per decision 1101 onto the existing record — the gate's fetch-first required floor.

## Out of scope
- Bin enforcement of the stamp or env passing (area B owns `safe-write.mjs`/`bootstrap-agents.mjs`; the bins already honor `SAFE_BEATS_DIR` — this is contract text).
- Editing `references/field-yml-schema.md` → Approvals record (area F owns it; cross-reference only).
- Panel rendering of live Peasants / inherited filtering (area G).
- Any approvals tooling or one-liner implementation changes.

## Expected coordination
Depends on rc2 (same-file chain). Decision 1101 is CONFIRMED (view-mapping) — the schema text follows it; the dispatch-bookkeeping provenance is decision 1102. Thread to area F: the minimal-schema mapping text must agree with field-yml-schema.md's Approvals record — if 1101 resolves to the additive `cites` field variant, that record-example edit is F's. Thread to area B: confirm no bin change is needed for SAFE_BEATS_DIR pass-through.
