---
id: 20260909-0100-beat-tier-keyed-on-repo-not-run
title: The beat tier is keyed on the repo, so concurrent runs of one repo share one beats dir
status: fixed
type: bug
origin: "run:planning/open-pr-audit · confer:2026-09-09-0035-open-pr-repair-approach · decision:1704-panel-beat-tier-slug-collapse (confirmed defer)"
priority: medium
fixed_by: cb2  # run close-the-books — bin/lib/beats-dir.mjs, the `runId` key
created: 2026-09-09T01:00:00Z
updated: 2026-09-11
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

## Fixed — `cb2`, run `close-the-books`

The ticket's own "what makes it tractable later" was right: `rl1`/`rl6` had already collapsed the
five derivations into `bin/lib/beats-dir.mjs`, so this became a change to **one function**. And the
ticket's closing question — *"any fix here should decide whether `local_beats_dir` becomes the
answer"* — is answered **yes**: the machinery was already there and honoured by four bins; what was
missing was the **key**.

**What changed.** `readRecordedBeatsDir()` and `resolveBeatsDir()` take `runId` (default `null`). A
non-empty string demands that a record call itself that in `run.json.run_id`; every other run's
record is skipped and the scan continues, so a second copy of the *same* run further down the
candidate order still answers. `null`/`""`/blank is the absent option.

**What deliberately did NOT change**, because back-compat was the hard requirement and not the fix:

- no new **default** — un-keyed resolution is byte-for-byte the old one;
- no new **env spelling** — an env-driven key would be a new default for every caller at once;
- no change to the **derived tier** — two runs that declare nothing still share `<root>/safe/<repo>`.
  That is what makes the fix testable as *"each declares its own → different, neither declares →
  same"* rather than a re-keying nobody asked for;
- the return shapes stay frozen at `{dir, tier, source}` / `{dir, source}`.

A run whose record is unreachable falls through to the **derived** tier. Silently serving it another
run's *declared* dir would be the collapse wearing the fix's clothes.

**Evidence.**

- `.safe/planning/areas/liveness/artifacts/cb2-beats-dir-runid-parity.mjs` — **9 PASS, 0 FAIL**;
  **315 full-output comparisons, 0 differ**, diffing the working tree against `beats-dir.mjs` at the
  merge-base (`bbfe2f3`) materialised out of git: 7 shipped caller contracts (safe-beat, safe-run,
  safe-table, safe-write, panel-metrics, confer, safe-resolve) × 3 checkouts (main clone, Peasant
  worktree, coordination worktree) × 15 record states — including `run.json` holding literal `null`,
  unparseable JSON, a relative `local_beats_dir`, a recorded dir that is not there, a legacy
  `.ledger` record, the derived read-both fork, and both env spellings — over **every** exported
  function with keys sorted, so an added field would be a diff. Non-vacuous by construction: PART 3
  asserts the two modules DO disagree once `runId` is passed.
- `safe-selftest.mjs` **S88b** — the permanent statement, behavioural, no git history needed:
  two runs of one repo (A coordinating from `_safe`, B in-tree on the main clone) resolve their own
  dirs from all three checkouts; both share the derived dir when neither declares; an unknown run
  falls through to derived; absent/null/blank `runId` equals today's answer, source included. Its
  own precondition asserts the collapse is still reproducible un-keyed — the three checkouts
  disagree with no key. safe-selftest 112 → **113/113 PASS**.
- `rl6`'s conformance drill (`RL6_REPO=<checkout>`, the archived path needs it) — **29 PASS, 0 FAIL**,
  unchanged from baseline.
- Gate: `node skills/threadmill/bin/selftest.mjs` → **exit 0, four PASS** (safe-selftest 113,
  panel-selftest 78).

**What is still owed** (not this ticket): no bin passes `runId` yet. The lib is the single
implementation and the seam is now there; a bin adopts it explicitly when its own milestone says so —
which is why `cb1`, changing `safe-beat.mjs` and `safe-run.mjs` in the same wave, needed no edit.
