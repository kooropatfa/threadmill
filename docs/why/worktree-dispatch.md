# Why the orchestrator creates Peasant worktrees itself

**Rule** (`skills/threadmill/references/phases.md` → Phase 2; `references/launch-modes.md` → the ban):
in a multi-agent run the Threadmill runs `git worktree add <root>/<slug> -b <id>/<slug> <base_branch>`
itself and hands the Peasant a READY path and branch. It never dispatches with the harness's
`isolation: "worktree"` parameter.

## The incident

The Claude Code `Agent` tool's `isolation: "worktree"` creates a worktree based on the repo's
**default branch**, not on `run.json.base_branch`. Every Peasant dispatched that way was detached
from the run branch:

- its commits were unmergeable into the run branch;
- `TaskStop` deleted the harness worktree with uncommitted work still inside.

Report: `docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md`.

## Why the bookkeeping rides the same step

The dispatch step also stamps the member's agent file (`status: working`, `worktree`, `branch`) and
passes `SAFE_BEATS_DIR=<local_beats_dir>` into the session. Without that, a live Peasant is
invisible to the status table and the panel. It is the one sanctioned cross-writer moment, and it
happens before the Peasant's live window opens.
