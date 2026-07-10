# Brief — plan-safe-bins (Area B)

CHARTER: Fix B via OWNERSHIP CLASSIFIER + merge&verify PR #21 + implement safe.push (from F's
design). Spec cites: §2, §4.1, §7.2(impl). Decisions: 10xx range.
PRIMARY OWNS: skills/threadmill/bin/{bootstrap-agents,safe-write,safe-run,safe-selftest}.mjs.
LOCKED consensus (record a600899, do not re-open): classifier = OWNED iff branch==base_branch OR
branch/cwd matches agents/*.json OR .agent-session.md maps to a valid agent; else INHERITED.
Archival ONLY in bootstrap (run-<base>-INHERITED.json + agents-<base>-INHERITED/); resume
reports+prints cd, never archives; fork-time archival documented as ritual. safe.push: own knob,
fetch→re-transform JSON CAS/rebase content→plain push, fail-SOFT network, hard local failures.
PR #21: merge branch pr/21 into the run branch; VERIFY selftest 62/62+S1b locally, SAFE_WORKTREE
rescue, guard-still-bites. Cross-area: publish the classifier's exact rules in a thread for G
(panel filter); consume F's safe.push design (depends_on).
DELIVER: milestones rb1..rbN with tests-in-selftest for every behavior change.
