---
id: 0201-confer-plan-link-by-id-or-id-plus-path
area: confer-plan
raised_by: plan-confer-plan
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: id-only-both-ways
chosen: id-only-both-ways
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u2-1-schema-fields, m-u2-2-read-both-join]
options:
  - key: id-only-both-ways
    label: Plan carries confer_id (gid); confer carries plan (slug/path)
    tradeoff: single source of truth is the gid; join is a filename lookup (.safe/confer/<gid>.md); recommended
  - key: id-plus-path-on-plan
    label: Plan carries confer_id AND an explicit confer path
    tradeoff: no filename convention needed to locate the confer; redundant, drifts if a file moves
---
## Question
Does the plan point at its confer by id only (`confer_id: <gid>`), letting the reader derive the record path from the gid (`.safe/confer/<gid>.md`), or by id + an explicit stored path?

## Options
- **id-only-both-ways** — plan stores `confer_id: <gid>`; confer record stores `plan: <slug>`. The confer file path is derived from the gid by convention (matches how `confer --open <id>` already keys the record on its own `confer_id`). One authoritative id, no path duplication.
- **id-plus-path-on-plan** — plan additionally stores the confer file path. Removes reliance on the path convention but duplicates locating info that can go stale if `.safe/confer/` layout changes.

## Recommendation & assumption (planning proceeds under this)
`id-only-both-ways`. The gid is already the confer record's own `confer_id` and its filename stem (`confer --open <gid>`), so the path is derivable with zero duplication and the join stays a single-key lookup. m-u2-1/m-u2-2 are scoped assuming id-only. The confer→plan direction stores the plan as a slug/path in `plan:` because a plan does not have a comparably strong id convention yet — that asymmetry is intentional.
