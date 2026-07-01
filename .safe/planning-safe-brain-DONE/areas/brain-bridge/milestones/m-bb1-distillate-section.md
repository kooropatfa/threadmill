---
id: m-bb1
slug: distillate-section
depends_on: []
owns:
  - skills/threadmill-save/SKILL.md
  - skills/threadmill/references/handoffs.md
---

## Scope

Extend the existing save→/clear→resume handoff contract so the handoff (and every `/threadmill-scr`)
also records a run-distillate section: what significant thing BROKE during the run, how it was fixed,
and anything not-yet-recorded (lessons, gotchas, contract gaps). Add this as a new required block in
the `threadmill-save` step-1 pre-write checklist and a matching `## Run distillate` block in the
`handoffs.md` shape. This section is the source material a later milestone (m-bb2) ships to the Brain.
Extend the contract; do not duplicate the resume mechanics.

## Done when

A fresh agent running `/threadmill-scr` produces a handoff whose `## Run distillate` block names every
significant breakage + its fix + any not-yet-recorded learning, and the symmetry check still holds.

## Out of scope

- The capture-to-Brain write mechanism itself (owned by m-bb2) — this milestone only AUTHORS the section in the handoff.
- Pushing anything to the Brain repo or its `_inbox/` (m-bb2 / m-bb4).
- The cross-machine `safe`-branch snapshot (m-bb3).
- Changing `/clear` ordering, the three-write symmetry table, or any resume-read contract.
- Editing `agents/<id>.json` resume schema or the checklist mechanics.

## Expected coordination

- The section's content shape is the input contract m-bb2 reads — open a thread with m-bb2 to agree the field names before either lands, so the capture mapper does not re-derive them.
- Cross-area note: the handoff already carries STATUS + Next step from `plan-skill-fixes`' copy-paste-resume work; coordinate so the distillate block is additive, not a rewrite of that block.
