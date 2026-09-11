---
id: 20260911-1356-spawns-and-reads-the-run-added-to-hot-paths
title: "Measured costs the run added to hot paths: 7 git spawns inside the write-lock per write, +3-5 per table render, a series fetch per collapsed agent"
status: open
tracked_by: "unassigned"
type: perf
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (efficiency agent, measured with a spawnSync-counting preload)"
cites: ["backlog:20260911-0010-the-orchestrator-merges-inside-the-worktree-every-agent-writes-through"]
---
id: bk-spawns-and-reads-the-run-added-to-hot-paths
slug: spawns-and-reads-the-run-added-to-hot-paths
scope: None is a correctness problem; each is wasted work on a path that runs often or holds a lock.
  (a) safe-write `midOperation()` (cs1's merge-window refusal) runs 7 sequential git spawns INSIDE
      the write-lock on every write mode — `ls-files --unmerged`, four `rev-parse -q --verify
      *_HEAD`, two `rev-parse --git-path` — measured 29.9 ms; `cat-file --batch-check` over the four
      refs + one `rev-parse --git-path rebase-merge --git-path rebase-apply` answered the same in
      13.1 ms. Stays inside the lock (fresh state is the point).
  (b) safe-table: +3 git spawns per render (+5 when the record is outside the cwd's checkout):
      classify() repeats `rev-parse --abbrev-ref HEAD` that recordOwnsRootAsPeasant already ran;
      `cdHint` runs `git worktree list --porcelain` on every inherited verdict; repoAt is two
      rev-parse calls that one can answer. ~+17 ms/render (8%).
  (c) dashboard.js runAlertModel calls ensureSeries for every row of every live run, collapsed ones
      included, though safe-table rows now carry `metrics` and agentFillOf reads the row first — the
      fetch cannot change the alert when contextFillOf(row) != null. One /api/agent/beats request per
      agent per collapsed run on page load, each a synchronous whole-file parse on the server.
  (d) The panel's run-detail spawn pays for safe-table's ownership classification on every refresh
      but never reads it (the panel keeps its own, cached 30 s).
  (e) Rare paths: mutRunOpen spawns one `git mv` per file inside the lock (~26 for a 13-member run);
      the nudge path spawns field-config up to three times; --inbox adds an ls-tree one call could share.
owns:
  - skills/threadmill/bin/safe-write.mjs (midOperation, mutRunOpen)
  - skills/threadmill/bin/safe-table.mjs · skills/threadmill/bin/panel/dashboard.js (runAlertModel)
done_when: (a)-(c) are measured before and after with the same preload and each shows fewer spawns
  or requests with identical output; the merge-window, ownership and fill-alert scenarios stay green.
out_of_scope:
  - lib/ownership.mjs's rules (decision 1001) — passing a pre-read branch in is a signature change to
    a locked classifier; decide that before doing (b)'s first item.
  - cs7's one-shot per-run detail fetch (recorded as deliberate).
  - Caching across processes.

## Repro

A preload that wraps `child_process.spawnSync` and counts calls, run over `safe-write --beacon`,
`safe-table` (main checkout and a Peasant worktree) and the panel's page load.

## Proposed fix

As listed per item; (a) and (c) are the two with a real payoff (lock hold time under contention;
page-load request fan-out).
