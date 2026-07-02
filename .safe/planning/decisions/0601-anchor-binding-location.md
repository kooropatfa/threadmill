---
id: 0601-anchor-binding-location
area: anchor
raised_by: plan-anchor
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: plan-index
chosen: plan-index
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [a1, a3]
artifact: null
options:
  - key: plan-index
    label: Per-plan frontmatter scalar `source_of_truth` in planning/index.md, seeded from an optional field.yml `project.source_of_truth` default
    tradeoff: right lifetime (a binding per plan/sprint); exact confer_id precedent (scalar, graceful-empty, orchestrator-stamped); needs two small docs edits
  - key: field-yml
    label: field.yml `project.source_of_truth` is THE binding
    tradeoff: one knob, but wrong lifetime — the sprint doc changes per sprint while field.yml is the long-lived committed profile; forces a profile edit every sprint
  - key: run-json
    label: Per-run field in run.json
    tradeoff: execution-tier only — pp never writes run.json, so the binding would not exist while planning, exactly when citations are produced
---
## Decision
Where does the source-of-truth document binding live?

## Why this matters now
a1 (intake + schema) and a3 (field.yml block) cannot name the field or its owner file without this.

## Recommendation & assumption (planning proceeds under this)
plan-index: `source_of_truth` frontmatter scalar in `planning/index.md` (empty string = unanchored, first-class, like `confer_id`), with field.yml `project.source_of_truth: null` as the optional long-lived intake default only.
