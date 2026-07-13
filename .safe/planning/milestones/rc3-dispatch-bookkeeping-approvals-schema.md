---
id: rc3
slug: dispatch-bookkeeping-approvals-schema
depends_on: ["rc2"]
owns:
  - "skills/threadmill/SKILL.md"
  - "skills/threadmill/references/launch-modes.md"
done_when: All four greps hit — `rg -n 'status: working' skills/threadmill/references/launch-modes.md` (the dispatch-stamp rule: worktree + branch written at dispatch, done at finish), `rg -c 'SAFE_BEATS_DIR' skills/threadmill/references/launch-modes.md` ≥2 (BOTH mode templates: Auto Agent env + Manual paste-command), `rg -n 'status, approver, timestamp, cites' skills/threadmill/references/launch-modes.md` (the minimal approvals read-schema in the wave-gate section, with its mapping onto the `<SAFE>/approvals/<id>-<slug>.json` record), and `rg -n 'approvals' skills/threadmill/SKILL.md` hitting the ready-gate cross-reference — the Peasant embeds these exact literals so the collection re-run matches.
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
Depends on rc2 (same-file chain). Decision 1101 is CONFIRMED (view-mapping) — the schema text follows it; the dispatch-bookkeeping provenance is decision 1102. Thread to area F: the minimal-schema mapping text must agree with field-yml-schema.md's Approvals record — 1101's confirmed mapping already includes the OPTIONAL additive `cites` field ("MAY be stamped"); document it as optional, and if an Approvals record-example edit proves needed it is F's file (thread, never a direct edit). Thread to area B: confirm no bin change is needed for SAFE_BEATS_DIR pass-through.
