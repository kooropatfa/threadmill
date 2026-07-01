---
id: m-u3
slug: pp-confer-first-phase
area: pp-hook
depends_on: [m-u1, m-u2]
owns: skills/threadmill-parallel-planning/SKILL.md
status: draft
raised_by: plan-pp-hook
unit: U3
decisions: [0301, 0302, 0303]
---
## Scope
Add a confer-first phase (P1.5, between P1 intake and P2 decompose) to pp SKILL.md so that when a second model is bound (field.yml `multi_agent.confer` + a participant), pp OPENS a `/threadmill-confer` over the whole approach BEFORE decomposing; the area decomposition and milestones grow FROM that discussion; on CONSENSUS pp stamps the U2 `confer_id` field into `index.md` and marks the plan review-ready. Runbook prose that CITES the confer contract — no reimplementation.

## Done when
`rg -i confer skills/threadmill-parallel-planning/SKILL.md` shows a new P1.5 phase in the phase-overview block AND the runbook that: (a) gates on a bound second model (`multi_agent.confer` present + `default_participants`/`--with` participant) and proceeds SOLO with no model — never blocking planning; (b) opens the confer over the approach via the `traktor-confer` skill BEFORE P2 decompose, mirroring the `ask_models_on_implement` gate pattern in `/threadmill` SKILL.md:180 (ask-vs-auto per D3); (c) on the confer's `CONSENSUS` verdict (from `confer.mjs --judge`) stamps `confer_id: <gid>` into `index.md` frontmatter using U2's published field name and marks the plan review-ready; (d) on LOOPING/ESCALATE/no-consensus leaves the plan NOT review-ready and records the confer state — all citing the confer contract, not restating it.

## Out of scope
- Minting the group id — that is U1 (`mintGroupId`); this milestone CONSUMES the id, never mints it.
- Defining the `confer_id`/`plan:` frontmatter schema or the read-both join — that is U2; U3 only WRITES the field U2 defines.
- Any change to `confer.mjs`, the confer transport (option A stays), or the `traktor-confer` skill itself — U3 is a caller, read-only toward the confer machinery.
- The panel review-ready BADGE and `/api/confer/*` — that is U4; U3 only PRODUCES the consensus state U4 reads.
- The `/simplify` + `/code-review` finisher obligation — split into sibling milestone m-u3b.
- Changing P2–P7 mechanics, the milestone contract, or the sanity gate (still cited from the traktor "For planners" section).

## Expected coordination
Depends on U1 (m-u1) for the mint signature and U2 (m-u2) for the exact `confer_id` frontmatter field name + the confer-record `plan:` link — this milestone must use U2's PUBLISHED field name verbatim, not invent one. The review-ready/consensus state this phase produces is what U4's panel badge (panel-confer area) reads; flag the state's shape to plan-panel-confer via a git thread so the badge and the producer agree.
