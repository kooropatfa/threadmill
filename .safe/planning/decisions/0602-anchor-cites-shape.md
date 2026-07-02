---
id: 0602-anchor-cites-shape
area: anchor
raised_by: plan-anchor
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: cites-list
chosen: cites-list
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [a1, a2]
artifact: null
options:
  - key: cites-list
    label: Per-milestone `cites:` list of free-form refs ("§3.2 — heading" or "decision:0603"), required only when the plan is anchored
    tradeoff: parser-safe today (`- ` items or inline JSON list — parseDoc handles both, unknown keys ignored); a milestone can cite several sections; unanchored plans unchanged
  - key: scalar-source
    label: Per-milestone `source:` scalar (one ref)
    tradeoff: simpler, but real milestones implement several sections — one ref forces vague citations
  - key: always-required
    label: `cites:` mandatory on every milestone, anchored or not
    tradeoff: strongest discipline but breaks backwards compatibility — every existing plan and the Regime-2 printed contract would fail the gate
---
## Decision
What is the shape of the milestone provenance field, and when is it required?

## Why this matters now
a2 writes the contract text and a1 writes the draft schema; both need the field name, item format, and the required-when rule.

## Recommendation & assumption (planning proceeds under this)
cites-list: `cites:` list, free-form strings naming a section/anchor of the bound doc or a confirmed decision id; required iff `source_of_truth` is non-empty; bootstrap-agents.mjs needs no change (unknown frontmatter keys parse and are ignored — verified in parseDoc).
