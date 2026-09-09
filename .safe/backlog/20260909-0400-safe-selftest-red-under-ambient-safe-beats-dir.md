---
id: 20260909-0400-safe-selftest-red-under-ambient-safe-beats-dir
title: safe-selftest goes 22 FAIL when SAFE_BEATS_DIR is exported — the variable every peasant brief mandates
status: fixed
type: bug
origin: "run:planning/open-pr-audit · found by:ca1-land-37-on-integration while proving the #37 merge"
tracked_by: ca1
fixed_by: ca2  # merged 2026-09-10 — the milestone that ACTUALLY landed the fix writes this line, never the one that filed the report
priority: high
created: 2026-09-09T21:30:00Z
updated: 2026-09-09T21:30:00Z
cites: ["§4.5", "§8.3", "§8.2-11"]
---
# The repo's own test command is red inside a Threadmill run, and the harness is the reason

## Reproduced, both ways, on the merged `ca1` tree

```
$ env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/safe-selftest.mjs
safe-selftest: 94/94 PASS, 0 FAIL, 0 SKIP          # exit 0

$ SAFE_BEATS_DIR=/tmp/claude/safe/threadmill node skills/threadmill/bin/safe-selftest.mjs
safe-selftest: 72/94 PASS, 22 FAIL, 0 SKIP         # exit non-zero
```

**Pre-existing, not a #37 regression.** The same probe on the parent commit `f5f844a`
(wave 0's tree, before the #37 merge) gives `71/93 PASS, 22 FAIL` — the identical 22, one
fewer scenario. The 22 include `S2`/`S3`/`S4` (`safe-run`) and `S29`/`S30`, which #37 does not
touch at all; the merge only **appends** `S47b` and never touches the `run()` helper.

## Mechanism

`safe-selftest.mjs:123-131` — the shared `run()` helper — builds every child's env as:

```js
env: { ...process.env, AGENT_ID: agent ?? "", …, LEDGER_BEATS_DIR: beats, ...env }
```

It pins the **fixture** beats dir via the *legacy* variable, and it spreads `process.env` first
without neutralizing the **preferred** one. Every bin's `beatsDir()` reads
`SAFE_BEATS_DIR` **before** `LEDGER_BEATS_DIR`, so an ambient `SAFE_BEATS_DIR` outranks the
fixture: children write their beats, confer bodies and mirrors into the operator's **real**
`/tmp/claude/safe/<repo>/` tree instead of the temp fixture, and the assertions then fail with
`ENOENT` against fixture paths, or with cross-run collisions (`S31`: *"confer … already exists"*).

## Why this matters more than a stray env var

`references/launch-modes.md` tells **every peasant brief** to `export SAFE_BEATS_DIR`. So the
population most likely to run `field.yml:30`'s declared test command — an executing Peasant, in a
run, with the mandated export live — is exactly the population that sees a **red suite on a healthy
tree**. This is the same trap already recorded for `panel-selftest.mjs`'s port bind (§8.3, §8.2-11):
an executing agent who does not know the environment is the cause will "fix" a harness that is fine,
or worse, read 22 FAIL as the merge it just made.

It is also **§4.5 in the mirror**. §4.5's lesson was *a harness that sets the environment a defect
hides behind proves nothing about the unset path*. The complement holds here: a harness that pins
only the legacy spelling of a variable proves nothing about the path an operator actually walks,
because the preferred spelling silently wins.

## The fix, and where it belongs

One line in the `run()` helper: pin **both** spellings, e.g. `SAFE_BEATS_DIR: beats` alongside
`LEDGER_BEATS_DIR: beats` (or `SAFE_BEATS_DIR: ""` where the scenario means the legacy path), so an
ambient value can never reach a child. Individual scenarios already do exactly this by hand —
`:1527`, `:1813`, `:1886`, `:1938`, `:2123` all set `SAFE_BEATS_DIR` explicitly — which is evidence
the omission in the shared helper is an oversight rather than a design choice.

`skills/threadmill/bin/safe-selftest.mjs` is **not** in `ca1`'s `owns` (it belongs to `rl5` and `ca2`
under decision **1802**), so `ca1` recorded this rather than editing it. Natural owner: **`ca2`**,
which is already chartered to make the confer gates honest about the unmasked path, and whose
scenarios are the largest block of the 22.

## Fixed

`ca2` landed it, and found the ticket understated the defect: `run()` was one of **four** poisoned
spawn sites (`S59b`'s `beatNoPin`, `S27`'s `spawnFold`, `S88`'s `beat` all spread `process.env` too).
The fix is at the door — both beat-tier variables are scrubbed from the harness's own `process.env`
at fixture setup, so every spawn inherits a clean base — plus `run()` now pins the fixture under
**both** spellings, preferred first.

The second half matters more than the first. Pinning only the legacy name meant 94 scenarios
exercised a fallback production never reaches: **drop `SAFE_BEATS_DIR` support entirely and the suite
would not have noticed.** The harness was not merely poisoned by the environment, it was testing the
wrong code path.

Verified by the orchestrator at collection, both directions:

```
SAFE_BEATS_DIR ambient   72/94 PASS, 22 FAIL   ->   97/97 PASS, 0 FAIL
env -u both              94/94 PASS,  0 FAIL   ->   97/97 PASS, 0 FAIL
```

`ca2` additionally ran the suite with the run's **real** beat tier exported and confirmed nothing new
was written under it. Scenarios `S47c`-`S47e` were mutation-tested four ways against `confer.mjs`
(93/97, 4 FAIL, each on its own assertion) and `confer.mjs` restored byte-for-byte.

Still open, found by `ca2` and not fixed: `S47b` does not pin `CODEX_MODELS_CACHE`, so it reads the
operator's real `~/.codex/models_cache.json`. Harmless today, non-hermetic. `S47c` pins it.
