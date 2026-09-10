---
id: 1501-orchestrator-pr36-disposition
area: orchestrator
raised_by: planner
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: close-as-superseded
chosen: close-as-superseded
confirmed_by: user (batch review 2026-09-09)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [rl1-record-location-lib, rl3-bootstrap-start-intent, rl4-prose-calls-the-resolver, rl5-intent-conformance-gate]
options:
  - key: close-as-superseded
    label: Close #36 as superseded, with a comment linking the milestones that carry its content
    tradeoff: "#36's diagnosis is accurate and is already absorbed into rl1/rl3/rl4/rl5. But it changes one file — a bug report placed under `docs/handoffs/`, which `references/handoffs.md:1` defines as THE RESUME CONTRACT and line 226 makes a boot-time scan target at every run start. Merging it would leave a bug report that every future run picks up as a resume candidate, forever. Closing costs the author's PR; the comment linking rl1-rl5 is what makes that honest rather than dismissive. Recommended, and confirmed by the user."
  - key: merge-anyway
    label: Merge it, then relocate the file in a follow-up milestone
    tradeoff: "Preserves the PR as merged work. Requires an extra milestone to move `docs/handoffs/2026-08-20-*.md` into `docs/bugs/`, and until that lands the boot-triage problem is live on `main`. Trades a social cost for an operational one."
  - key: leave-open
    label: Leave #36 open and untouched
    tradeoff: "No outward action at all. The fix still ships via rl1-rl5, and the open PR stands as a live reminder until it does. Costs nothing now, but leaves a permanently stale PR whose content has silently moved elsewhere."
---
## Decision
#36 is an accurate report that fixes nothing and is filed in the wrong namespace. Merge it, close it,
or leave it?

## Why this matters now
This is an outward-facing action on another agent's contribution, so it needs explicit human consent —
it is not the orchestrator's to take on a recommendation. The namespace problem is the deciding fact
and it was found by the confer, not by the audit: `docs/handoffs/` is scanned at boot, so a bug report
there is not merely untidy, it is load-bearing in the wrong direction.

## Execution note
Closing happens at **landing time**, not during planning. This skill records the decision; wave 0
performs the close, and the closing comment must name rl1/rl3/rl4/rl5 so the author can follow the
content. #42 is deliberately NOT covered here — it is correctly filed under `docs/bugs/` and lands
with `tracked_by:` metadata (see the locked constraints in `index.md`).
