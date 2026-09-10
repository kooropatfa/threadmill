---
id: 1701-panel-row-discriminator
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: run-id-plus-record-path
chosen: run-id-plus-record-path
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [pn1-coord-record-dedup-and-run-identity, pn2-two-rows-are-legible]
artifact: .safe/planning/areas/panel/artifacts/run-identity-probe.md
cites: ["§3.3", "§7.5"]
options:
  - key: run-id-plus-record-path
    label: add run_id (from run.json, nullable) and record_path (the coordination record's own dir) to the /api/runs row; pickRun disambiguates on them; the UI labels the row by run_id, falling back to record_path
    tradeoff: run_id is the name the run already calls itself in run.json and in every handoff, so the label matches what a human reads elsewhere; record_path is always present and always distinct, so the fallback never fails; costs two fields and one run.json read the panel does not do today (zero occurrences of run_id in the bin); recommended
  - key: key-prefix-only
    label: render the existing 12-hex key prefix and change nothing server-side
    tradeoff: free and immediately unambiguous to a machine, meaningless to a human — two rows labelled "probe · 6efd05" and "probe · 1dd93d" do not tell anyone which run to open, and it leaves pickRun's repo-basename path still arbitrary
  - key: coordination-worktree-basename
    label: label the row by the basename of the worktree holding the record
    tradeoff: zero new reads, but every real coordination worktree is named `_safe` (safe-write.mjs:296-314 defaults to it), so in the common case it discriminates nothing
---
## Decision
What distinguishes two rows of one repo — in the `/api/runs` payload, in `pickRun`, and on screen?

## Why this matters now
`computeRunsList` (`threadmill-panel.mjs:1241-1265`) emits exactly `key, project, repo, branch,
worktree, origin, state, counts, inherited, ownership, agent_pids`. Verified in the probe: after #39
two rows of one repo carry **identical** `project`, `repo`, `branch`, `worktree` and `origin` — only
`key` differs. Two consequences, both verified:

1. **Display.** The dashboard has nothing to render but a repeated `project · branch` pair, so #39
   trades a missing run for a duplicate-looking one.
2. **Targeting, with teeth.** `pickRun(keyOrRepo)` (`:534-553`) resolves a repo basename by preferring
   the row whose `worktree` matches the server's cwd — but all rows of a repo now share that worktree,
   so it falls through to `matches[0]`, an arbitrary run. Seventeen route sites go through `pickRun`,
   including `safe-write --send`/`--reply` (`:2010`, `:2117`), `--broadcast-save` (`:2417`) and
   `POST /api/runs/archive` (`:2225`). So `?repo=<slug>` becomes a non-deterministic target for two
   writes and one delete.

The regression itself also forces the issue: existing assertions select fixture rows with
`runs.json.find((r) => r.repo === "threadfix")` (`panel-selftest.mjs:334-335`), which is ambiguous the
moment a second record exists. The gate must select by `key` — and something other than `key` must be
legible.

## Recommendation & assumption (planning proceeds under this)
`run-id-plus-record-path`. pn1 ships the two fields and makes `pickRun` prefer an exact `run_id` /
`record_path` match before falling back to a repo basename (and reports the ambiguity rather than
silently picking); pn2 renders the label. Field names are agreed in a pn1↔pn2 thread before pn1
freezes them.
