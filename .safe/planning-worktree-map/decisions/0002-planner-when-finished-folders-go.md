---
id: 0002-planner-when-finished-folders-go
area: lifecycle
raised_by: planner
created: 2026-11-14T00:50:00Z
status: confirmed
recommended: per-member
chosen: per-member
confirmed_by: Marek (AskUserQuestion, batch review)
confirmed_at: 2026-11-14T01:14:00Z
affects_milestones: [act2, life1, life2]
artifact: areas/lifecycle/artifacts/end-of-run-sections.md
supersedes: [0303-actions-run-end-waiver, 0502-lifecycle-pr53-mid-run-retirement]
options:
  - key: per-member
    label: Right after each member's PR lands, mid-run included; the rest at the end of the run
    tradeoff: the disk is freed while a long run is still going; a folder is still left alone if anything wrote in it in the last 15 minutes or its last commit is not the one the work ended on; recommended
  - key: run-end
    label: Only when the whole run ends
    tradeoff: same checks, less to build (about one hour); a fifteen-milestone run keeps fifteen folders until its last PR lands - the case PR #53 measured (155 worktrees, 174 GB, 116 MB free)
  - key: never-at-once
    label: Never straight away - you tick them on the map after 3 quiet days
    tradeoff: one strict rule everywhere; contradicts R1 ("after the merge the agent removes its own leftovers"), so folders pile up the way the 50 record folders in familyhub did
---
## Decision
When a member's work is merged, may its folder be cleared away at once, even mid-run, unless something wrote in it in the last 15 minutes?

## Why this matters now
Merged from `0303` (the end-of-run waiver) and `0502` (open PR #53) by the batch-review
simplification on 2026-11-14: `0502`'s per-member form needs `0303`'s waiver, so the two answers
cannot be chosen separately. Option `merge-53-first` was dropped: `git worktree remove` after an
empty `git status` deletes ignored files such as `.env` and keys (the 2026-11-03 incident class).

Saying yes relaxes the hard constraint "never touch an active worktree" for one caller: the
end-of-work command, for folders the run's own agent file names as finished, and only when the
folder's HEAD is exactly the commit the work ended on. Instead of "touched in the last 3 days" it
asks "is anything writing here right now": a session, an agent or an uncommitted file written in
the last 15 minutes still stops it, as do a git operation in progress and every parking refusal.
An open but idle editor or session window in that folder does NOT protect it. Parking saves
everything first, keeps the branch, and prints the restore line. The map page can never use this.

## Recommendation & assumption (planning proceeds under this)
`per-member`. Disk is the first-order problem, and this is R1 applied as soon as it can apply.
Follow-up for the owner under `per-member` and `run-end`: close PR #53 with a pointer to this
plan (agents do not close his PRs); #53's "check free disk before creating a worktree" becomes one
sentence in the skill pointing at `/t-w`. `run-end` drops the one-member form from `life1`;
`never-at-once` removes the `run_end` marker from `act2` and `life1` reports "too recent, park
later from /t-w" for every folder.
