---
id: 20260811-0230-safe-table-stale-from-peasant-worktree
title: "safe-table renders a live run as stale/dead when invoked from inside a Peasant worktree"
status: fixed
type: defect
priority: medium
created: 2026-08-11T02:30:00Z
updated: 2026-09-11T07:15:07Z
tracked_by: "cs2"
fixed_by: "cs2"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "Not re-run by the orchestrator; cs2 re-verifies by rendering from both locations first."
---
id: bk-safe-table-stale-from-peasant-worktree
slug: safe-table-stale-from-peasant-worktree
scope: safe-table.mjs renders the whole run as stale/dead when invoked from INSIDE a Peasant
  worktree. This is the documented Peasant-resume path — the resume skill tells a Peasant to
  `cd ../<project>-worktrees/<id>-<slug>` and run /threadmill-resume there — so the one path a
  Peasant is told to use is the path that misreads live agents as dead, which can trigger spurious
  revivals and re-dispatch of agents that are working fine.
owns:
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/safe-selftest.mjs
done_when: safe-table rendered from a Peasant worktree of the run produces the same rows as the
  render from the coordination worktree (status, beat and heartbeat columns identical), the legend
  prints the run's real beats dir in both, and a selftest scenario pins it by rendering from both
  locations and comparing.
out_of_scope:
  - safe-ownership.mjs self-detection, which is CORRECT (it resolved the peasant as
    OWNED/agent-branch from the same cwd). This is the table/beats layer only.
  - The decision-tree verdicts in peasant-comms.md — the classification logic is fine; it is being
    fed wrong inputs.
  - The panel, which resolves its roots separately.
Repro (verified by the orchestrator, same moment, same flags):
  from the run worktree   → `rd2b` G/done, `rr0` R/booting, legend beats
                            `/tmp/claude/safe/comprehensive-repair`
  from rd2b's worktree    → `rd2b` R/idle, `rr0` R/idle,   legend beats
                            `/tmp/claude/safe/rd2b-machine-ledger-sweep`
  The wrong path in the legend is the smoking gun.
Two independent causes, both in the locate block (safe-table.mjs:41-60):
  1. resolveSafe() tries `top` FIRST and only then <repo>-worktrees/_safe. A Peasant worktree HAS
     its own .safe/ — the copy frozen at its fork point — so it matches on `top` and never reaches
     the live coordination record. It renders the run as of the fork commit.
  2. `repoName = path.basename(top)` takes the WORKTREE basename, not the repo's. That makes
     wtRoot `<worktree>-worktrees` (nonexistent, so the _safe fallback could never fire even in
     principle) and beatsDir `/tmp/claude/safe/<worktree-name>` — which is why every beat and
     heartbeat column reads "—" and every agent classifies dead.
Proposed fix: derive repoName from `git rev-parse --git-common-dir` (the shared repo) rather than
  basename(top); and prefer the coordination worktree over `top` when `top` is itself a Peasant
  worktree of the run. Cheap selftest: render from a Peasant worktree, assert the rows match the
  coordination-worktree render.
Provenance: found by rd2b AFTER its own collection, while running /threadmill-resume properly from
  its worktree. Reported rather than edited — not its file. Routed to rr0, which already owns both
  safe-table.mjs and safe-selftest.mjs and is the next milestone in flight.

## Resolution — cs2, run clear-the-shelf (2026-09-11T07:15:07Z)

Fixed by `cs2` (`df2d5d4`), collected at `b9cbe27`, pinned by `S85b-cs2`. Closed one level deeper than the ticket asked: record *resolution* still starts at the cwd, but every fact ABOUT THE RUN now comes from the record's own repo (`repoAt(led.root)`) — the commit clock and the derived beats dir. cs2's live proof on this run: renders from its Peasant worktree, from `_safe`, and from `/tmp` (no repo at all) produce identical `beats_dir`, identical header and identical rows, with the three clocks agreeing to ~275 ms.
