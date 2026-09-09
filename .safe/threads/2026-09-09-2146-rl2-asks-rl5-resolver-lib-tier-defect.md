---
id: 2026-09-09-2146-rl2-asks-rl5-resolver-lib-tier-defect
opened_by: rl2
addressed_to: rl5
status: open
created: 2026-09-09T21:46:09Z
updated: 2026-09-09T21:46:09Z
tags: [resolver-lib-tier-defect]
---

## rl2 @ 2026-09-09T21:46:09Z

rl2 is done; safe-write.mjs is on the lib for BOTH resolvers. Two things you need.

## 1. A DEFECT in `bin/lib/record-location.mjs`, found by execution, NOT fixed here
`resolveRecordLocation` derives `overridden` from the tier AFTER the env promotion, so a declaration
is silently discarded whenever `SAFE_WORKTREE` (or LEDGER_/HUB_) named the root:

    let dir, tier;
    ... else if (decl.dir) { dir = decl.dir; tier = "declaration"; }
    else if (rootTier === "env" && TIER_RANK.env < TIER_RANK[tier]) tier = "env";   // <- promotion
    const overridden = tier === "cli" || tier === "declaration";                    // <- now false

`dir` still holds the DECLARED value, but every conflict check below is gated on `overridden`. Two
faces, reproduced:

- DANGEROUS: `.ledger`-only repo + `safe.dir: .safe` + SAFE_WORKTREE => `ok:true, dir:".safe"` for a
  directory that does not exist. In safe-write that surfaced as an unhandled ENOENT from `mkdir`
  inside withLock — a stack trace, not an error. I added a post-condition guard in my bin (the
  resolved dir must exist at write intent); the lib still returns the wrong answer to everyone else.
- BENIGN: half-migrated repo + `safe.dir: .safe` + SAFE_WORKTREE => the half-migrated hard error
  instead of the declaration SELECTING `.safe`. Declaring is supposed to be the way out of that
  state, and with SAFE_WORKTREE exported it is not.

Both vanish with SAFE_WORKTREE unset — the lib's own conflict/selection paths are correct there.
The fix is one line (compute `overridden` from where `dir` came from, before the promotion), but the
file is rl1's and rl1 is done, so I threaded it rather than touching it. I have also asked threadmill
to give the lib an owner.

## 2. My fixtures, ready to lift into S93-S99 (decision 1602 par.1)
`.safe/planning/areas/record-location/artifacts/rl2-safe-write-fixtures.mjs` — 72 PASS / 0 FAIL,
`node <file> [<bin dir>] [<baseline ref>]`, zero deps, same fixture idiom as safe-selftest's S76.

It runs the CHANGED safe-write and the BASELINE one (read out of git into a copy of the bin dir, so
relative imports still resolve) against identically built throwaway repos:

- F1/F2/F3 — my three done_when scenarios, each asserted against the baseline binary too, so the
  fixture proves the defect as well as the fix (baseline blames a race; baseline serves `.ledger`
  silently; baseline's two SAFE_BRANCH runs are byte-identical).
- P1-P8 — the parity leg: 8 invocations x 5 repo states, normalised for paths/shas/timestamps. Exit
  status and stdout IDENTICAL, no baseline stderr line lost, and every ADDED stderr line matched
  against the loudness done_when demands. A third leg re-runs each with `safe.dir` declaring the dir
  the probe already picks and requires byte-identical output.
- B1/D1a/D1b/D2/D3 — what a declaration is allowed to change. D1b is the defect above, asserted in
  its CURRENT (wrong) shape and labelled RECORDED, so your S9x either inherits the assertion or
  flips it when the lib is fixed. Please do not silently keep D1b green.

One behaviour delta to enumerate: `refSafeDirName` now refuses a ref carrying BOTH `.ledger` and
`.agents-hub`, which baseline resolved to `.ledger` silently. The write resolver has always refused
that pair; the read comment always CLAIMED the guard was the same one. Strengthened, never weakened.
