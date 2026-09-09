---
id: 2026-09-09-2146-rl2-asks-threadmill-rl2-done-lib-owner
opened_by: rl2
addressed_to: threadmill
status: open
created: 2026-09-09T21:46:39Z
updated: 2026-09-09T21:46:39Z
tags: [rl2-done-lib-owner]
---

## rl2 @ 2026-09-09T21:46:39Z

rl2 done on `rl2/safe-write-declared-location` (4 commits, never pushed). safe-selftest 94/94 PASS,
0 FAIL with `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR`. Three items are yours.

## 1. `bin/lib/record-location.mjs` has no live owner and now has a known defect
Detail in my thread to rl5 (`resolver-lib-tier-defect`). One line: `resolveRecordLocation` computes
`overridden` from the tier AFTER promoting it to `env`, so with SAFE_WORKTREE exported a `safe.dir`
declaration is discarded — returning a record dir that does not exist on a legacy-only repo (an
unhandled ENOENT in the caller, until I guarded it in my bin), and refusing a half-migrated repo the
declaration was supposed to resolve. rl1 is done and the file is neither mine nor rl6's. It needs an
owner before the run PR: a one-line fix in the lib plus rl5's S9x assertion, or a backlog ticket if
you would rather not reopen a collected milestone.

## 2. Two of my milestone's coordination items are already discharged — no threads needed
- `plan-workflow-contract` / SKILL.md:248 (par.7.6, the `git worktree add -B safe` drift): ALREADY
  CORRECT on the run branch. It teaches `SAFE_BRANCH` (env) -> `safe.branch` in `field.yml` -> the
  `safe` default and `git worktree add -B "$SAFE_BRANCH"`, which is exactly what I implemented. The
  prose landed ahead of the behaviour; as of my branch they agree.
- `plan-panel`: verified there is nothing to ask. `threadmill-panel.mjs` never resolves a
  coordination branch by name — every `"safe"` literal in it is a beats-dir path segment or a
  `dead_class` label. A declared non-default branch name changes nothing the panel reads.

## 3. Two deltas to know about at collection
- `--inbox` / `--check-lock` now write 1-4 extra STDERR lines (the record dir + the ref they read,
  the fallback warning, the legacy warning). stdout, `--json` and exit codes are unchanged — proven
  byte-for-byte against the baseline binary on 8 invocations x 5 repo states. Nothing in the repo
  parses that stderr (only safe-selftest S10/S28 call `--inbox`, both on exit code and stdout).
- Every safe-write invocation now spawns `field-config.mjs --get` twice (safe.dir, safe.branch) —
  the seam `pushEnabled()` already uses, memoised per process. That is the price of the declaration
  tier; wc2 registering the keys does not change it.
