---
id: fc6
slug: one-branch-model-for-the-safe
area: contract
depends_on: []
owns:
  - skills/threadmill/references/safe-protocol.md
  - skills/threadmill/SKILL.md
done_when: `safe-protocol.md` and `SKILL.md` state ONE branch model for the git tier — the run's base branch as recorded in `run.json`, resolved through the documented ladder, with the never-pushed local `safe` branch described as the default rather than the invariant — and a grep for the contradicting claims (`the git tier lives on the default branch`, `never pushed`, `-B safe` as an unconditional instruction) returns only prose that agrees with what `safe-write.mjs:286-370` actually does, with the decisions that set each rule cited by id.
cites:
  - "backlog:20260807-2245-safe-branch-model-doc-drift — four live documents state three different branch models"
  - "§8.1-4 / §3.2 — #41's collision, and SAFE_BRANCH surviving as the env tier"
  - "decision:1503 — the run base branch, which is what this run's own record proved the code does"
  - "decision:1601 — the precedence ladder the prose must describe"
---
## Scope

Make the documents agree with the code about where the safe lives. `rl4` found `safe-protocol.md:81` claiming the git tier sits on the default branch while `safe-write.mjs:286-370` resolves it from `SAFE_BASE`/`run.json.base_branch` and dies with neither — and correctly fixed only the branch-name drift, refusing to settle the model in a sentence. Settle it here, across both documents, citing the decisions.

- **The contradiction is load-bearing, not cosmetic.** Decisions 0101/0102 promise a never-pushed
  local `safe` branch; decision 1503 made a pushed run branch the base for an entire 16-milestone run;
  the code reads `run.json.base_branch`. A reader following the prose would look for the record in the
  wrong place, which is how the previous orchestrator's own monitoring instrument misled it.
- **Describe the default as a default.** The local `safe` branch is right for a single-repo run with
  no remote mirror; it is not an invariant, and #41 exists because `safe/<slug>` refs collide with it.
- The architectural assessment already reasons about this (`docs/rfcs/2026-07-11-safe-architecture-assessment.md`
  §7.2) — cite it, do not re-derive it, and do not edit it.

## Out of scope

- Changing any behaviour. This milestone edits prose only; if the documents cannot be made true
  without a code change, thread it and record the gap rather than reaching into a bin.
- `references/peasant-comms.md` and `references/launch-modes.md` (fc5's).
- `references/field-yml-schema.md` — `safe.dir`/`safe.branch` are documented there already by `wc2`.
- Renaming the `safe/<slug>-planning` convention, which is still its own open decision.

## Expected coordination

fc5 owns `peasant-comms.md` and `launch-modes.md`, which describe the same record from the clocks'
side — thread wording that must agree. fc3 owns `safe-write.mjs`, the code this prose has to match:
read it, never edit it, and if the code is the thing that is wrong, say so in a thread.
