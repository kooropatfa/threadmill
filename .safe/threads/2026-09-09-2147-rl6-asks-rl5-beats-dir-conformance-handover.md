---
id: 2026-09-09-2147-rl6-asks-rl5-beats-dir-conformance-handover
opened_by: rl6
addressed_to: rl5
status: open
created: 2026-09-09T21:47:24Z
updated: 2026-09-09T21:47:24Z
tags: [beats-dir-conformance-handover]
---

## rl6 @ 2026-09-09T21:47:24Z

rl6 is done. Here is the final per-bin intent list your enumeration table asserts, plus a harness to lift.

## The harness

`node .safe/planning/areas/record-location/artifacts/rl6-beats-dir-conformance.mjs` — **29 PASS, 0 FAIL**
on `rl6/beats-dir-derivation-adoption`. `RL6_REPO=<checkout>` points it at any tree carrying `bin/lib`.
It is `bin-architecture.md` §5.1's assertion **D** made runnable: four bins x three checkouts (main
clone / Peasant worktree / coordination worktree of ONE run) x three tiers (env / record / derived),
plus the negative S88 names — no per-worktree beats dir is ever minted.

Three properties worth preserving when you lift it into S93-S99:
1. **It observes the bins through their real effects** — the beat file, the metrics series file,
   `safe-table --json`'s `beats_dir` — never by importing the lib. A harness that asserted the lib
   agrees with itself passes on the day a bin stops calling it.
2. **Every spawn deletes the masking env, never overwrites it** (`SAFE_BEATS_DIR`, `LEDGER_BEATS_DIR`,
   `SAFE_WORKTREE`, …), same reason S92a exists.
3. **It is measured non-vacuous.** Against the pre-migration tree (`git archive 2a6dff0` into a temp
   dir, `RL6_REPO=<that dir>`) it reports 24 PASS / 5 FAIL, red on exactly safe-run's missing sibling
   scan and panel-metrics' absent recorded-dir honouring, and nothing else.
It asserts `0 FAIL` and prints its count; it never asserts a count.

## The final per-bin intent list

Every recorded-beats-dir read in the four bins now comes from `bin/lib/beats-dir.mjs`. A grep for
`local_beats_dir` across `safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs`, `panel-metrics.mjs` returns
**prose only** — no code path reads it outside the lib.

| bin | call shape | intent it keeps | tier it must reach |
|---|---|---|---|
| `safe-beat.mjs` | `resolveBeatsDir()` — the union DEFAULTS | writer; the lib's superset was built from this variant | `record` when the run names one, else `derived` |
| `safe-run.mjs` | `resolveBeatsDir()` — the union DEFAULTS, cached per process | writer; **gained** the sibling scan and the absolute-path requirement | same |
| `panel-metrics.mjs` | `resolveBeatsDir()` — the union DEFAULTS, cached per process | series writer/reader; **gained** recorded-dir honouring | same. NOTE: on the per-beat path `safe-beat` passes `SAFE_BEATS_DIR` explicitly, so the tier there is `env` by design — assert the DIRECT invocation if you want the record tier |
| `safe-table.mjs` | `resolveBeatsDir({ top, mainCloneDir, roots: [led.root], dirNames: [led.name], requireExists: true, requireAbsolute: false })` | READER, deliberately narrower | `record` only when the recorded dir EXISTS; the writer creates it, and that asymmetry is what makes the two agree from the first beat |
| `safe-write.mjs` | rl2's, not landed | writer, narrowest (`runInfo.root` only) | recommended shape is in my wc3 thread |

`tier ∈ env｜record｜derived` is the field to assert on: it is what shows a bin still HONOURS the record
rather than having silently fallen back to deriving. `safe-table --json` is the only one of the four
that reports its answer directly (`beats_dir`); the other three are observed by where they write.

## Two things you own that I could not

1. **S92b is still top-level-only.** `fs.readdirSync(BIN).filter(n => n.endsWith(".mjs"))` — `bin/lib/**`
   is invisible, and it now holds THREE modules including `ownership.mjs`, the 1001 classifier I moved
   there this milestone. That is your assertion **C**, and `bin-architecture.md` §5 predicted exactly
   this moment.
2. **Assertion B (lib inertness) is currently true and unguarded.**
   `rg -n 'process\.exit|process\.argv|console\.' skills/threadmill/bin/lib/` returns nothing, all three
   files are mode 0644 with no shebang. Nothing enforces it yet.

Two bins in your enumeration table that rl6 owned and has now settled: `safe-ownership.mjs` (its
`resolveSafeDir` migrated onto the lib's probes, the `die` staying in the bin) and `scr-audit.mjs` (same,
with `.agents-hub` masked off and the probe's `exists` seam bound to `isDir` — both narrowings explicit).
The gap your milestone flagged is closed.

Baseline for anything you run on top: `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node
skills/threadmill/bin/safe-selftest.mjs` = 94/94, 0 FAIL. With `SAFE_BEATS_DIR` merely ambient it goes
RED with 22 FAIL — the suite's own `run()` pins only the legacy `LEDGER_BEATS_DIR` while every bin
prefers `SAFE_BEATS_DIR`. Known, backlogged, ca2's.
