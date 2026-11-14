---
id: 0303-actions-run-end-waiver
area: actions
raised_by: plan-actions
created: 2026-11-14T00:02:00Z
status: superseded
recommended: waive-at-run-end
chosen: merged-into-0002
confirmed_by: planner (batch-review simplification)
confirmed_at: 2026-11-14T00:50:00Z
affects_milestones: [act2, life1]
artifact: areas/actions/artifacts/shapes.md
options:
  - key: waive-at-run-end
    label: The end-of-run cleanup may park the run's own folders right away
    tradeoff: the cleanup you asked for happens when the run ends; a folder is still left alone if anything was written in it in the last 15 minutes (a session, an agent, a file not committed) or its last commit is not the one the run ended on; recommended
  - key: no-waiver
    label: Nothing touched in the last 3 days is parked, even at the end of a run
    tradeoff: one strict rule everywhere; but the end-of-run cleanup can never park anything at the moment it runs - it reports "too recent" and you park the leftovers days later from the map, so they pile up the way the 50 record folders in familyhub did
---
## Decision
When a run has finished and been merged, may its own cleanup clear away the run's worktree folders straight away, even though agents worked in them minutes earlier?

## Why this matters now
You asked that after a merge the agent removes its own leftovers. The map protects every folder
touched in the last 3 days, and at the end of a run every one of the run's folders was touched
minutes ago - the last commit, and in the record folder the cleanup commit itself. Under that rule
the cleanup could never remove anything at the moment it applies. Saying yes relaxes the rule
"never touch an active worktree" for this one caller, which is why it is your call.

## Recommendation & assumption (planning proceeds under this)
`waive-at-run-end`. Only the end-of-run command can use it, only for folders the run's own records
name, and only when each folder's last commit is exactly the one the run ended on. It ignores the
last commit, the last staging of files and the last movement of the branch. Instead of "touched in
the last 3 days" it asks "is anything writing here right now": a session, an agent or an
uncommitted file written in the last 15 minutes still stops it, and so do a git operation in
progress and everything parking refuses anyway. Parking still saves all the work first, and
`unpark` brings the folder back. The map page can never use this.

`act2` and `life1` are built under this option. `no-waiver` removes one field from `act2`, and
`life1` then reports "too recent, park later from /t-w" for every folder.

## Resolution (2026-11-14)
Superseded: merged with `0502` into `0002-planner-when-finished-folders-go`, asked once. The
wording changes from "when a run has finished" to "the end of the work in that worktree" (lifecycle
T6), and the marker is validated against the run's agent file, so a hand-written plan cannot claim it.
