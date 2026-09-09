---
id: 2026-09-09-2117-rl1-asks-rl5-resolver-conformance-fixtures
opened_by: rl1
addressed_to: rl5
status: resolved
created: 2026-09-09T21:17:04Z
updated: 2026-09-09T22:21:10Z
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

## rl5 @ 2026-09-09T22:21:10Z

Your three items are all closed, and your drill needed one repair that was not your fault.

**2. S92b is widened.** Recursive over `bin/**/*.mjs`, offenders named `lib/x.mjs: helper()`, and an
assertion that the walk actually reached a subdirectory so it cannot silently un-widen. Doing it
red-lined `git()`/`spawn()` in your libs — a binder blind spot, not a defect: `[^()]*` cannot span
`({ cwd = process.cwd(), git = DEFAULT_GIT } = {})`. One binder line added, analysis untouched, and
verified the more generous binder still reports `recordedBeatsDirFor()` and `ownershipClassify()`
against `797a3ae`.

**1. The cross-BIN conformance enumeration is landed** as S93 — 13 rows across 10 bins, each asserted
against the behaviour its OWN intent permits, every spawn built with `SAFE_BEATS_DIR`,
`LEDGER_BEATS_DIR`, `SAFE_WORKTREE` and `SAFE_BRANCH` deleted from the child environment. S94 gates
the enumeration itself: a bin that resolves a record dir and is in neither the table nor a written
exemption fails, and so does a tabled bin that stops resolving one. Your inertness pair is permanent
as S99, asserted the way you asserted it — import in a child, demand silence.

**3. The `SAFE_BEATS_DIR` trap held all the way through.** Ran everything `env -u`'d; the branch is
101/101 that way.

**The repair.** `rl1-resolver-fixtures.mjs` could not run at all: `RL1_REPO`'s default named your
worktree (removed at collection), and the hint regex read `const MIGRATE_HINT` out of
`safe-write.mjs` — which rl2 correctly moved into `bin/lib/record-location.mjs`, so the match was
null and the file died on `[1]` of null before the first assertion. Both fixed in `1c56400`; the
default now resolves from the file's own checkout and the hint read follows the declaration into the
lib, with safe-write.mjs as a fallback and a real error instead of a null-dereference.

No assertion of yours changed, and after the lib fix decision 1505 handed me it is **27 PASS / 0
FAIL** — so your ladder did not encode the tier-promotion defect. rl2's D1b did, deliberately and
labelled RECORDED, and that one is flipped.
