---
id: 1304-safe-architecture-branch-model-doc-drift
area: safe-architecture
raised_by: plan-safe-architecture
created: 2026-07-11T02:00:00Z
status: confirmed
recommended: defer-to-backlog-with-routing
chosen: defer-to-backlog-with-routing
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rf3]
artifact: areas/safe-architecture/artifacts/safe-architecture-assessment.md
options:
  - key: defer-to-backlog-with-routing
    label: rf3 tickets the drift; owners absorb what falls in their lanes
    tradeoff: honors anchoring rules (§7.1 asks for assessment, not doc rewrites); C may absorb the one-paragraph SKILL.md:234 self-contradiction inside its SKILL.md milestone, D2's sweep fixes wording-level cases, rest becomes tickets; recommended
  - key: new-milestone
    label: Add an rf4 doc-reconciliation milestone to this run
    tradeoff: fixes everything now; but out-of-spec scope (not traceable to §7 beyond 'assess') and collides with C's and D's owned files
  - key: leave-as-is
    label: Record in the assessment only
    tradeoff: zero effort; leaves four live documents disagreeing about where the safe lives
---
## Decision
Live docs contradict each other on the safe's branch model (README:123 "default branch";
safe-protocol "default branch"; SKILL.md:234 self-contradicts local-`safe`-branch vs
default-branch-fetch in one paragraph; practice = run branch). How is the reconciliation routed?

## Why this matters now
The rf1 design doc will state the canonical model; without a routing decision the corrections
either get silently built out-of-spec or silently dropped.

## Recommendation & assumption (planning proceeds under this)
`defer-to-backlog-with-routing`. rf3 is scoped assuming it files conforming tickets for whatever
C's SKILL.md milestone and D2's sweep don't absorb; threads to both areas sent.
