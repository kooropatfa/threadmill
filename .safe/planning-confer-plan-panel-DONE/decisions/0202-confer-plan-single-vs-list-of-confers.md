---
id: 0202-confer-plan-single-vs-list-of-confers
area: confer-plan
raised_by: plan-confer-plan
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: single-latest-now
chosen: single-latest-now
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u2-1-schema-fields, m-u2-2-read-both-join]
options:
  - key: single-latest-now
    label: confer_id is a single scalar (the latest/authoritative confer)
    tradeoff: simplest schema + join; loses history of superseded confers; recommended for this run
  - key: list-of-confers
    label: confer_id is a YAML list, newest last
    tradeoff: keeps full confer history on the plan; complicates the join and U4's "which one gates review?"
---
## Question
A plan may be conferred more than once over its life (re-run after LOOPING/ESCALATE, or a second round). Is `confer_id` a single scalar (the current/authoritative confer) or a list of all confers the plan went through?

## Options
- **single-latest-now** — `confer_id` holds one gid: the confer whose consensus gates review (D4). A re-confer overwrites it; prior confer records still exist on disk (audit trail via git history + `.safe/confer/`), just not linked from the plan.
- **list-of-confers** — `confer_id` is a list; the plan remembers every confer. Richer history, but U4 must decide which entry drives the review-ready badge, and the join fans out.

## Recommendation & assumption (planning proceeds under this)
`single-latest-now`. D4's review-gate keys on ONE confer's consensus, so a single authoritative gid is the natural fit and keeps m-u2's join a scalar equality (`plan.confer_id === confer.confer_id`). History is not lost — superseded confer records remain in `.safe/confer/` and git. If multi-confer history on the plan later proves needed, promoting the scalar to a list is additive. m-u2-1/m-u2-2 are scoped for a scalar.
