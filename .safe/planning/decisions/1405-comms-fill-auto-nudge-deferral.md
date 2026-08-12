---
id: 1405-comms-fill-auto-nudge-deferral
area: comms-fill
raised_by: planner-finisher
created: 2026-07-13T00:00:00Z
status: confirmed
recommended: defer-to-backlog
chosen: defer-to-backlog
confirmed_by: confer consensus a600899 (2026-07-10), formalized as a decision record at the plan finisher 2026-07-13
confirmed_at: 2026-07-13T00:00:00Z
affects_milestones: [rf2, rg1, rg2, rg3]
artifact: null
options:
  - key: defer-to-backlog
    label: "§8.4 auto-nudge (automatic inbox ping at fill threshold) is NOT built this run; rf2 seeds its deferral ticket as the backlog-format example (.safe/backlog/20260711-0200-defer-auto-nudge.md)"
    tradeoff: the display-only alert (rg2) + manual baton cover the need; auto-nudge adds a write path from the panel that the read-only-panel consensus rejects for now; recommended
  - key: build-now
    label: Implement the auto-nudge in rg2/rg1
    tradeoff: in-spec (§8.4) but contradicts the confer-locked read-only panel posture and expands G's scope late
---
## Decision
Spec §8.4 (auto-nudge: automatic inbox ping when an agent crosses a fill threshold) is deferred to the backlog instead of being built in this run. This file is the decision-grammar record for what the confer consensus locked — milestones cite `decision:1405` instead of the bare "LOCKED DEFERRED by confer consensus" phrase, which the anchored-plan cite grammar (spec section or confirmed decision id) does not recognize.

## Why this matters now
Four milestones (rf2, rg1, rg2, rg3) reference the deferral; the finisher's altitude review flagged that an in-spec item was dispositioned to backlog without a decision file — gate-8 provenance requires one.

## Disposition
`defer-to-backlog`. rf2 writes the conforming ticket (`.safe/backlog/20260711-0200-defer-auto-nudge.md`) as the backlog format's seeded example; rg4 naturally renders it as the first real ticket; the run's alert surface stays display-only (rg2) with the manual baton as the delivery path.
