---
id: 1303-safe-architecture-local-branch-substrate
area: safe-architecture
raised_by: plan-safe-architecture
created: 2026-07-11T02:00:00Z
status: confirmed
recommended: absorb-f1
chosen: absorb-f1
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rf1, rb4-safe-push-impl]
artifact: areas/safe-architecture/artifacts/safe-architecture-assessment.md
options:
  - key: absorb-f1
    label: B absorbs unmerged f1/safe-write-local-branch as the substrate
    tradeoff: lands the already-written, contract-matching local model (bbfe53a + cb902e7 race fix), then layers safe.push per rf1; needs a merge/verify pass against HEAD's newer modes (broadcast-save etc.); recommended
  - key: rederive
    label: Re-implement the local model fresh in B's milestone
    tradeoff: no merge archaeology; duplicates finished work and risks re-introducing solved races (cold-start worktree race)
  - key: keep-remote-model
    label: Keep HEAD's remote-push write path and make safe.push gate it
    tradeoff: least code motion; but contradicts SKILL.md's live 0101/0102 contract and keeps hard-die-on-network as the OFF behavior — the §7.2 violation
---
## Decision
HEAD's `safe-write.mjs` still implements the pre-0101 remote-push model while `SKILL.md` promises
a never-pushed local `safe` branch; the matching implementation sits UNMERGED on
`f1/safe-write-local-branch`. What substrate does Area B build safe.push on?

## Why this matters now
This is the largest contract-vs-code divergence the §7.1 audit found; rf1's design assumes
local-first, and B's implementation plan changes materially depending on the answer.

## Recommendation & assumption (planning proceeds under this)
`absorb-f1`. rf1 is being written assuming the local-first substrate, with HEAD's existing I3
reset-and-rerun loop + rebase-replay resurrected as the OPTIONAL push layer (they are the exact
conflict path the confer locked). Thread to plan-safe-bins sent.

**EXECUTION NOTE (finisher, 2026-07-13, verified by merge-tree + branch inspection):** "absorb" =
SELECTIVE PORT, never `git merge f1/safe-write-local-branch` — the merge CONFLICTS (~425 lines in
safe-write.mjs) and f1 carries commit f8ab6b9 adding a FOREIGN `.safe/run.json` (run
safe-brain-and-skill-fixes) that would land cleanly and silently: the exact cross-branch leak this
run repairs. CORRECTED at confer 2026-07-13-2113 (both foreign models verified): 59fc9d6/e0ff412
are contained in f1 TOO — HEAD and f1 share them and diverge elsewhere, so reconciliation is
content-level, never ancestry-based; the S64 NOTE stands (the local-only variant is NOT what
landed on HEAD). rb4 ports the local-branch model from bbfe53a + cb902e7 content, excludes all
`.safe/**` paths, and keeps S63/S64 green.
