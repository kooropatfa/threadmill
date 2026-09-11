---
id: 20260911-1320-safe-run-and-a-direct-panel-metrics-report-still-key-the-mirror-on-cwd
title: "safe-run.mjs and a direct `panel-metrics.mjs --report` still resolve the beacon mirror against the bare cwd — the 0915 class, in the two writers cs13 did not move"
status: fixed
tracked_by: "cs14"
fixed_by: "cs14"
type: defect
priority: low
created: 2026-09-11T13:20:00Z
updated: 2026-09-11T16:38:48Z
origin: "run:clear-the-shelf · cs13, the remainder of 20260911-0915"
cites: ["backlog:20260911-0915-safe-beat-writes-its-beacon-mirror-into-any-cwd"]
fix_note: "a2a0eca — safe-run and a direct panel-metrics --report/--get resolve <id>'s mirror through lib/beacon-mirror.mjs; S120b-cs14 pins the three legs (redirect + --get, the one-line refusal from each bin, the unnamed caller keeping the cwd)"
---
id: bk-safe-run-and-a-direct-panel-metrics-report-still-key-the-mirror-on-cwd
slug: safe-run-and-a-direct-panel-metrics-report-still-key-the-mirror-on-cwd
scope: cs13 made `.agent-beacon.local.json` follow its member — bin/lib/beacon-mirror.mjs's
  `mirrorPath(kind, {id, cwd, top, mainCloneDir})`: an explicit BEACON_FILE, else the worktree the live
  record names for <id> when the cwd is outside it, else REFUSED when the cwd's checkout declares
  another member, else the cwd. safe-beat writes by it (and hands the resolved file to its
  panel-metrics child as BEACON_FILE); safe-write's --beacon fold and lock snapshot read by it. Two
  writers of the same file still key it on the bare cwd: safe-run.mjs (`const BEACON =
  process.env.BEACON_FILE || ".agent-beacon.local.json"`, ~:43 — in no cs13 owns) and panel-metrics'
  DIRECT `--report`/`--get` (tier 2, which SKILL.md tells members to run at fold boundaries — only the
  per-beat spawned child was moved, by being told the answer). Run from the session's main checkout,
  either one writes the member's step/exit code or metrics into that checkout's mirror.
owns:
  - skills/threadmill/bin/safe-run.mjs
  - skills/threadmill/bin/panel-metrics.mjs (the beaconAbs resolution only)
  - skills/threadmill/bin/safe-selftest.mjs (one suffixed case beside S120-cs13)
done_when: safe-run and a direct panel-metrics --report resolve the mirror through
  lib/beacon-mirror.mjs — a run from outside the member's recorded worktree lands in that worktree's
  mirror and leaves the cwd's byte-identical, a foreign checkout is refused on one line — and S2-S4,
  S88e, S111-cs9 and S120-cs13 stay green.
out_of_scope:
  - The resolution rule itself (the lib's; S120-cs13 pins it).
  - panel-metrics' Path 2 (writing beacon.metrics straight into the agent file when no mirror exists) —
    decide separately whether a refused mirror may fall through to it.
  - The beat line and the beat tier's directory.

## Repro

```sh
cd /Users/m/projects/threadmill   # any checkout that is not the member's own
AGENT_ID=cs13 SAFE_BEATS_DIR=/tmp/claude/safe/threadmill node ~/.claude/skills/threadmill/bin/safe-run.mjs "x" -- true
# → rewrites ./.agent-beacon.local.json (this checkout's), not cs13's worktree mirror
node ~/.claude/skills/threadmill/bin/panel-metrics.mjs --report --id cs13 --fill 0.5
# → merges cs13's metrics into ./.agent-beacon.local.json when one exists here
```

## Proposed fix

safe-run: `mirrorPath("beacon", { id, cwd, top, mainCloneDir })` from the repo paths it already
derives; a refused mirror prints the one line safe-beat prints and still runs the command.
panel-metrics: resolve `beaconAbs` the same way (repoPathsForBeats for top/mainCloneDir; BEACON_FILE —
what the beat child receives — still short-circuits it, so the per-beat path costs no new spawn).
