# Brief — plan-scr-save (Area A)

CHARTER: Fix A (/clear→wrong cwd) + implement PR #22 (scr completeness audit) with the confer's
severity split. Spec cites: §1 (all), §4.2. Decisions: 09xx range.
PRIMARY OWNS: skills/threadmill-save/** , skills/threadmill-resume/** , new bin scr-audit.mjs
(location: planner decides — threadmill-save/bin/ vs threadmill/bin/; raise as decision),
docs/proposals/2026-07-05-t-scr-completeness-audit.md (absorb→implemented).
LOCKED (do not re-open): guard = ABORT + print cd, report-only (§1.2). Severity split: structural
checks non-forceable; heuristic checks --force --reason; bypasses append to .safe/scr-audit.jsonl.
DELIVER: milestones ra1..raN (handoff Filesystem-context template in scr skill; resume guard;
scr-audit.mjs + wiring into the scr runbook Step 1.5; alias regen note — aliases are GENERATED).
Remember: skills also exist as generated mirrors (skills/_aliases/generate-aliases.mjs) — one
milestone must regenerate, never hand-edit t-s/t-scr/t-save/t-r/t-resume/threadmill-r/... mirrors.
