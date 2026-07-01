---
id: 0304-pp-hook-finisher-gate-placement
area: pp-hook
raised_by: plan-pp-hook
created: 2026-07-01T13:05:00Z
status: confirmed
recommended: p6-post-synthesis-pre-handoff
chosen: p6-post-synthesis-pre-handoff
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u3b]
artifact: null
options:
  - key: p6-post-synthesis-pre-handoff
    label: In P6, after final milestones/ are written + sanity gate passes, BEFORE the P7 handoff
    tradeoff: the finisher runs on the FINAL merged plan artifact (the real deliverable /traktor consumes), exactly where /threadmill's f5 sits relative to push (last green thing before hand-off); one gate, whole-plan scope; recommended
  - key: p7-inside-handoff
    label: As the first step of P7 handoff, immediately before the bootstrap command
    tradeoff: equally late, but muddies P7's "announce + bootstrap + load traktor" single responsibility and reads as an execution step, not a planning finisher
  - key: per-area-p4
    label: Per area, after each planner drains its milestone drafts (P4)
    tradeoff: earlier feedback, but N runs of the gate (cost), and the drafts are not the final artifact — synthesis rewrites owns/DAG afterward, so per-area review is on throwaway text
---
## Decision
Where in pp does the required `/simplify` + `/code-review` finisher gate sit?

## Why this matters now
m-u3b's `## Done when` names a specific insertion point; the sanity-gate/handoff boundary must be picked so the finisher runs on the final deliverable, not intermediate drafts.

## Recommendation & assumption (planning proceeds under this)
P6, post-synthesis / pre-handoff: after the final `milestones/<id>-<slug>.md` are written and the 7-point sanity gate passes, run `/simplify` then standard `/code-review` (fix Critical/Important), then proceed to P7. This mirrors the f5 gate in `/threadmill` SKILL.md:190 (finisher on the final artifact, immediately before hand-off) and matches the spec's own execution note (D6 applies to this run too). Never auto-run billed `/code-review ultra`. m-u3b scoped to this placement.
