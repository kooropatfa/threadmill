---
id: m-u2-2-read-both-join
slug: read-both-join
area: confer-plan
depends_on: [m-u2-1-schema-fields]
owns:
  - skills/threadmill-parallel-planning/references/planning-ledger.md
---

## Scope
Document the bidirectional read-both join in planning-ledger.md: given a plan, resolve its confer by `confer_id`; given a confer record, resolve its plan by `plan`. Both directions key on the shared gid. Specify the graceful-missing behavior (a plan whose confer file is absent still reads; a confer whose plan is absent still renders) and add a selftest scenario proving a plan with `confer_id` + a confer with matching `plan` resolve each other both ways.

## Done when
- planning-ledger.md has a "Confer↔plan join" subsection stating: plan→confer via `confer_id` (read `.safe/confer/<confer_id>.md`), confer→plan via `plan` (read `.safe/planning/index.md` / the named plan).
- The doc states the fallback: missing confer file → plan reads without a confer link (no crash); missing/empty `plan` → confer renders unbound; empty `confer_id` → solo plan, no join attempted.
- A selftest scenario exists: a plan carrying `confer_id: X` and a confer record carrying `plan: <that plan>` + `confer_id: X` resolve each other in both directions; assert the round-trip.
- Selftest stays green.

## Out of scope
- Adding/emitting the fields themselves — that is m-u2-1 (this milestone assumes they exist).
- Minting the gid — U1.
- Writing `confer_id` into a plan on consensus — U3 (pp-hook).
- Panel rendering, the confer list, or the review-ready gate — U4 (this milestone documents the join U4 consumes; it does not build UI).
- New CLI flags or a standalone resolver binary — the join is a documented read pattern over existing frontmatter, not new code surface.

## Expected coordination
- **Consumed by U4 (panel-confer):** U4's `/api/confer/list` joins each confer to its plan using exactly this pattern (`plan.confer_id === confer.confer_id`). The field names are fixed by m-u2-1 (`confer_id` on the plan, `plan` on the confer). U4 reads them verbatim; the graceful-missing rules here match U4's spec error-handling ("missing/renamed confer id → panel shows the plan without a confer link, not a crash").
- **Consumed by U3 (pp-hook):** on CONSENSUS, pp stamps `confer_id` into the plan and `plan` into the confer record; this doc is the contract it stamps against.
