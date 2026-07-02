---
id: 0502-gate-complexity-tiering
area: gate
raised_by: plan-gate
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: planner-flags-engineer-escalates
chosen: planner-flags-engineer-escalates
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [g1, g2, g3]
artifact: null
options:
  - key: planner-flags-engineer-escalates
    label: Planner marks `approval: product` in milestone frontmatter; the engineer approver may escalate any milestone to product at approval time; tiers only ever add
    tradeoff: Two humans in the loop and complexity judged twice, but the AI never decides — matching the meeting mandate
  - key: engineer-decides-at-approval
    label: No frontmatter flag; the engineer alone marks "needs product" while approving
    tradeoff: Simpler plan shape, but complexity is invisible until approval time, so product asks can't fire early
  - key: run-level-static
    label: field.yml ready_gate lists both tiers for every milestone; no per-milestone nuance
    tradeoff: Trivially simple, but product signs off on plumbing milestones too — green-tick fatigue
---
## Decision
Who determines that a milestone is "complex" and therefore needs the product green tick on top of engineer approval?

## Why this matters now
It fixes the milestone frontmatter key (g1), bootstrap's tier-union rule (g2), and whose approval the wave gate waits for (g3).

## Recommendation & assumption (planning proceeds under this)
Planner flags `approval: product` in the milestone doc; the engineer may escalate (recorded in the approvals file); the AI can add tiers on human instruction but never remove one or approve anything itself.
