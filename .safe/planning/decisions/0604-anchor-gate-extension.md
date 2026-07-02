---
id: 0604-anchor-gate-extension
area: anchor
raised_by: plan-anchor
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: extend-gate
chosen: extend-gate
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [a2]
artifact: null
options:
  - key: extend-gate
    label: Add point 8 to the canonical 7-point sanity gate in threadmill SKILL.md "For planners", conditional on an anchored plan
    tradeoff: one source of truth (pp already cites this gate, never restates it); also covers Regime-2 printed-contract plans; no-op when unanchored so nothing existing breaks
  - key: pp-only-gate
    label: A separate anchor check run only in pp P6 synthesis
    tradeoff: leaves plans authored outside pp (Regime 2 print-the-contract) unanchored — the failure mode recurs there
  - key: standalone-gate
    label: A new named gate document
    tradeoff: more surface and a second gate to cite; violates pp's "does not redefine the sanity gate" boundary
---
## Decision
Does source-of-truth checking extend the existing 7-point sanity gate or live as a new gate?

## Why this matters now
a2's text and pp P6's citation both hinge on where the check lives.

## Recommendation & assumption (planning proceeds under this)
extend-gate: point 8 — "when `source_of_truth` is non-empty: every milestone's `cites:` is non-empty and each cite names a section of the bound doc or a confirmed decision id; any scope sentence not covered → decision queue/backlog before declaring safe-ready."
