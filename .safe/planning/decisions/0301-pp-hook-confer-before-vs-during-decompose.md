---
id: 0301-pp-hook-confer-before-vs-during-decompose
area: pp-hook
raised_by: plan-pp-hook
created: 2026-07-01T13:05:00Z
status: confirmed
recommended: before-decompose-p1_5
chosen: before-decompose-p1_5
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u3]
artifact: null
options:
  - key: before-decompose-p1_5
    label: Confer BEFORE decompose — a new P1.5 phase over the whole approach
    tradeoff: matches spec D1 ("planning STARTS from a confer; the plan grows from the discussion") exactly; the cross-model agreement shapes the area split itself; one confer per plan; recommended
  - key: during-each-area
    label: Confer DURING each area's planning — one confer per area planner
    tradeoff: finer-grained review, but N confers (N foreign-CLI spawns) is slow + hot, fragments the record, and contradicts D1's "STARTS from a confer over THE approach"; also complicates the single index.md confer_id
---
## Decision
Where does the confer hook sit in pp — a single confer over the whole approach BEFORE decomposition (a new P1.5), or a confer inside each area planner DURING P3?

## Why this matters now
m-u3 cannot place the phase or decide how many confer_ids exist until this is fixed. It also determines whether index.md carries ONE confer_id (spec D2 assumes one) or many.

## Recommendation & assumption (planning proceeds under this)
BEFORE decompose, as a new P1.5 phase. Spec D1 is explicit: "planning STARTS from a confer over the approach; the plan grows out of the discussion." One confer, one `confer_id` on `index.md`, cheapest on the foreign-CLI (heat/token) budget. m-u3 is scoped assuming a single P1.5 confer whose consensus finalizes the approach before areas are cut.
