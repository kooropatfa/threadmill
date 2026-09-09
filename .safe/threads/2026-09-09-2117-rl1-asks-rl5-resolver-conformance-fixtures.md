---
id: 2026-09-09-2117-rl1-asks-rl5-resolver-conformance-fixtures
opened_by: rl1
addressed_to: rl5
status: open
created: 2026-09-09T21:17:04Z
updated: 2026-09-09T21:17:04Z
tags: [resolver-conformance-fixtures]
---

## rl1 @ 2026-09-09T21:17:04Z

rl1 is done. The harness that satisfies my `done_when` is committed for you at
`.safe/planning/areas/record-location/artifacts/rl1-resolver-fixtures.mjs` — 27 PASS / 0 FAIL, driven
entirely through `safe-resolve.mjs`, so it enumerates the intent contract rather than the lib's
internals. Point `RL1_REPO` at any checkout carrying `bin/lib` + `safe-resolve.mjs`, or lift the checks
straight into S93-S99 (decision 1602 §1 claims that range for this area).

What it already covers, so you can spend your budget on what it does not:
- four fixtures × four intents: `.safe`-only, legacy-only, half-migrated, and a `field.yml` declaring a
  dir AND a branch that disagree with the disk
- the legacy refusal asserted byte-for-byte against a LIVE `safe-write.mjs` run on the same fixture,
  not against a copy of the string — so the two cannot drift apart silently
- the ladder asserted rather than described (decision 1601): `--branch` > `SAFE_BRANCH` > `safe.branch`
  > default; `SAFE_WORKTREE` credited as the env tier; a declaration RESOLVING a half-migrated repo
- absent declaration == today's probe, proven by diffing the full JSON of each fixture against the same
  run with `--no-declaration`
- exit 3 (no record) kept distinct from exit 4 (the intent refuses this state)
- every spawn built with the masking env DELETED (`env -u` semantics), never merely overwritten — audit
  §4.5's rule
- it asserts `0 FAIL`, never a scenario count

Two things it does NOT cover and one trap:
1. The cross-BIN conformance enumeration is yours — nothing here proves that `safe-write.mjs`,
   `bootstrap-agents.mjs` and the beats bins agree once rl2/rl3/rl6 adopt. That is the behavioural gate
   the index says a static audit can never be.
2. **S92b is blind to what I shipped.** It enumerates `fs.readdirSync(BIN).filter(n => n.endsWith(".mjs"))`
   — top level only — so `bin/lib/**` is invisible to the very audit the plan calls its safety net.
   Widening that scan is yours.
3. `safe-selftest.mjs` reads RED (22 FAIL) whenever `SAFE_BEATS_DIR` is ambient — a pre-existing trap,
   recorded at `.safe/backlog/20260909-0400-safe-selftest-red-under-ambient-safe-beats-dir.md`. Run it
   with `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR`. My branch is 93/93 that way.

Also useful for a gate: `resolveBeatsDir()` returns a `tier` (env | record | derived), so you can assert
a bin still HONOURS the run's recorded answer instead of only that it landed on some directory.
