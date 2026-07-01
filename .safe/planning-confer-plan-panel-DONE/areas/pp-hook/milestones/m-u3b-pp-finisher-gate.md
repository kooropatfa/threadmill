---
id: m-u3b
slug: pp-finisher-gate
area: pp-hook
depends_on: []
owns: skills/threadmill-parallel-planning/SKILL.md
status: draft
raised_by: plan-pp-hook
unit: U3
decisions: [0304]
---
## Scope
Add the standing finisher obligation (D6) to pp SKILL.md: parallel-planning MUST require `/simplify` then `/code-review` (standard, non-`ultra`, fix Critical/Important) at the right point in its process — the sibling of the f5 gate already in `/threadmill` SKILL.md:190 (Phase 5). Runbook prose that names the same required-finisher gate for the plan-producing flow, not code.

## Done when
`rg -i 'simplify|code-review' skills/threadmill-parallel-planning/SKILL.md` shows a required-finisher gate wired into the pp process at the point fixed by decision 0304 (recommended: in P6 synthesis, after the final `milestones/` are written and the sanity gate passes, BEFORE the P7 handoff to /traktor) — worded as a gate ("not ready to hand off until it has been through /simplify + /code-review"), mirroring the f5 phrasing at `/threadmill` SKILL.md:190, and explicitly NOT auto-running the billed `/code-review ultra`.

## Out of scope
- The confer-first phase and confer_id stamping — that is sibling milestone m-u3; this milestone only adds the finisher obligation.
- Changing the `/simplify` or `/code-review` skills themselves — pp is a caller; it invokes the existing gate, does not modify it.
- Editing `/threadmill` SKILL.md's Phase 5 f5 gate — that already exists (line 190); this milestone adds the SIBLING gate to pp only. Any wording drift to reconcile → cross-area note.
- Auto-running the billed `/code-review ultra` — stays user-invoked, same carve-out as the /threadmill finisher.
- U1/U2/U4/U5 — fully independent of this milestone.

## Expected coordination
Independent (depends_on []) — touches only pp SKILL.md, which the pp-hook area owns. The exact WHERE (P6-post-synthesis vs P7-pre-handoff vs per-area) is decision 0304; both this milestone and m-u3 edit the same owned file, so they must be sequenced or merged at synthesis to avoid a same-file collision (flag to the orchestrator).
