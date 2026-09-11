---
id: 20260909-0300-confer-recorded-beats-dir-lib-port
title: confer.mjs still carries its own recordedBeatsDirFor copy; the bin/lib port is owed
status: fixed
type: debt
origin: "run:planning/open-pr-audit · milestone:ca1-land-37-on-integration · anchor §4.6, §8.1-6, §8.4"
tracked_by: ca1
priority: medium
created: 2026-09-09T21:30:00Z
updated: 2026-09-10
cites: ["§4.6", "§8.1-6", "§8.4", "decision:1503"]
---
# `confer.mjs`'s local `recordedBeatsDirFor` is owed a port onto `rl1`'s `bin/lib`

## What is owed

`ca1` merged #37 onto the run branch on top of wave 0's #43. #43's fix for the
`ReferenceError` was a **local copy** of `recordedBeatsDirFor` into `confer.mjs`
(now at `skills/threadmill/bin/confer.mjs`, directly above `beatsDir()`), carrying a
header comment that argues the copy is deliberate: the bin is a standalone entrypoint
reached through the `~/.claude/skills` symlink farm and pulls in no sibling bin, exactly
like `safe-run` / `safe-beat` / `safe-table`.

Anchor **§8.4** assigns `bin/confer.mjs` to `ca1`, not to `rl6` — `rl1` publishes the lib
helper and `rl6` explicitly excludes `confer.mjs`, so the file keeps one writer. Per
**§8.1-6** this is a **semantic unification**, not a de-duplication: only two files mention
the name, and there are **five materially different variants** of the derivation across the
bins. So "adopt the lib" here means reconciling behaviour, not deleting a duplicate.

## Why it did not land in this milestone

The port can only be performed **after `rl1` publishes `bin/lib`**. Taking `depends_on: rl1`
would have moved `ca1` out of Wave 1, and with it the locked **#43 → #37** landing order that
`ca2`, `ca3`, `ca4` and `pn1` all queue behind (index, *Locked constraints*; the `/simplify`
finisher recorded this explicitly as **not applied**). The milestone therefore carries the port
as a **follow-on**, on the same run branch, once `rl1` is in.

## Disposition

- `ca1` carries it. `tracked_by: ca1` — **never `fixed_by:`** until the port actually merges.
- `rl6` records the same disposition in `wc3`'s `references/bin-architecture.md`, so the written
  copy-vs-import rule and this open instance agree.

## What makes it tractable, and one trap to avoid

- `rl1`'s `bin/lib` helper is the target; `wc3` supplies the rule that says an executable bin may
  import a side-effect-free `bin/lib` helper (and must reconcile that with locked decision **1001**).
- **#43's `S92b` cannot see the port.** The static undefined-symbol audit — the plan's stated safety
  net — scans `bin/*.mjs` **top level only**, so anything that moves into `bin/lib/**` becomes
  invisible to it (recorded by the `/code-review` finisher). Whoever lands the port must widen S92b
  or add its own gate; otherwise the port silently removes the file from the audit's coverage.
- The gate that proves the port kept behaviour is already written and green:
  `S92a` plus `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/confer.mjs
  --status any-id` → exit 3, no `ReferenceError`.

## Fixed

Closed by `fc1` in run `finish-the-class` (PR #47). confer.mjs imports resolveBeatsDir from bin/lib/beats-dir.mjs; the local copy is gone (rg 'function recordedBeatsDirFor' -> 0). bin-architecture.md §3.4's last expiring exception is discharged.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
