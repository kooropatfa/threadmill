---
id: m-bb4
slug: automation-learnings-category
depends_on: []
owns:
  - .safe/planning/areas/brain-bridge/artifacts/automation-learnings-category.md
---

## Scope

Plan (and, at execution time, OPEN) a PR to `kooropatfa/brain` adding a new knowledge dimension —
`automation_learnings` (a.k.a. self-improvements): lessons learned from running the automation itself.
The PR appends a `dimensions:` entry to a Brain's `brain.config.yml`, creates the `automation_learnings/`
folder with its index/MOC note, and adds a short README describing what belongs there (run-distillate
breakages + fixes + not-yet-recorded learnings). The artifact in this area is the proposed folder
README + MOC text the executing agent pastes into the PR. Open-only; never self-merged.

## Done when

The PR-ready artifact exists (folder README + MOC note + the `brain.config.yml` dimension stanza), such
that an executing agent can open one PR to `kooropatfa/brain` that adds the `automation_learnings`
dimension without further authoring.

## Out of scope

- Actually opening or merging the PR during planning — this milestone produces the PR-ready artifact; execution opens it (open-only, human lands it).
- Editing the live `~/.brain/<name>/brain.config.yml` on this machine directly (bypassing the PR flow is forbidden).
- The capture-write mechanism that targets this dimension (owned by m-bb2).
- The distillate authoring (owned by m-bb1) or the cross-machine snapshot (m-bb3).
- Renaming or restructuring any existing Brain dimension.

## Expected coordination

- Independent (depends_on: []) — but the `automation_learnings` dimension name MUST match the `hint`/target m-bb2's capture uses; open a thread with m-bb2 to lock the exact dimension slug before either ships.
- Cross-area note: this PR targets the Brain ENGINE repo's convention (`brain.config.yml` dimensions + folder + MOC) — follow the existing dimension pattern (technical/business/product/design/user); do not invent a new config shape.
