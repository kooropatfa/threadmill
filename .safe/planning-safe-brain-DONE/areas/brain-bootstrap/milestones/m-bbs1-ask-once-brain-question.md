---
id: m-bbs1
slug: ask-once-brain-question
depends_on: [m-bbs2]
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/field-yml-schema.md
---

## Scope

Add the once-per-project solo-vs-Brain step to SKILL.md Phase 1, right after `field.yml` loads and
before the per-project CLAUDE.md self-install ask. It briefly explains what the Brain is plus its
value-prop (1–3 sentences), asks solo vs connect-a-Brain via AskUserQuestion, on "connect" walks the
user through the canonical `kooropatfa/brain` install + `.brains.yml` bind (referenced, not
reinvented), persists the answer to `field.yml.brain`, and never re-asks once set. Solo is the
default; the Brain is not a hard dependency.

## Done when

Running Threadmill Phase 1 in a repo whose `field.yml` lacks a `brain:` key asks the solo-vs-Brain
question exactly once (with the explanation and value-prop shown), persists the choice to
`field.yml`, and a second Phase-1 run in the same repo reads that key and does not re-ask.

## Out of scope

- Defining the `field.yml` `brain:` key shape or its reader plumbing (that is m-bbs2).
- Editing `bin/field-config.mjs` or any other `.mjs` (prose + schema-doc only).
- Reimplementing the Brain installer or `brain-sync`/`brain-init` — only reference the canonical steps.
- Making the Brain a hard dependency, or blocking the run when the user declines.
- The run-distillate → Brain pipeline (owned by the brain-bridge area).
- Touching the legacy `.ledger/` flow or any rebrand-gated file moves.

## Expected coordination

Depends on m-bbs2 for the exact `field.yml.brain` key name and read/write contract — reference that
key verbatim once m-bbs2 fixes it. Open a thread if the key name shifts. Cross-area: the
brain-bridge area's distillate milestones are GATED on this binding and read the same
`field.yml.brain` key — coordinate the name (see decision 0301) before either area locks prose.
