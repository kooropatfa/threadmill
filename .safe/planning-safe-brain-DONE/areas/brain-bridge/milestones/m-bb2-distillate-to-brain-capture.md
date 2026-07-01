---
id: m-bb2
slug: distillate-to-brain-capture
depends_on: [m-bb1]
owns:
  - skills/threadmill-save/SKILL.md
---

## Scope

Add the mechanism that ships the run-distillate (the `## Run distillate` section from m-bb1) to a
bound Brain via the NORMAL capture flow: write one capture file to the bound Brain's `_inbox/`
following the v1 frontmatter schema and `<source>-<YYYY-MM-DD-HHMM>.md` filename, then open a PR to
the Brain repo. GATED: runs only when a Brain is bound (a `.brains.yml` resolves to a clone under
`~/.brain/<name>`); when no Brain is bound it is a silent no-op. Never merges/approves the PR — opens
only. Documented as a step in the `threadmill-save` skill, after the handoff is verified pushed.

## Done when

On a run with a Brain bound, completing `/threadmill-scr` writes a schema-valid capture to the bound
Brain's `_inbox/` and opens a PR, and on a run with no Brain bound it does nothing and never errors.

## Out of scope

- The ask-once Brain bootstrap / `.brains.yml` creation / "explain the Brain" prompt — owned by `plan-brain-bootstrap`; this milestone only READS whether a Brain is already bound.
- Authoring the distillate content (owned by m-bb1).
- Adding or defining the `automation_learnings` Brain dimension (owned by m-bb4).
- The cross-machine `safe`-branch snapshot push (m-bb3).
- Merging, approving, or auto-landing any Brain PR — strictly open-only.
- Bypassing `_inbox/` (writing straight into a dimension folder is forbidden).

## Expected coordination

- depends_on m-bb1: reads the `## Run distillate` section shape m-bb1 defines — open a thread for the exact field names rather than hardcoding them.
- Cross-area seam: the "is a Brain bound?" resolution point is set up by `plan-brain-bootstrap` (`.brains.yml` → `~/.brain/<name>`). Depend on its bind state; do NOT duplicate the bootstrap question or re-ask the user here.
- Decision 0203 governs whether this fires automatically or asks the user first; decision 0201 governs the capture's `source`/format.
