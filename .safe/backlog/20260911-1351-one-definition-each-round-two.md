---
id: 20260911-1351-one-definition-each-round-two
title: "One definition each, round two: five shared helpers the run's pr_gate found still copied across bins"
status: open
tracked_by: "unassigned"
type: refactor
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (reuse + altitude agents)"
cites: ["backlog:20260812-0100-finisher-deferred-consolidation", "backlog:20260911-0900-three-copies-of-the-fast-lane-append"]
---
id: bk-one-definition-each-round-two
slug: one-definition-each-round-two
scope: The same "kept in lockstep" shape lib/fast-lane.mjs's header names as where drift starts, in
  five more places. Each is behaviour-neutral to fix but touches several bins, so the pr_gate filed
  it rather than folding it in.
  (a) "Which agent file is <id>'s" — `f.startsWith(id + "-") && f.endsWith(".json")` in
      lib/beacon-mirror.mjs (recordedWorktree), safe-write.mjs (agentFile; scanInbox's isMember),
      panel-metrics.mjs (findAgentFile); scr-audit.mjs ALSO accepts `<id>.json` — two rules.
  (b) The orchestrator id — ORCH / ORCH_LEGACY in safe-beat.mjs, safe-write.mjs and scr-audit.mjs,
      and safe-beat's rejectLegacyOrch a byte copy of safe-write's ("same message shape").
  (c) "Is this boolean knob on" — panel-metrics' nudgeKnobOn repeats safe-write's coerceBool word list
      and pushEnabled's field-config --get spawn with its exit-3-means-absent handling.
  (d) The repo-path derivation — safe-table's repoAt is a third copy of lib/record-location's
      repoPaths, which lib/beats-dir's repoPathsForBeats already duplicates (it adds only inRepo).
  (e) Three bins still import the 1001 classifier from its CLI (safe-write.mjs, threadmill-panel.mjs
      → `./safe-ownership.mjs`; bootstrap-agents.mjs for archiveTargets) although lib/ownership.mjs
      exports the same functions and safe-table already imports the lib — bin-architecture §4.1's
      three rows are still `open`, and every importer depends on safe-ownership's entrypoint guard.
owns:
  - skills/threadmill/bin/lib/** (new exports only)
  - the importing sites named above
  - skills/threadmill/references/bin-architecture.md (§4.1 / §4.4 rows for what lands)
done_when: Each of (a)-(e) has one definition in bin/lib that the sites import (or a written
  justified-in-place row in bin-architecture §4.4 for any that should stay), the <id>.json question in
  (a) is decided once, and the aggregate selftest stays green.
out_of_scope:
  - Decision 1001's rules (the classifier itself is untouched; only who imports it moves).
  - Any refusal or error text — the messages stay byte-identical.
  - (b)'s literal `traktor`: moving ORCH_LEGACY into a lib adds a file to the purge allowlist's
    survivors — decide that with docs/traktor-purge-allowlist.md, in the same commit (S90).

## Repro

```sh
rg -n 'startsWith\(id \+ "-"\)|startsWith\(`\$\{id\}-' skills/threadmill/bin   # (a)
rg -n 'ORCH_LEGACY|const ORCH =' skills/threadmill/bin                         # (b)
rg -n 's === "on"|coerceBool' skills/threadmill/bin                            # (c)
rg -n 'git-common-dir' skills/threadmill/bin                                   # (d)
rg -n 'from "./safe-ownership.mjs"' skills/threadmill/bin                      # (e)
```

## Proposed fix

`matchAgentFile(names, id)` and `ORCH`/`ORCH_LEGACY`/`legacyOrchMessage(what)` beside
`sessionAgentId` in lib/session-id.mjs; `coerceBool` + a `fieldConfigGet(key)` seam in
lib/record-location.mjs (it already has the spawn inside readDeclaration); `inRepo` added to
repoPaths and repoPathsForBeats re-exported from it; the three classifier imports pointed at
lib/ownership.mjs and §4.1's rows settled.
