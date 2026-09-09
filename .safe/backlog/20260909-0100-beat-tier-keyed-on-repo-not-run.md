---
id: 20260909-0100-beat-tier-keyed-on-repo-not-run
title: The beat tier is keyed on the repo, so concurrent runs of one repo share one beats dir
status: open
type: bug
origin: "run:planning/open-pr-audit · confer:2026-09-09-0035-open-pr-repair-approach · decision:1704-panel-beat-tier-slug-collapse (confirmed defer)"
priority: medium
created: 2026-09-09T01:00:00Z
updated: 2026-09-09T01:00:00Z
cites: ["§3.3", "§8.2-7", "decision:1704-panel-beat-tier-slug-collapse"]
---
# The beat tier collapses concurrent runs of one repo

## Context

`plan-panel` found this while planning the #39 fix and correctly refused to smuggle it in. Every bin
that derives a beats dir does so from the **repo name** (`/tmp/claude/safe/<repo-slug>/`), not from the
run. So N concurrent runs of one repository write their beats — agent JSONL, `inbox-<id>.md`,
`threadmill.jsonl` — into **one shared directory**.

This is the beat-tier twin of the git-tier defect PR #39 fixes (audit §3.3): there, the panel collapsed
N runs into one row because `runKey` hashed a path that was identical across coordination worktrees.
Here the collapse is in the storage layer itself, so it is not a display bug and #39 does not touch it.

## Why it was deferred, not fixed

Out of doc. The anchor covers the eight open PRs and what they leave owed; nothing in it reports this,
and decision 1704 recorded `recommended: defer` under the plan's defer-to-backlog rule rather than
letting it become a silent milestone. It is also genuinely larger than the run it surfaced in — the
derivation is duplicated across `safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs`, `panel-metrics.mjs`
and `confer.mjs`, in five materially different variants (audit §8.1-6).

## What makes it tractable later

`rl1` creates `bin/lib/` with the shared beats-dir derivation and `rl6` adopts it in four bins. Once
that lands, this ticket becomes a change to **one** function rather than five, and the natural key is
the run id already present in `run.json`. Sequencing this before `rl1`/`rl6` would be the expensive
order.

## Related

- `run.json.local_beats_dir` already exists and four bins honour it; the panel is the only reader that
  never consults it (audit §8.2-7). Any fix here should decide whether that field becomes the answer.
