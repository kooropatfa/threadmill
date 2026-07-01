---
id: 0302-pp-hook-whole-approach-vs-per-area
area: pp-hook
raised_by: plan-pp-hook
created: 2026-07-01T13:05:00Z
status: confirmed
recommended: whole-approach-once
chosen: whole-approach-once
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u3]
artifact: null
options:
  - key: whole-approach-once
    label: One confer over the WHOLE approach — its subject is the distilled intent + seed decomposition
    tradeoff: single group id, single record, single review-ready gate; models discuss the overall shape, not every leaf; matches D1/D2 (one confer_id on index.md); recommended
  - key: per-area-milestone-set
    label: A confer per area's drafted milestone set — deeper per-area scrutiny
    tradeoff: catches area-level design flaws, but multiplies foreign-CLI spawns (heat/token), needs per-area confer_id storage the U2 schema does not define, and defers review-ready past P3
---
## Decision
Does pp confer over the WHOLE approach once (subject = distilled intent + seed areas), or per-area over each drafted milestone set?

## Why this matters now
Ties to 0301 but is distinct: even a P1.5 confer must pick its SUBJECT. This fixes what confer.mjs `--subject` receives and how many records U2 must bind.

## Recommendation & assumption (planning proceeds under this)
Whole-approach, once. The P1.5 confer's `--subject` is the distilled intent + the seed area decomposition from P1; consensus finalizes the approach, then P2 cuts areas from the agreed shape. One `confer_id` on `index.md` (U2's single-link schema). m-u3 scoped assuming a single whole-approach confer.
