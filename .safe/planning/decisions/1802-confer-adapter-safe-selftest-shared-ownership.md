---
id: 1802-confer-adapter-safe-selftest-shared-ownership
area: confer-adapter
raised_by: plan-confer-adapter
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: per-area-scenario-blocks
chosen: per-area-scenario-blocks
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca1-land-37-on-integration, ca2-unmasked-confer-gates]
artifact: null
options:
  - key: per-area-scenario-blocks
    label: No single owner for `safe-selftest.mjs`; each area appends its own scenarios beside the behaviour they gate, ids namespaced, collisions resolved as union-append
    tradeoff: "Honours the locked constraint 'tests live with the behaviour they gate' — confer scenarios (S31-S47x) belong to this area, record-location's resolver scenarios to theirs. Suffix ids (S47b, S47c…) instead of renumbering, so two areas never fight over a number. Cost: the file appears in more than one area's `owns` across the run, which only works because every edit is an append in a distinct region. Recommended, and this area declares the file in exactly one of its own milestones (ca2) so it stays disjoint *within* the area."
  - key: single-owner-area
    label: Give `safe-selftest.mjs` to one area; everyone else hands over scenario specs by thread
    tradeoff: "Textbook disjointness and a single reviewer for the harness. But it recreates the 'dedicated test area' failure the confer already rejected — one agent changes behaviour while another guesses the assertions — and it serialises three areas behind one file for the whole run."
  - key: split-the-file
    label: Split the harness into per-domain files
    tradeoff: "Ends the sharing permanently. It is also a refactor of the run's most load-bearing gate, mid-repair, touching every area's tests at once, and #43 (wave 0) is adding 205 lines to the current file as we plan. Wrong week."
---
## Decision
Three areas need scenarios in `skills/threadmill/bin/safe-selftest.mjs`, which no area brief claims.
Who owns it?

## Why this matters now
#43 (wave 0) adds S92a/S92b there; #37 adds S47b there; this area needs at least one confer scenario
whose spawn has the beats-dir masks **deleted** (§4.5); `plan-record-location` needs an intent-scoped
behavioural gate. Four writers, one file, and `field.yml:30` names it as *the* project test.

## Recommendation & assumption (planning proceeds under this)
`per-area-scenario-blocks`. This area appends confer scenarios only, adjacent to the existing
S31-S47 confer block, with suffixed ids; ca2 is the single milestone in this area that declares the
file. Threaded to `plan-record-location`, `plan-panel` and `plan-workflow-contract` so the convention
is shared rather than discovered at merge time.
