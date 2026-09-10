---
id: 20260910-0100-read-side-record-resolution-is-still-silent-in-five-bins
title: Five read-intent bins resolve a legacy record without ever naming it — the loudness half of the intent contract is unmet
status: fixed
type: bug
origin: "run:open-pr-repair · measured by rl5 while building the S93 intent-conformance table"
priority: medium
fixed_by: fc2  # run finish-the-class, PR #47
created: 2026-09-10T01:00:00Z
updated: 2026-09-10
tracked_by: null
cites: ["§7.3", "§4.3", "decision:1601", "decision:1604"]
---
# A read may resolve a legacy record. It may not do so silently.

## The contract

The confer superseded audit §7.3's blanket gate with an intent-scoped rule, written into
`bin/lib/record-location.mjs:42-45`:

> `read` MAY resolve legacy and MAY resolve a conflicted declaration, **but must say so LOUDLY and
> name what it resolved** — five bins depend on read-both behaviour today (`safe-ownership`,
> `safe-table`, `scr-audit`, `safe-beat`, `panel-metrics`).

`rl2` delivered that for `safe-write.mjs --inbox`, and `safe-resolve.mjs` was born with it. The other
read sites were never brought up to the second half of the sentence.

## What was measured

Fixture: a `.ledger`-only repo, every spawn built with `SAFE_BEATS_DIR`, `LEDGER_BEATS_DIR`,
`SAFE_WORKTREE` and `SAFE_BRANCH` deleted from the child environment (the S93 table's own helper).

| bin | resolves `.ledger` | names it |
|---|---|---|
| `safe-write.mjs --inbox` | yes | **yes** — `reading .ledger/ from …` + the migrate hint |
| `safe-resolve.mjs --intent read` | yes | **yes** — the `legacy-record` warning |
| `safe-table.mjs` (human) | yes | yes, incidentally — the record path is in the "no agents in the safe (…)" line |
| `safe-table.mjs --json` | yes | **no** — no record-dir field in the JSON at all |
| `scr-audit.mjs` | yes | yes, incidentally — its header line prints `safe …/.ledger` |
| `safe-ownership.mjs` | yes | **no** — prints only its verdict, in both human and `--json` modes |
| `safe-beat.mjs` | yes | **no** |
| `safe-run.mjs` | yes | **no** |
| `panel-metrics.mjs` | yes | **no** |
| `confer.mjs` | yes | **no** |

The last four resolve the record to find the **beat tier**, not to serve record content, which is a
real mitigating difference — a beat writer is not answering a question about the record. The first
two are not: `safe-ownership.mjs` is the LOCKED 1001 classifier whose verdict three consumers act on,
and it never says which record it classified.

## Why it is a ticket and not a milestone

`rl5` owns `safe-selftest.mjs` and (per decision 1505) `bin/lib/record-location.mjs`. Every bin above
belongs to a milestone that is already collected. Changing a bin's behaviour is explicitly out of
`rl5`'s scope, so the gate records the gap instead of hiding it: `S93`'s table marks each of these
rows `loud: false` **with a written reason**, and the scenario fails if such a row ever loses its
reason. When these bins are made loud, flip the row to `loud: true` and the assertion is already
there.

## Suggested shape

One `console.error` at the point of resolution, phrased as `lib/record-location.mjs`'s
`legacy-record` warning already phrases it, so all the read sites print the same sentence — that
sameness is the whole reason the message lives in the lib.

## Fixed

Closed by `fc2` in run `finish-the-class` (PR #47). all five read-intent bins print the lib's read warning under their own prefix plus the verbatim migrate hint; S93's loud:false rows flipped to true with their reasons deleted, gated by S93b with a healthy-.safe control.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
