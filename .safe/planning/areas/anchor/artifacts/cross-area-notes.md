# plan-anchor — cross-area notes + summary (P3 output)

## Cross-area
- **skills/threadmill/SKILL.md collision with gate:** gate's primary owns includes this file; anchor's a2 edits ONLY the "For planners" section (~lines 292-299). Synthesis must merge or sequence the two milestones; if gate adds its own sanity-gate point, renumber the point list together at synthesis.
- **field-yml-schema.md shared file:** a3 touches only the `project:` block; gate (workflow.*) and throttle (multi_agent.*) touch sibling blocks — disjoint sections, same file; synthesis sequences commits.
- **Optional carry-through (gate's file, NOT required by anchor):** bootstrap-agents.mjs could copy `cites` into `agents/<id>.json` so Peasants/approvers see provenance at execution time. Not needed for correctness — parseDoc (bootstrap-agents.mjs lines 46-75) already parses-and-ignores unknown frontmatter keys. If gate's approval record wants per-milestone citations shown at the green-tick, this is the hook.
- **comms:** out-of-doc 06xx-style decision files are natural PM-interview items — the existing decision schema (options/recommended/artifact) already carries everything the interview needs; comms' PM routing should include `to-confirm` decisions raised by the out-of-doc rule.
- **backlog write path:** a confirmed "defer" writes `<SAFE>/backlog/<ts>-<slug>.md` in the existing self-remediation ticket shape (threadmill SKILL.md, Self-remediation §2) — no schema change, but ledger-protocol.md (documents backlog/) is gate-owned; flagging in case gate reorganizes it.

## Summary
Designed source-of-truth anchoring: the binding is a per-plan `source_of_truth` frontmatter scalar in planning/index.md (confer_id precedent — graceful-empty, orchestrator-stamped at P1 intake), seeded from an optional new field.yml `project.source_of_truth` default (a3).
Milestones gain a `cites:` list (free-form section refs or `decision:<id>`), required only when the plan is anchored — bootstrap-parser-safe with zero bin changes.
Out-of-doc work is never silently built: one decision file, recommended defer-to-backlog; the decision queue is the only add-path.
"No I guess" becomes a testable clause: spec claims are cited or marked `UNVERIFIED:` and queued; enforcement = new sanity-gate point 8 (conditional on an anchored plan).
Three parallel milestones (a1 pp-skill+schema, a2 For-planners contract, a3 field.yml block); five decisions 0601-0605.
