---
id: 0301
area: brain-bootstrap
status: confirmed
recommended: brain-choice-scalar-template-seed
chosen: brain-choice-scalar-template-seed
confirmed_by: user (batch review)
affects_milestones: [m-bbs1, m-bbs2]
---

## Question

What is the exact `field.yml` schema for the once-asked Brain choice, and how is it written given
that `field-config.mjs --set` cannot create a brand-new top-level parent? This is the key name the
`brain-bridge` area also reads, so it must be agreed cross-area.

## Options

- key: `brain-choice-scalar-template-seed`
  label: Single scalar `brain.choice` (solo | <name>); seed the `brain:` block in the field.yml template/writer
  tradeoff: Simplest readable shape; `--get brain.choice` works; new profiles carry the parent so `--set` works thereafter; a pre-existing field.yml without the block is treated as "absent → ask once, then write the whole block via a normal in-repo edit." No bin behavior change. Slight asymmetry (new vs. old profiles write the block differently).
- key: `teach-set-create-toplevel`
  label: Same scalar, but extend `field-config.mjs --set` to create a missing single top-level parent
  tradeoff: One uniform write path (`--set` always works); but it's a behavior change to a shared bin that safe-branch/panel also owns — wider blast radius, cross-area edit, and the helper deliberately refuses to "invent structure."
- key: `nested-object`
  label: Nested `brain: { choice, bound_name, asked_at }` object
  tradeoff: More auditable; over-models a one-value truth now, and the inline-map writer path is more fragile than a scalar line edit.

## Recommendation

Pick `brain-choice-scalar-template-seed`. The truth is one value ("solo, or which Brain"); a scalar
`brain.choice` is trivially readable by both the bin and a human, and adding one SCHEMA row makes it
appear in the panel for free. Seed `brain:\n  choice: solo` into the field.yml template/Phase-1
writer so the common path (new profiles) gets the parent at creation and `--set brain.choice` works
afterward; for a legacy field.yml lacking the block, the bootstrap question writes the whole `brain:`
block as a normal in-repo edit at ask time. Avoid the `--set` bin change unless the safe-branch/panel
owner wants it — flag that as the cross-area note, not a blocker. Name locked as `brain.choice` so
`brain-bridge` can read it verbatim.
