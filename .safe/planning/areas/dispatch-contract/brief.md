# Brief — plan-dispatch-contract (Area C)

CHARTER: Fix C (isolation:worktree ban + orchestrator-creates-worktree pattern) + merge PR #24
(peasant MUST commit) + durable-capture contract (§9) + approvals minimal schema + explicit
dispatch bookkeeping. Spec cites: §3, §4.3, §9, §10.3. Decisions: 11xx range.
PRIMARY OWNS: skills/threadmill/SKILL.md (Phases 2/3/launch), references/launch-modes.md,
docs/bugs/2026-07-04-durable-capture-must-be-automatic.md (absorb→contract).
LOCKED consensus: approvals schema minimal {status, approver, timestamp, cites} in
.safe/approvals/<id>.json — define it IN the dispatch contract docs; dispatch MUST write
agents/*.json status=working + worktree at dispatch (done at finish) AND pass SAFE_BEATS_DIR so
Peasants show live in the panel. PR #24 merges branch pr/24 (mostly docs — verify no conflict with
your edits; sequence: merge FIRST, then edit on top).
DELIVER: milestones rc1..rcN (docs-contract heavy; keep each milestone's owns disjoint from A/D).
