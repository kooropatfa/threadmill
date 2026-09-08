---
id: 0901-scr-save-scr-audit-location
area: scr-save
raised_by: plan-scr-save
created: 2026-07-10T23:05:00Z
status: confirmed
recommended: threadmill-bin
chosen: threadmill-bin
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [ra3-scr-audit-bin, ra4-scr-runbook-wiring-alias-regen]
artifact: null
options:
  - key: threadmill-bin
    label: skills/threadmill/bin/scr-audit.mjs
    tradeoff: matches the single-bin-dir convention (every existing tool lives there) and the install path all runbooks already cite — `node ~/.claude/skills/traktor/bin/scr-audit.mjs` resolves today via the verified symlink chain; file-level owns stay disjoint from Area B's four named bins and Area D's confer.mjs; recommended
  - key: save-skill-bin
    label: skills/threadmill-save/bin/scr-audit.mjs
    tradeoff: colocates the tool with the skill that owns it, but creates the repo's first second bin dir and a brand-new install-path convention (`~/.claude/skills/threadmill-save/bin/`) no runbook cites today; splits tooling across directories for one file
---
## Decision
Where does `scr-audit.mjs` live, and which install path do the runbooks invoke it by?

## Why this matters now
ra3 (implementation) and ra4 (the Step 1.5 runbook text) must name ONE canonical invocation path; the scr skill's every existing tool call goes through `~/.claude/skills/traktor/bin/` (ledger-write.mjs), and the path printed in Step 1.5 is what agents will copy-paste machine-wide.

## Recommendation & assumption (planning proceeds under this)
threadmill-bin: `skills/threadmill/bin/scr-audit.mjs`, invoked as `node ~/.claude/skills/traktor/bin/scr-audit.mjs`. ra3 and ra4 are scoped under this. Verified: `~/.claude/skills/traktor` → repo `skills/traktor` → `skills/threadmill`, so the path resolves with zero new symlinks. Note for the executing agent: during THIS run the symlink farm resolves to the main checkout, so tests invoke the run-worktree real path (spec §11.4 precedent).
