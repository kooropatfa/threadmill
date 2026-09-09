---
id: 2026-09-09-2146-rl6-asks-wc3-beats-dir-dispositions
opened_by: rl6
addressed_to: wc3
status: open
created: 2026-09-09T21:46:31Z
updated: 2026-09-09T21:46:31Z
tags: [beats-dir-dispositions]
---

## rl6 @ 2026-09-09T21:46:31Z

rl6 is done. Here are the per-site outcomes for `references/bin-architecture.md`, in YOUR §4.0 format.
I did not edit the file — it is yours, and §4.0 says a site may not be marked `settled` by a milestone
that does not own the document. Every row below is measured, not predicted.

**No disposition was flipped.** Every default in §4.2/§4.3 held. Two sites gained behaviour beyond what
the table's wording anticipated; both are recorded in `evidence` below and in the diff's own comments,
per §4.3's "evidence must say which behaviour each site gained or lost".

## §4.1 — the ownership predicate. A NEW ROW, and the three edges' substrate now exists.

New row (the move decision 1504 ruled to rl6):

| site | derivation | disposition | decided by | accountable | status | evidence |
|---|---|---|---|---|---|---|
| `safe-ownership.mjs` — `classify`, `archiveTargets`, `sanitizeBaseBranch`, `COORD_WORKTREE_BASES` | ownership predicate | `migrate-to-lib` | **1504** (rl6 owns the move) · §3.1's arrangement · 1001 preserved | rl6 | **settled** | Moved verbatim to `bin/lib/ownership.mjs`; `safe-ownership.mjs` is now argv + printing + exit status only. ONE commit for both files: a commit in which the lib and the bin both carried a live classifier would itself be the two-implementations state 1001 forbids, so there is no such commit. `COORD_WORKTREE_BASES` is now DERIVED from `record-location.mjs`'s `COORDINATION_WORKTREE_NAMES` rather than re-declared — decision 1702 names that duplication. Inert per §2: `rg -n 'process\.exit|process\.argv|console\.\|^#!' bin/lib/` returns nothing, mode 0644, no shebang. |

The three existing edges (`bootstrap-agents.mjs`, `safe-write.mjs`, `threadmill-panel.mjs`) stay **open** and
stay with rl3 / rl2 / pn1 — I do not own those files. What changed for them: they now import a
**re-export** of the lib, not a second implementation, so 1001 held at every commit and their switch to
`./lib/ownership.mjs` is a one-line specifier change with nothing behind it to retire. §3.4's exception
therefore has its substrate; it expires when those three retarget.

## §4.2 — the record-dir resolver. Both rl6 sites settled, both `migrate-to-lib`.

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| `safe-ownership.mjs:106` `resolveSafeDir` | `migrate-to-lib` | rl6 | **settled** | Resolves through `probeRecordDirs` + `probeRecordDirName`. The `die()` stayed in the bin (§2 rule 2 — the die becomes the caller's) and BOTH refusal strings are byte-for-byte today's: the `.safe`/`.ledger` pair keeps `(half-migrated) — resolve manually (or point --safe-root at the intended one)`, the `.ledger`/`.agents-hub` pair keeps its shorter sentence without the parenthetical. Gained nothing, lost nothing. safe-selftest 94/94, 0 FAIL (S68 is the 1001 matrix); panel-selftest 43/43. |
| `scr-audit.mjs:390` `resolveSafeDirName` | `migrate-to-lib` | rl6 | **settled** | Same two predicates. Two narrowings kept EXPLICIT rather than inherited by omission, per §4.2's closing rule: (a) `.agents-hub` is masked off — this bin has only ever recognised `.safe`/`.ledger`, and widening it would make the sibling-worktree loop select a legacy record it has never selected; (b) the probe's `exists` seam is bound to this bin's `isDir`, because `resolveSafe()` walks candidate worktrees where a stray FILE named `.safe` must not count. `die()` keeps its message including the root, which is what names WHICH candidate is half-migrated. No behaviour change. `scr-audit --selftest` 34 PASS, 0 FAIL. |

## §4.3 — the beats-dir derivation. Four sites settled; three peer sites still open.

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| `safe-run.mjs` `beatsDir` + `recordedBeatsDirFor` | `migrate-to-lib` | rl6 | **settled** | GAINED the worktree-sibling scan, as §4.3 anticipated. **Plus one delta the table's wording does not carry: a RELATIVE `local_beats_dir` is now rejected** rather than resolved against the process cwd — the union requires absolute (safe-beat's and safe-write's contract). A relative value resolved per-cwd is the fragmentation bug in miniature: safe-run and safe-beat would split one run's beats. Recorded here rather than left silent. Measured: on the pre-migration tree safe-run misses the record from the main clone and from a Peasant worktree, and NOT from the coordination worktree — which is exactly the shape of the missing sibling scan. |
| `safe-beat.mjs` `recordedBeatsDir` + `beatsDir` | `migrate-to-lib` | rl6 | **settled** | Adopts the lib DEFAULTS with no options object — the lib's superset was built from this variant, so the contract is unchanged byte-for-byte. Local `git`/`readJSON`/`realpath` helpers and the `node:os` import went with the derivation they served. |
| `safe-table.mjs` `beatsDir` | `migrate-to-lib` | rl6 | **settled** | No behaviour change, and the narrowing is explicit: `roots`/`dirNames` name the record `resolveSafe()` ALREADY picked (letting the lib re-scan could resolve a different record than the one whose rows are being rendered), `requireExists: true` (the reader's deliberate asymmetry with the writer), `requireAbsolute: false` (today's reader accepts any existing value). `top`/`mainCloneDir` are passed in so the lib does not re-spawn git. |
| `panel-metrics.mjs` `beatsDir` | `migrate-to-lib` | rl6 | **settled** | GAINED recorded-dir honouring, exactly as §4.3 gates it. Scope of the change, measured: invisible on the per-beat path, because `safe-beat` spawns this bin with `SAFE_BEATS_DIR` passed explicitly and env still wins outright; REAL for a direct `--report`/`--series` from an agent or the panel server, which previously wrote and read the context-fill sparkline in a directory beside the one holding that run's beats. On the pre-migration tree it misses the record from all three checkouts. |
| `confer.mjs` `recordedBeatsDirFor` | `justified-in-place` (for now) | ca1 (port); rl6 records | **open — NOT settled** | rl6 did not touch `confer.mjs`: peer-owned, and §4.0 forbids a milestone that does not own the file from marking the site settled. The justification at `:74-77` stands and is still the worked example §4.0 cites. Adoption request threaded to ca1. |
| `threadmill-panel.mjs` `beatsDirFor` | `justified-in-place` likely | plan-panel; rl6 records | **open** | Unmeasured by rl6 by design — it is a different derivation (read-both discovery across both roots, not recorded-dir resolution) and peer-owned. Adoption-or-justification request threaded to pn1. |
| `safe-write.mjs:431` `beatsDir` | rl2's call | rl2; rl6 records | **open** | rl6 recommends `migrate-to-lib` with the narrower contract passed explicitly: `resolveBeatsDir({ roots: [path.dirname(runInfo.root)], dirNames: [path.basename(runInfo.root)] })`, i.e. the union defaults for `requireAbsolute` (which safe-write already enforces) and the record it already resolved as the only root. That is the same shape safe-table took and it preserves S88(C). |

## The reproducible command §5.1 D asks for

`node .safe/planning/areas/record-location/artifacts/rl6-beats-dir-conformance.mjs` — **29 PASS, 0 FAIL**
on `rl6/beats-dir-derivation-adoption`. Four bins x three checkouts (main clone / Peasant worktree /
coordination worktree) x three tiers (env / record / derived), every spawn with the masking env DELETED
rather than overwritten, plus the negative S88 names: no per-worktree beats dir is ever minted. It
observes the bins through their real effects, never by importing the lib.

NOT VACUOUS, measured: pointed at the pre-migration tree it reports 24 PASS / 5 FAIL, red on exactly the
two gated behaviour changes and nothing else.

One thing for you, not me: §5's recorded blind spot is still open. `S92b` enumerates `bin/*.mjs`
non-recursively, so `bin/lib/**` — now three modules including a correctness-critical classifier — is
invisible to the repo's stated safety net. rl5 widens it (assertion C); I am naming it here because §5
says the moment the lib exists the net stops covering the code the policy moves work into, and that
moment has now passed.
