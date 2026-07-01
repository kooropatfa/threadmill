---
id: 0401-panel-confer-review-ready-source
area: panel-confer
raised_by: plan-panel-confer
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: compute-panel-side
chosen: compute-panel-side
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u4-1-list-plan-and-gate]
options:
  - key: compute-panel-side
    label: Panel computes review_ready from the confer's own consensus signal
    tradeoff: zero new writer; reuses signals that already flow; recommended
  - key: field-from-u3
    label: U3 (pp-hook) writes a review_ready flag into the plan on consensus
    tradeoff: one authoritative flag, but a second source of truth that can drift from the confer's real state
---
## Question
When a plan is bound to a confer, where does the "ready to review" gate come from — does the panel COMPUTE it from the confer's consensus state, or does it read a `review_ready` field that U3 (pp-hook) stamps into the plan on CONSENSUS?

## Why this matters now
D4 (spec) says a plan lights up review-ready ONLY when its bound confer reads CONSENSUS. The gate value must come from somewhere. `confer.mjs` already expresses consensus in TWO places the panel can read without any new code: the `.jsonl` judge line `{from:"judge", attention:"CONSENSUS"}` (already surfaced as `last_turn.attention` on `/api/confer/list`, threadmill-panel.mjs:1492), and the record `.md` frontmatter `status: consensus` (written by `--judge`, confer.mjs:545). So the panel can derive the gate from the confer's real state with no new writer.

## Options
- **compute-panel-side** — the panel decides `review_ready` = (the plan has a `confer_id` AND that confer's consensus signal is CONSENSUS). Single source of truth is the confer itself; the badge can never disagree with the live discussion. No dependency on U3 writing anything; a plan bound to a still-looping confer is simply not review-ready until the judge flips it.
- **field-from-u3** — U3 stamps `review_ready: true` into the plan when it observes CONSENSUS; the panel just reads the boolean. Fewer joins for the panel, but a second, denormalized source of truth: if the confer later re-opens or the flag is stamped early, the badge lies. Couples U4 to U3's write timing.

## Recommendation & assumption (planning proceeds under this)
`compute-panel-side`. The consensus state is the confer's, not the plan's, so the panel should read it live from the confer — exactly the spec's wording ("ONLY when its bound confer reads CONSENSUS"). This keeps U4 independent of U3's stamping and impossible to desync. m-u4-1 is scoped assuming the panel joins plan→confer on `confer_id` (U2) and reads the consensus signal from `last_turn.attention === "CONSENSUS"` (with the record `status: consensus` as a durable fallback for a confer whose live `.jsonl` has aged out of the beat tier). U3 still stamps `confer_id` into the plan (that IS its job per U2/D4) — U4 just does not depend on a separate `review_ready` boolean.
