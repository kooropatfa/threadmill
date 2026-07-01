---
id: 0402-panel-confer-surface-in-progress-no-plan
area: panel-confer
raised_by: plan-panel-confer
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: one-list-plan-nullable
chosen: one-list-plan-nullable
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u4-1-list-plan-and-gate]
options:
  - key: one-list-plan-nullable
    label: One list; every confer carries a nullable `plan`; a null plan = in-progress-no-plan
    tradeoff: no new endpoint, no plan-scan; the confer's own frontmatter is the source; recommended
  - key: scan-plans-and-back-join
    label: Also scan every plan's index.md and back-join plans that name a confer
    tradeoff: catches a plan→confer link even before the confer record is stamped; extra disk walk over all runs' planning dirs
---
## Question
How does the confer tab surface in-progress confers that have NO plan yet, distinctly from finished confers that DO have a plan — given the list is built by scanning confer `.jsonl` files, not plans?

## Why this matters now
The spec's U4 (and the "list ALL confers" charter) wants BOTH: in-progress confers with no plan yet AND finished confers with a plan, in one view. `/api/confer/list` today (threadmill-panel.mjs:1478) lists every confer `.jsonl` in a run's beats dir — so in-progress confers already appear. What's missing is the `plan` link (U2's new `plan:` field on the confer record) so the UI can tell "this confer has a plan" from "this one doesn't yet."

## Options
- **one-list-plan-nullable** — extend each `/api/confer/list` entry with `plan` read from the confer record `.md` frontmatter (U2's `plan:` field, threadmill-panel.mjs already reads that record for `participants` at conferParticipants:1468 — same file, one extra field). `plan == null/empty` renders as an in-progress-no-plan row; a non-empty `plan` renders a plan row that can carry the review-ready badge. The confer's own record is the single source; no plan-directory scan.
- **scan-plans-and-back-join** — additionally walk every run's `.safe/planning/index.md`, read its `confer_id`, and back-join, so a plan that names a confer is linked even if the confer record's `plan:` field isn't stamped yet. More robust to a one-sided stamp, but adds a full planning-dir scan per list call and a second join direction the panel must reconcile.

## Recommendation & assumption (planning proceeds under this)
`one-list-plan-nullable`. The confer record is already read for the list (participants), so adding the `plan:` field is one line in `conferParticipants`/`apiConferList` with no new I/O. U2 stamps BOTH sides on consensus (`confer_id` on the plan, `plan` on the confer) per its m-u2-1/m-u2-2, so the confer→plan direction is authoritative for the panel's needs; the plan→confer back-scan is redundant for surfacing. m-u4-1 is scoped assuming: list every confer; a nullable `plan` field distinguishes in-progress-no-plan from with-plan; the graceful-missing rule (a `plan:` naming a file that isn't there → still list the confer, just no working link) matches the spec's error-handling.
