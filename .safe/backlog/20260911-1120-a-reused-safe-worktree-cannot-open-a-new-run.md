---
id: 20260911-1120-a-reused-safe-worktree-cannot-open-a-new-run
title: "safe-write cannot open a new run in a reused `_safe` worktree — the coordination-record exemption keeps a FINISHED run's base_branch authoritative"
status: open
tracked_by: "cs1"
type: defect
priority: high
created: 2026-09-11T01:34:26Z
id_note: "the id's HHMM was assigned before the clock was read — `created` is the true time"
updated: 2026-09-11T01:34:26Z
origin: "run:clear-the-shelf · wave 0 · hit by the orchestrator opening this run"
cites: ["decision:1001", "decision:1004", "decision:0103-A"]
---
# The one write that starts a run has no sanctioned path

## Repro

`_safe` is reused across runs (that is its design). With `close-the-books` COMPLETE (7/7 `done`, PR #48
merged) and `_safe` switched to a new run branch forked from `main`:

```sh
AGENT_ID=threadmill SAFE_BASE=run/clear-the-shelf \
  node ~/.claude/skills/threadmill/bin/safe-write.mjs --stage .safe/backlog --edit-cmd true --message x
# safe-write: SAFE_BASE='run/clear-the-shelf' but run.json records base_branch='run/close-the-books'
#   — refusing to write to a branch the run does not own. Unset SAFE_BASE …, or fix run.json.
```

Both suggested exits are dead ends:

- **Unset SAFE_BASE** → the write uses `run/close-the-books` as base, and with `safe.push: true` the
  mirror pushes `HEAD:run/close-the-books` — the new run's commits land on the FINISHED run's remote
  branch (a fast-forward, so nothing even complains).
- **Fix run.json** → there is no mode that can: `--run` passes the same base gate first
  (`safe-write.mjs:386-418` runs at module load, before any mode).

## Why

Decision 1004 lets an explicit base win over a *carried* record — gated on the classifier's
`inherited` verdict (`safe-write.mjs:398-408`). A record inside `_safe` is OWNED by construction
(`coordination-record`, 0103-A), whatever its run's state. So the exemption that protects a LIVE run
also pins a DONE one, and every new run in a reused `_safe` must open by hand. `close-the-books`'
opening commits (`5394d82`, `cb5049d`) are consistent with exactly that; `clear-the-shelf` opened by
hand for the same reason, with this ticket as its justification.

## Proposed fix

A sanctioned opener, e.g. `safe-write.mjs --run --open <run_id> --base <branch>` (Threadmill only):
under the write-lock, refuse if any `agents/*.json` is non-terminal (a LIVE run is never displaced);
otherwise archive the predecessor record to `planning/archive/<vN>-<run_id>/` with `git mv`
(blob-preserving, the fork-time ritual's own mechanics), write the new `run.json`, and commit — so the
gate above is satisfied by construction for every write after it. Pin with a safe-selftest case: a
complete predecessor opens; a predecessor with one `working` agent refuses.

## Out of scope

- The classifier's rules (decision 1001) — `coordination-record` is right for a live run.
- Decision 1004's inherited-record behaviour — unchanged.
- Rewriting any historical run's opening commits.
